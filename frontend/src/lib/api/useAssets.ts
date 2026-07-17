import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { apiFetch, apiMutationError } from "./client";

// Re-exported so the asset dialogs can inspect err.status===400 / err.body off
// the same module they consume (mirrors useCheques re-export of ApiMutationError).
export type { ApiMutationError } from "./client";

// Live-priced kinds (currency/gold/crypto/tse) resolve their value from the
// shared price catalog; "manual" carries an append-only valuation history.
// Phase-9 adds gold/crypto/tse with NO schema change (constant-list only).
export type AssetKind = "currency" | "gold" | "crypto" | "tse" | "manual";
// "" for currency/gold/crypto/tse holdings; the manual-asset discriminator otherwise.
export type AssetSubtype = "" | "real_estate" | "vehicle" | "other";

// A dated, append-only valuation snapshot for a manual asset (D-11). Money is a
// Decimal serialized as a STRING -- never parsed to a JS number.
export type ValuationSnapshot = {
  id: number;
  value: string; // Decimal serialized as a string -- never parse to Number
  currency: string;
  as_of_date: string; // "YYYY-MM-DD" (Gregorian on the wire)
  note: string;
};

export type Asset = {
  id: number;
  kind: AssetKind;
  subtype: AssetSubtype;
  name: string;
  symbol: string;
  quantity: string | null; // Decimal as STRING (holding quantity) -- never Number
  value: string | null; // in default_currency, decimal string -- never Number
  // Canonical IRR figure (quantity x latest symbol->IRR rate). Served by the
  // 08-04 serializer alongside `value`; the row derives the per-unit rate line
  // from value_irr / quantity via string decimal math (never Number).
  value_irr: string | null;
  cost_basis: string | null; // optional recorded cost (drives gain) -- decimal string
  cost_currency: string; // "" when no cost basis; the cost's currency otherwise
  gain: string | null; // signed decimal string vs. cost basis -- never Number
  is_stale: boolean; // drives StalePriceBadge (D-09)
  last_successful_fetch_at: string | null; // ISO -- feeds StalePriceBadge (D-10)
  // Read-only display metadata SUPPLIED BY the 09-04 serializer (never a
  // bilingual dict -- always a plain string or null). The row localizes
  // gold/crypto rows client-side via the instrument.*/coin.* i18n keys and
  // reads these for the tse resolved company name (UI-SPEC 1b serializer note).
  // display_name: gold instrument name / crypto coin name / tse resolved company;
  // the row's primary label source. unit: gold "gram"/"coin", crypto coin symbol,
  // tse "share" -- drives the quantity unit token. resolved_name: tse company name
  // if distinct from the ticker (may equal display_name). null for plain currency.
  display_name: string | null;
  unit: string | null;
  resolved_name: string | null;
  // Manual assets embed their append-only valuation history (D-11). Additive;
  // absent on create/update responses, so kept optional.
  valuations?: ValuationSnapshot[];
};

// The LOCAL tse ticker-resolve result (09-04 @action). ins_code is the resolved
// 17-digit TSETMC insCode carried as a STRING (byte-identical, never a Number);
// name is the resolved Persian company name. On a miss the hook throws instead.
export type ResolvedTicker = {
  ins_code: string;
  name: string;
};

export type AssetFilters = {
  kind?: AssetKind;
};

// A create carries either a currency holding (symbol/quantity/cost) or, for a
// manual asset, its first valuation fields (value/currency/as_of_date). Money
// stays a string end-to-end -- never parse to Number.
export type AssetCreatePayload = {
  kind: AssetKind;
  subtype?: AssetSubtype;
  name?: string;
  symbol?: string;
  quantity?: string;
  cost_basis?: string | null;
  cost_currency?: string;
  // A manual create carries the first append-only valuation snapshot (D-11)
  // through the 08-04 write-only SEED fields (initial_*), NOT the read-only
  // computed `value`/`currency`/`as_of_date` names (08-04 SUMMARY contract note).
  initial_value?: string;
  initial_currency?: string;
  initial_as_of_date?: string;
  initial_note?: string;
};

// kind is immutable after creation (drives the currency-vs-manual model) so it
// is never in an update body -- mirrors ChequeUpdatePayload dropping direction.
export type AssetUpdatePayload = Partial<Omit<AssetCreatePayload, "kind">> & {
  id: number;
};

// The nested append-a-valuation body (POST /api/assets/{id}/valuations/, D-11).
export type ValuationCreatePayload = {
  value: string; // POSITIVE decimal string on the wire -- never parse to Number
  currency: string;
  as_of_date: string; // "YYYY-MM-DD" Gregorian
  note?: string;
};

const ASSETS_PATH = "/api/assets/";

export function toAssetQueryString(filters: AssetFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined) continue;
    params.set(key, String(value));
  }
  return params.toString();
}

// Every asset mutation (create/update/delete/append-valuation) moves the asset
// list + its derived rows, so a single shared helper keeps the invalidation set
// from drifting across the hooks.
export function invalidateAssets(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ["assets"] });
}

export function useAssetsQuery(filters: AssetFilters = {}) {
  return useQuery({
    queryKey: ["assets", "list", filters],
    queryFn: async (): Promise<Asset[]> => {
      // DRF paginates /api/assets/ -- follow `next` until exhausted so assets
      // past page 1 aren't silently dropped (useChequesQuery analog).
      const qs = toAssetQueryString(filters);
      const all: Asset[] = [];
      let url: string | null = qs ? `${ASSETS_PATH}?${qs}` : ASSETS_PATH;
      while (url) {
        const res = await apiFetch(url);
        if (!res.ok) throw new Error("Failed to load assets");
        const data = await res.json();
        all.push(...data.results);
        url = data.next;
      }
      return all;
    },
  });
}

export function useCreateAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: AssetCreatePayload): Promise<Asset> => {
      const res = await apiFetch(ASSETS_PATH, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw await apiMutationError("Failed to create asset", res);
      return res.json();
    },
    onSuccess: () => invalidateAssets(queryClient),
  });
}

export function useUpdateAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: AssetUpdatePayload): Promise<Asset> => {
      const res = await apiFetch(`${ASSETS_PATH}${id}/`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw await apiMutationError("Failed to update asset", res);
      return res.json();
    },
    onSuccess: () => invalidateAssets(queryClient),
  });
}

// Used by BOTH the currency-holding Undo path and the manual confirm-delete.
export function useDeleteAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      const res = await apiFetch(`${ASSETS_PATH}${id}/`, { method: "DELETE" });
      if (!res.ok) throw await apiMutationError("Failed to delete asset", res);
    },
    onSuccess: () => invalidateAssets(queryClient),
  });
}

// Appends a new dated ValuationSnapshot to a manual asset (never edits the prior
// one, D-11). Mirrors useCashCheque's nested @action POST. A non-ok is thrown as
// a typed apiMutationError so the Update-valuation dialog can branch on err.status.
export function useUpdateValuation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: number;
      payload: ValuationCreatePayload;
    }): Promise<Asset> => {
      const res = await apiFetch(`${ASSETS_PATH}${id}/valuations/`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw await apiMutationError("Failed to update valuation", res);
      return res.json();
    },
    onSuccess: () => invalidateAssets(queryClient),
  });
}

// Resolves a Persian بورس ticker to a TSETMC instrument against the LOCAL index
// (the 09-04 GET resolve @action -- NEVER hits TSETMC in the request path;
// external fetches only ever run in Celery). Modeled as a mutation
// (not a query) so the AddAssetDialog fires it explicitly on debounce/blur and
// reads .mutateAsync/.status. A non-ok (e.g. a 400 miss) is thrown as a typed
// apiMutationError carrying status so the dialog branches to its not-found state
// instead of silently swallowing the miss. Mirrors useUpdateValuation's shape.
export function useResolveTicker() {
  return useMutation({
    mutationFn: async (q: string): Promise<ResolvedTicker> => {
      const res = await apiFetch(`/api/assets/tse/resolve?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw await apiMutationError("Failed to resolve ticker", res);
      return res.json();
    },
  });
}
