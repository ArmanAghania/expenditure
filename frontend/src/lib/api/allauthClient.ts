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

export type LoginResult = { ok: true } | { ok: false; reason: "invalid-credentials" | "network" };

export async function allauthLogin(email: string, password: string): Promise<LoginResult> {
  // Full endpoint posted to: /_allauth/browser/v1/auth/login
  try {
    const res = await postJson("/auth/login", { email, password });
    const data = await res.json().catch(() => null);
    // Success = HTTP 200 AND meta.is_authenticated === true (allauth's
    // AuthenticationResponse). Wrong password, unverified email, or any
    // pending stage all report is_authenticated: false -- UI-SPEC defines a
    // single generic auth-failure message, so this function does not
    // distinguish those cases further.
    if (res.ok && data?.meta?.is_authenticated === true) return { ok: true };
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
