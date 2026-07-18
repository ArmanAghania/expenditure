import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

// The spend-forecast wire contract (11-05 backend, SpendForecastView). Every money
// field is a Decimal serialized as a STRING (D-13) -- never coerced to a JS numeric
// type, since a large IRR figure would lose precision through float parsing
// (T-10-precision-fe). The server derives the current Jalali period server-side,
// reads the LOCKED PredictionSnapshot per category + the live current-month actual,
// pre-signs the delta (actual - locked predicted; over-budget POSITIVE) and
// pre-converts every figure to default_currency -- the client only formats the
// strings. `predicted` (and therefore `delta`) is null for a category with too little
// history to forecast (PRED-01): that renders a neutral empty row, NEVER a zero bar.

// One per-category comparison row for the current month.
export type SpendForecastRow = {
  // The expense category id (the stable React key + explicit chart order source).
  category: number;
  // The category's display name in the user's locale (may be Latin/mixed -> <bdi>).
  category_name: string;
  // Decimal as a STRING -- never parse to Number in the display pipeline. NULL when
  // the category has no PredictionSnapshot for this period (insufficient history,
  // PRED-01) -> the neutral "not enough history" row, not a misleading zero bar.
  predicted: string | null;
  // Actual-so-far this month as a STRING (magnitude, pre-converted). NULL only when
  // there is no comparison to make (no prediction).
  actual: string | null;
  // Signed delta = actual - locked predicted (over-budget POSITIVE), as a STRING.
  // NULL when predicted is absent (nothing to compare against).
  delta: string | null;
};

// GET the current-period forecast endpoint -- the per-category predicted-vs-actual
// for the current Jalali month. Keyed ["spend-forecast"]. Mirrors useNetWorthQuery's
// throw-on-!ok idiom; money stays a string end-to-end. An EMPTY array means no
// snapshot exists for this period yet (the monthly beat hasn't run, or no history):
// the page shows its explicit empty state, never a 500 (Pitfall 6).
export function useSpendForecastQuery() {
  return useQuery({
    queryKey: ["spend-forecast"],
    queryFn: async (): Promise<SpendForecastRow[]> => {
      const res = await apiFetch("/api/predictions/current/");
      if (!res.ok) throw new Error("Failed to load spend forecast");
      return res.json();
    },
  });
}
