import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import i18n from "../i18n";
import { LocaleProvider } from "../features/locale/LocaleProvider";
import { NavRail } from "./NavRail";

// Navigate is spied so a row click can be asserted without a real history push.
// MemoryRouter + useLocation stay the real implementations (spread from actual) so the
// path-prefix active-lit match is exercised against a genuine location.
const navigateMock = vi.fn();
vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return { ...actual, useNavigate: () => navigateMock };
});

// The gamification opt-out (D-05) gates the Achievements row. Mocked so each test can
// flip it without a fetch round-trip (the AppBar analog reads the same query).
let gamificationEnabled = true;
vi.mock("../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({ data: { gamification_enabled: gamificationEnabled } }),
}));

function renderRail(
  { path = "/", mobileOpen = false, onClose = () => {} } = {},
) {
  return render(
    <I18nextProvider i18n={i18n}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[path]}>
          <NavRail mobileOpen={mobileOpen} onClose={onClose} />
        </MemoryRouter>
      </LocaleProvider>
    </I18nextProvider>,
  );
}

// Every unconditional destination label (reused i18n, per the UI-SPEC destination list).
const UNCONDITIONAL = [
  "Dashboard",
  "Transactions",
  "Cheques",
  "Recurring",
  "Accounts",
  "Assets",
  "Categories",
  "Income sources",
  "Goals",
  "Spend forecast",
];

describe("NavRail", () => {
  beforeEach(() => {
    gamificationEnabled = true;
    navigateMock.mockClear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders every unconditional destination row with its reused i18n label", () => {
    renderRail();
    for (const label of UNCONDITIONAL) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it("hides the Achievements row when gamification_enabled is false, shows it when true", () => {
    gamificationEnabled = false;
    const { unmount } = renderRail();
    expect(screen.queryAllByText("Achievements")).toHaveLength(0);
    unmount();

    gamificationEnabled = true;
    renderRail();
    expect(screen.getAllByText("Achievements").length).toBeGreaterThan(0);
  });

  it("lights the current route with aria-current='page' (path-prefix match) and no other row", () => {
    renderRail({ path: "/transactions" });
    const current = Array.from(
      document.querySelectorAll('[aria-current="page"]'),
    );
    expect(current.length).toBeGreaterThan(0);
    // Only the Transactions row is lit — the Dashboard ("/") row must NOT match under
    // the path-prefix rule (to === "/" only matches exactly).
    for (const el of current) {
      expect(el.textContent).toContain("Transactions");
      expect(el.textContent).not.toContain("Dashboard");
    }
  });

  it("navigates and closes the mobile drawer when a row is selected", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderRail({ path: "/", mobileOpen: true, onClose });
    // The temporary (mobile) Drawer is a Modal — role="presentation" scopes the click
    // to it, away from the permanent rail's duplicate rows.
    const drawer = screen.getByRole("presentation");
    await user.click(within(drawer).getByRole("button", { name: /Transactions/ }));
    expect(navigateMock).toHaveBeenCalledWith("/transactions");
    expect(onClose).toHaveBeenCalled();
  });
});
