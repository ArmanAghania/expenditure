---
phase: 16-forward-looking-screens
plan: 03
subsystem: ui
tags: [react, mui-x-charts, i18n, decimal-money, almanac, rtl, forecast]

# Dependency graph
requires:
  - phase: 16-forward-looking-screens (16-01)
    provides: "almanacBarChartSx + almanacBarSeries bar-chart skin, addDecimals decimal-exact sum, predictions:series.delta + predictions:total i18n keys"
  - phase: 14-15 (almanac primitives)
    provides: "Masthead primitive, LedgerBand/LedgerRow visual grammar, motion stagger, leaf/gold/turq theme tokens"
provides:
  - "Spend forecast re-skinned onto the almanac surface: Masthead shell + 3-figure predicted/actual/delta ledger table (D-01) + kept almanac-restyled BarChart (D-02)"
  - "Delta-only color model preserved (garnet over / grow under / muted on-track); predicted + actual neutral ivory"
  - "Gold border-top total row summed decimal-exact via addDecimals (null contribution -> em-dash)"
  - "predictions:series.category header key (en + fa)"
affects: [phase-17, phase-18, forecast, predictions, almanac-reskin]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Screen-local 3-figure ledger table reusing LedgerBand grammar without forcing 3 figures through the single-figure LedgerTable primitive"
    - "Whole-file grep acceptance gates: avoid forbidden tokens (primary.main, parseFloat) even inside comments"
    - "Locale-dependent RTL tests force i18n.changeLanguage explicitly instead of relying on afterEach reset"

key-files:
  created: []
  modified:
    - frontend/src/features/predictions/SpendForecastPage.tsx
    - frontend/src/features/predictions/PredictedVsActualCard.tsx
    - frontend/src/features/predictions/PredictedVsActualCard.test.tsx
    - frontend/src/i18n/locales/en/predictions.json
    - frontend/src/i18n/locales/fa/predictions.json

key-decisions:
  - "Total row sums ALL rows (including no-prediction categories); any null contribution degrades the total to the em-dash — honest 'never a false 0' per the LedgerBand precedent and threat T-16-09"
  - "Added a predictions:series.category header key (no suitable existing key) rather than an empty/borrowed cross-namespace label"
  - "Card owns its own .ledger-row stagger scope (mirrors LedgerTable) rather than delegating to the page"

patterns-established:
  - "Delta-only color: renderDelta reused verbatim as the single colored cell; figure cells are neutral ivory .figure mono tabular-nums"
  - "D-02 chart kept + restyled via almanacBarSeries tokens (predicted=faint, actual=turq); over/under meaning never enters the bars"

requirements-completed: [UISC-02]

# Metrics
duration: ~40min
completed: 2026-07-21
---

# Phase 16 Plan 03: Spend forecast re-skin Summary

**Spend forecast re-skinned into the almanac predicted/actual/delta ledger table (delta-only color, gold decimal-exact total row) shown alongside a kept, almanac-restyled @mui/x-charts BarChart (turq/faint series), on the Masthead shell.**

## Performance

- **Duration:** ~40 min
- **Completed:** 2026-07-21
- **Tasks:** 3
- **Files modified:** 5

## Accomplishments
- SpendForecastPage shell re-skinned: `h4` heading + `body2` period line replaced with the almanac `<Masthead>` (Jalali period as the microLabel eyebrow, self-drawing gold rule); the four states (loading/error/empty/populated) preserved verbatim; no CTA (read-only).
- PredictedVsActualCard rebuilt as a screen-local 3-figure ledger table (Category · Predicted · Actual · Delta) on the almanac surface (`background.paper` + `leaf` border). Delta is the only colored cell (garnet/grow/muted via the preserved `renderDelta`); predicted + actual stay neutral ivory `.figure` mono cells.
- Gold `border-top` total row: predicted vs actual summed decimal-exact via `addDecimals` (BigInt); a single null contribution degrades the total to the em-dash, never a false 0. No-prediction rows render a neutral caption, never a zero figure.
- D-02 honored: the `@mui/x-charts` BarChart is KEPT alongside the table and almanac-restyled — `almanacBarChartSx` (leaf grid, minimal leaf axes, mono ticks) + `almanacBarSeries` tokens (predicted → faint `text.disabled`, actual → `turq`, off `primary.main`); `inkLineSeries` not applied; bars never re-colored alarm-red.
- Card test hardened: BarChart-kept + table coexistence, decimal-exact total for very large IRR (beyond `Number.MAX_SAFE_INTEGER`), null → em-dash, and fa figures wrapped in `<bdi>` with Persian numerals.

## Task Commits

Each task was committed atomically:

1. **Task 1: Re-skin SpendForecastPage shell (Masthead + period eyebrow)** - `a72beed` (feat)
2. **Task 2: PredictedVsActualCard — D-01 3-figure ledger table + gold total row** - `fb41bff` (feat, TDD RED+GREEN squashed into one commit)
3. **Task 3: PredictedVsActualCard — D-02 BarChart restyle + card test** - `1398868` (feat)

_Note: Tasks 2 and 3 are TDD; the failing test and its implementation were verified RED→GREEN in-flight and committed together per task._

## Files Created/Modified
- `frontend/src/features/predictions/SpendForecastPage.tsx` - Masthead shell + Jalali period eyebrow; four states preserved; no CTA
- `frontend/src/features/predictions/PredictedVsActualCard.tsx` - 3-figure ledger table (D-01) + kept almanac-restyled BarChart (D-02) on the almanac surface; gold decimal-exact total row
- `frontend/src/features/predictions/PredictedVsActualCard.test.tsx` - Extended: chart-kept, decimal-exact total, null→em-dash, fa `<bdi>` Persian; existing delta-color/no-prediction/fa tests retained
- `frontend/src/i18n/locales/en/predictions.json` - Added `series.category` ("Category")
- `frontend/src/i18n/locales/fa/predictions.json` - Added `series.category` («دسته»)

## Decisions Made
- **Total sums all rows, null → em-dash:** matched the LedgerBand/T-16-09 precedent so a no-prediction (or not-yet-spent) contribution degrades the total honestly rather than showing a false 0.
- **Added `series.category` i18n key:** no existing singular "Category" key in the predictions/common namespaces; added rather than borrow cross-namespace or leave the column head blank.
- **Card owns its stagger scope:** mirrors the frozen LedgerTable pattern; reduced-motion snaps rows to their final state.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added `predictions:series.category` header key**
- **Found during:** Task 2 (3-figure table)
- **Issue:** The plan specifies a "Category" column header, but no such i18n key existed in the predictions (or a reusable common) namespace — the column would otherwise render a raw key or blank.
- **Fix:** Added `series.category` to both `en` and `fa` predictions bundles ("Category" / «دسته»).
- **Files modified:** frontend/src/i18n/locales/en/predictions.json, frontend/src/i18n/locales/fa/predictions.json
- **Verification:** Card renders the localized header; full predictions suite green.
- **Committed in:** `fb41bff` (Task 2 commit)

**2. [Rule 3 - Blocking] Reworded a code comment to satisfy the whole-file grep gate**
- **Found during:** Task 2
- **Issue:** The acceptance gate greps the ENTIRE file (comments included) for `parseFloat`; a doc comment reading "never Number()/parseFloat on money" tripped it.
- **Fix:** Reworded to "never a float coercion on money" — no behavior change.
- **Files modified:** frontend/src/features/predictions/PredictedVsActualCard.tsx
- **Verification:** `grep -cE "parseFloat|Number\(.*(predicted|actual|delta)"` → 0.
- **Committed in:** `fb41bff` (Task 2 commit)

---

**Total deviations:** 2 auto-fixed (1 missing-critical i18n key, 1 blocking grep-gate wording)
**Impact on plan:** Both necessary for correctness and to pass the acceptance gates. No scope creep — no new dependency, no data/behavior change.

## Issues Encountered
- **Test locale leak:** the two new en-dependent total-row tests failed in the full-suite run because a prior `fa` test's `i18n.changeLanguage` had not reliably reverted to `en` via `afterEach` before they rendered (the card then rendered «جمع»/Persian numerals). Resolved by forcing `await i18n.changeLanguage("en")` at the start of the decimal-exact and em-dash tests, making them order-independent. All 11 card tests (15 in the predictions suite) green.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Plan 16-03 is the final plan of Phase 16 (forward-looking screens). Both Wave-2 forecast surfaces are now on the almanac skin, consuming the 16-01 foundation (`almanacBarChartSx`/`almanacBarSeries`, `addDecimals`, the new i18n keys).
- Verification gates all pass: predictions suite green, `tsc --noEmit` clean, zero new dependency (`git diff --exit-code frontend/package.json frontend/package-lock.json`).
- No blockers. STATE.md / ROADMAP.md intentionally NOT modified (orchestrator-owned).

## Self-Check: PASSED

- All modified/created files present on disk.
- All four commits present in git log (`a72beed`, `fb41bff`, `1398868`, `163635a`).
- `.planning/STATE.md` and `.planning/ROADMAP.md` unchanged (0 lines diffed across this plan's commits — orchestrator-owned).
- Working tree clean.

---
*Phase: 16-forward-looking-screens*
*Completed: 2026-07-21*
