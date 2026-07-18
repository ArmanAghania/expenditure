---
phase: 11-goals-spend-prediction
plan: 07
subsystem: ui
tags: [react, mui, mui-x-charts, i18n, react-query, predictions, forecast, rtl, jalali]

# Dependency graph
requires:
  - phase: 10-net-worth
    provides: "@mui/x-charts v9.10.0 (Trend LineChart) — the reused chart primitive + valueFormatter→formatMoney pattern; NetWorthPage four-state IIFE; useNetWorthQuery throw-on-!ok idiom"
  - phase: 08-assets
    provides: "AssetsPage gain/loss delta-only coloring; decimalMath (absDecimal/isZeroDecimal); StalePriceBadge conventions"
provides:
  - "useSpendForecastQuery hook (GET current-period forecast, money typed string|null, throw-on-!ok)"
  - "SpendForecastPage — read-only /spend-forecast screen with four distinct states"
  - "PredictedVsActualCard — reused @mui/x-charts BarChart (horizontal), delta-only color, neutral value figures, neutral no-prediction row"
  - "predictions i18n namespace (en/fa, ZWNJ preserved)"
affects: [11-08-wiring, spend-prediction-backend, forecast-ui]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Reuse @mui/x-charts BarChart (horizontal band axis, explicit category order) — no second chart lib, no new dependency"
    - "Delta-only coloring: over=error.main '+…over', under=success.main '−…under', parity=neutral text.secondary; value figures neutral text.primary"
    - "Money strings via formatMoney end-to-end; Number() only for bar plot geometry; axis/tooltip numerals via chart valueFormatter→formatMoney"
    - "Test self-seeds an unregistered i18n namespace via addResourceBundle (namespace registration owned by wiring plan 11-08)"

key-files:
  created:
    - frontend/src/lib/api/useSpendForecast.ts
    - frontend/src/features/predictions/SpendForecastPage.tsx
    - frontend/src/features/predictions/PredictedVsActualCard.tsx
    - frontend/src/features/predictions/PredictedVsActualCard.test.tsx
    - frontend/src/features/predictions/SpendForecastPage.test.tsx
    - frontend/src/i18n/locales/en/predictions.json
    - frontend/src/i18n/locales/fa/predictions.json
  modified: []

key-decisions:
  - "Page Display heading uses predictions:nav ('Spend forecast', UI-SPEC §3); card title keeps predictions:heading ('Predicted vs. actual', §3a) — resolves a same-key duplicate-text collision"
  - "Predicted (predicted!=null) rows feed the BarChart bars; predicted==null rows render as neutral no-prediction rows below — never a zero bar (PRED-01)"
  - "Reused features/assets/decimalMath (absDecimal/isZeroDecimal) for the delta sign/zero check instead of re-implementing"

patterns-established:
  - "Delta-only budget coloring for predicted-vs-actual, mirroring the Phase-8 gain/loss discipline"
  - "Horizontal BarChart reuse with explicit category order so RTL mirrors the frame not the data"

requirements-completed: [PRED-01, PRED-02]

# Metrics
duration: ~20min
completed: 2026-07-18
---

# Phase 11 Plan 07: Spend Forecast Frontend Summary

**Read-only /spend-forecast screen — a per-category predicted-vs-actual comparison reusing the Phase-10 @mui/x-charts BarChart (horizontal), with delta-only over/under coloring, neutral value figures, a neutral no-prediction row, and four distinct states; no new dependency.**

## Performance

- **Duration:** ~20 min
- **Completed:** 2026-07-18
- **Tasks:** 3
- **Files modified:** 7 created

## Accomplishments
- `useSpendForecastQuery` hook typed money-as-strings (`string | null`), throw-on-!ok, mirroring `useNetWorthQuery`; an empty array is the no-snapshot empty state.
- `SpendForecastPage` with the house four-state IIFE (loading `CircularProgress` / error `Alert` / empty `Insights` glyph / populated card), a "This month · {{month}}" sub-label rendered in `calendar_pref`, and no CTA (read-only, D-04).
- `PredictedVsActualCard` reuses the installed `@mui/x-charts` `BarChart` (horizontal, explicit category order, predicted=`text.disabled` / actual=`primary.main`, axis+tooltip numerals via `valueFormatter → formatMoney`). The per-category delta is the only colored element; predicted/actual figures stay neutral; a no-prediction category shows a neutral caption row, not a zero bar.
- en/fa `predictions` namespace from the approved Copywriting Contract (ZWNJ preserved in Persian).
- 10 component tests green (delta over/under/parity color, neutral value figures, both empty treatments, fa Persian digits).

## Task Commits

1. **Task 1: useSpendForecast hook + en/fa predictions namespace** — `ee1f0cd` (feat)
2. **Task 2: SpendForecastPage + PredictedVsActualCard (reused BarChart, delta-only color)** — `5808894` (feat)
3. **Task 3: Component tests (delta color, neutral values, empty states)** — `04c5383` (test)

## Files Created/Modified
- `frontend/src/lib/api/useSpendForecast.ts` — `useSpendForecastQuery` + `SpendForecastRow` type (money `string | null`).
- `frontend/src/features/predictions/SpendForecastPage.tsx` — read-only page, four states, period sub-label.
- `frontend/src/features/predictions/PredictedVsActualCard.tsx` — reused BarChart + delta-only coloring + no-prediction rows.
- `frontend/src/features/predictions/PredictedVsActualCard.test.tsx` — delta color / neutral value / no-prediction / fa digits.
- `frontend/src/features/predictions/SpendForecastPage.test.tsx` — loading / error / empty(empty array) / populated.
- `frontend/src/i18n/locales/{en,fa}/predictions.json` — predictions namespace, ZWNJ preserved.

## Decisions Made
- **Page heading key:** `predictions:heading` ("Predicted vs. actual") is the card title per UI-SPEC §3a; the page Display heading per §3 is "Spend forecast", so the page uses `predictions:nav`. This both matches the spec and avoids two identical headings on the populated page.
- **Chart vs list composition:** the BarChart provides the visual bars; a per-category row list beneath carries the neutral predicted/actual figures and the colored delta (the only place color lives), plus the neutral no-prediction rows. This keeps the "value is a fact, delta is the signal" contract literal.
- Reused `features/assets/decimalMath` for `absDecimal`/`isZeroDecimal` rather than re-implementing decimal-string helpers.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Page heading rendered the card title text**
- **Found during:** Task 3 (component tests)
- **Issue:** The page Display heading initially used `predictions:heading` ("Predicted vs. actual"), which is the card title (UI-SPEC §3a). This both contradicted §3 (page heading = "Spend forecast") and produced two identical "Predicted vs. actual" headings on the populated page (a `getByText` multi-match).
- **Fix:** Page Display heading now uses `predictions:nav` ("Spend forecast"); the card retains `predictions:heading` for its title.
- **Files modified:** `frontend/src/features/predictions/SpendForecastPage.tsx`
- **Verification:** `vitest run src/features/predictions` green (10/10); `tsc --noEmit` clean.
- **Committed in:** `04c5383` (Task 3 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Corrects the page heading to the spec's intended string; no scope change.

## Issues Encountered
- Two initial test failures from over-broad text matchers (the heading collision above; a fa `/۵۰/` matcher that also matched the substring of ۱۵۰). Both resolved by tightening the assertions (heading key fix + matching the fa delta label `/بیشتر/` then asserting a Persian digit in its text). Final run: 10/10 green.

## Known Stubs
None. The screen consumes a real query hook. Its live data + navigability depend on sibling plans, not on any in-code placeholder:
- The `/api/predictions/current/` endpoint is delivered by plan **11-05** (predictions backend — app skeleton exists, service/view pending).
- i18n namespace registration, the `/spend-forecast` route, and the AppBar nav item are delivered by plan **11-08** (wiring). Until then the component tests self-seed the `predictions` namespace via `addResourceBundle`.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Frontend forecast surface is complete and fully tested against the documented wire contract `[{ category, category_name, predicted, actual, delta }]`.
- **Blockers for end-to-end use:** plan 11-05 (backend endpoint) and plan 11-08 (i18n registration + route + nav) must land for the screen to be reachable and show live data.
- No new dependency added; `@mui/x-charts` reused verbatim.

---
*Phase: 11-goals-spend-prediction*
*Completed: 2026-07-18*

## Self-Check: PASSED

All 7 created files present; all 4 commits (ee1f0cd, 5808894, 04c5383, d3d57c6) exist. STATE.md and ROADMAP.md were not modified or staged by this plan.
