import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    // Every client call in this app (AuthProvider's silent refresh, apiFetch's
    // Bearer-token /api/* client, allauthClient.ts's session+CSRF bridge) uses
    // relative paths (e.g. fetch("/api/auth/token/refresh/")) rather than an
    // absolute backend URL, and backend/config/settings/base.py's
    // CORS_ALLOWED_ORIGINS/CORS_ALLOW_CREDENTIALS were configured for a
    // same-origin-via-proxy dev setup, not direct cross-origin browser calls
    // (no CSRF_TRUSTED_ORIGINS is set for cross-origin CSRF, and no
    // VITE_API_BASE_URL-style env var exists anywhere in the frontend). No
    // prior plan (02-01 through 02-06) actually wired a proxy, so every
    // authenticated flow 404'd in a real browser hitting localhost:5173
    // directly -- discovered live during this plan's mandatory browser-driven
    // end-to-end verification.
    //
    // `changeOrigin` is deliberately left at its default (false), NOT a typo:
    // Django 4+'s CSRF middleware checks the browser's `Origin` header against
    // `request.scheme://request.get_host()` (built from the `Host` header it
    // receives) -- rewriting Host to `backend:8000` while the browser still
    // sends `Origin: http://localhost:5173` trips "Origin checking failed -
    // http://localhost:5173 does not match any trusted origins" (also
    // discovered live: every allauth headless POST 403'd with changeOrigin
    // true). Leaving Host as `localhost:5173` (already present in
    // ALLOWED_HOSTS) keeps the request genuinely same-origin from Django's
    // perspective, so no CSRF_TRUSTED_ORIGINS backend change is needed either.
    proxy: {
      "/api": { target: "http://backend:8000" },
      "/_allauth": { target: "http://backend:8000" },
    },
  },
});
