import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import {
  useUnreadNotificationCount,
  useNotificationsList,
  useMarkNotificationRead,
  useSendTestNotification,
  useTelegramStatus,
  useCreateTelegramLinkCode,
  useUnlinkTelegram,
} from "./useNotifications";
import type { ApiMutationError } from "./client";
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

const NOTIFICATION = {
  id: 1,
  title: "Test notification",
  body: "Your notification channels are working.",
  link: null,
  read_at: null,
  created_at: "2026-07-15T00:00:00Z",
};

describe("useNotifications", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("useUnreadNotificationCount fetches and parses {count} from unread-count", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ count: 3 }), { status: 200 }));

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useUnreadNotificationCount(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ count: 3 });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/notifications/unread-count/",
      expect.anything(),
    );
  });

  it("useUnreadNotificationCount never fetches while unauthenticated (T-05-20)", async () => {
    useAuthStore.setState({ accessToken: null, status: "unauthenticated" });
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ count: 3 }), { status: 200 }));

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useUnreadNotificationCount(), { wrapper });

    // The disabled query must sit idle -- give the event loop a beat to prove
    // no fetch fires rather than asserting before one could have happened.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(result.current.fetchStatus).toBe("idle");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("useUnreadNotificationCount polls with a 30s refetchInterval", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ count: 0 }), { status: 200 }),
    );

    const { wrapper, queryClient } = createWrapper();
    const { result } = renderHook(() => useUnreadNotificationCount(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const query = queryClient
      .getQueryCache()
      .find({ queryKey: ["notifications", "unread-count"] });
    expect(
      (query?.options as { refetchInterval?: number } | undefined)?.refetchInterval,
    ).toBe(30_000);
  });

  it("useNotificationsList returns the first page's results only (no cursor follow)", async () => {
    const second = { ...NOTIFICATION, id: 2, title: "Another" };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          count: 60,
          next: "/api/notifications/?page=2",
          previous: null,
          results: [NOTIFICATION, second],
        }),
        { status: 200 },
      ),
    );

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useNotificationsList(true), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([NOTIFICATION, second]);
    // D-04: first page only -- the `next` cursor must NOT be followed.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/notifications/", expect.anything());
  });

  it("useMarkNotificationRead POSTs mark-read and invalidates BOTH count and list keys", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(
          JSON.stringify({ ...NOTIFICATION, read_at: "2026-07-15T01:00:00Z" }),
          { status: 200 },
        ),
      );

    const { wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useMarkNotificationRead(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync(1);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/notifications/1/mark-read/",
      expect.objectContaining({ method: "POST" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["notifications", "unread-count"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["notifications", "list"] });
  });

  it("useSendTestNotification surfaces a 429 with err.status for the rate-limit copy", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ code: "rate_limited" }), { status: 429 }),
    );

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useSendTestNotification(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toMatchObject({ status: 429 });
    });
    const err = result.current.error as ApiMutationError;
    expect(err.status).toBe(429);
  });

  it("useTelegramStatus parses the {configured, linked, bot_username} shape", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ configured: true, linked: false, bot_username: "X" }),
        { status: 200 },
      ),
    );

    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useTelegramStatus(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({
      configured: true,
      linked: false,
      bot_username: "X",
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/notifications/telegram/", expect.anything());
  });

  it("link-code and unlink mutations both invalidate the telegram-status key", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: "abc123",
            deep_link: "https://t.me/X?start=abc123",
            expires_at: "2026-07-15T00:15:00Z",
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ linked: false }), { status: 200 }));

    const { wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result: linkCode } = renderHook(() => useCreateTelegramLinkCode(), { wrapper });
    await act(async () => {
      const created = await linkCode.current.mutateAsync();
      expect(created).toEqual({
        code: "abc123",
        deep_link: "https://t.me/X?start=abc123",
        expires_at: "2026-07-15T00:15:00Z",
      });
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/notifications/telegram/link-code/",
      expect.objectContaining({ method: "POST" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["notifications", "telegram-status"],
    });

    invalidateSpy.mockClear();

    const { result: unlink } = renderHook(() => useUnlinkTelegram(), { wrapper });
    await act(async () => {
      await unlink.current.mutateAsync();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/notifications/telegram/unlink/",
      expect.objectContaining({ method: "POST" }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["notifications", "telegram-status"],
    });
  });
});
