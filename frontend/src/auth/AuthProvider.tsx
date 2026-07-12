import { useEffect, type ReactNode } from "react";
import { useAuthStore } from "./authStore";

export function AuthProvider({ children }: { children: ReactNode }) {
  const setAuthenticated = useAuthStore((s) => s.setAuthenticated);
  const setUnauthenticated = useAuthStore((s) => s.setUnauthenticated);

  useEffect(() => {
    // Silent refresh on boot: the httpOnly refresh cookie (if any, and if not
    // expired) is sent automatically by the browser -- this is the ONLY way to
    // recover "am I logged in" after a hard page reload, since the access token
    // itself is deliberately never persisted (Phase 1's XSS-mitigation decision).
    fetch("/api/auth/token/refresh/", { method: "POST", credentials: "include" })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setAuthenticated(data.access))
      .catch(() => setUnauthenticated());
  }, [setAuthenticated, setUnauthenticated]);

  return <>{children}</>;
}
