import "../i18n"; // App itself has no I18nextProvider wrapper -- production relies on
// main.tsx's side-effect import of "./i18n" running before the first render that calls
// useTranslation(); this test imports App directly (bypassing main.tsx), so it must
// perform that same side-effect import itself, or react-i18next's global instance is
// never registered and LocaleProvider's useTranslation() throws.
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import App from "../App";

describe("App composition (integration smoke test)", () => {
  it("redirects /settings to /login when the silent refresh fails (unauthenticated)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 401 }));
    window.history.pushState({}, "", "/settings");

    render(<App />);

    await waitFor(() => {
      // LoginPage renders both an <h4> heading and a CTA button with the same
      // "Log in" text -- getByRole scoped to "heading" disambiguates, since a
      // plain getByText(/log in/i) matches both and throws (Rule 1 fix: the
      // plan's own verbatim assertion under-specified the query).
      expect(screen.getByRole("heading", { name: /log in|ورود/i })).toBeInTheDocument();
    });
  });
});
