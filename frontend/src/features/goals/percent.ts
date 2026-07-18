// Geometry-only percentage parse (NOT money). The raw progress percentage is a
// bounded ratio used solely to drive the LinearProgress bar WIDTH and the >=100%
// "Reached" check -- the sanctioned "chart geometry may Number() for plotting"
// allowance (11-RESEARCH / Trend.tsx). MONEY figures NEVER pass through here; they
// render via formatMoney as strings end-to-end. Isolating the coercion in this
// helper keeps GoalCard.tsx free of any Number()/parseFloat in its display pipeline.
export function rawPercent(progressPct: string | null | undefined): number {
  if (progressPct == null || progressPct === "") return 0;
  const n = Number(progressPct);
  return Number.isFinite(n) ? n : 0;
}
