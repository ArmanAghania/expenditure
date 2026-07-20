import type { Theme } from "@mui/material/styles";
import { almanacChartSx } from "./inkLine";

// Almanac BarChart treatment (D-02) — the reusable almanac skin for the
// predicted-vs-actual @mui/x-charts BarChart (and any future bar chart). The
// Phase-14 ink-line config is LINE-oriented (its line-series decorator applies a
// stroke + a single gold endpoint mark) and does NOT apply to bars; this is the
// distinct bar treatment the line config cannot provide. Colors bind to almanac
// theme tokens — no raw hex (theme/tokens.ts is the single source).
//
// ── WHAT IS REUSED vs NEW ────────────────────────────────────────────────────
//   • GRID + AXES are reused as-is: almanacBarChartSx spreads almanacChartSx
//     (grid + axis class names are chart-type-agnostic — see inkLine.ts:29-30),
//     so the bar chart gets the leaf hairline grid, minimal leaf axes, and mono
//     tabular-nums tick labels for free. Enable the grid with grid={{ vertical
//     or horizontal: true }} per the chart's layout.
//   • SERIES COLORS are new: almanacBarSeries maps the neutral reference bar
//     (predicted) to text.disabled and the live bar (actual) to the turq data
//     series token — over/under MEANING lives ONLY in the delta text, never in a
//     re-colored (alarm-red) bar.
//   • the ink-line series decorator is NOT reused here (it is a line stroke +
//     endpoint decorator, not a bar treatment).
//
// valueFormatter / the formatMoney (Decimal) numeral path is UNCHANGED — this
// config styles look only, it never re-computes a figure.

// Shared sx for the almanac BarChart — reuses the chart-type-agnostic grid+axis
// treatment from inkLine so the bar chart matches the ink-line charts exactly.
export const almanacBarChartSx = (theme: Theme) => ({
  ...almanacChartSx(theme),
});

// Bar series colors — the neutral reference (predicted) vs the turq data series
// (actual). Bound to theme tokens only; predicted uses the faint tertiary text
// token, actual the semantic spending/secondary-series turq. No raw hex.
export const almanacBarSeries = (theme: Theme) => ({
  predicted: theme.palette.text.disabled, // neutral reference bar (faint)
  actual: theme.palette.turq.main, // live data-series bar (turq)
});
