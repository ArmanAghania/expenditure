import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

// The net-worth wire contract (10-03/10-05 backend). ALL money/value fields are
// Decimals serialized as STRINGS (D-13) -- never coerced to a JS numeric type,
// since a large IRR figure would lose precision through float parsing
// (T-10-precision-fe). The server owns every arithmetic step and pre-converts to
// default_currency + pre-signs the values; the client only formats the strings.

// One signed contribution row in the composition breakdown. `key` is a stable
// slug (accounts/currency/gold/crypto/tse/manual/chequesReceivable/chequesPayable/
// installmentDebt) the UI maps to its breakdown.* i18n label; `amount` is the
// signed decimal string (+assets / -liabilities).
export type NetWorthBreakdownRow = {
  key: string;
  // Signed Decimal as a STRING -- never parse to Number. NULL when the FX pivot
  // to default_currency is unavailable (a non-IRR user with no freemarket_fx
  // snapshot): the backend degrades money to JSON `null` rather than crashing
  // (CR-01), so every consumer must render it null-safely (an em-dash), never
  // call a string method on it.
  amount: string | null;
};

// GET /api/reporting/net-worth/ -- the current aggregate. `total` is the signed
// decimal-string sum in `default_currency` (never blanked, even when stale, D-09);
// `is_stale` is the aggregate any-component-stale flag; `last_successful_fetch_at`
// is the OLDEST stale source's ISO timestamp (feeds the reused StalePriceBadge).
export type NetWorth = {
  default_currency: string;
  // Signed Decimal as a STRING -- never parse to Number. NULL when the pivot to
  // default_currency is unavailable (CR-01): the hero renders a neutral em-dash
  // placeholder, never blanked-into-a-crash.
  total: string | null;
  is_stale: boolean;
  last_successful_fetch_at: string | null; // ISO | null
  breakdown: NetWorthBreakdownRow[];
};

// One reconstructed point on the NETW-02 trend. `value` is the signed decimal
// string net worth at `date` converted at the rate AS OF that date (Pitfall 2);
// `approximate` drives the dashed/reduced-opacity pre-boundary segment (D-05).
export type TrendPoint = {
  date: string; // "YYYY-MM-DD" (Gregorian on the wire)
  // Signed Decimal as a STRING -- never parse to Number. NULL when the as-of
  // pivot rate is missing at that date: the chart renders it as a GAP, never a
  // false crash-to-zero dip (WR-01).
  value: string | null;
  approximate: boolean;
};

// GET /api/reporting/net-worth/trend/?range=... -- the reconstructed series.
// `exact_from` is the ISO "exact from {date}" boundary (null when the whole
// range is approximate); points before it carry approximate=true.
export type NetWorthTrend = {
  default_currency: string;
  exact_from: string | null; // ISO | null
  points: TrendPoint[];
};

// The range toggle whitelist (server-validated); keyed into the trend query key
// so switching ranges refetches without colliding caches.
export type TrendRange = "1m" | "3m" | "6m" | "1y" | "all";

// The current aggregate net worth. Keyed ["net-worth"] (a mutation elsewhere
// invalidates this key to refresh the hero total). Mirrors useAssetsQuery's
// throw-on-!ok idiom; money stays a string end-to-end.
export function useNetWorthQuery() {
  return useQuery({
    queryKey: ["net-worth"],
    queryFn: async (): Promise<NetWorth> => {
      const res = await apiFetch("/api/reporting/net-worth/");
      if (!res.ok) throw new Error("Failed to load net worth");
      return res.json();
    },
  });
}

// The reconstructed trend for a given range. Keyed ["net-worth","trend",range]
// so each range caches independently and the composition/total query above stays
// separate. The range is server-validated (the TrendRange whitelist).
export function useNetWorthTrendQuery(range: TrendRange) {
  return useQuery({
    queryKey: ["net-worth", "trend", range],
    queryFn: async (): Promise<NetWorthTrend> => {
      const res = await apiFetch(`/api/reporting/net-worth/trend/?range=${range}`);
      if (!res.ok) throw new Error("Failed to load net worth trend");
      return res.json();
    },
  });
}

// Parse the `filename` from a `Content-Disposition` header, or null when absent
// or unparseable. Handles the plain `filename="..."` form the export view emits.
export function filenameFromContentDisposition(
  header: string | null,
): string | null {
  if (!header) return null;
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header);
  return match ? decodeURIComponent(match[1].trim()) : null;
}

// The imperative CSV/ZIP export download (EXPORT-01, D-08). NOT a useQuery -- a
// click triggers a one-off synchronous ZIP fetch, not a cached read. Fetches the
// authenticated endpoint via apiFetch (Bearer + credentials), throws on !res.ok
// so the Export button can surface the error snackbar, otherwise reads the Blob,
// creates an object URL, triggers a browser download via a synthetic link click,
// and revokes the URL. IN-05: for an object-URL download the `download` attribute
// wins over the response's Content-Disposition, so we explicitly ADOPT the server's
// dated filename (parsed from Content-Disposition) and only fall back to the static
// client name when the header is absent -- otherwise the saved file loses its date.
export async function downloadExport(): Promise<void> {
  const res = await apiFetch("/api/reporting/export/");
  if (!res.ok) throw new Error("export failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download =
    filenameFromContentDisposition(res.headers.get("Content-Disposition")) ??
    "expenditure-export.zip";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
