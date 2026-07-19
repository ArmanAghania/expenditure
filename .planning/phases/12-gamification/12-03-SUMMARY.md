---
phase: 12-gamification
plan: 03
subsystem: gamification
tags: [streak, points, award, derive-on-read, asia-tehran, tdd, services]
requires:
  - apps.gamification.models.EarnedBadge (12-01 — append-only award row, UniqueConstraint owner/badge_slug/period)
  - apps.gamification.catalog.BADGES (12-01 — points snapshot source)
  - apps.gamification.tests.conftest (12-01 — make_txn forces created_at)
  - apps.predictions.services._today/TEHRAN (Asia/Tehran wall-clock anchor, copied verbatim)
  - apps.accounting.models.Transaction (created_at auto_now_add + .for_user)
provides:
  - apps.gamification.services.compute_streak(user, today=None) -> {current, longest, total, paused}
  - apps.gamification.services.points_for(user) -> int (monotonic SUM(EarnedBadge.points))
  - apps.gamification.services.award(user, slug, *, period="") -> EarnedBadge (single idempotent write path)
  - apps.gamification.services._logged_days(user) -> set[date] (Asia/Tehran created-txn days)
affects:
  - 12-04 (under-budget + goal evaluators call award())
  - 12-05 (feature/volume/on-time evaluators call award())
  - 12-06 (daily reconcile beat calls award() + compute_streak for streak-milestone badges)
  - 12-views/UI (AchievementsView reads compute_streak + points_for)
tech-stack:
  added: []
  patterns:
    - "Derive-on-read: streak + points computed on every read from source rows, never a stored StreakState/counter (RESEARCH A2 — cannot drift)"
    - "Streak day = Transaction.created_at collapsed to Asia/Tehran calendar day (astimezone(TEHRAN).date()), NEVER the editable `date`, NEVER UTC (D-02, un-farmable)"
    - "Today-OR-yesterday grace: current run may end at today or yesterday before pausing; paused resets current to 0 but longest+total are preserved (D-03 non-punitive)"
    - "award() is the single get_or_create write primitive; points snapshotted from catalog, never client-supplied (T-12-tamper)"
key-files:
  created:
    - backend/apps/gamification/services.py
    - backend/apps/gamification/tests/test_streak.py
    - backend/apps/gamification/tests/test_points.py
  modified: []
decisions:
  - "Streak derived on read (no stored StreakState) — same anti-drift rationale as points being SUM(EarnedBadge.points), not a counter"
  - "_today anchor + TEHRAN ZoneInfo copied verbatim from predictions/services.py (single source of Asia/Tehran 'today' semantics across cheques/recurring/predictions/gamification)"
  - "compute_streak returns {current, longest, total, paused} — paused is the non-punitive signal the UI foregrounds with 'streak paused' copy (D-03)"
  - "award(period='') keyword-only; period reserved for the repeatable under-budget bucket in 12-04"
requirements-completed: [GAME-01, GAME-04]
metrics:
  tasks: 2
  files: 3
  tests_added: 7
  duration: ~12m
  completed: 2026-07-19
---

# Phase 12 Plan 03: Streak + Points + Award Core Summary

Implemented the gamification derive-on-read core — a logging streak derived from `Transaction.created_at` collapsed to the Asia/Tehran day (un-farmable by back-dating, non-punitive on a miss), a monotonic points tally that is `SUM(EarnedBadge.points)` rather than a stored counter, and the single idempotent `award()` write primitive every downstream evaluator and the reconcile beat will call — all TDD (RED → GREEN).

## Performance

- **Duration:** ~12 min
- **Tasks:** 2/2
- **Files:** 3 (all created)
- **Tests added:** 7 (all green)

## What was built

- **Task 1 — RED tests (`f737d0c`):** `test_streak.py` (5) + `test_points.py` (2), failing because `apps.gamification.services` did not yet exist. The streak tests pin the exact semantics: `test_advances` (3 consecutive Tehran days → current 3), `test_active_when_logged_yesterday_not_today` (grace — logged yesterday-not-today is NOT broken), `test_pause_preserves_longest_total` (a real gap → current 0/paused True while longest=3, total=4), `test_no_backdate_farming` (past `date` + today `created_at` → exactly one logged day), `test_tehran_boundary` (01:00 Tehran ≈ 21:30 UTC previous day → buckets to the Tehran day via a direct `_logged_days == {2026-03-20}` assertion). `test_points.py`: `test_monotonic` (derived SUM, only increases, idempotent re-award is a no-op) + `test_points_are_owner_scoped`.
- **Task 2 — GREEN implementation (`313f2c9`):** `services.py` with the verbatim `TEHRAN`/`_today` anchor from `predictions/services.py`, plus:
  - `_logged_days(user)` — `Transaction.objects.for_user(user).values_list("created_at")` → `{ts.astimezone(TEHRAN).date()}`.
  - `_run_ending_at` / `_longest_run` / `_run_end_from` — consecutive-run helpers over the day set.
  - `compute_streak(user, today=None)` — `{current, longest, total, paused}` with the today-OR-yesterday grace rule.
  - `points_for(user)` — `EarnedBadge.objects.for_user(user).aggregate(Sum("points")) or 0`.
  - `award(user, slug, *, period="")` — idempotent `get_or_create` on the (owner, badge_slug, period) unique key, points snapshotted from `catalog.BADGES`.

## Verification

- `docker compose exec -T backend pytest apps/gamification -q` → **12 passed** (7 new + 5 pre-existing scaffold smoke).
- Streak keyed off `created_at`→Tehran: `grep created_at/astimezone/TEHRAN` confirms `astimezone(TEHRAN).date()`; **no** `filter(date=` in services.py (streak never touches the editable `date`).
- Owner scoping: `for_user` appears 5× in services.py — every `Transaction`/`EarnedBadge` read is scoped (T-12-tenant / AUTH-05).
- `manage.py check` → 0 issues. `makemigrations --check --dry-run` → **No changes detected** (pure services + tests, no schema change).

## Threat model coverage

- **T-12-tenant** (info disclosure): every read is `.for_user(user)` — `test_points_are_owner_scoped` proves user A's points never reflect user B's awards.
- **T-12-tamper** (award tampering): `award()` uses `get_or_create` on the unique key; points snapshotted from the fixed catalog, never client-supplied; re-award is a no-op (`test_monotonic`).
- **T-12-backdate** (streak farming): streak keys off server `created_at`, never the editable `date` (`test_no_backdate_farming`).

## Deviations from Plan

None — plan executed exactly as written. `_longest_run` was implemented with a run-start/run-end helper pair (`_run_end_from`) so each consecutive run is walked exactly once; behaviour matches the plan's "walk sorted days, count consecutive" intent.

## Self-Check: PASSED

- `backend/apps/gamification/services.py` — FOUND
- `backend/apps/gamification/tests/test_streak.py` — FOUND
- `backend/apps/gamification/tests/test_points.py` — FOUND
- Commit `f737d0c` (RED) — FOUND
- Commit `313f2c9` (GREEN) — FOUND
