// Front-page monthly-insight selector (D-03) -- derives ONE genuine editorial
// insight from real reads, or returns `null` so the pull-quote is omitted
// entirely (never decoration). Pure function; decimal-exact comparison of spend
// magnitudes via the promoted BigInt helpers (no Number()/parseFloat).

import { subtractDecimals, absDecimal, isZeroDecimal } from "../../lib/money/decimalMath";
import type { YearWheelData } from "../../lib/api/useYearWheel";
import type { PeriodDelta } from "./movers";

// An i18n key + its interpolation values, or `null` (→ pull-quote omitted).
// `month` is the 0-based Jalali month index; the composition layer maps it to a
// localized month name before rendering. `amount` is a signed decimal STRING.
export type Insight = {
  key: string;
  values: Record<string, string | number>;
} | null;

/**
 * Choose the single honest front-page insight:
 *   1. the heaviest-spend month from the year-wheel (skipping null/zero), else
 *   2. the period-move framing when the delta is a genuine (non-flat) move, else
 *   3. `null` -- no fabricated insight (D-03).
 */
export function selectInsight(input: {
  yearWheel?: YearWheelData;
  periodDelta?: PeriodDelta | null;
}): Insight {
  const month = heaviestSpendMonth(input.yearWheel);
  if (month != null) {
    return { key: "pullQuote.heaviestSpend", values: { month } };
  }

  const delta = input.periodDelta;
  if (delta && delta.direction !== "flat") {
    return { key: "pullQuote.periodMove", values: { amount: delta.amount } };
  }

  return null;
}

// The 0-based index of the month with the largest spend magnitude, or `null`
// when every month is missing (null) or exactly zero. Magnitude comparison is
// decimal-exact -- `subtractDecimals` on the absolute values, never Number().
function heaviestSpendMonth(yearWheel?: YearWheelData): number | null {
  if (!yearWheel) return null;

  let bestIndex: number | null = null;
  let bestMagnitude: string | null = null;

  yearWheel.spend.forEach((value, index) => {
    if (value == null || isZeroDecimal(value)) return;
    const magnitude = absDecimal(value);
    if (bestMagnitude == null) {
      bestIndex = index;
      bestMagnitude = magnitude;
      return;
    }
    const diff = subtractDecimals(magnitude, bestMagnitude); // current - best
    if (!isZeroDecimal(diff) && !diff.startsWith("-")) {
      bestIndex = index;
      bestMagnitude = magnitude;
    }
  });

  return bestIndex;
}
