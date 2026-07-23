// django-allauth headless "browser" client (session + CSRF) bridge.
//
// This is NOT the same auth mechanism as apiFetch()'s Bearer-token /api/*
// calls (Plan 02-05). allauth's browser client is deliberately session+CSRF
// based (backend/apps/users/auth_views.py's module docstring: "no other
// /api/* endpoint ever accepts session auth"). Only AFTER a successful
// login/signup here do we mint a SimpleJWT pair via POST /api/auth/token/
// (IssueJWTFromSessionView) -- from that point on, every request uses
// apiFetch()'s Bearer-token flow instead.
//
// CSRF: allauth.headless.internal.decorators.browser_view is NOT
// csrf_exempt (unlike the "app" client) -- Django's CsrfViewMiddleware
// enforces the standard X-CSRFToken-header-must-match-csrftoken-cookie rule
// on every unsafe (POST) request to /_allauth/browser/v1/*. The cookie is
// only set once a headless browser view has actually run (get_token() is
// called on every request inside browser_view's wrapper, GET included) --
// so this module primes the cookie with a harmless GET before the first POST.
//
// IssueJWTFromSessionView (POST /api/auth/token/) ALSO requires this same
// header: it uses DRF's SessionAuthentication, which independently enforces
// Django's CSRF check via enforce_csrf(request) on every session-
// authenticated POST. getCsrfToken() is exported so LoginPage.tsx's
// one-time bootstrap call to that endpoint can attach it directly --
// apiFetch() (Plan 02-05's Bearer-token client) deliberately never attaches
// an X-CSRFToken header, so it must not be used for that one call (this is
// exactly the bug this plan's revision fixes: every real login was 403ing
// at that step).

const ALLAUTH_BASE = "/_allauth/browser/v1";

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/** Reads the `csrftoken` cookie set by allauth headless's browser_view (or by
 * ensureCsrfCookie()'s priming GET below). Exported so any caller outside this
 * module -- currently only LoginPage.tsx's post-login /api/auth/token/ bridge
 * call -- can attach a matching X-CSRFToken header without duplicating the
 * cookie-reading logic. */
export function getCsrfToken(): string | null {
  return readCookie("csrftoken");
}

async function ensureCsrfCookie(): Promise<string> {
  const existing = readCookie("csrftoken");
  if (existing) return existing;
  // GET /auth/session always runs through browser_view, which calls
  // get_token(request) and sets the csrftoken cookie on the response --
  // this works whether or not a session already exists.
  await fetch(`${ALLAUTH_BASE}/auth/session`, { method: "GET", credentials: "include" });
  const token = readCookie("csrftoken");
  if (!token) throw new Error("Failed to acquire CSRF cookie from allauth headless.");
  return token;
}

async function postJson(path: string, body: unknown): Promise<Response> {
  const csrftoken = await ensureCsrfCookie();
  return fetch(`${ALLAUTH_BASE}${path}`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRFToken": csrftoken,
    },
    body: JSON.stringify(body),
  });
}

export type LoginResult =
  | { ok: true }
  | { ok: false; reason: "unverified-email" | "invalid-credentials" | "network" };

export async function allauthLogin(email: string, password: string): Promise<LoginResult> {
  // Full endpoint posted to: /_allauth/browser/v1/auth/login
  try {
    const res = await postJson("/auth/login", { email, password });
    const data = await res.json().catch(() => null);
    // Success = HTTP 200 AND meta.is_authenticated === true (allauth's
    // AuthenticationResponse).
    if (res.ok && data?.meta?.is_authenticated === true) return { ok: true };
    // FIX-01: distinguish an unverified email (correct password, but the
    // account is stuck in the verify_email pending stage) from wrong
    // credentials. VERIFIED against django-allauth 65.18.0: an unverified
    // login returns 401 with a `flows` array that INCLUDES
    // { id: "verify_email", is_pending: true }. That array ALSO always
    // carries {id:"login"} and {id:"signup"} for any unauthenticated
    // response, so we MUST match the verify_email id specifically -- never
    // flows.length > 0 (Pitfall 1). The envelope nesting is read
    // tolerantly (data.data.flows vs data.flows) so we stay correct
    // regardless of allauth's envelope shape.
    //
    // Resend = simply re-call allauthLogin(email, password): allauth
    // auto-sends the verification email at login. There is NO backend
    // change here, no non-existent "supports resend" allauth setting flag
    // (it is a no-op), and no separate code-only resend endpoint (409 for
    // link-based verification).
    const flows: unknown = Array.isArray(data?.data?.flows)
      ? data.data.flows
      : Array.isArray(data?.flows)
        ? data.flows
        : [];
    if ((flows as { id?: string }[]).some((f) => f.id === "verify_email")) {
      return { ok: false, reason: "unverified-email" };
    }
    return { ok: false, reason: "invalid-credentials" };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export type SignupResult = { ok: true } | { ok: false; reason: "rejected" | "network" };

export async function allauthSignup(email: string, password: string): Promise<SignupResult> {
  // Full endpoint posted to: /_allauth/browser/v1/auth/signup
  try {
    const res = await postJson("/auth/signup", { email, password });
    // allauth's SignupView only returns AuthenticationResponse (200 or 401,
    // never carrying an `errors` array) once input.try_save() has actually
    // created the account -- a genuine validation rejection (duplicate
    // email, weak password, etc.) short-circuits earlier as HTTP 400 with an
    // `errors` array attached (ErrorResponse), before the account exists.
    // Because ACCOUNT_EMAIL_VERIFICATION="mandatory" (config/settings/base.py),
    // a freshly created account is normally NOT immediately fully
    // authenticated -- so "account created" (ok: true) intentionally does
    // NOT require is_authenticated === true the way login does.
    if (res.status === 400) return { ok: false, reason: "rejected" };
    if (res.ok || res.status === 401) return { ok: true };
    return { ok: false, reason: "network" };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/**
 * FIX-01 verify-email landing helper. Consumed by the new /verify-email/:key
 * route. POSTs the emailed key to allauth's existing verify endpoint through
 * the same CSRF-primed postJson (ensureCsrfCookie + X-CSRFToken) -- no second
 * CSRF path, no backend change. res.ok maps straight to { ok }.
 */
export async function allauthVerifyEmail(key: string): Promise<{ ok: boolean }> {
  // Full endpoint posted to: /_allauth/browser/v1/auth/email/verify
  try {
    const res = await postJson("/auth/email/verify", { key });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}
