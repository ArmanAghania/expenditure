import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

// The year-wheel wire contract (15-01 backend read endpoint).
// Mirrors useNetWorthQuery's discipline: money crosses the wire as decimal
// STRINGS and is NEVER coerced to a JS numeric type (a large IRR figure would
// lose precision through float parsing). The server owns every arithmetic step
// -- it buckets each Jalali month, sums income/expense per currency, and pivots
// to default_currency, degrading a month whose FX pivot is unavailable to JSON
// `null` (D-01a) rather than a false 0. The client only formats the strings.
//
// `income`/`spend` are therefore `(string | null)[]` -- WIDER than the frozen
// YearWheel primitive's `string[]` props: the composition must null-guard each
// month (→ em-dash / a11y table) before feeding the wheel, never pass `null` in.
export type YearWheelData = {
  // 12 months, index 0 = Farvardin. Each entry is a signed decimal STRING in
  // default_currency, or `null` when that month's FX pivot is unavailable.
  income: (string | null)[];
  spend: (string | null)[];
  // 1-based Jalali month of "today" (Asia/Tehran) -- drives the wheel's current
  // spoke highlight; consumed as-is (snake_case wire, never camelized).
  current_month: number;
  default_currency: string;
  // Present + true when any source figure used a last-known (stale) price.
  is_stale?: boolean;
};

// The current Jalali year's 12-month income/spend feed for the YearWheel.
// Keyed ["year-wheel"] (a mutation elsewhere invalidates this key to refresh
// the wheel). Mirrors useNetWorthQuery's throw-on-!ok idiom; money stays a
// string | null end-to-end -- zero float coercion in this file.
export function useYearWheelQuery() {
  return useQuery({
    queryKey: ["year-wheel"],
    queryFn: async (): Promise<YearWheelData> => {
      const res = await apiFetch("/api/reporting/year-wheel/");
      if (!res.ok) throw new Error("Failed to load year wheel");
      return res.json();
    },
  });
}
