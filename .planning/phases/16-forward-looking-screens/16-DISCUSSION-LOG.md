# Phase 16: Forward-looking screens - Discussion Log

> **Audit trail only.** Not consumed by downstream agents (they read CONTEXT.md).

**Date:** 2026-07-20 · **Phase:** 16-forward-looking-screens
**Areas discussed:** Forecast table, Forecast chart, Count-up, Gold-seal

> The re-skin contract was locked upstream in the APPROVED `16-UI-SPEC.md`. Discussion resolved the 5 Open Questions it flagged for the planner (4 questions; "confirm dropping the BarChart" folded into the chart decision).

## Forecast table (D-01)
| Option | Selected |
|--------|----------|
| Reuse the shipped LedgerTable primitive (predicted/actual/delta + gold total; delta the only colored cell) | ✓ |
| Screen-local bespoke table | |

## Forecast chart (D-02)
| Option | Selected |
|--------|----------|
| Drop the BarChart — table only (the UI-SPEC's recommendation) | |
| **KEEP an almanac-styled BarChart** alongside the table | ✓ |

**Notes:** Deliberate deviation from the UI-SPEC's table-only recommendation. The chart stays a BarChart (ink-line config is line-oriented, N/A) restyled to almanac tokens (`turq`/`gold`/`garnet` series, `leaf` grid, mono tabular labels). Phase 16 therefore does NOT net-remove the `@mui/x-charts` usage. Still zero new dep.

## Count-up (D-03)
| Option | Selected |
|--------|----------|
| Per-screen hero count-up (Goals aggregate + Achievements streak; forecast none) | ✓ |
| No count-up on these screens | |

**Notes:** StatFigure opt-in `countUp`; one hero per screen. Streak count-up animates a plain integer (never `formatMoney`); points stay static.

## Gold-seal (D-04)
| Option | Selected |
|--------|----------|
| Bespoke gold-seal on BadgeCard (gold ring + glyph tint, never a fill) | ✓ |
| Reuse the Stamp primitive (gold variant) | |

**Notes:** Keeps the Stamp primitive's garnet/status identity clean. Gold kept off goal %/streak/points/locked badges.

## Claude's Discretion
- LedgerTable column config; `almanacBarChartSx` reusable-vs-local; the exact Goals aggregate figure; GoalCard progress treatment; gold-seal geometry.

## Deferred
- Dropping the forecast chart (not chosen). Ledger screens → Ph17. Shell/auth → Ph18. New feature/endpoint → out of scope.
