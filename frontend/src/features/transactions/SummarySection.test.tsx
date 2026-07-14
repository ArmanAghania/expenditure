import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { TransactionFilters, TransactionSummary } from "../../lib/api/useTransactions";
import { SummarySection } from "./SummarySection";

// ---------------------------------------------------------------------------
// The summary query is module-mocked so each test declares the exact response
// shape (backend 04-06 contract: per-currency maps, positive-magnitude string
// totals, rows pre-sorted largest first).
// ---------------------------------------------------------------------------
const h = vi.hoisted(() => ({
  data: undefined as TransactionSummary | undefined,
  isLoading: false,
  isError: false,
  summaryQuerySpy: vi.fn(),
}));

vi.mock("../../lib/api/useTransactions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useTransactions")>();
  return {
    ...actual,
    useTransactionsSummaryQuery: (filters: TransactionFilters) => {
      h.summaryQuerySpy(filters);
      return { data: h.data, isLoading: h.isLoading, isError: h.isError };
    },
  };
});

const FILTERS: TransactionFilters = { date_from: "2025-03-01", date_to: "2025-03-25" };

function summary(overrides?: Partial<TransactionSummary>): TransactionSummary {
  return {
    spend_by_category: {},
    income_by_source: {},
    ...overrides,
  };
}

function renderSection(filters: TransactionFilters = FILTERS) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <SummarySection filters={filters} />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("SummarySection", () => {
  beforeEach(() => {
    h.data = summary();
    h.isLoading = false;
    h.isError = false;
    h.summaryQuerySpy.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("runs the summary query itself with the filters prop (D-09)", () => {
    renderSection(FILTERS);
    expect(h.summaryQuerySpy).toHaveBeenCalledWith(FILTERS);
  });

  it("renders SEPARATE per-currency groups with formatMoney totals and NO blended total (D-06/D-07)", () => {
    h.data = summary({
      spend_by_category: {
        IRR: [
          { category: 1, name: "Groceries", total: "300000" },
          { category: 2, name: "Rent", total: "100000" },
        ],
        USD: [{ category: 3, name: "Dining", total: "50" }],
      },
    });
    renderSection();

    const spendPanel = screen.getByText(/spending by category/i).closest("div") as HTMLElement;
    expect(spendPanel).toBeInTheDocument();

    // Two currency group headers, each an outlined Chip.
    expect(screen.getByText("IRR")).toBeInTheDocument();
    expect(screen.getByText("USD")).toBeInTheDocument();

    // Every total renders through formatMoney (grouped digits, currency form).
    expect(screen.getByText("IRR 300,000")).toBeInTheDocument();
    expect(screen.getByText("IRR 100,000")).toBeInTheDocument();
    expect(screen.getByText("$50.00")).toBeInTheDocument();

    // NO combined/converted total anywhere: neither the IRR-group sum, nor a
    // cross-currency blend, nor raw un-formatMoney'd interpolations.
    expect(screen.queryByText(/400,000/)).not.toBeInTheDocument(); // 300000+100000
    expect(screen.queryByText(/400,050/)).not.toBeInTheDocument(); // + USD blended
    expect(screen.queryByText("300000")).not.toBeInTheDocument(); // raw {total}
    expect(screen.queryByText("100000")).not.toBeInTheDocument();

    // The income panel is empty in this fixture: its dedicated empty copy shows.
    expect(screen.getByText(/no income in this period\./i)).toBeInTheDocument();
  });

  it("sizes proportion bars against each currency group's own max (largest row = 100%)", () => {
    h.data = summary({
      spend_by_category: {
        IRR: [
          { category: 1, name: "Groceries", total: "300000" },
          { category: 2, name: "Rent", total: "100000" },
        ],
        USD: [{ category: 3, name: "Dining", total: "50" }],
      },
    });
    renderSection();

    const fills = screen.getAllByTestId("proportion-bar-fill");
    expect(fills).toHaveLength(3);
    const widths = fills.map((el) => parseFloat(el.style.width));
    // IRR group: largest (300000) is 100%, 100000 is a third of the GROUP max.
    expect(widths[0]).toBe(100);
    expect(widths[1]).toBeCloseTo(33.33, 1);
    // USD group has its own independent 100% (50 is that group's max).
    expect(widths[2]).toBe(100);
  });

  it("shows the per-panel empty copy when the respective map is empty", () => {
    h.data = summary(); // both maps empty
    renderSection();

    expect(screen.getByText(/no spending in this period\./i)).toBeInTheDocument();
    expect(screen.getByText(/no income in this period\./i)).toBeInTheDocument();
    // Both panel headings stay visible -- the screen structure is stable.
    expect(screen.getByText(/spending by category/i)).toBeInTheDocument();
    expect(screen.getByText(/income by source/i)).toBeInTheDocument();
  });

  it("renders income rows per currency in the income panel (INCOME-02)", () => {
    h.data = summary({
      income_by_source: {
        USD: [
          { income_source: 30, name: "Acme Corp", total: "1200" },
          { income_source: 31, name: "Client X", total: "300.5" },
        ],
      },
    });
    renderSection();

    const incomeHeading = screen.getByText(/income by source/i);
    const incomePanel = incomeHeading.closest(".MuiPaper-root") as HTMLElement;
    expect(within(incomePanel).getByText("Acme Corp")).toBeInTheDocument();
    expect(within(incomePanel).getByText("$1,200.00")).toBeInTheDocument();
    expect(within(incomePanel).getByText("$300.50")).toBeInTheDocument();
    expect(screen.getByText(/no spending in this period\./i)).toBeInTheDocument();
  });

  it("shows panel-level loading and error states distinct from the list's", () => {
    h.data = undefined;
    h.isLoading = true;
    renderSection();
    expect(screen.getAllByRole("progressbar").length).toBeGreaterThan(0);
    expect(screen.queryByText(/no spending in this period\./i)).not.toBeInTheDocument();
  });

  it("shows an error Alert inside the panels on query failure", () => {
    h.data = undefined;
    h.isError = true;
    renderSection();
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/something went wrong\. please try again\./i).length).toBeGreaterThan(0);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
