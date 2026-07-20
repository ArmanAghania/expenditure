import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { createAppTheme } from "../../theme";
import { formatMoney } from "../../lib/money/formatMoney";
import type { NetWorthBreakdownRow, NetWorthTrend } from "../../lib/api/useNetWorth";
import { LedgerBand } from "./LedgerBand";

// setup.ts's shared matchMedia stub ALWAYS returns matches:false; a reduce=TRUE case overrides
// it at the LedgerTable stagger helper's CALL time (the settle.test.ts idiom).
function stubReducedMotion(matches: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
}

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>{ui}</LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

const TREND_2: NetWorthTrend = {
  default_currency: "IRR",
  exact_from: null,
  points: [
    { date: "2026-01-01", value: "1000000", approximate: false },
    { date: "2026-02-01", value: "1200000", approximate: false },
  ],
};

const TREND_SHORT: NetWorthTrend = {
  default_currency: "IRR",
  exact_from: null,
  points: [{ date: "2026-02-01", value: "1200000", approximate: false }],
};

afterEach(async () => {
  vi.unstubAllGlobals();
  await i18n.changeLanguage("en");
});

describe("LedgerBand", () => {
  it("renders the composition ledger with a gold border-top total row + the gold-assay gold row", () => {
    const theme = createAppTheme("ltr");
    const breakdown: NetWorthBreakdownRow[] = [
      { key: "accounts", amount: "800000" },
      { key: "gold", amount: "5000000" },
      { key: "chequesPayable", amount: "-200000" },
    ];
    const { container } = renderWithProviders(
      <LedgerBand breakdown={breakdown} defaultCurrency="IRR" trend={TREND_2} trendIsError={false} />,
    );

    // The one gold moment: the total row sits above a gold border-top and carries the summed net worth.
    const totalRow = container.querySelector(".ledger-total-row");
    expect(totalRow).not.toBeNull();
    expect(totalRow).toHaveStyle({ borderTopColor: theme.palette.gold.main });
    expect(screen.getByText(formatMoney("5600000", "IRR", "en"))).toBeInTheDocument();

    // Gold-assay: the breakdown.gold figure is tinted gold (the reserved gold-asset tone).
    const goldFigure = screen.getByText(formatMoney("5000000", "IRR", "en"));
    expect(goldFigure.closest(".figure")).toHaveStyle({ color: theme.palette.gold.main });

    // A negative liability figure renders the leading "-" from the STRING (sign is the message).
    const liability = screen.getByText(formatMoney("-200000", "IRR", "en"));
    expect(liability.textContent).toContain("-");
  });

  it("renders a neutral em-dash for a null breakdown amount and never crashes", () => {
    const breakdown: NetWorthBreakdownRow[] = [
      { key: "accounts", amount: "800000" },
      // A missing FX pivot (CR-01): the row is kept and shows the neutral em-dash, and the summed
      // total degrades to the em-dash too rather than fabricating a partial figure.
      { key: "crypto", amount: null },
    ];
    renderWithProviders(
      <LedgerBand breakdown={breakdown} defaultCurrency="IRR" trend={TREND_2} trendIsError={false} />,
    );
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("renders the ink-line trend chart when there are >=2 points", () => {
    const { container } = renderWithProviders(
      <LedgerBand breakdown={[]} defaultCurrency="IRR" trend={TREND_2} trendIsError={false} />,
    );
    // The shipped InkLineChart composes an @mui/x-charts SVG (ResizeObserver stub gives it a box).
    expect(container.querySelector("svg")).not.toBeNull();
    expect(screen.queryByTestId("trend-empty")).not.toBeInTheDocument();
  });

  it("degrades a short (<2 points) or missing trend to the trend.empty copy (no chart)", () => {
    const short = renderWithProviders(
      <LedgerBand breakdown={[]} defaultCurrency="IRR" trend={TREND_SHORT} trendIsError={false} />,
    );
    expect(screen.getByTestId("trend-empty")).toBeInTheDocument();
    expect(screen.getByTestId("trend-empty").textContent).toBe(i18n.t("networth:trend.empty"));
    short.unmount();

    // A totally missing trend feed degrades the same way (never a blank/crashing chart).
    renderWithProviders(
      <LedgerBand breakdown={[]} defaultCurrency="IRR" trend={undefined} trendIsError={false} />,
    );
    expect(screen.getByTestId("trend-empty")).toBeInTheDocument();
  });

  it("surfaces the shared error idiom when the trend query errors", () => {
    renderWithProviders(
      <LedgerBand breakdown={[]} defaultCurrency="IRR" trend={undefined} trendIsError />,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByTestId("trend-empty")).not.toBeInTheDocument();
  });

  it("under reduced motion renders the ledger rows at their final state (no crash)", () => {
    stubReducedMotion(true);
    const breakdown: NetWorthBreakdownRow[] = [
      { key: "accounts", amount: "800000" },
      { key: "gold", amount: "5000000" },
    ];
    const { container } = renderWithProviders(
      <LedgerBand breakdown={breakdown} defaultCurrency="IRR" trend={TREND_2} trendIsError={false} />,
    );
    // The staggered rows are present at rest (LedgerTable's reduced-motion guard snaps them in).
    expect(screen.getByText(formatMoney("800000", "IRR", "en"))).toBeInTheDocument();
    expect(container.querySelector(".ledger-total-row")).not.toBeNull();
  });
});
