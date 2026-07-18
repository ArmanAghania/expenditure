import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { NetWorth, NetWorthTrend } from "../../lib/api/useNetWorth";
import { NetWorthPage } from "./NetWorthPage";

// The page's own composition + the four distinct states (loading / error / empty / populated)
// run for real against mocked hooks. A single mock of the useNetWorth module covers the page's
// useNetWorthQuery, the composed Trend's useNetWorthTrendQuery (stubbed to an empty series so the
// chart shows its own empty message), and the ExportButton's downloadExport.
const h = vi.hoisted(() => ({
  data: undefined as NetWorth | undefined,
  isLoading: false,
  isError: false,
  trend: undefined as NetWorthTrend | undefined,
  downloadExport: vi.fn(() => Promise.resolve()),
}));

vi.mock("../../lib/api/useNetWorth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useNetWorth")>();
  return {
    ...actual,
    useNetWorthQuery: () => ({ data: h.data, isLoading: h.isLoading, isError: h.isError }),
    useNetWorthTrendQuery: () => ({ data: h.trend, isLoading: false, isError: false }),
    downloadExport: () => h.downloadExport(),
  };
});

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: "gregorian", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <NetWorthPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("NetWorthPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.data = undefined;
    h.isLoading = false;
    h.isError = false;
    h.trend = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the loading state", () => {
    h.isLoading = true;
    renderPage();
    expect(screen.getByLabelText(/loading your net worth/i)).toBeInTheDocument();
  });

  it("renders the error state", () => {
    h.isError = true;
    renderPage();
    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();
  });

  it("renders the empty state when there is nothing to aggregate", () => {
    h.data = {
      default_currency: "IRR",
      total: "0",
      is_stale: false,
      last_successful_fetch_at: null,
      breakdown: [{ key: "accounts", amount: "0" }],
    };
    renderPage();
    expect(screen.getByText(/no net worth to show yet/i)).toBeInTheDocument();
  });

  it("renders the populated hero + export in the heading, with a NEGATIVE total in the Attention path", () => {
    h.data = {
      default_currency: "IRR",
      total: "-5000",
      is_stale: false,
      last_successful_fetch_at: null,
      breakdown: [
        { key: "accounts", amount: "3000" },
        { key: "chequesPayable", amount: "-8000" },
      ],
    };
    renderPage();

    // The hero total renders the signed (minus) figure -- never blanked, never clamped to 0.
    expect(screen.getByText("-IRR 5,000")).toBeInTheDocument();
    // The Export button lives in the heading cluster.
    expect(screen.getByRole("button", { name: /export data/i })).toBeInTheDocument();
    // The composition breakdown is composed in (a signed liability row).
    expect(screen.getByText(/cheques to pay/i)).toBeInTheDocument();
  });

  it("renders (never crashes) when the total and every breakdown amount are NULL (missing FX pivot, CR-01)", () => {
    // Backend legitimately emits JSON null for money when a non-IRR user has no
    // freemarket_fx snapshot for their default_currency ("degrade to null, never
    // crash"). The page must render a neutral em-dash placeholder end-to-end --
    // never call a string method on null and white-screen the core net-worth page.
    h.data = {
      default_currency: "USD",
      total: null,
      is_stale: true,
      last_successful_fetch_at: null,
      breakdown: [
        { key: "accounts", amount: null },
        { key: "chequesPayable", amount: null },
      ],
    };
    renderPage();

    // No crash: the page mounted, the hero + breakdown headings are present, and
    // the null money figures render as the neutral em-dash placeholder.
    expect(screen.getByText(/total net worth/i)).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
    // A null-amount row is still shown (unconvertible-but-present), not dropped.
    expect(screen.getByText(/accounts/i)).toBeInTheDocument();
  });
});
