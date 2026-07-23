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
      // Post Phase-18 (18-03): LoginPage's title is now the almanac Masthead,
      // which renders "Log in" as a MuiTypography-sectionHeading <div> (no
      // heading role), while the CTA is still a button with the same text.
      // Assert the login CTA button -- a uniquely-roled, stable element that
      // confirms the unauthenticated redirect landed on the login page.
      expect(screen.getByRole("button", { name: /log in|ورود/i })).toBeInTheDocument();
    });
  });
});
