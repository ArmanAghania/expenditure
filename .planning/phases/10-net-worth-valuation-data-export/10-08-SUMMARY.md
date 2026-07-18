---
phase: 10-net-worth-valuation-data-export
plan: 08
subsystem: ui
tags: [react, mui-x-charts, linechart, i18n, rtl, jalali, decimal-strings, typescript]

# Dependency graph
requires:
  - phase: 10-net-worth-valuation-data-export
    plan: 06
    provides: "useNetWorthTrendQuery(range) -> {default_currency, exact_from, points:{date,value,approximate}[]} + @mui/x-charts@^9.10.0 + networth i18n namespace"
provides:
  - "Trend.tsx — the NETW-02 reconstructed net-worth LineChart (dashed approximate-region split at exact_from + y=0 reference line + Jalali/Persian-digit axes + primary.main stroke), composable by 10-07 without a scavenger hunt"
  - "ResizeObserver jsdom stub in test/setup.ts so any @mui/x-charts chart renders its drawing area under Vitest"
affects: [10-07]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "@mui/x-charts LineChart two-series split (approx/exact) via null-gapped data arrays + per-series data-series-id sx targeting for the dashed reduced-opacity segment"
    - "Chart numeral discipline: axis/tooltip route through valueFormatter -> formatMoney (original decimal string for displayed figures; Number() only for plot geometry)"

key-files:
  created:
    - frontend/src/features/networth/Trend.tsx
    - frontend/src/features/networth/Trend.test.tsx
  modified:
    - frontend/src/test/setup.ts

key-decisions:
  - "Split the line into TWO series (id=exact / id=approx) sharing the same x-axis, each with null gaps, rather than one series — lets the approximate segment be dashed + 0.5-opacity via a `.MuiLineChart-line[data-series-id=approx]` sx selector while both keep the primary.main stroke; the approx series includes the boundary point so the dashed line visually connects to the solid"
  - "x-axis is a point-scale of pre-formatted calendar_pref date-label strings in explicit chronological order (oldest->newest) so RTL mirrors the frame, not time; the vertical boundary ChartsReferenceLine targets the formatted exact_from label"
  - "Added a ResizeObserver stub to test/setup.ts (jsdom has none) reporting a fixed 600x300 box on observe() so x-charts sizes a real drawing area and the series/axis/reference-line SVG actually renders under test"

patterns-established:
  - "First chart in the codebase: money stays a decimal STRING for every displayed figure (tooltip via formatMoney(p.value); axis ticks localize via formatMoney(String(tick))); Number() touches values ONLY for plotting geometry"

requirements-completed: []

# Metrics
duration: ~35min
completed: 2026-07-18
---

# Phase 10 Plan 08: Net-Worth Trend Chart Summary

**The NETW-02 reconstructed net-worth `@mui/x-charts` LineChart — a y=0 reference line so negatives dip below it (never clamped), the honest D-05 accuracy boundary (a dashed + 0.5-opacity approximate segment split at exact_from + a vertical boundary line + captions), and Persian-digit/Jalali axes via `valueFormatter`, all on a `theme.palette.primary.main` stroke with zero new hex.**

## Performance

- **Duration:** ~35 min
- **Tasks:** 1
- **Files modified:** 3 (2 created, 1 modified)

## Accomplishments
- Created `Trend.tsx`: an `@mui/x-charts` `LineChart` in a fixed-height (300px) `Box` inside a secondary-surface `Card` with the `trend.heading` title + a wrapping range `ToggleButtonGroup` (1M/3M/6M/1Y/All, default **All**) driving `useNetWorthTrendQuery(range)`.
- **Accuracy boundary (D-05 / T-10-approxauth) rendered honestly:** the line is split at `exact_from` into an **approximate** pre-boundary series (dashed `strokeDasharray` + `opacity 0.5` via a `.MuiLineChart-line[data-series-id="approx"]` sx selector) and a **solid exact** series; a **vertical `ChartsReferenceLine`** sits at the boundary date and a two-line caption (`trend.boundary` + `trend.approxCaption`) shows the calendar_pref-formatted `exact_from` below the chart. Pre-boundary points are never authoritative.
- **Negative-capable (D-01 / T-10-clampneg):** a `ChartsReferenceLine y={0}` (neutral `theme.palette.divider`) so a negative net worth dips below it — never clamped. The y-axis `valueFormatter` routes ticks through `formatMoney` so a negative tick renders signed.
- **Numeral discipline (T-10-precision-fe):** every displayed figure is a decimal STRING through the house utils — tooltip via `formatMoney(p.value, currency, locale)` (+ `trend.tooltipApprox` tag on approximate points), axis ticks via `formatMoney(String(tick), …)`, and x-axis/caption dates via `apiToDateObject(iso, calendar, locale).format(...)`. `Number()` touches values ONLY for plot geometry. No `toLocaleString`.
- **Theme-colored (T-10-newhex):** the series stroke binds to `theme.palette.primary.main`; the reference lines use `theme.palette.divider` / `theme.palette.text.disabled` — **no new hex** (`#RRGGBB` grep == 0).
- Four states handled: loading (`CircularProgress`), error (`Alert` + `common:genericError`), empty (`trend.empty` when `points.length < 2`), and populated (the chart).
- Verified `@mui/x-charts` export names (`LineChart`, `ChartsReferenceLine`, `lineClasses`) against the installed package in-container before importing (UI-SPEC Note #8 discipline).
- Added a `ResizeObserver` stub to `test/setup.ts` so the chart renders a real drawing area under jsdom.

## Task Commits

Each task was committed atomically:

1. **Task 1: Trend LineChart + y=0 ref line + approximate-region split + Jalali/Persian axes** — `3e986a5` (feat)

**Plan metadata:** _this docs commit_

## Files Created/Modified
- `frontend/src/features/networth/Trend.tsx` — the NETW-02 trend LineChart (approximate/exact split, y=0 + boundary reference lines, formatMoney/apiToDateObject axes, primary.main stroke, four states + range toggle)
- `frontend/src/features/networth/Trend.test.tsx` — 3 Vitest/RTL tests (dashed-approx split + vertical boundary line + boundary captions; y=0 horizontal reference line + signed-negative tick not clamped; <2-point empty state)
- `frontend/src/test/setup.ts` — ResizeObserver jsdom stub (fixed 600x300 box) so @mui/x-charts sizes its drawing area under test

## Decisions Made
- **Two-series split over one series.** A single line series can't carry two visual treatments; splitting into `exact`/`approx` series (same x-axis, null-gapped data) lets the pre-boundary segment be dashed + reduced-opacity while both keep the `primary.main` stroke. The approx series includes the boundary point so the dashed run connects to the solid run at `exact_from`.
- **Point-scale string-label x-axis in explicit chronological order.** Labels are pre-formatted calendar_pref date strings (Persian digits in Jalali); explicit oldest→newest order means the RTL container mirrors the frame, not time (UI-SPEC RTL table). The vertical boundary `ChartsReferenceLine` targets the formatted `exact_from` label (guarded by `labels.includes(...)`).
- **Money stays a string for display; Number only for geometry.** Tooltip figures use the original `p.value` string; only the plotted `data` arrays and axis-tick input are coerced to Number — the sanctioned "parse for plotting geometry only" allowance.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added a ResizeObserver jsdom stub so the chart is testable**
- **Found during:** Task 1 (writing Trend.test.tsx)
- **Issue:** `@mui/x-charts` sizes its drawing area from a `ResizeObserver`, which jsdom does not implement — the chart would render at 0×0, so no series/axis/reference-line SVG elements mount and the component test couldn't assert on the split or the reference lines.
- **Fix:** Added a minimal `ResizeObserver` stub to `src/test/setup.ts` that reports a fixed 600×300 content box on `observe()`. Shared setup — benefits every future chart. No product-code impact.
- **Files modified:** frontend/src/test/setup.ts
- **Verification:** Trend.test.tsx renders the SVG (approx/exact series + both reference lines assert non-null); full suite green.
- **Committed in:** `3e986a5` (Task 1 commit)

**2. [Rule 1 - Grep hygiene] Reworded two comments so the numeral-gate counts only real code**
- **Found during:** Task 1 (acceptance grep `toLocaleString` == 0)
- **Issue:** Two `Trend.tsx` comments literally contained "toLocaleString", tripping the numeral-localization gate (grep returned 1).
- **Fix:** Reworded to "a raw locale-numeral formatter" — no functional change; the component does zero `toLocaleString`.
- **Files modified:** frontend/src/features/networth/Trend.tsx
- **Verification:** `grep -Ec 'toLocaleString' == 0`.
- **Committed in:** `3e986a5` (Task 1 commit)

---

**Total deviations:** 2 auto-fixed (1 test-harness enabler, 1 grep hygiene). No product-behavior change beyond the intended component; no scope creep.

## Verification
- `docker compose exec -T frontend npx vitest run src/features/networth/Trend.test.tsx` — 3/3 passed.
- `docker compose exec -T frontend npx tsc --noEmit` — clean.
- Full frontend suite: **61 files / 480 tests passed** (was 60/477 at 10-06; +1 file, +3 tests).
- Acceptance greps (Trend.tsx): `LineChart`=5, `ChartsReferenceLine`=4, `strokeDasharray`=3, `primary.main`=3, `#RRGGBB`=0, `toLocaleString`=0.

## Threat Surface
No new surface beyond the plan's `<threat_model>`. All four mitigations landed in-component: T-10-approxauth (dashed+opacity split at `exact_from` + vertical boundary line + captions + tooltip tag; test asserts the `data-series-id="approx"` segment + the vertical reference line), T-10-precision-fe (all numerals via `valueFormatter`→`formatMoney`; `toLocaleString`==0), T-10-clampneg (`y=0` `ChartsReferenceLine`; test asserts a signed-negative tick renders), T-10-newhex (stroke = `theme.palette.primary.main`; `#RRGGBB`==0).

## Requirements
NETW-02 stays **Pending** at the phase level per project precedent — the requirement flips Complete only after the trend endpoint (10-04) + the NetWorthPage compose the chart (10-07). This plan ships the chart component in isolation against the mockable 10-06 hook.

## Next Phase Readiness
- 10-07 (NetWorthPage) imports `<Trend />` directly — a self-contained card with its own range toggle; no props required.
- The trend endpoint `/api/reporting/net-worth/trend/` (10-04) is the live data source the mocked hook stands in for; the chart is backend-independent and renders as soon as the endpoint returns the `{exact_from, points}` shape.

## User Setup Required
None.

## Self-Check: PASSED

All created files exist on disk (Trend.tsx, Trend.test.tsx, test/setup.ts, 10-08-SUMMARY.md) and the Task 1 commit (3e986a5) is present in git history.
