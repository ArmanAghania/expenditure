import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import {
  useRecurringItemsQuery,
  useOccurrencesQuery,
  useCreateRecurringItem,
  useUpdateRecurringItem,
  useDeleteRecurringItem,
  usePayOccurrence,
  type RecurringItem,
  type Occurrence,
} from "./useRecurring";
import { useUpcomingQuery, type Upcoming } from "./useUpcoming";
import { useAuthStore } from "../../auth/authStore";

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return { wrapper: Wrapper, queryClient };
}

const ITEM: RecurringItem = {
  id: 1,
  kind: "bill",
  name: "Rent",
  amount: "5000.000",
  currency: "IRR",
  linked_account: 2,
  category: 3,
  start_date: "2026-07-01",
  next_due_date: "2026-08-01",
  installment_count: null,
  is_active: true,
  owner: 1,
  created_at: "2026-07-01T00:00:00Z",
  updated_at: "2026-07-01T00:00:00Z",
};

const OCCURRENCE: Occurrence = {
  id: 10,
  recurring_item: 1,
  period: "2026-08",
  due_date: "2026-08-01",
  expected_amount: "5000.000",
  status: "unpaid",
  transaction: null,
};

function page<T>(results: T[], next: string | null, previous: string | null = null) {
  return new Response(
    JSON.stringify({ count: results.length, next, previous, results }),
    { status: 200 },
  );
}

describe("useRecurring", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("read queries", () => {
    it("useRecurringItemsQuery fetches /api/recurring-items/ and paginates through next", async () => {
      const second = { ...ITEM, id: 2 };
      const nextUrl = "/api/recurring-items/?page=2";
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(page([ITEM], nextUrl))
        .mockResolvedValueOnce(page([second], null));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useRecurringItemsQuery(), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/recurring-items/", expect.anything());
      expect(fetchMock).toHaveBeenNthCalledWith(2, nextUrl, expect.anything());
      expect(result.current.data).toEqual([ITEM, second]);
    });

    it("useOccurrencesQuery fetches /api/occurrences/?recurring_item=ID", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(page([OCCURRENCE], null));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useOccurrencesQuery(1), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/occurrences/?recurring_item=1",
        expect.anything(),
      );
      expect(result.current.data).toEqual([OCCURRENCE]);
    });
  });

  describe("recurring-item CRUD mutations", () => {
    it("useCreateRecurringItem POSTs the body and invalidates recurring-items/occurrences/upcoming", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify(ITEM), { status: 201 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useCreateRecurringItem(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({
          kind: "bill",
          name: "Rent",
          amount: "5000.000",
          currency: "IRR",
          linked_account: 2,
          category: 3,
          start_date: "2026-07-01",
        });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/recurring-items/",
        expect.objectContaining({ method: "POST" }),
      );
      const [, init] = fetchMock.mock.calls[0];
      expect(JSON.parse((init as RequestInit).body as string)).toMatchObject({
        kind: "bill",
        name: "Rent",
        amount: "5000.000",
      });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["recurring-items"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["occurrences"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["upcoming"] });
    });

    it("useUpdateRecurringItem PATCHes /api/recurring-items/{id}/", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify({ ...ITEM, is_active: false }), { status: 200 }));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useUpdateRecurringItem(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({ id: 1, is_active: false });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/recurring-items/1/",
        expect.objectContaining({ method: "PATCH" }),
      );
    });

    it("useDeleteRecurringItem DELETEs /api/recurring-items/{id}/", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(null, { status: 204 }));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useDeleteRecurringItem(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync(1);
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/recurring-items/1/",
        expect.objectContaining({ method: "DELETE" }),
      );
    });
  });

  describe("usePayOccurrence", () => {
    it("POSTs to /api/occurrences/{id}/pay/ with the payload and invalidates the ledger keys", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify({ ...OCCURRENCE, status: "paid" }), { status: 200 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => usePayOccurrence(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({
          id: 10,
          payload: { account: 2, category: 3, amount: "5000.000", date: "2026-08-01" },
        });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/occurrences/10/pay/",
        expect.objectContaining({ method: "POST" }),
      );
      const [, init] = fetchMock.mock.calls[0];
      expect(JSON.parse((init as RequestInit).body as string)).toEqual({
        account: 2,
        category: 3,
        amount: "5000.000",
        date: "2026-08-01",
      });
      // Pitfall 6/8: paying creates a ledger Transaction that moves balances.
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["recurring-items"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["occurrences"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["accounts"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["transactions"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["upcoming"] });
    });

    it("rejects with a typed error carrying status 409 on a double-pay", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "invalid_transition" }), { status: 409 }),
      );

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => usePayOccurrence(), { wrapper });

      await act(async () => {
        await expect(
          result.current.mutateAsync({
            id: 10,
            payload: { account: 2, category: 3, amount: "5000.000", date: "2026-08-01" },
          }),
        ).rejects.toMatchObject({ status: 409, body: { detail: "invalid_transition" } });
      });
    });
  });
});

describe("useUpcoming", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const UPCOMING: Upcoming = {
    expected: { IRR: { incoming: "1000.000", outgoing: "5000.000" } },
    overdue: [
      {
        type: "cheque",
        kind: "issued",
        id: 1,
        name: "Acme Co",
        amount: "1000.000",
        currency: "IRR",
        due_date: "2026-07-01",
        status: "pending",
      },
    ],
    upcoming: [
      {
        type: "occurrence",
        kind: "bill",
        id: 10,
        name: "Rent",
        amount: "5000.000",
        currency: "IRR",
        due_date: "2026-08-01",
        status: "unpaid",
      },
    ],
  };

  it("useUpcomingQuery reads /api/upcoming/ as a single query", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(UPCOMING), { status: 200 }));

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useUpcomingQuery(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledWith("/api/upcoming/", expect.anything());
    expect(result.current.data).toEqual(UPCOMING);
  });

  it("surfaces an error when the request fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 500 }));

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useUpcomingQuery(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
