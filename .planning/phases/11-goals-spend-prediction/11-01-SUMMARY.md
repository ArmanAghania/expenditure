---
phase: 11-goals-spend-prediction
plan: 01
subsystem: backend
tags: [django, celery-beat, pytest-fixtures, decimal-money, valuation, currency-conversion]

# Dependency graph
requires:
  - phase: 10-net-worth
    provides: "apps/assets/valuation.py primitives (value_irr, pivot_irr_to, rate_as_of, value_source_triples, money_str) + apps/reporting net-worth aggregator"
  - phase: 08-09-assets-pricing
    provides: "apps/assets/catalog.py (upsert_rate, catalog_is_stale, latest_rate) + PriceSource/FxRateSnapshot health rows"
provides:
  - "Public apps.assets.valuation.currency_to_irr(amount, currency, as_of=None) — the single per-currency→IRR conversion primitive, reused by reporting"
  - "Registered apps.goals + apps.predictions app skeletons (apps.py/admin.py/migrations)"
  - "Stable-named daily build-prediction-snapshots CELERY_BEAT_SCHEDULE entry (Jalali period derived in-task)"
  - "Shared pytest fixtures multicurrency_user + stale_priced_asset in backend/conftest.py"
affects: [goals-model-plan, goals-progress-service, predictions-model-plan, predictions-snapshot-task, predictions-read-endpoint]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "One conversion code path: currency_to_irr lives in valuation.py; reporting imports it under the private _to_irr alias so no call site changes and no second copy can drift"
    - "Daily-beat + in-task Jalali-period derivation + idempotent get_or_create for a monthly-locked snapshot (avoids the Gregorian-day-1 vs Jalali-month mismatch)"
    - "Lazy (in-fixture) model imports in conftest.py to stay AppRegistryNotReady-safe at collection time"

key-files:
  created:
    - backend/apps/goals/apps.py
    - backend/apps/goals/admin.py
    - backend/apps/goals/__init__.py
    - backend/apps/goals/migrations/__init__.py
    - backend/apps/predictions/apps.py
    - backend/apps/predictions/admin.py
    - backend/apps/predictions/__init__.py
    - backend/apps/predictions/migrations/__init__.py
  modified:
    - backend/apps/assets/valuation.py
    - backend/apps/reporting/services.py
    - backend/config/settings/base.py
    - backend/conftest.py

key-decisions:
  - "Promoted reporting._to_irr to public valuation.currency_to_irr rather than reimplementing in goals (RESEARCH Open Q1) — one code path, byte-identical body, reporting figures unchanged"
  - "Prediction beat scheduled DAILY (crontab hour=2) and derives the current Jalali month itself + get_or_creates (RESEARCH Open Q2) — a Gregorian day-1 crontab never lines up with a Jalali month start"
  - "multicurrency_user default_currency=USD with both IRR and USD accounts so summing REQUIRES per-leg conversion (exercises Pitfall 3); fixtures share owner alice so a goal can link both an account and a stale asset"

patterns-established:
  - "currency_to_irr is the single primitive every goals/predictions figure uses to convert a per-currency leg before summing (Pitfall 3)"
  - "Beat entry names are STABLE — build-prediction-snapshots chosen once, never renamed (Pitfall 8)"

requirements-completed: []  # GOAL-03 and PRED-01 are only partially seeded here (shared foundation); flip in the feature plans that ship the models/services/endpoints.

# Metrics
duration: ~20min
completed: 2026-07-18
---

# Phase 11 Plan 01: Shared Backend Foundation Summary

**Public `currency_to_irr` conversion primitive (reused by reporting with byte-identical figures), two registered app skeletons with a daily Jalali-aware prediction beat, and reusable multi-currency + stale-asset pytest fixtures.**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-07-18
- **Completed:** 2026-07-18
- **Tasks:** 3
- **Files modified:** 12 (4 modified, 8 created)

## Accomplishments
- Promoted the private `reporting._to_irr` to a public `apps.assets.valuation.currency_to_irr(amount, currency, as_of=None)` and rewired reporting to import it under the same `_to_irr` alias — one conversion code path, no drift, all 42 reporting tests still green (figures behaviour-preserving).
- Registered `apps.goals` and `apps.predictions` skeletons in `INSTALLED_APPS` and added a stable-named daily `build-prediction-snapshots` beat entry; `manage.py check` clean and `makemigrations --check` reports no changes.
- Added `multicurrency_user` and `stale_priced_asset` fixtures to `backend/conftest.py` (Decimal-only, owner-scoped, composable) that both goals and predictions tests will reuse; existing reporting + assets suites remain green (191 passed).

## Task Commits

Each task was committed atomically:

1. **Task 1: Promote _to_irr to public currency_to_irr, reuse in reporting** - `8a0f51a` (refactor)
2. **Task 2: Register apps.goals + apps.predictions + monthly prediction beat** - `1b50705` (feat)
3. **Task 3: Multi-currency + stale-asset conftest fixtures** - `2bbb9a7` (test)

**Plan metadata:** this commit (docs: complete plan)

## Files Created/Modified
- `backend/apps/assets/valuation.py` - Added public `currency_to_irr` (Decimal-only, None-safe) right after `rate_as_of`.
- `backend/apps/reporting/services.py` - Deleted private `_to_irr`; import `currency_to_irr as _to_irr`; dropped now-unused `rate_as_of` import. No call site changed.
- `backend/apps/goals/` - New app package (`apps.py` GoalsConfig, placeholder `admin.py`, empty `__init__` + `migrations/__init__`).
- `backend/apps/predictions/` - New app package (`apps.py` PredictionsConfig, placeholder `admin.py`, empty `__init__` + `migrations/__init__`).
- `backend/config/settings/base.py` - Registered both apps after `apps.reporting`; added the daily `build-prediction-snapshots` beat entry.
- `backend/conftest.py` - Added `Decimal` import + `multicurrency_user` and `stale_priced_asset` fixtures (lazy model imports).

## Decisions Made
- **Promote, not reimplement** the currency→IRR helper (RESEARCH Open Q1). The body is byte-identical to the old private `_to_irr`; reporting's net-worth figures are proven unchanged by the passing suite.
- **Daily prediction beat, Jalali period in-task** (RESEARCH Open Q2). The task (landing in a later plan) will derive the current Jalali month and `get_or_create`, so the first write per period wins and reruns are no-ops.
- **`multicurrency_user` uses default_currency=USD** with both IRR and USD accounts so any downstream aggregation must convert each leg (Pitfall 3); both fixtures are owned by `alice` so they compose in a single test.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Removed now-unused `rate_as_of` import from reporting/services.py**
- **Found during:** Task 1 (Promote _to_irr)
- **Issue:** After deleting the private `_to_irr`, `rate_as_of` was imported but no longer referenced anywhere in `services.py` — a dead import (would trip any future flake8/ruff F401 gate).
- **Fix:** Dropped `rate_as_of` from the `apps.assets.valuation` import block. `FX_SLUG` was kept (still used by the trend reconstruction). Import smoke + full reporting suite confirm no breakage.
- **Files modified:** backend/apps/reporting/services.py
- **Verification:** `pytest apps/reporting -x -q` → 42 passed.
- **Committed in:** `8a0f51a` (Task 1 commit)

**2. [Rule 1 - Bug] Reworded the beat-entry comment so the literal name appears once**
- **Found during:** Task 2 (Register beat)
- **Issue:** My explanatory comment repeated the literal `build-prediction-snapshots` token, making `grep -c` return 2 where the acceptance criterion expects exactly 1 beat entry.
- **Fix:** Reworded the comment to "The entry name below is STABLE …" so the token appears only on the schedule key line.
- **Files modified:** backend/config/settings/base.py
- **Verification:** `grep -c "build-prediction-snapshots"` → 1; beat presence assertion still passes.
- **Committed in:** `1b50705` (Task 2 commit)

---

**Total deviations:** 2 auto-fixed (both Rule 1 tidiness/correctness).
**Impact on plan:** No scope creep; both keep the code clean and the acceptance greps exact.

## Issues Encountered
- The bare `python -c "import …"` acceptance smoke raised `AppRegistryNotReady` (Django app registry not loaded outside `manage.py`). Resolved by running the import check via `manage.py shell -c`, which is also why the conftest fixtures use lazy in-body model imports.

## User Setup Required
None - no external service configuration required. (The `build-prediction-snapshots` beat entry references a task module that lands in a later plan; the DatabaseScheduler will emit a harmless startup warning until then.)

## Next Phase Readiness
- `currency_to_irr` is available for the goals progress service and the predictions rolling-average/actual conversions.
- Both app packages are importable and migratable (no models yet — real migrations land in the model plans).
- `multicurrency_user` + `stale_priced_asset` are ready for `apps/goals/tests` and `apps/predictions/tests`.
- Requirements GOAL-03 / PRED-01 are only foundation-seeded here — leave the requirement flips to the feature plans that ship the models, services, and endpoints.

## Self-Check: PASSED

- Created files verified present: `apps/goals/{apps,admin,__init__}.py`, `apps/goals/migrations/__init__.py`, `apps/predictions/{apps,admin,__init__}.py`, `apps/predictions/migrations/__init__.py`.
- Commits verified in `git log`: `8a0f51a`, `1b50705`, `2bbb9a7`.
- Verification commands green: `manage.py check` clean, `makemigrations --check` no changes, `pytest apps/reporting apps/assets` 191 passed.

---
*Phase: 11-goals-spend-prediction*
*Completed: 2026-07-18*
