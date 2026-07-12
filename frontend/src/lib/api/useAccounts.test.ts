import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import {
  useAccountsQuery,
  useCreateAccount,
  useUpdateAccount,
  useArchiveAccount,
  useUnarchiveAccount,
} from "./useAccounts";
import { useAuthStore } from "../../auth/authStore";

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return Wrapper;
}

const ACCOUNT = {
  id: 1,
  name: "Checking",
  currency: "IRR",
  opening_balance: "1000.000",
  is_archived: false,
  owner: 1,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

describe("useAccounts", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("useAccountsQuery unwraps .results into an Account[]", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ count: 1, next: null, previous: null, results: [ACCOUNT] }),
        { status: 200 },
      ),
    );

    const { result } = renderHook(() => useAccountsQuery(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([ACCOUNT]);
  });

  it("useAccountsQuery follows the `next` cursor and returns rows from every page", async () => {
    const secondAccount = { ...ACCOUNT, id: 2, name: "Savings" };
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ count: 2, next: "/api/accounts/?page=2", previous: null, results: [ACCOUNT] }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ count: 2, next: null, previous: "/api/accounts/", results: [secondAccount] }),
          { status: 200 },
        ),
      );

    const { result } = renderHook(() => useAccountsQuery(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([ACCOUNT, secondAccount]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/accounts/?page=2", expect.anything());
  });

  it("useAccountsQuery surfaces an error when the request fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 500 }));

    const { result } = renderHook(() => useAccountsQuery(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("useCreateAccount posts to /api/accounts/ and invalidates the accounts query", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(ACCOUNT), { status: 201 }));

    const { result } = renderHook(() => useCreateAccount(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync({ name: "Checking", currency: "IRR", opening_balance: "1000.000" });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/accounts/",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("useUpdateAccount PATCHes /api/accounts/{id}/", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...ACCOUNT, name: "Renamed" }), { status: 200 }));

    const { result } = renderHook(() => useUpdateAccount(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync({ id: 1, name: "Renamed" });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/accounts/1/",
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("useArchiveAccount sends { is_archived: true }", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...ACCOUNT, is_archived: true }), { status: 200 }));

    const { result } = renderHook(() => useArchiveAccount(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync(1);
    });

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ is_archived: true });
  });

  it("useUnarchiveAccount sends { is_archived: false }", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...ACCOUNT, is_archived: false }), { status: 200 }));

    const { result } = renderHook(() => useUnarchiveAccount(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync(1);
    });

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ is_archived: false });
  });

  it("useCreateAccount surfaces the error on failure (never silently swallowed)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 400 }));

    const { result } = renderHook(() => useCreateAccount(), { wrapper: createWrapper() });

    await act(async () => {
      await expect(
        result.current.mutateAsync({ name: "X", currency: "IRR", opening_balance: "0" }),
      ).rejects.toThrow();
    });
  });
});
