import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { useAuthStore } from "../../auth/authStore";
import { apiFetch } from "./client";

describe("apiFetch", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "stale-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retries once with a new token after a 401, then succeeds", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access: "fresh-token" }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const res = await apiFetch("/api/users/me/settings/");

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(res.status).toBe(200);
    expect(useAuthStore.getState().accessToken).toBe("fresh-token");
  });

  it("surfaces the original 401 if refresh also fails (no infinite retry)", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));

    const res = await apiFetch("/api/users/me/settings/");

    expect(res.status).toBe(401);
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });
});
