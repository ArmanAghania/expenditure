import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import {
  useAssetsQuery,
  useCreateAsset,
  useUpdateAsset,
  useDeleteAsset,
  useUpdateValuation,
  useResolveTicker,
  type Asset,
  type ResolvedTicker,
} from "./useAssets";
import { useAuthStore } from "../../auth/authStore";

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return { wrapper: Wrapper, queryClient };
}

const CURRENCY_ASSET: Asset = {
  id: 1,
  kind: "currency",
  subtype: "",
  name: "US Dollar",
  symbol: "USD",
  // Decimal-as-STRING end-to-end (D-13) -- never a JS number.
  quantity: "5000.00000000",
  value: "4500000000.000",
  value_irr: "4500000000.000",
  cost_basis: "4250000000.000",
  cost_currency: "IRR",
  gain: "250000000.000",
  is_stale: false,
  last_successful_fetch_at: "2026-07-17T09:00:00Z",
  // Serializer-supplied display metadata (09-04). Null for a plain currency
  // holding (the row already labels itself from name/symbol).
  display_name: null,
  unit: null,
  resolved_name: null,
};

// A gold holding priced live from the curated catalog (09-04). The serializer
// supplies the bilingual instrument display_name + the natural unit; quantity
// stays a decimal STRING (grams here) -- never a JS number (D-13).
const GOLD_ASSET: Asset = {
  id: 3,
  kind: "gold",
  subtype: "",
  name: "gold18k",
  symbol: "gold18k",
  quantity: "12.50000000",
  value: "8750000000.000",
  value_irr: "8750000000.000",
  cost_basis: null,
  cost_currency: "",
  gain: null,
  is_stale: false,
  last_successful_fetch_at: "2026-07-17T09:00:00Z",
  display_name: "18k gold (per gram)",
  unit: "gram",
  resolved_name: null,
};

const MANUAL_ASSET: Asset = {
  id: 2,
  kind: "manual",
  subtype: "real_estate",
  name: "Apartment — Tehran",
  symbol: "",
  quantity: null,
  value: "12000000000.000",
  value_irr: "12000000000.000",
  cost_basis: null,
  cost_currency: "",
  gain: null,
  is_stale: false,
  last_successful_fetch_at: null,
  display_name: null,
  unit: null,
  resolved_name: null,
  valuations: [
    { id: 10, value: "12000000000.000", currency: "IRR", as_of_date: "2026-07-01", note: "" },
  ],
};

function page(results: Asset[], next: string | null, previous: string | null = null) {
  return new Response(
    JSON.stringify({ count: results.length, next, previous, results }),
    { status: 200 },
  );
}

describe("useAssets", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("useAssetsQuery", () => {
    it("follows DRF's `next` cursor until exhausted (no rows dropped past page 1)", async () => {
      const nextUrl = "/api/assets/?page=2";
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(page([CURRENCY_ASSET], nextUrl))
        .mockResolvedValueOnce(page([MANUAL_ASSET], null));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useAssetsQuery(), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/assets/", expect.anything());
      expect(fetchMock).toHaveBeenNthCalledWith(2, nextUrl, expect.anything());
      expect(result.current.data).toEqual([CURRENCY_ASSET, MANUAL_ASSET]);
    });

    it("passes the kind filter through as a query string", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(page([CURRENCY_ASSET], null));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useAssetsQuery({ kind: "currency" }), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenCalledWith("/api/assets/?kind=currency", expect.anything());
    });

    it("keeps money fields as strings (no numeric coercion) end-to-end", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(page([CURRENCY_ASSET], null));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useAssetsQuery(), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      const [asset] = result.current.data!;
      expect(typeof asset.quantity).toBe("string");
      expect(typeof asset.value).toBe("string");
      expect(typeof asset.gain).toBe("string");
      // The exact string passes through untouched -- no rounding/coercion.
      expect(asset.quantity).toBe("5000.00000000");
      expect(asset.value).toBe("4500000000.000");
    });
  });

  describe("asset CRUD mutations", () => {
    it("useCreateAsset POSTs to /api/assets/ and invalidates ['assets']", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify(CURRENCY_ASSET), { status: 201 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useCreateAsset(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({
          kind: "currency",
          symbol: "USD",
          quantity: "5000.00000000",
        });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/assets/",
        expect.objectContaining({ method: "POST" }),
      );
      const [, init] = fetchMock.mock.calls[0];
      expect(JSON.parse((init as RequestInit).body as string)).toMatchObject({
        kind: "currency",
        symbol: "USD",
        quantity: "5000.00000000",
      });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["assets"] });
    });

    it("useCreateAsset throws a typed apiMutationError carrying status on a 400", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ quantity: ["This field is required."] }), { status: 400 }),
      );

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useCreateAsset(), { wrapper });

      await act(async () => {
        await expect(
          result.current.mutateAsync({ kind: "currency", symbol: "USD" }),
        ).rejects.toMatchObject({ status: 400, body: { quantity: ["This field is required."] } });
      });
    });

    it("useUpdateAsset PATCHes /api/assets/{id}/ and invalidates ['assets']", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ ...CURRENCY_ASSET, name: "USD holding" }), { status: 200 }),
        );

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useUpdateAsset(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({ id: 1, name: "USD holding" });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/assets/1/",
        expect.objectContaining({ method: "PATCH" }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["assets"] });
    });

    it("useDeleteAsset DELETEs /api/assets/{id}/ and invalidates ['assets']", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(null, { status: 204 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useDeleteAsset(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync(1);
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/assets/1/",
        expect.objectContaining({ method: "DELETE" }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["assets"] });
    });
  });

  describe("useUpdateValuation (nested append-a-valuation)", () => {
    it("POSTs to /api/assets/{id}/valuations/ with the snapshot body and invalidates ['assets']", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify(MANUAL_ASSET), { status: 201 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useUpdateValuation(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({
          id: 2,
          payload: {
            value: "13000000000.000",
            currency: "IRR",
            as_of_date: "2026-07-17",
            note: "Reappraised",
          },
        });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/assets/2/valuations/",
        expect.objectContaining({ method: "POST" }),
      );
      const [, init] = fetchMock.mock.calls[0];
      expect(JSON.parse((init as RequestInit).body as string)).toEqual({
        value: "13000000000.000",
        currency: "IRR",
        as_of_date: "2026-07-17",
        note: "Reappraised",
      });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["assets"] });
    });

    it("throws a typed apiMutationError carrying status on a 400", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ value: ["Enter a value greater than zero."] }), {
          status: 400,
        }),
      );

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useUpdateValuation(), { wrapper });

      await act(async () => {
        await expect(
          result.current.mutateAsync({
            id: 2,
            payload: { value: "0", currency: "IRR", as_of_date: "2026-07-17" },
          }),
        ).rejects.toMatchObject({ status: 400 });
      });
    });
  });

  describe("useResolveTicker (LOCAL tse ticker resolve, 09-04)", () => {
    it("GETs /api/assets/tse/resolve?q=… and returns {ins_code, name} on a hit", async () => {
      const hit: ResolvedTicker = { ins_code: "46348559193224090", name: "فولاد مبارکه اصفهان" };
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify(hit), { status: 200 }));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useResolveTicker(), { wrapper });

      let resolved: ResolvedTicker | undefined;
      await act(async () => {
        resolved = await result.current.mutateAsync("فولاد");
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/assets/tse/resolve?q=%D9%81%D9%88%D9%84%D8%A7%D8%AF",
        expect.anything(),
      );
      expect(resolved).toEqual(hit);
    });

    it("throws a typed apiMutationError carrying status 400 on a miss (dialog branches to not-found)", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "No stock found with this ticker." }), {
          status: 400,
        }),
      );

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useResolveTicker(), { wrapper });

      await act(async () => {
        await expect(result.current.mutateAsync("ناموجود")).rejects.toMatchObject({
          status: 400,
        });
      });
    });

    it("type-checks a gold Asset fixture carrying display_name + unit (strings only)", () => {
      // A compile-time assertion: the gold fixture satisfies the extended Asset
      // type with the serializer-supplied display metadata and string quantity.
      expect(GOLD_ASSET.kind).toBe("gold");
      expect(typeof GOLD_ASSET.quantity).toBe("string");
      expect(GOLD_ASSET.display_name).toBe("18k gold (per gram)");
      expect(GOLD_ASSET.unit).toBe("gram");
    });
  });
});
