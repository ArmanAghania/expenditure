import { useAuthStore } from "../../auth/authStore";

// Mutation failures carry the response status + parsed body so consumers can
// map machine-readable backend codes -- e.g. the transfer endpoint's
// "same_account"/"currency_mismatch" 400s or the category endpoint's 409
// "in_use" -- to specific copy instead of only the generic error snackbar.
// The rendered copy always comes from i18n keys keyed off the status/code;
// the response body itself is never echoed into the UI.
export type ApiMutationError = Error & { status?: number; body?: unknown };

export async function apiMutationError(message: string, res: Response): Promise<ApiMutationError> {
  const err = new Error(message) as ApiMutationError;
  err.status = res.status;
  err.body = await res.json().catch(() => null);
  return err;
}

async function refreshAccessToken(): Promise<string | null> {
  const res = await fetch("/api/auth/token/refresh/", {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.access as string;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const { accessToken, setAuthenticated, setUnauthenticated } = useAuthStore.getState();

  const withAuth = (token: string | null): RequestInit => {
    // new Headers(init.headers) normalizes ALL valid RequestInit["headers"]
    // shapes (plain object, Headers instance, or [key, value][] tuple array)
    // -- object-spreading init.headers directly (the previous approach)
    // silently drops every entry when a caller passes a Headers instance or
    // tuple array, since spreading only copies own-enumerable properties.
    const headers = new Headers(init.headers);
    // A FormData body must NOT carry an explicit Content-Type: the browser sets
    // `multipart/form-data; boundary=...` itself, and a hard-coded
    // `application/json` strips the boundary so Django's MultiPartParser sees no
    // files (07-RESEARCH Pitfall 1). Only stamp JSON on non-FormData bodies.
    if (!(init.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return {
      ...init,
      credentials: "include",
      headers,
    };
  };

  let response = await fetch(path, withAuth(accessToken));

  if (response.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      setAuthenticated(newToken);
      response = await fetch(path, withAuth(newToken));
    } else {
      setUnauthenticated();
    }
  }

  return response;
}
