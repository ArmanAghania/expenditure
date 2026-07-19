---
phase: 12-gamification
plan: 04
subsystem: gamification
tags: [django, badges, awards, predictions, jalali, multi-currency, tdd]

# Dependency graph
requires:
  - phase: 12-01
    provides: badge catalog (BADGES), EarnedBadge model + for_user manager
  - phase: 12-03
    provides: idempotent award() write primitive, compute_streak derive-on-read
  - phase: 11 (predictions)
    provides: rolling_average, _pivot_sum, _jalali_month_start/_shift_jalali_months, PredictionSnapshot
  - phase: goals
    provides: goal_progress aggregator
provides:
  - predictions.services.period_actual — full closed-Jalali-month per-category actual (award input)
  - gamification.services.award_under_budget — tier1/tier2 off locked snapshot + 3-mo average
  - gamification.services.award_goal_milestones — goal_progress >= 100% -> goal_reached
  - gamification.services.award_volume — cumulative txn-count thresholds (50/250/1000)
  - gamification.services.award_feature_adoption — first txn/asset/cheque badges
  - gamification.services.award_on_time — on-time cheque OR paid occurrence
  - gamification.services.award_streak_milestones — streak7/30/100 off max(current, longest)
affects: [12-06 reconcile beat, 12-05 badge API/UI]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Award evaluators COMPUTE eligibility over owned rows and write only through idempotent award() — no re-implemented write, no client input"
    - "Closed-month window [month_start, month_end) via period_actual — partial current-month figure never drives an award (Pitfall 3)"
    - "Money math reused from predictions/goal services (_pivot_sum, rolling_average, goal_progress) — never duplicated"

key-files:
  created:
    - backend/apps/gamification/tests/test_underbudget.py
    - backend/apps/gamification/tests/test_engagement.py
  modified:
    - backend/apps/predictions/services.py
    - backend/apps/gamification/services.py

key-decisions:
  - "period_actual signature is (user, category, period, default_currency) — a closed-window sibling of current_month_actual, reusing _pivot_sum verbatim"
  - "under-budget award period is f'{jalali}:{category_id}' so it is earned once per category per month"
  - "tier2's 3-mo average uses rolling_average anchored at the closed month's start (today=month_start), so its window is the 3 months immediately BEFORE the closed period"
  - "streak milestones compare against max(current, longest) so a crossed-then-paused milestone still persists (D-03)"
  - "no first_goal / feature_export badges — not in the catalog (Open-Q3)"

patterns-established:
  - "Owner-scoping is explicit (.for_user) on every evaluator read — scoping is never automatic in a Celery-run evaluator (T-12-tenant / AUTH-05)"
  - "Multi-currency legs are converted per-leg before comparison; raw per-currency sums are never blended"

requirements-completed: [GAME-02, GAME-03]

# Metrics
duration: ~15min
completed: 2026-07-19
---

# Phase 12 Plan 04: Award Evaluators + Closed-Month period_actual Summary

**Six award evaluators (under-budget tier1/tier2, goal-milestone, volume, feature-adoption, on-time, streak-milestone) plus a closed-Jalali-month `period_actual` helper — every evaluator reuses an existing tested service and writes only through the idempotent `award()`.**

## Performance

- **Duration:** ~15 min
- **Tasks:** 2 (TDD RED -> GREEN)
- **Files modified:** 4 (2 created, 2 modified)

## Accomplishments
- `predictions.services.period_actual(user, category, period, default_currency)`: the full closed Jalali-month per-category expense actual, bounded to `[month_start, month_end)`, reusing `_pivot_sum` for the multi-currency pivot (no re-implemented FX/Jalali math).
- `award_under_budget(user, period)`: per LOCKED `PredictionSnapshot`, tier1 when closed-month actual < predicted, tier2 additionally when actual < the 3-month `rolling_average`; scoped `period=f"{period}:{category_id}"`, idempotent.
- `award_goal_milestones`, `award_volume`, `award_feature_adoption`, `award_on_time`, `award_streak_milestones`: engagement families (D-08), each owner-scoped and idempotent.
- 17 new tests (tiering, closed-month-only guard, multi-currency, owner-isolation, volume boundaries, on-time cheque+occurrence, feature adoption, streak milestone) — all green; full `apps/gamification apps/predictions` suite (40 tests) green with no predictions regression.

## Task Commits

1. **Task 1: RED — under-budget + engagement tests** - `611b259` (test)
2. **Task 2: GREEN — period_actual + six evaluators** - `06946f9` (feat)

## Files Created/Modified
- `backend/apps/gamification/tests/test_underbudget.py` - tier1/tier2, over-budget, closed-month-only, multi-currency, owner-scope
- `backend/apps/gamification/tests/test_engagement.py` - goal_reached, volume boundaries, on-time (cheque+occurrence), feature-adoption, streak-milestone
- `backend/apps/predictions/services.py` - added `period_actual` (closed-month window, reuses `_pivot_sum`)
- `backend/apps/gamification/services.py` - added the six evaluators + `_period_ym` helper

## Decisions Made
- `period_actual` mirrors `current_month_actual` but bounds to the FULL closed month; the partial-month figure must never drive an award (Pitfall 3 / T-12-window).
- tier2's 3-month average anchors `rolling_average` at the closed month's start, so its window is the three months immediately before the closed period.
- Streak milestones compare `max(current, longest)` so a milestone crossed then paused still persists (D-03).

## Deviations from Plan

None - plan executed exactly as written. The plan's sketch of `award_under_budget` computed `month_start`/`avg3` on every snapshot iteration; the implementation hoists `default_currency` and `month_start` out of the loop and computes `avg3` only after tier1 qualifies (a pure micro-optimization, identical behavior).

## Issues Encountered
None.

## Known Stubs
None — every evaluator is wired to real owned data and covered by a green test.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- The six evaluators + `period_actual` are ready for the 12-06 daily reconcile beat to call (under-budget once per just-closed period, engagement families per run).
- `manage.py check` clean; `makemigrations --check` reports no changes (all additions are code-only).

---
*Phase: 12-gamification*
*Completed: 2026-07-19*
