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

// Default settings response for the mocked fetch. `gamification_enabled` drives the
// conditionally-rendered Achievements nav item (12-09 / D-05): ON shows it, OFF hides it.
let gamificationEnabled = true;

function renderAppBar() {
  // The bell mounts inside the authenticated fragment and immediately runs its
  // unread-count + settings queries, so AppBar now needs a QueryClientProvider.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>
          <MemoryRouter><AppBar /></MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("AppBar", () => {
  beforeEach(() => {
    gamificationEnabled = true;
    // Keep the bell's queries quiet so existing assertions stay stable: 0
    // unread -> the badge is hidden and the bell label is the zero form.
    vi.spyOn(globalThis, "fetch").mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/users/me/settings/")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              locale: "en",
              calendar_pref: "gregorian",
              default_currency: "IRR",
              gamification_enabled: gamificationEnabled,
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
    expect(screen.queryByLabelText(/open menu/i)).not.toBeInTheDocument();
  });

  it("hides the notification bell when unauthenticated", () => {
    useAuthStore.setState({ accessToken: null, status: "unauthenticated" });
    renderAppBar();
    expect(screen.queryByRole("button", { name: "Notifications" })).not.toBeInTheDocument();
  });

  it("shows the hamburger nav menu icon when authenticated", () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    renderAppBar();
    expect(screen.getByLabelText(/open menu/i)).toBeInTheDocument();
  });

  it("shows the notification bell when authenticated", () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    renderAppBar();
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("renders the bell before the hamburger within the authenticated fragment", () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    renderAppBar();
    const buttons = screen.getAllByRole("button");
    const names = buttons.map((b) => b.getAttribute("aria-label") ?? b.textContent);
    expect(names.indexOf("Notifications")).toBeLessThan(names.indexOf("Open menu"));
  });

  it("opening the nav menu shows all items in the UI-SPEC §1 contract order", async () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    const user = userEvent.setup();
    renderAppBar();
    await user.click(screen.getByLabelText(/open menu/i));
    // The Achievements item is conditionally rendered once the settings query resolves
    // (gamification_enabled ON) -- wait for it before snapshotting the order.
    await screen.findByText("Achievements");
    const items = screen.getAllByRole("menuitem").map((el) => el.textContent);
    // Phase 6 (06-12) adds Dashboard (the authenticated landing surface) first,
    // and Cheques + Recurring immediately after Transactions, per UI-SPEC §1.
    // Phase 8 (08-08) adds Assets immediately after Accounts, per 08-UI-SPEC §1.
    // Phase 10 (10-07) adds Net worth immediately after Dashboard -- the core-payoff
    // overview at the top of the financial screens, per 10-UI-SPEC §1.
    // Phase 11 (11-08) adds Goals then Spend forecast immediately after Net worth --
    // the forward-looking financial screens, per 11-UI-SPEC §1.
    // Phase 12 (12-09) adds Achievements immediately after Spend forecast, gated on the
    // gamification opt-out (D-05), per 12-UI-SPEC §1.
    expect(items).toEqual([
      "Dashboard",
      "Net worth",
      "Goals",
      "Spend forecast",
      "Achievements",
      "Transactions",
      "Cheques",
      "Recurring",
      "Accounts",
      "Assets",
      "Categories",
      "Income sources",
      "Settings",
      "Sign out",
    ]);
  });

  it("hides the Achievements nav item when the gamification opt-out is OFF (D-05)", async () => {
    gamificationEnabled = false;
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    const user = userEvent.setup();
    renderAppBar();
    await user.click(screen.getByLabelText(/open menu/i));
    // Settings resolve to gamification_enabled=false -> the item never appears. Wait for
    // a stable inherited item, then assert Achievements is absent.
    await screen.findByText("Spend forecast");
    expect(screen.queryByText("Achievements")).not.toBeInTheDocument();
  });
});
