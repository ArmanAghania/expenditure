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

  // Phase 7 (07-RESEARCH Pitfall 1): a FormData body MUST NOT carry an explicit
  // Content-Type header -- the browser sets `multipart/form-data; boundary=...`
  // itself, and a hard-coded `application/json` strips the boundary so Django's
  // MultiPartParser sees no files. JSON bodies keep application/json; both keep
  // the bearer and the 401->refresh->retry path.
  it("omits Content-Type for a FormData body so the browser sets the multipart boundary", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const fd = new FormData();
    fd.append("file", new Blob(["x"], { type: "image/png" }), "receipt.png");
    await apiFetch("/api/attachments/", { method: "POST", body: fd });

    const [, init] = fetchMock.mock.calls[0];
    const sentHeaders = new Headers((init as RequestInit).headers);
    expect(sentHeaders.get("Content-Type")).toBeNull();
    expect(sentHeaders.get("Authorization")).toBe("Bearer stale-token");
  });

  it("still sets application/json + Authorization for a non-FormData (JSON) body", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    await apiFetch("/api/attachments/", {
      method: "POST",
      body: JSON.stringify({ hello: "world" }),
    });

    const [, init] = fetchMock.mock.calls[0];
    const sentHeaders = new Headers((init as RequestInit).headers);
    expect(sentHeaders.get("Content-Type")).toBe("application/json");
    expect(sentHeaders.get("Authorization")).toBe("Bearer stale-token");
  });

  it("preserves the 401->refresh->retry path for a FormData upload (body re-submits)", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access: "fresh-token" }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 1 }), { status: 201 }));

    const fd = new FormData();
    fd.append("file", new Blob(["x"], { type: "image/png" }), "receipt.png");
    const res = await apiFetch("/api/attachments/", { method: "POST", body: fd });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(res.status).toBe(201);
    // The retried upload still carries no Content-Type and the fresh bearer.
    const [, retryInit] = fetchMock.mock.calls[2];
    const retryHeaders = new Headers((retryInit as RequestInit).headers);
    expect(retryHeaders.get("Content-Type")).toBeNull();
    expect(retryHeaders.get("Authorization")).toBe("Bearer fresh-token");
  });
});
