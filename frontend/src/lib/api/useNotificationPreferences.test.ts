import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import {
  useNotificationPreferencesQuery,
  useUpdateNotificationPreferences,
} from "./useNotificationPreferences";
import { useAuthStore } from "../../auth/authStore";

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return { wrapper: Wrapper, queryClient };
}

const PREFERENCES = {
  in_app_enabled: true,
  email_enabled: true,
  telegram_enabled: true,
  lead_time_days: 3,
};

describe("useNotificationPreferences", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("useNotificationPreferencesQuery fetches the preferences shape", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(PREFERENCES), { status: 200 }));

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useNotificationPreferencesQuery(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(PREFERENCES);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/notifications/preferences/",
      expect.anything(),
    );
  });

  it("useUpdateNotificationPreferences PATCHes the partial body and invalidates the key", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...PREFERENCES, email_enabled: false }), {
          status: 200,
        }),
      );

    const { wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useUpdateNotificationPreferences(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ email_enabled: false });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/notifications/preferences/",
      expect.objectContaining({ method: "PATCH" }),
    );
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      email_enabled: false,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["notification-preferences"],
    });
  });

  it("useUpdateNotificationPreferences rejects on failure (never silently swallowed)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ lead_time_days: ["out of range"] }), { status: 400 }),
    );

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useUpdateNotificationPreferences(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync({ lead_time_days: 31 })).rejects.toThrow();
    });
  });
});
