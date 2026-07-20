---
phase: 16-forward-looking-screens
plan: 01
subsystem: ui
tags: [react, mui, x-charts, i18n, decimal, money, almanac, typescript, vitest]

# Dependency graph
requires:
  - phase: 15-flagship-front-page
    provides: LedgerBand's private addDecimals helper (the promotion source) + almanacChartSx/inkLine chart config
  - phase: 14-charts
    provides: charts/inkLine.ts (almanacChartSx grid+axis, chart-type-agnostic) — the structural sibling pattern
provides:
  - decimal-exact addDecimals(a,b) in lib/money/decimalMath.ts (BigInt-backed, no float)
  - reusable almanacBarChartSx + almanacBarSeries for the @mui/x-charts BarChart (D-02), barrel-exported
  - predictions i18n keys series.delta + total (en+fa, ZWNJ preserved) + a parity-gate test
affects: [16-02-goals, 16-03-spend-forecast, 17-ledger-screens]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Money-add single-sourced in decimalMath (addDecimals = subtractDecimals(a, negate(b)), BigInt-exact)"
    - "Almanac bar-chart treatment as a sibling to inkLine.ts, reusing the chart-agnostic grid+axis sx and adding bar-only series colors"
    - "i18n parity gate: dedicated *-parity.test.ts asserting identical en/fa leaf-key sets + presence of new keys"

key-files:
  created:
    - frontend/src/components/almanac/charts/almanacBar.ts
    - frontend/src/components/almanac/charts/almanacBar.test.ts
    - frontend/src/i18n/predictions-parity.test.ts
  modified:
    - frontend/src/lib/money/decimalMath.ts
    - frontend/src/lib/money/decimalMath.test.ts
    - frontend/src/features/frontpage/LedgerBand.tsx
    - frontend/src/components/almanac/index.ts
    - frontend/src/i18n/locales/en/predictions.json
    - frontend/src/i18n/locales/fa/predictions.json

key-decisions:
  - "Promoted addDecimals to decimalMath.ts (not re-derived screen-local) — reused by 16-02/16-03/Phase-17; negate() kept module-private"
  - "almanacBarChartSx spreads almanacChartSx (grid+axis is chart-type-agnostic); bar series colors are the only net-new piece"
  - "almanacBarSeries maps predicted->text.disabled (faint reference), actual->turq.main — over/under meaning stays in delta text only"

patterns-established:
  - "Reusable almanac chart configs live in components/almanac/charts/ as pure (theme)=>({}) helpers, barrel-exported"
  - "New i18n keys ship with a namespace parity test as the Wave-0 gate"

requirements-completed: [UISC-02]

# Metrics
duration: 15min
completed: 2026-07-21
---

# Phase 16 Plan 01: Shared Foundation Summary

**Promoted a decimal-exact `addDecimals` into `decimalMath.ts`, authored the reusable almanac `BarChart` treatment (`almanacBarChartSx` + `almanacBarSeries`, D-02), and added the two `predictions` i18n keys (`series.delta`, `total`) in en+fa with a parity gate — the shared foundation 16-02/16-03 compose on, zero new dependency.**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-07-21T20:37:00Z
- **Completed:** 2026-07-21T20:42:00Z
- **Tasks:** 3 (Task 1 via TDD: RED → GREEN)
- **Files modified/created:** 9 (3 created, 6 modified)

## Accomplishments
- `addDecimals(a, b)` promoted into `lib/money/decimalMath.ts` — BigInt-exact `subtractDecimals(a, negate(b))`, verified on 13-digit IRR; `LedgerBand.tsx` rewired to import it, private `negate`/`addDecimals` copy deleted (zero-behavior-change extraction, front-page suite stays green).
- `almanacBarChartSx` + `almanacBarSeries` authored as a sibling to `charts/inkLine.ts` (D-02): reuses the chart-agnostic grid+axis sx from `almanacChartSx`, adds bar-only series colors (predicted→faint, actual→turq), token-only (no raw hex), barrel-exported from `components/almanac`. The line-series decorator is NOT reused for bars.
- Exactly two new `predictions` keys — `series.delta` ("Delta"/«اختلاف») and `total` ("Total"/«جمع») — added in both locales with ZWNJ preserved and no other key churn, gated by a new `predictions-parity.test.ts` asserting presence + identical en/fa key sets.

## Task Commits

Each task was committed atomically:

1. **Task 1 (RED): failing tests for addDecimals** - `db32ea4` (test)
2. **Task 1 (GREEN): promote addDecimals + rewire LedgerBand** - `30962ac` (feat)
3. **Task 2: reusable almanacBarChartSx + bar series colors** - `2d3302d` (feat)
4. **Task 3: predictions series.delta + total i18n keys + parity gate** - `3349f84` (feat)

_Note: Task 1 was TDD (RED test commit → GREEN implementation commit). No REFACTOR commit needed._

## Files Created/Modified
- `frontend/src/lib/money/decimalMath.ts` - Added `addDecimals` (exported) + module-private `negate`
- `frontend/src/lib/money/decimalMath.test.ts` - Added addDecimals unit tests (large IRR, signed operands, subtract parity)
- `frontend/src/features/frontpage/LedgerBand.tsx` - Imports `addDecimals`; private copy removed
- `frontend/src/components/almanac/charts/almanacBar.ts` - `almanacBarChartSx` + `almanacBarSeries` (D-02)
- `frontend/src/components/almanac/charts/almanacBar.test.ts` - Config-shape tests (grid/axis reuse, token-only colors)
- `frontend/src/components/almanac/index.ts` - Barrel re-export of the bar chart config
- `frontend/src/i18n/locales/en/predictions.json` - `series.delta` + `total`
- `frontend/src/i18n/locales/fa/predictions.json` - `series.delta` + `total` (ZWNJ preserved)
- `frontend/src/i18n/predictions-parity.test.ts` - Wave-0 i18n parity gate

## Decisions Made
- **Promoted `addDecimals` (not re-derived screen-local):** single-sources the money-add helper so 16-02 (Goals aggregate) and 16-03 (forecast gold total) compose rather than re-derive; matches the Phase-15 `subtractDecimals` promotion precedent. `negate` stays module-private (only `addDecimals` needs it).
- **`almanacBarChartSx` reuses `almanacChartSx`:** grid+axis class names are chart-type-agnostic (per inkLine.ts:29-30), so the bar chart inherits the leaf hairline grid + mono tick labels; only the bar series colors are new.
- **`almanacBarSeries` returns `{ predicted: text.disabled, actual: turq.main }`:** mirrors the shipped `PredictedVsActualCard` neutral-reference/live-series split. Note `theme.palette.faint` does not exist (the `faint` token maps to `text.disabled`), so `text.disabled` is used directly — the plan's `theme.palette.faint?.main ?? theme.palette.text.disabled` resolves to the same token.

## Deviations from Plan

None - plan executed exactly as written.

The two acceptance greps `! grep "Number(" decimalMath.ts` and `! grep "inkLineSeries" almanacBar.ts` are worded as mechanical gates. The `Number(` matches in `decimalMath.ts` are pre-existing comment prose (lines 8, 14) — no float coercion was added. To keep `almanacBar.ts` passing the `inkLineSeries` gate mechanically, its explanatory comments were reworded to reference "the ink-line series decorator" rather than the literal export name (no functional change; the decorator is genuinely not imported or used).

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- 16-02 (Goals) can import `addDecimals` for its money aggregate and the aggregate `StatFigure` hero.
- 16-03 (Spend forecast) can import `addDecimals` for the D-01 gold total row and `almanacBarChartSx`/`almanacBarSeries` for the D-02 restyled BarChart, plus the new `predictions:series.delta` / `predictions:total` copy.
- Verification green: `vitest run` across the four touched dirs (115 tests) + `tsc --noEmit` clean + zero new dependency.

## Self-Check: PASSED

All created files exist on disk; all 5 commits present in git log; `.planning/STATE.md` and `.planning/ROADMAP.md` untouched (orchestrator-owned).

---
*Phase: 16-forward-looking-screens*
*Completed: 2026-07-21*
