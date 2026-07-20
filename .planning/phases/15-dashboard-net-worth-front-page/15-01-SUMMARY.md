---
phase: 15-dashboard-net-worth-front-page
plan: 01
subsystem: api
tags: [django, drf, reporting, jalali, decimal, aggregation, owner-scoping, year-wheel]

# Dependency graph
requires:
  - phase: 10-net-worth-reporting
    provides: net_worth() null-degrade idiom + reporting APIView/URL conventions + valuation pivot helpers
  - phase: 11-spend-predictions
    provides: Jalali month helpers (TEHRAN, _jalali_ym, _jalali_month_start, _shift_jalali_months) + income/expense test builders
provides:
  - "GET /api/reporting/year-wheel/ — READ-ONLY income[12]/spend[12] for the current Jalali year"
  - "services.year_wheel(user) + services._month_figure(...) owner-scoped aggregators (no model, no migration)"
  - "YearWheelView (IsAuthenticated) delegating to the service"
  - "test_year_wheel.py — shape/sign/transfer/bucket/null-degrade/isolation/auth coverage"
affects: [dashboard-front-page, useYearWheelQuery, frontend-wiring]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Read-only reporting sibling of net_worth: per-currency Sum → IRR → default_currency pivot, null-degrading (never a false 0)"
    - "12-month Jalali-year loop reusing predictions' TEHRAN/_jalali_* helpers (one code path, never copied)"

key-files:
  created:
    - backend/apps/reporting/tests/test_year_wheel.py
  modified:
    - backend/apps/reporting/services.py
    - backend/apps/reporting/views.py
    - backend/api/urls.py

key-decisions:
  - "Reused predictions' Jalali helpers via import (not a copy) to keep month bucketing on one code path"
  - "Used money_str(pivot_irr_to(total_irr, default_currency, None)) for D-01a null-degrade — deliberately NOT the predictions zero-degrading pivot helper"
  - "Empty-month figure for an IRR user is the string '0' (identity pivot of 0); null only arises when the default-currency pivot rate is missing"

patterns-established:
  - "Owner-scoped-per-leg APIView aggregation: .for_user(user) on every queryset leg (an APIView is not auto-scoped)"
  - "Trailing .order_by('account__currency') after every .values().annotate(Sum) to defeat Meta.ordering GROUP BY leak"

requirements-completed: [UISC-01]

# Metrics
duration: ~18min
completed: 2026-07-20
---

# Phase 15 Plan 01: YearWheel Read-Only Feed Summary

**GET /api/reporting/year-wheel/ returns owner-scoped income[12]/spend[12] for the current Jalali year, per-currency-summed and pivoted to the user's default_currency server-side, null-degrading (never a false 0) when the pivot rate is missing — no model, no migration.**

## Performance

- **Duration:** ~18 min
- **Started:** 2026-07-20 (RED at 163ece5)
- **Completed:** 2026-07-20
- **Tasks:** 2 (TDD RED → GREEN)
- **Files modified:** 4 (1 created, 3 modified)

## Accomplishments
- `year_wheel(user)` + `_month_figure(...)` READ-ONLY aggregators added to `apps/reporting/services.py` as siblings of `net_worth()` — no write path, no schema change.
- `YearWheelView` (IsAuthenticated) + literal route `GET /api/reporting/year-wheel/` registered before `router.urls`.
- `test_year_wheel.py` (7 cases) proves shape, sign (income+/spend magnitude), transfer exclusion, Jalali bucketing, D-01a null-degrade, two-user isolation, and auth.
- Full backend suite green at 623 (616 baseline + 7 new); `makemigrations --check` clean.

## Task Commits

Each task committed atomically (TDD):

1. **Task 1: Author test_year_wheel.py (RED)** — `163ece5` (test)
2. **Task 2: Implement year_wheel + _month_figure + YearWheelView + URL (GREEN)** — `6581b74` (feat)

## Files Created/Modified
- `backend/apps/reporting/tests/test_year_wheel.py` - 7 TDD cases (shape/sign/transfer/bucket/null-degrade/isolation/auth), resolved via `reverse("year-wheel")`.
- `backend/apps/reporting/services.py` - Added `_month_figure` + `year_wheel`; imported the three Jalali helpers from `apps.predictions.services`.
- `backend/apps/reporting/views.py` - Added `YearWheelView` (verbatim NetWorthView shape).
- `backend/api/urls.py` - Imported `YearWheelView`; added the literal path adjacent to the other reporting paths, before `router.urls`.

## Decisions Made
- **Null-degrade over zero-degrade (D-01a):** `_month_figure` returns `money_str(pivot_irr_to(total_irr, default_currency, None))` so a missing default-currency pivot rate becomes JSON `null`. The predictions `_pivot_sum` helper (which returns `Decimal("0")`) is deliberately not used — a grep for `_pivot_sum` in the new service code is 0.
- **Reused, not copied, Jalali helpers:** imported `_jalali_ym`, `_jalali_month_start`, `_shift_jalali_months` (and the module's existing `TEHRAN`) so month bucketing stays on one code path.
- **Empty months for an IRR user are `"0"`, not null:** the identity pivot of a zero total yields `"0"`; `null` is reserved for the genuine missing-pivot-rate case. The tests assert both behaviours explicitly.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Refetch the user after writing UserSettings in the null-degrade test**
- **Found during:** Task 2 (GREEN run of `test_null_degrade`)
- **Issue:** A signal pre-creates a `UserSettings` row with `default_currency="IRR"`; after `update_or_create(... "USD")` the already-cached reverse `alice.settings` relation still read `IRR`, so the view returned `default_currency="IRR"` and the assertion failed.
- **Fix:** Re-read the user via `get_user_model().objects.get(pk=alice.pk)` before `force_authenticate` (mirrors `conftest.multicurrency_user`, which re-reads for the same reason).
- **Files modified:** backend/apps/reporting/tests/test_year_wheel.py
- **Verification:** `test_null_degrade` passes; the populated month is `None` (JSON null), not `"0"`.
- **Committed in:** 6581b74 (Task 2 commit)

**2. [Rule 1 - Bug] Reworded a code comment to satisfy the `_pivot_sum == 0` gate**
- **Found during:** Task 2 (acceptance grep gate)
- **Issue:** The `_month_figure` docstring named `predictions._pivot_sum` as the anti-pattern, tripping the "`_pivot_sum` must appear 0 times" gate.
- **Fix:** Reworded to "the predictions zero-degrading pivot helper" — same warning, no literal token.
- **Files modified:** backend/apps/reporting/services.py
- **Verification:** `grep -c "_pivot_sum" backend/apps/reporting/services.py` == 0.
- **Committed in:** 6581b74 (Task 2 commit)

---

**Total deviations:** 2 auto-fixed (both Rule 1). **Impact on plan:** test-scoped and comment-scoped; no change to the shipped service behaviour or scope.

## Issues Encountered
- None beyond the two auto-fixes above.

## Known Stubs
None — the endpoint is fully wired to live owner-scoped ledger data. The optional `is_stale` flag was intentionally omitted (RESEARCH marks it discretionary; the FE contract lists it optional).

## Threat Flags
None — the only new surface is the planned `GET /api/reporting/year-wheel/` read, covered by the plan's threat register (T-15-01..05): owner-scoped per leg (isolation test), IsAuthenticated (auth test), null-degrading money (null-degrade test), no untrusted params.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- The feed is ready for the front-page wire-up (`useYearWheelQuery` → the shipped `YearWheel` primitive). Money stays `string|null` end-to-end; snake_case wire is consumed as-is (no camelize).
- No model or migration was introduced; the v1.0 Decimal/RTL/Jalali/owner-scoping engine is unchanged.

## Self-Check: PASSED

---
*Phase: 15-dashboard-net-worth-front-page*
*Completed: 2026-07-20*
