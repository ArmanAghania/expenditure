import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import {
  useIncomeSourcesQuery,
  useCreateIncomeSource,
  useUpdateIncomeSource,
  useArchiveIncomeSource,
  useUnarchiveIncomeSource,
  type IncomeSource,
} from "./useIncomeSources";
import { useAuthStore } from "../../auth/authStore";

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return { wrapper: Wrapper, queryClient };
}

const SOURCE: IncomeSource = {
  id: 1,
  name: "Acme Corp",
  is_archived: false,
  owner: 1,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

describe("useIncomeSources", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("useIncomeSourcesQuery unwraps .results into an IncomeSource[]", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ count: 1, next: null, previous: null, results: [SOURCE] }),
        { status: 200 },
      ),
    );

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useIncomeSourcesQuery(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([SOURCE]);
  });

  it("useIncomeSourcesQuery follows the `next` cursor and returns rows from every page", async () => {
    const secondSource = { ...SOURCE, id: 2, name: "Client X" };
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            count: 2,
            next: "/api/income-sources/?page=2",
            previous: null,
            results: [SOURCE],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            count: 2,
            next: null,
            previous: "/api/income-sources/",
            results: [secondSource],
          }),
          { status: 200 },
        ),
      );

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useIncomeSourcesQuery(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([SOURCE, secondSource]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/income-sources/?page=2", expect.anything());
  });

  it("useIncomeSourcesQuery surfaces an error when the request fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 500 }));

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useIncomeSourcesQuery(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("useCreateIncomeSource POSTs {name} to /api/income-sources/ and invalidates the list", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(SOURCE), { status: 201 }));

    const { wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useCreateIncomeSource(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ name: "Acme Corp" });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/income-sources/",
      expect.objectContaining({ method: "POST" }),
    );
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ name: "Acme Corp" });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["income-sources"] });
  });

  it("useUpdateIncomeSource PATCHes /api/income-sources/{id}/ and invalidates the list", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...SOURCE, name: "Renamed" }), { status: 200 }),
      );

    const { wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useUpdateIncomeSource(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: 1, name: "Renamed" });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/income-sources/1/",
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["income-sources"] });
  });

  it("useArchiveIncomeSource sends { is_archived: true }", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...SOURCE, is_archived: true }), { status: 200 }),
      );

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useArchiveIncomeSource(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync(1);
    });

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ is_archived: true });
  });

  it("useUnarchiveIncomeSource sends { is_archived: false }", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...SOURCE, is_archived: false }), { status: 200 }),
      );

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useUnarchiveIncomeSource(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync(1);
    });

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ is_archived: false });
  });

  it("useCreateIncomeSource rejects on a non-ok response (never silently swallowed)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 400 }));

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useCreateIncomeSource(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync({ name: "X" })).rejects.toThrow();
    });
  });
});
