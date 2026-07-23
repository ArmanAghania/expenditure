import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18n from "../i18n";
import { LocaleProvider } from "../features/locale/LocaleProvider";
import { useAuthStore } from "../auth/authStore";
import { AppBar } from "./AppBar";

function renderAppBar(onMenuClick?: () => void) {
  // The bell mounts inside the authenticated fragment and immediately runs its
  // unread-count + settings queries, so AppBar needs a QueryClientProvider.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>
          <MemoryRouter><AppBar onMenuClick={onMenuClick} /></MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("AppBar", () => {
  beforeEach(() => {
    // Keep the bell's queries quiet so assertions stay stable: 0 unread -> the badge is
    // hidden and the bell label is the zero form.
    vi.spyOn(globalThis, "fetch").mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/users/me/settings/")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              locale: "en",
              calendar_pref: "gregorian",
              default_currency: "IRR",
              gamification_enabled: true,
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ count: 0 }), { status: 200 }));
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows only the language toggle when unauthenticated", () => {
    useAuthStore.setState({ accessToken: null, status: "unauthenticated" });
    renderAppBar();
    expect(screen.getByRole("button", { name: "EN" })).toBeInTheDocument();
    // No authenticated chrome: no hamburger, no account menu, no bell.
    expect(screen.queryByLabelText(/open navigation/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Open menu")).not.toBeInTheDocument();
  });

  it("hides the notification bell when unauthenticated", () => {
    useAuthStore.setState({ accessToken: null, status: "unauthenticated" });
    renderAppBar();
    expect(screen.queryByRole("button", { name: "Notifications" })).not.toBeInTheDocument();
  });

  it("shows the mobile hamburger (nav drawer opener) when authenticated", () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    renderAppBar();
    expect(screen.getByLabelText(/open navigation/i)).toBeInTheDocument();
  });

  it("shows the notification bell when authenticated", () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    renderAppBar();
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("the hamburger calls onMenuClick to open the nav drawer", async () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    const onMenuClick = vi.fn();
    const user = userEvent.setup();
    renderAppBar(onMenuClick);
    await user.click(screen.getByLabelText(/open navigation/i));
    expect(onMenuClick).toHaveBeenCalledTimes(1);
  });

  it("the account menu holds ONLY Settings + Sign out (destinations moved to the rail)", async () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    const user = userEvent.setup();
    renderAppBar();
    // The account menu opener carries the settingsMenuLabel ("Open menu").
    await user.click(screen.getByLabelText("Open menu"));
    const items = screen.getAllByRole("menuitem").map((el) => el.textContent);
    expect(items).toEqual(["Settings", "Sign out"]);
    // Destinations are no longer in the AppBar — they live in the NavRail now.
    expect(screen.queryByText("Transactions")).not.toBeInTheDocument();
    expect(screen.queryByText("Net worth")).not.toBeInTheDocument();
    expect(screen.queryByText("Achievements")).not.toBeInTheDocument();
  });
});
