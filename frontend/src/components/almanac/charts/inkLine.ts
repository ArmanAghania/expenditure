import { chartsGridClasses } from "@mui/x-charts/ChartsGrid";
import { axisClasses } from "@mui/x-charts/ChartsAxis";
import type { Theme } from "@mui/material/styles";

// Ink-line chart config (UICO-03) — the reusable almanac "ink-line" treatment for the
// two @mui/x-charts charts (net-worth Trend LineChart + PredictedVsActual BarChart) and
// every future chart: a restrained ivory ink stroke, a leaf hairline grid, faint minimal
// axes, and a SINGLE gold endpoint dot at the latest point. Colors bind to the almanac
// theme tokens — no raw hex (theme/tokens.ts is the single source).
//
// ── MERGE CONTRACT (LOCKED D-02 — read before adopting in Ph15+) ─────────────────────
//   • CONFIG + DEMO ONLY this phase. Do NOT edit features/networth/Trend.tsx or
//     features/predictions/PredictedVsActualCard.tsx here — they adopt this config in
//     Phase 15+. (14-05 git-diff-gates both files empty.)
//   • almanacChartSx is a PLAIN sx object a screen spreads ALONGSIDE its own selectors,
//     e.g. sx={{ ...almanacChartSx(theme),
//                [`& .${lineClasses.line}[data-series-id="approx"]`]: { strokeDasharray } }}
//     It must NOT replace Trend.tsx's approx-dash sx or its y=0 / exact_from
//     ChartsReferenceLines (accuracy-honesty treatment survives). sx merges shallowly per
//     selector key, so distinct keys compose cleanly — keep the screen's own selectors.
//   • The gold endpoint (showMark:'end') goes on the EXACT series only, whose last point
//     is the newest (Pitfall 5). The approx series keeps showMark:false.
//   • valueFormatter / the formatMoney (Decimal) numeral path is UNCHANGED — the config
//     styles look only, never re-computes a figure.
//
// Import paths verified in-container against @mui/x-charts@9.10.0 (chartsGridClasses from
// /ChartsGrid, axisClasses from /ChartsAxis — both also re-exported from the package root).

// Shared sx for BOTH LineChart and BarChart (grid + axis class names are common). Enable
// the grid on the chart with grid={{ horizontal: true }}.
export const almanacChartSx = (theme: Theme) => ({
  // Hairline grid — replaces the heavier default Material grid.
  [`& .${chartsGridClasses.line}`]: {
    stroke: theme.palette.leaf.main,
    strokeWidth: 1,
  },
  // Minimal axes — a thin leaf spine, faint ticks, mono figure-stack tick labels.
  [`& .${axisClasses.line}`]: { stroke: theme.palette.leaf.main },
  [`& .${axisClasses.tick}`]: { stroke: theme.palette.text.disabled },
  [`& .${axisClasses.tickLabel}`]: {
    fontFamily: '"JetBrains Mono","Vazirmatn Variable",monospace',
    fontSize: 12,
    fill: theme.palette.text.secondary,
  },
});

// Line-series decorator — a restrained ivory ink stroke (NOT gold) plus the ONE gold
// endpoint dot. showMark:'end' renders a mark ONLY at the last non-null point of the
// series, so it must sit on the EXACT series (its latest point is the newest — Pitfall 5).
export const inkLineSeries = (theme: Theme) => ({
  color: theme.palette.text.primary, // ivory ink stroke — gold is the endpoint only
  showMark: "end" as const,
  mark: {
    shape: "circle" as const,
    fillColor: theme.palette.gold.main,
    strokeColor: theme.palette.gold.main,
  },
});
