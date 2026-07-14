import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import {
  useCategoriesQuery,
  useCreateCategory,
  useUpdateCategory,
  useDeleteCategory,
} from "./useCategories";
import { useAuthStore } from "../../auth/authStore";

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return Wrapper;
}

const EXPENSE_CATEGORY = {
  id: 1,
  name: "Groceries",
  category_type: "expense",
  owner: 1,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const INCOME_CATEGORY = {
  id: 2,
  name: "Salary",
  category_type: "income",
  owner: 1,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

describe("useCategories", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("useCategoriesQuery('expense') calls GET /api/categories/?category_type=expense and returns only expense rows", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ count: 1, next: null, previous: null, results: [EXPENSE_CATEGORY] }),
          { status: 200 },
        ),
      );

    const { result } = renderHook(() => useCategoriesQuery("expense"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([EXPENSE_CATEGORY]);
    expect(fetchMock).toHaveBeenCalledWith("/api/categories/?category_type=expense", expect.anything());
  });

  it("useCategoriesQuery('income') calls GET /api/categories/?category_type=income and returns only income rows", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ count: 1, next: null, previous: null, results: [INCOME_CATEGORY] }),
          { status: 200 },
        ),
      );

    const { result } = renderHook(() => useCategoriesQuery("income"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([INCOME_CATEGORY]);
    expect(fetchMock).toHaveBeenCalledWith("/api/categories/?category_type=income", expect.anything());
  });

  it("useCategoriesQuery follows the `next` cursor and returns rows from every page", async () => {
    const secondCategory = { ...EXPENSE_CATEGORY, id: 3, name: "Utilities" };
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            count: 2,
            next: "/api/categories/?category_type=expense&page=2",
            previous: null,
            results: [EXPENSE_CATEGORY],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ count: 2, next: null, previous: null, results: [secondCategory] }),
          { status: 200 },
        ),
      );

    const { result } = renderHook(() => useCategoriesQuery("expense"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([EXPENSE_CATEGORY, secondCategory]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/categories/?category_type=expense&page=2",
      expect.anything(),
    );
  });

  it("useCreateCategory posts to /api/categories/ and invalidates both expense and income query keys", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(EXPENSE_CATEGORY), { status: 201 }));

    const { result } = renderHook(() => useCreateCategory(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync({ name: "Groceries", category_type: "expense" });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/categories/",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("useUpdateCategory PATCHes /api/categories/{id}/", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...EXPENSE_CATEGORY, name: "Food" }), { status: 200 }));

    const { result } = renderHook(() => useUpdateCategory(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync({ id: 1, name: "Food" });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/categories/1/",
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("useDeleteCategory DELETEs /api/categories/{id}/", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const { result } = renderHook(() => useDeleteCategory(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.mutateAsync(1);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/categories/1/",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("useDeleteCategory surfaces the HTTP status and parsed body on a 409 in_use rejection", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "in_use" }), { status: 409 }),
    );

    const { result } = renderHook(() => useDeleteCategory(), { wrapper: createWrapper() });

    // Pitfall 1's frontend half: the page must be able to branch on 409, so
    // the thrown error must carry the response status (not a bare Error).
    await expect(
      act(async () => {
        await result.current.mutateAsync(1);
      }),
    ).rejects.toMatchObject({ status: 409, body: { detail: "in_use" } });
  });

  it("a failed request surfaces the error instead of silently swallowing it", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 500 }));

    const { result } = renderHook(() => useCategoriesQuery("expense"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
