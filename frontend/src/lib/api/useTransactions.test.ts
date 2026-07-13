import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import {
  useTransactionsInfiniteQuery,
  useTransactionsSummaryQuery,
  useCreateTransaction,
  useUpdateTransaction,
  useDeleteTransaction,
  useCreateTransfer,
  useUpdateTransfer,
  useDeleteTransfer,
  toQueryString,
  type Transaction,
  type TransactionFilters,
} from "./useTransactions";
import { useAuthStore } from "../../auth/authStore";

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return { wrapper: Wrapper, queryClient };
}

const TXN: Transaction = {
  id: 1,
  kind: "expense",
  account: 2,
  category: 3,
  income_source: null,
  amount: "-250.000",
  date: "2026-07-01",
  note: "",
  transfer_group: null,
  transfer_peer_account_name: null,
  owner: 1,
  created_at: "2026-07-01T00:00:00Z",
  updated_at: "2026-07-01T00:00:00Z",
};

function page(results: Transaction[], next: string | null, previous: string | null = null) {
  return new Response(
    JSON.stringify({ count: results.length, next, previous, results }),
    { status: 200 },
  );
}

describe("toQueryString", () => {
  it("serializes defined filters in a stable order", () => {
    expect(toQueryString({ date_from: "2025-03-21", account: 2, amount_min: "100" })).toBe(
      "date_from=2025-03-21&account=2&amount_min=100",
    );
  });

  it("omits undefined and empty-string entries", () => {
    expect(
      toQueryString({ date_from: undefined, date_to: "", account: 2 } as TransactionFilters),
    ).toBe("account=2");
  });

  it("serializes the empty filter object to an empty string", () => {
    expect(toQueryString({})).toBe("");
  });
});

describe("useTransactions", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("useTransactionsInfiniteQuery", () => {
    it("fetches page 1 from /api/transactions/ with the serialized filters", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(page([TXN], null));

      const { wrapper } = createWrapper();
      const { result } = renderHook(
        () => useTransactionsInfiniteQuery({ date_from: "2025-03-21", account: 2 }),
        { wrapper },
      );

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/transactions/?date_from=2025-03-21&account=2",
        expect.anything(),
      );
      expect(result.current.data?.pages[0].results).toEqual([TXN]);
    });

    it("follows DRF's next cursor EXACTLY on fetchNextPage (no exhaust-all-pages on mount)", async () => {
      const secondTxn = { ...TXN, id: 2 };
      const nextUrl = "/api/transactions/?account=2&page=2";
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(page([TXN], nextUrl))
        .mockResolvedValueOnce(page([secondTxn], null, "/api/transactions/?account=2"));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useTransactionsInfiniteQuery({ account: 2 }), {
        wrapper,
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      // Pitfall 7: mount fetches ONLY page 1, even though next is non-null.
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(result.current.hasNextPage).toBe(true);

      await act(async () => {
        await result.current.fetchNextPage();
      });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock).toHaveBeenNthCalledWith(2, nextUrl, expect.anything());
      await waitFor(() =>
        expect(result.current.data?.pages.map((p) => p.results).flat()).toEqual([TXN, secondTxn]),
      );
      expect(result.current.hasNextPage).toBe(false);
    });

    it("reports hasNextPage=false when next is null", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(page([TXN], null));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useTransactionsInfiniteQuery({}), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.hasNextPage).toBe(false);
    });

    it("restarts pagination when the filters object changes (filters are part of the query key)", async () => {
      const secondTxn = { ...TXN, id: 2 };
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(page([TXN], "/api/transactions/?account=2&page=2"))
        .mockResolvedValueOnce(page([secondTxn], null))
        .mockResolvedValueOnce(page([secondTxn], null));

      const { wrapper } = createWrapper();
      let activeFilters: TransactionFilters = { account: 2 };
      const { result, rerender } = renderHook(
        () => useTransactionsInfiniteQuery(activeFilters),
        { wrapper },
      );

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      // Gate on the fully-committed observer state before paginating -- calling
      // fetchNextPage in the same tick the success render lands can race the
      // page append (observed flaky in jsdom).
      await waitFor(() => expect(result.current.hasNextPage).toBe(true));
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));

      activeFilters = { account: 3 };
      rerender();

      await waitFor(() =>
        expect(fetchMock).toHaveBeenLastCalledWith(
          "/api/transactions/?account=3",
          expect.anything(),
        ),
      );
      await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));
    });

    it("surfaces an error when the request fails", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 500 }));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useTransactionsInfiniteQuery({}), { wrapper });

      await waitFor(() => expect(result.current.isError).toBe(true));
    });
  });

  describe("useTransactionsSummaryQuery", () => {
    it("GETs /api/transactions/summary/ with the SAME toQueryString serialization (D-09)", async () => {
      const summary = {
        spend_by_category: { IRR: [{ category: 3, name: "Food", total: "250.000" }] },
        income_by_source: {},
      };
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify(summary), { status: 200 }));

      const filters: TransactionFilters = { date_from: "2025-03-21", account: 2 };
      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useTransactionsSummaryQuery(filters), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/transactions/summary/?${toQueryString(filters)}`,
        expect.anything(),
      );
      expect(result.current.data).toEqual(summary);
    });
  });

  describe("transaction mutations", () => {
    it("useCreateTransaction POSTs to /api/transactions/ and invalidates transactions AND accounts (Pitfall 8)", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify(TXN), { status: 201 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useCreateTransaction(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({
          kind: "expense",
          account: 2,
          category: 3,
          amount: "250.000",
          date: "2026-07-01",
        });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/transactions/",
        expect.objectContaining({ method: "POST" }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["transactions"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["accounts"] });
    });

    it("useUpdateTransaction PATCHes /api/transactions/{id}/ and double-invalidates", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify({ ...TXN, note: "edited" }), { status: 200 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useUpdateTransaction(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({ id: 1, note: "edited" });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/transactions/1/",
        expect.objectContaining({ method: "PATCH" }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["transactions"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["accounts"] });
    });

    it("useDeleteTransaction DELETEs /api/transactions/{id}/ and double-invalidates", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(null, { status: 204 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useDeleteTransaction(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync(1);
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/transactions/1/",
        expect.objectContaining({ method: "DELETE" }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["transactions"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["accounts"] });
    });

    it("useCreateTransaction rejects on a non-ok response (never silently swallowed)", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 400 }));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useCreateTransaction(), { wrapper });

      await act(async () => {
        await expect(
          result.current.mutateAsync({
            kind: "expense",
            account: 2,
            category: 3,
            amount: "250.000",
            date: "2026-07-01",
          }),
        ).rejects.toThrow();
      });
    });
  });

  describe("transfer mutations", () => {
    const GROUP = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
    const TRANSFER_RESPONSE = {
      transfer_group: GROUP,
      legs: [
        { ...TXN, id: 10, kind: "transfer", category: null, amount: "-100.000", transfer_group: GROUP },
        { ...TXN, id: 11, kind: "transfer", category: null, account: 4, amount: "100.000", transfer_group: GROUP },
      ],
    };

    it("useCreateTransfer POSTs to /api/transfers/ and double-invalidates", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify(TRANSFER_RESPONSE), { status: 201 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useCreateTransfer(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({
          from_account: 2,
          to_account: 4,
          amount: "100.000",
          date: "2026-07-01",
        });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/transfers/",
        expect.objectContaining({ method: "POST" }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["transactions"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["accounts"] });
    });

    it("useUpdateTransfer PATCHes /api/transfers/{transfer_group}/ with the full body and double-invalidates", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify(TRANSFER_RESPONSE), { status: 200 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useUpdateTransfer(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({
          transfer_group: GROUP,
          from_account: 2,
          to_account: 4,
          amount: "150.000",
          date: "2026-07-02",
        });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        `/api/transfers/${GROUP}/`,
        expect.objectContaining({ method: "PATCH" }),
      );
      const [, init] = fetchMock.mock.calls[0];
      expect(JSON.parse((init as RequestInit).body as string)).toEqual({
        from_account: 2,
        to_account: 4,
        amount: "150.000",
        date: "2026-07-02",
      });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["transactions"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["accounts"] });
    });

    it("useDeleteTransfer DELETEs /api/transfers/{transfer_group}/ and double-invalidates", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(null, { status: 204 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useDeleteTransfer(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync(GROUP);
      });

      expect(fetchMock).toHaveBeenCalledWith(
        `/api/transfers/${GROUP}/`,
        expect.objectContaining({ method: "DELETE" }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["transactions"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["accounts"] });
    });

    it("useCreateTransfer rejects on a non-ok response", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 400 }));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useCreateTransfer(), { wrapper });

      await act(async () => {
        await expect(
          result.current.mutateAsync({
            from_account: 2,
            to_account: 4,
            amount: "100.000",
            date: "2026-07-01",
          }),
        ).rejects.toThrow();
      });
    });

    it("useCreateTransfer failure errors carry the status and parsed body (for field-level 400 mapping)", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "same_account" }), { status: 400 }),
      );

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useCreateTransfer(), { wrapper });

      await act(async () => {
        await expect(
          result.current.mutateAsync({
            from_account: 2,
            to_account: 2,
            amount: "100.000",
            date: "2026-07-01",
          }),
        ).rejects.toMatchObject({ status: 400, body: { detail: "same_account" } });
      });
    });
  });
});
