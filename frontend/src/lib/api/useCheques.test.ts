import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import {
  useChequesQuery,
  useCreateCheque,
  useUpdateCheque,
  useDeleteCheque,
  useCashCheque,
  useBounceCheque,
  useCancelCheque,
  type Cheque,
} from "./useCheques";
import { useAuthStore } from "../../auth/authStore";

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return { wrapper: Wrapper, queryClient };
}

const CHEQUE: Cheque = {
  id: 1,
  direction: "issued",
  counterparty: "Acme Co",
  amount: "1000.000",
  currency: "IRR",
  due_date: "2026-08-01",
  linked_account: 2,
  cheque_number: "123456",
  bank_name: "Bank Melli",
  note: "",
  status: "pending",
  transaction: null,
  owner: 1,
  created_at: "2026-07-01T00:00:00Z",
  updated_at: "2026-07-01T00:00:00Z",
};

function page(results: Cheque[], next: string | null, previous: string | null = null) {
  return new Response(
    JSON.stringify({ count: results.length, next, previous, results }),
    { status: 200 },
  );
}

describe("useCheques", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("useChequesQuery", () => {
    it("fetches /api/cheques/ and returns the typed Cheque[]", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(page([CHEQUE], null));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useChequesQuery(), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenCalledWith("/api/cheques/", expect.anything());
      expect(result.current.data).toEqual([CHEQUE]);
    });

    it("follows DRF's `next` cursor until exhausted (no rows dropped past page 1)", async () => {
      const second = { ...CHEQUE, id: 2 };
      const nextUrl = "/api/cheques/?page=2";
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(page([CHEQUE], nextUrl))
        .mockResolvedValueOnce(page([second], null));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useChequesQuery(), { wrapper });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenNthCalledWith(2, nextUrl, expect.anything());
      expect(result.current.data).toEqual([CHEQUE, second]);
    });

    it("passes filters through as a query string", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(page([CHEQUE], null));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useChequesQuery({ direction: "issued", status: "pending" }), {
        wrapper,
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/cheques/?direction=issued&status=pending",
        expect.anything(),
      );
    });
  });

  describe("cheque CRUD mutations", () => {
    it("useCreateCheque POSTs to /api/cheques/ and invalidates cheques + upcoming", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify(CHEQUE), { status: 201 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useCreateCheque(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({
          direction: "issued",
          counterparty: "Acme Co",
          amount: "1000.000",
          currency: "IRR",
          due_date: "2026-08-01",
          linked_account: 2,
        });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/cheques/",
        expect.objectContaining({ method: "POST" }),
      );
      const [, init] = fetchMock.mock.calls[0];
      expect(JSON.parse((init as RequestInit).body as string)).toMatchObject({
        direction: "issued",
        counterparty: "Acme Co",
        amount: "1000.000",
      });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["cheques"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["upcoming"] });
    });

    it("useUpdateCheque PATCHes /api/cheques/{id}/", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify({ ...CHEQUE, note: "x" }), { status: 200 }));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useUpdateCheque(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({ id: 1, note: "x" });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/cheques/1/",
        expect.objectContaining({ method: "PATCH" }),
      );
    });

    it("useDeleteCheque DELETEs /api/cheques/{id}/", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(null, { status: 204 }));

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useDeleteCheque(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync(1);
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/cheques/1/",
        expect.objectContaining({ method: "DELETE" }),
      );
    });
  });

  describe("transition mutations", () => {
    it("useCashCheque POSTs to /api/cheques/{id}/cash/ with the payload and invalidates the ledger keys", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify({ ...CHEQUE, status: "cashed" }), { status: 200 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useCashCheque(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync({
          id: 1,
          payload: { account: 2, category: 3, amount: "1000.000", date: "2026-08-01" },
        });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/cheques/1/cash/",
        expect.objectContaining({ method: "POST" }),
      );
      const [, init] = fetchMock.mock.calls[0];
      expect(JSON.parse((init as RequestInit).body as string)).toEqual({
        account: 2,
        category: 3,
        amount: "1000.000",
        date: "2026-08-01",
      });
      // Pitfall 6/8: cashing creates a ledger Transaction that moves balances.
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["cheques"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["accounts"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["transactions"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["upcoming"] });
    });

    it("useCashCheque rejects with a typed error carrying status 409 on an invalid transition", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "invalid_transition" }), { status: 409 }),
      );

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useCashCheque(), { wrapper });

      await act(async () => {
        await expect(
          result.current.mutateAsync({
            id: 1,
            payload: { account: 2, category: 3, amount: "1000.000", date: "2026-08-01" },
          }),
        ).rejects.toMatchObject({ status: 409, body: { detail: "invalid_transition" } });
      });
    });

    it("useBounceCheque POSTs to /api/cheques/{id}/bounce/ (no body) and invalidates cheques + upcoming", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(JSON.stringify({ ...CHEQUE, status: "bounced" }), { status: 200 }));

      const { wrapper, queryClient } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      const { result } = renderHook(() => useBounceCheque(), { wrapper });

      await act(async () => {
        await result.current.mutateAsync(1);
      });

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/cheques/1/bounce/",
        expect.objectContaining({ method: "POST" }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["cheques"] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["upcoming"] });
    });

    it("useCancelCheque POSTs to /api/cheques/{id}/cancel/ and rejects with a typed 409 error", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "invalid_transition" }), { status: 409 }),
      );

      const { wrapper } = createWrapper();
      const { result } = renderHook(() => useCancelCheque(), { wrapper });

      await act(async () => {
        await expect(result.current.mutateAsync(1)).rejects.toMatchObject({
          status: 409,
          body: { detail: "invalid_transition" },
        });
      });
    });
  });
});
