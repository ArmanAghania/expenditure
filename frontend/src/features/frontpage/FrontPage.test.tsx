import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { NetWorth, NetWorthTrend } from "../../lib/api/useNetWorth";
import type { YearWheelData } from "../../lib/api/useYearWheel";
import type { Upcoming } from "../../lib/api/useUpcoming";
import { formatMoney } from "../../lib/money/formatMoney";
import { FrontPage } from "./FrontPage";

// The merged front page owns every hook; a single set of hoisted stubs feeds them so the four
// scenarios (compose / degrade / reduced-motion / empty) run for real against mocked data. The
// composed sections consume props from the page, so mocking the page's hooks covers the whole tree.
const h = vi.hoisted(() => ({
  net: undefined as NetWorth | undefined,
  nwLoading: false,
  nwError: false,
  trend: undefined as NetWorthTrend | undefined,
  trendError: false,
  yearWheel: undefined as YearWheelData | undefined,
  ywError: false,
  upcoming: undefined as Upcoming | undefined,
  upcomingError: false,
}));

vi.mock("../../lib/api/useNetWorth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useNetWorth")>();
  return {
    ...actual,
    useNetWorthQuery: () => ({ data: h.net, isLoading: h.nwLoading, isError: h.nwError }),
    useNetWorthTrendQuery: () => ({ data: h.trend, isLoading: false, isError: h.trendError }),
    downloadExport: () => Promise.resolve(),
  };
});

vi.mock("../../lib/api/useYearWheel", () => ({
  useYearWheelQuery: () => ({ data: h.yearWheel, isLoading: false, isError: h.ywError }),
}));

vi.mock("../../lib/api/useUpcoming", () => ({
  useUpcomingQuery: () => ({ data: h.upcoming, isLoading: false, isError: h.upcomingError }),
}));

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: "gregorian", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

const FULL_NET: NetWorth = {
  default_currency: "IRR",
  total: "1250000",
  is_stale: false,
  last_successful_fetch_at: null,
  breakdown: [
    { key: "accounts", amount: "900000" },
    { key: "gold", amount: "400000" },
    { key: "chequesPayable", amount: "-50000" },
  ],
};

const FULL_TREND: NetWorthTrend = {
  default_currency: "IRR",
  exact_from: null,
  points: [
    { date: "2026-01-01", value: "1000000", approximate: false },
    { date: "2026-07-01", value: "1250000", approximate: false },
  ],
};

const FULL_WHEEL: YearWheelData = {
  income: [
    "1000000", "1200000", "900000", "1500000", "1100000", "1300000",
    "800000", "1400000", "1000000", "1600000", "1200000", "1700000",
  ],
  spend: [
    "600000", "1300000", "400000", "900000", "1500000", "700000",
    "500000", "1100000", "600000", "1000000", "800000", "1200000",
  ],
  current_month: 5,
  default_currency: "IRR",
};

const FULL_UPCOMING: Upcoming = { expected: {}, overdue: [], upcoming: [] };

function renderPage(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("FrontPage", () => {
  beforeEach(async () => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    await i18n.changeLanguage("en");
    h.net = FULL_NET;
    h.nwLoading = false;
    h.nwError = false;
    h.trend = FULL_TREND;
    h.trendError = false;
    h.yearWheel = FULL_WHEEL;
    h.ywError = false;
    h.upcoming = FULL_UPCOMING;
    h.upcomingError = false;
  });

  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("composes the Masthead + all sections when every hook resolves", () => {
    renderPage(<FrontPage />);
    // Masthead identity title (A).
    expect(screen.getByText("The Ledger Almanac")).toBeInTheDocument();
    // Headline hero figure (B) — the net-worth total re-typeset via formatMoney (also echoed by
    // the composition ledger's gold total row, so ≥1 occurrence).
    expect(screen.getAllByText(formatMoney("1250000", "IRR", "en")).length).toBeGreaterThan(0);
    // YearWheel feature (E) — all 24 figures convertible → the LIVE wheel (role=img graphics),
    // never the a11y fallback table.
    expect(screen.getAllByRole("img").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("yearwheel-fallback")).not.toBeInTheDocument();
    // Composition ledger (F) — a breakdown row label.
    expect(screen.getAllByText(i18n.t("networth:breakdown.accounts")).length).toBeGreaterThan(0);
    // Due band (H) — the "all caught up" empty state (no overdue/upcoming).
    expect(screen.getByTestId("due-empty")).toBeInTheDocument();
  });

  it("degrades the YearWheel to its a11y fallback table on error without crashing the page", () => {
    h.yearWheel = undefined;
    h.ywError = true;
    renderPage(<FrontPage />);
    // The wheel section shows the tabular fallback; the rest of the page still composes.
    expect(screen.getByTestId("yearwheel-fallback")).toBeInTheDocument();
    expect(screen.getByText("The Ledger Almanac")).toBeInTheDocument();
    expect(screen.getAllByText(formatMoney("1250000", "IRR", "en")).length).toBeGreaterThan(0);
  });

  it("renders identical final figures with NO count-up under reduced motion", () => {
    // Override matchMedia so prefersReducedMotion() reads true at call time (per-test override).
    const original = window.matchMedia;
    window.matchMedia = ((query: string) =>
      query.includes("reduce")
        ? ({
            matches: true,
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
          } as unknown as MediaQueryList)
        : original.call(window, query)) as typeof window.matchMedia;
    try {
      renderPage(<FrontPage />);
      // The reduced-motion path renders the SAME net-worth figure, statically (the StatFigure
      // count-up is suppressed → the figure text is the exact formatMoney string immediately).
      expect(screen.getAllByText(formatMoney("1250000", "IRR", "en")).length).toBeGreaterThan(0);
      // The wheel + ledger still render their final state (identical information).
      expect(screen.getAllByText(i18n.t("networth:breakdown.accounts")).length).toBeGreaterThan(0);
    } finally {
      window.matchMedia = original;
    }
  });

  it("shows the networth.empty first-run state when there is nothing to aggregate", () => {
    h.net = {
      default_currency: "IRR",
      total: "0",
      is_stale: false,
      last_successful_fetch_at: null,
      breakdown: [
        { key: "accounts", amount: "0" },
        { key: "gold", amount: "0.00" },
      ],
    };
    renderPage(<FrontPage />);
    expect(screen.getByTestId("frontpage-empty")).toBeInTheDocument();
    expect(screen.getByText(i18n.t("networth:empty.heading"))).toBeInTheDocument();
    // The headline hero figure is NOT rendered in the empty state.
    expect(screen.queryAllByText(formatMoney("1250000", "IRR", "en"))).toHaveLength(0);
  });
});
