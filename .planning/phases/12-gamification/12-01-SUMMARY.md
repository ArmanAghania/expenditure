---
phase: 12-gamification
plan: 01
subsystem: gamification
tags: [scaffold, model, migration, catalog, test-fixtures, owned-model]
requires:
  - apps.core.models.OwnedModel (owner FK, created_at, .for_user)
  - apps.core.admin.OwnedModelAdmin + admin_site (superuser-gated)
  - apps.predictions.models.PredictionSnapshot (structural twin)
provides:
  - apps.gamification (installed app)
  - apps.gamification.models.EarnedBadge (append-only award row, UniqueConstraint owner/badge_slug/period)
  - apps.gamification.catalog.BADGES (13-slug code-constant catalog)
  - apps.gamification.tests.conftest (make_txn/snapshot/goal/cheque/occurrence factories)
affects:
  - config/settings/base.py (INSTALLED_APPS)
tech-stack:
  added: []
  patterns:
    - "Append-only idempotent award row: UniqueConstraint(owner, badge_slug, period) + get_or_create-only (mirrors PredictionSnapshot)"
    - "Catalog as code constant (not a DB table) — slug is the backend↔frontend-i18n contract"
    - "make_txn forces auto_now_add created_at via post-create .update() + refetch"
key-files:
  created:
    - backend/apps/gamification/__init__.py
    - backend/apps/gamification/apps.py
    - backend/apps/gamification/catalog.py
    - backend/apps/gamification/models.py
    - backend/apps/gamification/admin.py
    - backend/apps/gamification/migrations/__init__.py
    - backend/apps/gamification/migrations/0001_initial.py
    - backend/apps/gamification/tests/__init__.py
    - backend/apps/gamification/tests/conftest.py
    - backend/apps/gamification/tests/test_scaffold_smoke.py
  modified:
    - backend/config/settings/base.py
decisions:
  - "EarnedBadge uses inherited created_at as earned_at — no duplicate timestamp field (12-PATTERNS gotcha)"
  - "period max_length=32 (widened from PredictionSnapshot's 7) for the under-budget '{jalali YYYY-MM}:{category_id}' bucket"
  - "13 badge slugs locked; feature_export deliberately dropped (Open-Q3 / Pitfall 4 — ExportView persists no backfillable row)"
  - "Added a 5-test scaffold smoke suite so the phase suite runs green (not zero-collected) and the idempotency guarantee is proven now"
metrics:
  tasks: 3
  files: 11
  tests_added: 5
  duration: ~15m
  completed: 2026-07-19
---

# Phase 12 Plan 01: Gamification Scaffold Summary

Stood up the `apps/gamification` app and its only stored table — an append-only, owner-scoped `EarnedBadge` row whose `UniqueConstraint(owner, badge_slug, period)` is the structural "never award twice" guarantee — plus the code-constant `BADGES` catalog (13 locked slugs) and the shared conftest factories every downstream backend plan (12-03..12-06) depends on.

## What was built

- **Task 1 — app skeleton + catalog (`90291a2`):** `apps.gamification` package with `GamificationConfig(name="apps.gamification")`, registered in `INSTALLED_APPS` immediately after `apps.predictions`. `catalog.BADGES` is a module-level dict mapping each `badge_slug` → `{family, points, threshold}` across the streak / under_budget / goal / feature / volume / on_time families. No `feature_export` slug (Open-Q3).
- **Task 2 — model + migration + admin (`ad31c58`):** `EarnedBadge(OwnedModel)` with `badge_slug` (CharField 64), `period` (CharField 32, `""` default), `points` (PositiveIntegerField), the `uniq_earned_badge_owner_slug_period` UniqueConstraint, and `ordering = ["-created_at", "-id"]`. Inherited `created_at` is the earned timestamp (no second field). Admin registered via `OwnedModelAdmin` on the superuser-gated `admin_site`. `0001_initial` generated and applied to the live dev DB.
- **Task 3 — conftest factories + smoke tests (`104e4bf`):** `user`/`other_user` plus `make_account`, `make_category`, `make_txn`, `make_snapshot`, `make_goal`, `make_cheque`, `make_occurrence`. `make_txn` is the load-bearing helper — it forces the `auto_now_add` `created_at` via a post-create `.update()` + `refresh_from_db()` so streak tests can control the Tehran-day independently of the editable `date`. Model imports are lazy (AppRegistryNotReady safety). A 5-test smoke suite proves the catalog lock, the created_at forcing, `get_or_create` idempotency, and owner scoping + period-bucket coexistence.

## Verification

- `manage.py check` — no issues.
- `manage.py makemigrations --check --dry-run` — no changes detected (whole project + gamification).
- `pytest apps/gamification -x -q` — **5 passed**.
- `catalog.BADGES` — 13 slugs, no `feature_export`.

## Deviations from Plan

**1. [Rule 2 — Missing critical functionality] Added a scaffold smoke test suite**
- **Found during:** Task 3
- **Issue:** The plan's verify step was `pytest --collect-only`, which with zero test files collects nothing and `pytest -x -q` returns "no tests collected" (exit 5). The plan's own must-haves ("a badge can be awarded at most once", factories persist rows) had no executable proof at this stage.
- **Fix:** Added `tests/test_scaffold_smoke.py` (5 tests) exercising every factory, the `created_at` forcing, the `get_or_create` idempotency guarantee, and owner scoping. These are scaffold-integrity tests, not the phase's behavioural badge tests (which arrive in 12-03..12-06).
- **Files:** `backend/apps/gamification/tests/test_scaffold_smoke.py`
- **Commit:** `104e4bf`

The startapp step in Task 1 was implemented by writing the package files directly (deterministic, avoids the stub-deletion dance) rather than shelling out to `manage.py startapp`; the resulting structure is identical.

## Known Stubs

None. `EarnedBadge` is fully migrated; the catalog is complete and locked; factories persist real rows. No award/read logic is expected in this plan (that is 12-03..12-06).

## Threat Flags

None. The plan's threat register (T-12-tenant / T-12-tamper / T-12-catalog) is satisfied structurally: `EarnedBadge(OwnedModel)` + `OwnedModelAdmin`, the UniqueConstraint idempotency key, and the mutation-free code-constant catalog. No new security surface was introduced.

## Self-Check: PASSED

- All 10 created files present on disk; `base.py` modified.
- Commits `90291a2`, `ad31c58`, `104e4bf` exist in git history.
- Migration `0001_initial` applied; `makemigrations --check` clean; 5 tests green.
