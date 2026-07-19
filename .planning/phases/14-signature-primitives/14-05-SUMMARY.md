---
phase: 14-signature-primitives
plan: 05
subsystem: ui
tags: [react, mui-x-charts, charts, theme, design-system, typescript]

# Dependency graph
requires:
  - phase: 13-design-system-foundation
    provides: almanac theme tokens (leaf/gold/turq/text) via createAppTheme
  - phase: 10 (charts)
    provides: "@mui/x-charts@^9.10.0 LineChart/BarChart + valueFormatter data paths"
provides:
  - "almanacChartSx(theme): merge-safe leaf-hairline-grid + faint-minimal-axes sx object"
  - "inkLineSeries(theme): ivory ink stroke + single gold showMark:'end' endpoint"
  - "InkLineChart demo wrapper composing the ink-line config for the /dev/almanac gallery"
affects: [15-dashboard-reskin, networth-trend, predictions-forecast, phase-16-forward-looking]

# Tech tracking
tech-stack:
  added: []  # ZERO new dependency — reuses installed @mui/x-charts@^9.10.0
  patterns:
    - "Reusable, merge-safe x-charts style config (theme -> sx / series shape) that screens spread ALONGSIDE their own selectors"
    - "Gold endpoint via showMark:'end' + mark.fillColor on the EXACT series (not a hand-placed overlay)"

key-files:
  created:
    - frontend/src/components/almanac/charts/inkLine.ts
    - frontend/src/components/almanac/charts/inkLine.test.ts
    - frontend/src/components/almanac/charts/InkLineChart.tsx
    - frontend/src/components/almanac/charts/InkLineChart.test.tsx
  modified: []

key-decisions:
  - "CONFIG-ONLY (D-02): shipped the ink-line treatment as reusable config + demo wrapper; did NOT edit Trend.tsx or PredictedVsActualCard.tsx (they adopt it in Ph15+)"
  - "x-charts class selectors imported from subpaths (@mui/x-charts/ChartsGrid, /ChartsAxis) — both verified to resolve in-container against 9.10.0"
  - "almanacChartSx is a plain object with distinct selector keys so it merges (not clobbers) the existing approx-dash sx + ChartsReferenceLines"

patterns-established:
  - "Pattern 1: merge-safe chart sx config — distinct selector keys compose via shallow spread; header documents the merge contract for Ph15 adoption"
  - "Pattern 2: gold endpoint on the EXACT series only (Pitfall 5) — the newest point, never the approx tail"

requirements-completed: [UICO-03]

# Metrics
duration: ~10min
completed: 2026-07-20
---

# Phase 14 Plan 05: Ink-line Chart Config Summary

**Reusable, merge-safe `@mui/x-charts` ink-line treatment — `almanacChartSx` (leaf hairline grid + faint minimal axes) + `inkLineSeries` (ivory stroke + single gold `showMark:'end'` endpoint) + an `<InkLineChart>` gallery wrapper — shipped config-only per D-02 with zero new dependency.**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-07-20T20:52:00Z
- **Completed:** 2026-07-20T20:56:00Z
- **Tasks:** 2 (both TDD: RED → GREEN)
- **Files created:** 4

## Accomplishments
- `almanacChartSx(theme)` — a plain, merge-safe sx object binding the leaf hairline grid, faint axis spine/ticks, and mono figure-stack tick labels to almanac theme tokens (no raw hex).
- `inkLineSeries(theme)` — an ivory ink stroke (NOT gold) plus the single gold endpoint dot via `showMark:'end'` + `mark.fillColor`/`strokeColor` on the exact series.
- `<InkLineChart>` — a thin LineChart wrapper composing both for the `/dev/almanac` gallery demo, forwarding `data`/`xData`/`valueFormatter` unchanged (money honesty preserved).
- Documented the Ph15 merge contract (spread alongside existing sx; endpoint on the exact series; config-only) in an in-file header comment.

## Task Commits

Each task committed atomically (TDD RED → GREEN):

1. **Task 1 (RED): failing ink-line config test** — `ea76188` (test)
2. **Task 1 (GREEN): almanacChartSx + inkLineSeries** — `36a30e5` (feat)
3. **Task 2 (RED): failing InkLineChart wrapper test** — `ccbac98` (test)
4. **Task 2 (GREEN): InkLineChart demo wrapper (+ test-assumption fix)** — `b1e35df` (feat)

**Plan metadata:** committed separately with this SUMMARY.

## Files Created/Modified
- `frontend/src/components/almanac/charts/inkLine.ts` — `almanacChartSx` + `inkLineSeries` reusable config with merge-contract header
- `frontend/src/components/almanac/charts/inkLine.test.ts` — asserts leaf grid, faint axes, mono labels, ivory stroke (not gold), gold `showMark:'end'` endpoint, and merge-safety
- `frontend/src/components/almanac/charts/InkLineChart.tsx` — thin LineChart wrapper composing the config for the gallery demo
- `frontend/src/components/almanac/charts/InkLineChart.test.tsx` — mounts the wrapper, renders the chart SVG, forwards a valueFormatter

## Decisions Made
- **Import paths:** used the `@mui/x-charts/ChartsGrid` (`chartsGridClasses`) and `@mui/x-charts/ChartsAxis` (`axisClasses`) subpaths — both verified in-container to resolve against 9.10.0 (root re-exports exist as a fallback but were not needed).
- **Merge-safety by construction:** distinct selector keys (`chartsGridClasses.line`, `axisClasses.*`) never collide with a screen's `lineClasses.line[data-series-id="approx"]` key, so a shallow spread composes rather than clobbers — proven by a dedicated test.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Corrected an invalid test assumption on x-charts valueFormatter invocation**
- **Found during:** Task 2 (InkLineChart wrapper)
- **Issue:** The initial RED test asserted the series `valueFormatter` is invoked during the initial render. `@mui/x-charts` invokes the series `valueFormatter` lazily (on tooltip/axis interaction), so it is never called on a bare jsdom mount — a wrong test assumption, not an implementation defect.
- **Fix:** Reworked the test to assert the wrapper accepts and wires the `valueFormatter` prop and renders the chart SVG without error (honest, non-flaky) instead of asserting an invocation jsdom won't trigger.
- **Files modified:** `frontend/src/components/almanac/charts/InkLineChart.test.tsx`
- **Verification:** 3/3 InkLineChart tests green; full suite 9/9 green; `tsc --noEmit` exit 0.
- **Committed in:** `b1e35df` (Task 2 GREEN commit)

---

**Total deviations:** 1 auto-fixed (1 bug — test assumption).
**Impact on plan:** No scope change. Config and wrapper delivered exactly as specified; the fix only corrected a test's expectation of x-charts internals.

## Issues Encountered
None beyond the deviation above.

## Verification Results
- `npm test -- inkLine.test.ts InkLineChart.test.tsx` → **9/9 green**
- `npx tsc --noEmit` → **exit 0**
- D-02 gate: `git diff` on `Trend.tsx` + `PredictedVsActualCard.tsx` → **EMPTY** (neither live chart edited)
- Zero-dependency gate: `git diff` on `package.json` + `package-lock.json` → **no changes**

## Known Stubs
None — this is a config primitive; the `/dev/almanac` gallery demo section for this config is added in plan 14-06 (gallery pass), and live-screen adoption is Phase 15+.

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- The ink-line config is ready for the `/dev/almanac` gallery demo (plan 14-06) and for Phase 15+ live-screen adoption (`Trend.tsx` / `PredictedVsActualCard.tsx`).
- Adopting screens MUST spread `almanacChartSx(theme)` ALONGSIDE their existing selectors (approx-dash sx + `ChartsReferenceLine`s) and place `inkLineSeries` on the EXACT series — the in-file header documents this contract.

## Self-Check: PASSED

- All 4 created files verified present on disk.
- All 4 task commits verified in git history (`ea76188`, `36a30e5`, `ccbac98`, `b1e35df`).

---
*Phase: 14-signature-primitives*
*Completed: 2026-07-20*
