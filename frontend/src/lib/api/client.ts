import { useAuthStore } from "../../auth/authStore";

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

  const withAuth = (token: string | null): RequestInit => ({
    ...init,
    credentials: "include",
    headers: {
      ...(init.headers ?? {}),
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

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
