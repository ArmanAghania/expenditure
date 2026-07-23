import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { allauthLogin, allauthSignup, allauthVerifyEmail, getCsrfToken } from "./allauthClient";

describe("allauthClient", () => {
  beforeEach(() => {
    document.cookie = "csrftoken=fake-csrf-token";
  });

  afterEach(() => {
    document.cookie = "csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    vi.restoreAllMocks();
  });

  it("getCsrfToken reads the csrftoken cookie directly (no network call)", () => {
    expect(getCsrfToken()).toBe("fake-csrf-token");
  });

  it("allauthLogin posts to the browser-client login endpoint with an X-CSRFToken header", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: 200, data: {}, meta: { is_authenticated: true } }), { status: 200 }),
    );

    const result = await allauthLogin("person@example.com", "correct-password");

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("/_allauth/browser/v1/auth/login");
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      email: "person@example.com",
      password: "correct-password",
    });
    expect((init as RequestInit).headers).toMatchObject({ "X-CSRFToken": "fake-csrf-token" });
  });

  it("allauthLogin reports invalid-credentials when is_authenticated is not true", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: 401, data: {}, meta: { is_authenticated: false } }), { status: 401 }),
    );

    const result = await allauthLogin("person@example.com", "wrong-password");
    expect(result).toEqual({ ok: false, reason: "invalid-credentials" });
  });

  it("allauthLogin reports unverified-email when a nested data.flows carries a verify_email flow (FIX-01)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 401,
          data: { flows: [{ id: "login" }, { id: "verify_email", is_pending: true }] },
          meta: { is_authenticated: false },
        }),
        { status: 401 },
      ),
    );

    const result = await allauthLogin("unverified@example.com", "correct-password");
    expect(result).toEqual({ ok: false, reason: "unverified-email" });
  });

  it("allauthLogin keeps invalid-credentials when flows contain only login/signup (no verify_email — Pitfall 1)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 401,
          data: { flows: [{ id: "login" }, { id: "signup" }] },
          meta: { is_authenticated: false },
        }),
        { status: 401 },
      ),
    );

    const result = await allauthLogin("person@example.com", "wrong-password");
    expect(result).toEqual({ ok: false, reason: "invalid-credentials" });
  });

  it("allauthLogin detects a top-level (un-nested) flows envelope as unverified (envelope-tolerant)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ status: 401, flows: [{ id: "verify_email" }], meta: { is_authenticated: false } }),
        { status: 401 },
      ),
    );

    const result = await allauthLogin("unverified@example.com", "correct-password");
    expect(result).toEqual({ ok: false, reason: "unverified-email" });
  });

  it("allauthLogin reports network when the request throws", async () => {
    document.cookie = "csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await allauthLogin("person@example.com", "correct-password");
    expect(result).toEqual({ ok: false, reason: "network" });
  });

  it("allauthVerifyEmail POSTs the key to the verify endpoint and returns ok on a 200", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: 200, meta: { is_authenticated: false } }), { status: 200 }),
    );

    const result = await allauthVerifyEmail("verification-key-123");

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("/_allauth/browser/v1/auth/email/verify");
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ key: "verification-key-123" });
    expect((init as RequestInit).headers).toMatchObject({ "X-CSRFToken": "fake-csrf-token" });
  });

  it("allauthVerifyEmail returns ok:false on a non-ok response (invalid/expired key)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: 400, errors: [{ code: "invalid" }] }), { status: 400 }),
    );

    const result = await allauthVerifyEmail("expired-key");
    expect(result).toEqual({ ok: false });
  });

  it("allauthVerifyEmail returns ok:false when the request throws", async () => {
    document.cookie = "csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await allauthVerifyEmail("any-key");
    expect(result).toEqual({ ok: false });
  });

  it("allauthSignup treats a pending-email-verification 401 as success", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: 401, data: {}, meta: { is_authenticated: false } }), { status: 401 }),
    );

    const result = await allauthSignup("new@example.com", "s3cure-pw-1");
    expect(result).toEqual({ ok: true });
  });

  it("allauthSignup reports rejected on a real validation error (HTTP 400)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: 400, errors: [{ param: "email", code: "email_taken" }] }), { status: 400 }),
    );

    const result = await allauthSignup("dup@example.com", "s3cure-pw-1");
    expect(result).toEqual({ ok: false, reason: "rejected" });
  });
});
