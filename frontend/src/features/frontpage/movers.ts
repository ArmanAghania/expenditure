// Front-page "movers" selectors (D-04) -- the ONLY client-side money arithmetic
// on the page. Every figure is a signed decimal STRING and every operation goes
// through the promoted BigInt-exact helpers in lib/money/decimalMath; a large
// IRR magnitude must NEVER be coerced with Number()/parseFloat (T-15-08). These
// are pure functions with no I/O, colocated with their tests.

import {
  subtractDecimals,
  percentString,
  absDecimal,
  isZeroDecimal,
} from "../../lib/money/decimalMath";
import type { TrendPoint, NetWorthBreakdownRow } from "../../lib/api/useNetWorth";

// The net-worth period move: last trend point minus first, plus its ratio and
// the direction that carries the semantic (grow/garnet) sign.
export type PeriodDelta = {
  // Signed decimal STRING (last - first). Formatted by formatMoney at render.
  amount: string;
  // A ratio percentage as a PLAIN string (e.g. "12.0") -- NEVER money-formatted.
  percent: string;
  direction: "up" | "down" | "flat";
};

// One current composition contributor (a non-null, non-zero breakdown row).
export type Contributor = { key: string; amount: string };

/**
 * The period net-worth delta from a trend series. Returns `null` when there are
 * fewer than 2 points OR either boundary value is `null` (a missing FX pivot) --
 * the caller then renders a neutral em-dash and the lede omits the delta clause
 * (D-04 / T-15-09). Never fabricates a 0 or a blended figure.
 */
export function periodDelta(points: TrendPoint[]): PeriodDelta | null {
  if (points.length < 2) return null;
  const first = points[0].value;
  const last = points[points.length - 1].value;
  if (first == null || last == null) return null;

  const amount = subtractDecimals(last, first); // BigInt-exact, never Number()
  const direction: PeriodDelta["direction"] = isZeroDecimal(amount)
    ? "flat"
    : amount.startsWith("-")
      ? "down"
      : "up";
  // Magnitude ratio: |delta| / |first| * 100. percentString returns "0" when the
  // base is zero, so a first-point of 0 degrades quietly. The sign is carried by
  // `direction`, not by the percent string.
  const percent = percentString(absDecimal(amount), absDecimal(first));
  return { amount, percent, direction };
}

/**
 * The top `n` (default 3) current composition contributors, sorted by magnitude
 * descending. Skips `null` and exact-zero rows. Magnitude comparison is
 * decimal-exact via `subtractDecimals` on the absolute values -- no `Number()`,
 * so a large-magnitude negative liability outranks a smaller positive asset.
 */
export function selectContributors(
  breakdown: NetWorthBreakdownRow[],
  n = 3,
): Contributor[] {
  return breakdown
    .filter(
      (row): row is Contributor =>
        row.amount != null && !isZeroDecimal(row.amount),
    )
    .sort((a, b) => compareMagnitudeDesc(a.amount, b.amount))
    .slice(0, n)
    .map((row) => ({ key: row.key, amount: row.amount }));
}

// Descending magnitude comparator over two decimal strings, decimal-exact.
// Returns <0 when |a| should sort before |b| (i.e. |a| > |b|).
function compareMagnitudeDesc(a: string, b: string): number {
  const diff = subtractDecimals(absDecimal(a), absDecimal(b)); // |a| - |b|
  if (isZeroDecimal(diff)) return 0;
  return diff.startsWith("-") ? 1 : -1;
}
