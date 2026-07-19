---
phase: 12-gamification
plan: 06
subsystem: infra
tags: [celery, celery-beat, gamification, jdatetime, jalali, idempotency, backfill]

# Dependency graph
requires:
  - phase: 12-04
    provides: award evaluators (award_streak_milestones/feature_adoption/volume/goal_milestones/on_time/under_budget) + idempotent award() primitive
  - phase: 12-02
    provides: UserSettings.gamification_enabled opt-out field
  - phase: 11
    provides: build_prediction_snapshots beat template + predictions.services Jalali helpers (_jalali_ym, _shift_jalali_months)
provides:
  - "reconcile_gamification @shared_task — the single, idempotent, backfill-safe daily award engine"
  - "reconcile-gamification CELERY_BEAT_SCHEDULE entry (daily, Asia/Tehran-aware, stable name)"
  - "computes-while-hidden guarantee (award engine never reads the opt-out flag — D-05)"
affects: [gamification, deployment, celery-beat]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Daily reconcile beat as structural twin of build_prediction_snapshots (Tehran today + Jalali period derived in-task, per-user loop, get_or_create-only writes)"
    - "Backfill-once via idempotent awards: first run backfills historical one-time badges, later runs no-op"
    - "Opt-out is a frontend-only surface toggle — backend compute is never gated on it (D-05)"

key-files:
  created:
    - backend/apps/gamification/tasks.py
    - backend/apps/gamification/tests/test_awards_idempotency.py
    - backend/apps/gamification/tests/test_optout.py
  modified:
    - backend/config/settings/base.py

key-decisions:
  - "reconcile scheduled at hour=3 (after build-prediction-snapshots at hour=2) so the just-closed period's PredictionSnapshots are locked before under-budget reads them"
  - "under-budget evaluated against the just-CLOSED Jalali period derived in-task via _shift_jalali_months(-1), never a Gregorian day-1 crontab"
  - "the reconcile deliberately never references the opt-out flag (grep-gated absence) so re-enabling shows uninterrupted history"

patterns-established:
  - "Stable beat entry name reconcile-gamification (Pitfall 8 — never rename or DatabaseScheduler orphans the PeriodicTask row)"

requirements-completed: [GAME-03, GAME-04]

# Metrics
duration: 12min
completed: 2026-07-19
---

# Phase 12 Plan 06: Daily Reconcile Beat + Award Engine Summary

**`reconcile_gamification` daily Celery beat — the single idempotent, backfill-once, opt-out-independent award engine, a structural twin of `build_prediction_snapshots`, registered under a stable beat name.**

## Performance

- **Duration:** ~12 min
- **Tasks:** 2 (RED → GREEN)
- **Files modified:** 4 (2 tests, 1 task module, 1 settings)

## Accomplishments
- `reconcile_gamification` @shared_task: anchors `today` to Asia/Tehran in-task, derives the just-closed Jalali period via `_jalali_ym` + `_shift_jalali_months(-1)`, and loops per user calling every 12-04 evaluator through the idempotent `award()` path.
- First run backfills all historical one-time badges exactly once; every later run is a pure `get_or_create` no-op (points never grow) — guards Pitfall 2 / T-12-tamper.
- Computes regardless of opt-out: the task never reads `UserSettings.gamification_enabled` (grep-gated absence), so a hidden user still accrues badges (D-05).
- Registered the `reconcile-gamification` beat entry in `CELERY_BEAT_SCHEDULE` under a stable name (daily, hour=3, after prediction snapshots).

## Task Commits

1. **Task 1: RED — idempotency, backfill-once, computes-while-hidden tests** — `9856c24` (test)
2. **Task 2: GREEN — reconcile_gamification task + beat entry** — `2a9cda7` (feat)

## Files Created/Modified
- `backend/apps/gamification/tasks.py` - `reconcile_gamification()` daily award engine (Jalali-period-aware, per-user, idempotent, opt-out-independent).
- `backend/config/settings/base.py` - `reconcile-gamification` beat entry (stable name, daily hour=3, default `celery` queue).
- `backend/apps/gamification/tests/test_awards_idempotency.py` - `test_backfill_once` (exactly-once backfill of 6 one-time badges) + `test_rerun_no_duplicates` (second run adds zero rows, points unchanged).
- `backend/apps/gamification/tests/test_optout.py` - `test_computes_while_hidden` (awards accrue with `gamification_enabled=False`).

## Verification
- `pytest apps/gamification -x -q`: **37 passed** (incl. the 3 new reconcile tests).
- `manage.py check`: no issues. `makemigrations --check`: no changes.
- Beat assert: `'reconcile-gamification' in settings.CELERY_BEAT_SCHEDULE` → resolves to `apps.gamification.tasks.reconcile_gamification`.
- Grep gate: `gamification_enabled` token absent from `tasks.py` (opt-out never read).

## Decisions Made
- Excluded under-budget from the backfill test's expected-set (it needs a PredictionSnapshot in the run's real-clock-derived period); its award path is pinned deterministically in `test_underbudget.py`.
- Reworded the task docstring to avoid the literal `gamification_enabled` token so the plan's `! grep` opt-out gate passes while still documenting the D-05 intent.

## Deviations from Plan

None - plan executed exactly as written. (The docstring wording adjustment above was to satisfy the plan's own grep gate, not a behavior change.)

## Issues Encountered
None. The compound GREEN verification command initially reported a non-zero exit only because the `! grep` opt-out gate tripped on the docstring's literal token; reworded the docstring and both gates pass cleanly.

## User Setup Required
None - no external service configuration required. The beat runs on the existing `celery` queue the worker already consumes.

## Next Phase Readiness
- Phase 12 (gamification) code is complete: catalog → derive-on-read core → evaluators → API → frontend surfaces → daily reconcile engine.
- This is the FINAL plan of phase 12 and the milestone (all 12 phases). The award engine is wired, idempotent, backfill-safe, and opt-out-independent.

## Self-Check: PASSED

All created files exist on disk and both task commits (`9856c24`, `2a9cda7`) are present in git history.

---
*Phase: 12-gamification*
*Completed: 2026-07-19*
