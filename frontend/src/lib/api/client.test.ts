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

  it("WR-02 regression: preserves caller-supplied headers passed as a Headers instance", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    await apiFetch("/api/users/me/settings/", {
      headers: new Headers({ "X-Custom-Header": "custom-value" }),
    });

    const [, init] = fetchMock.mock.calls[0];
    const sentHeaders = new Headers((init as RequestInit).headers);
    expect(sentHeaders.get("X-Custom-Header")).toBe("custom-value");
    expect(sentHeaders.get("Content-Type")).toBe("application/json");
    expect(sentHeaders.get("Authorization")).toBe("Bearer stale-token");
  });

  it("WR-02 regression: preserves caller-supplied headers passed as a tuple array", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    await apiFetch("/api/users/me/settings/", {
      headers: [["X-Custom-Header", "custom-value"]],
    });

    const [, init] = fetchMock.mock.calls[0];
    const sentHeaders = new Headers((init as RequestInit).headers);
    expect(sentHeaders.get("X-Custom-Header")).toBe("custom-value");
    expect(sentHeaders.get("Content-Type")).toBe("application/json");
  });
});
