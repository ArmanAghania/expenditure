import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { Account } from "../../lib/api/useAccounts";
import type { Category } from "../../lib/api/useCategories";
import type { IncomeSource } from "../../lib/api/useIncomeSources";
import type { Transaction, TransactionFilters, TransactionPage } from "../../lib/api/useTransactions";
import { TransactionsPage } from "./TransactionsPage";
import { createAppTheme } from "../../theme";
import { formatMoney } from "../../lib/money/formatMoney";

// ---------------------------------------------------------------------------
// The three child components are mocked ONLY for composition assertions (the
// page's own logic -- states, rows, delete-undo, snackbars -- runs for real
// against mocked hooks). Each mock records the props it received; the
// FilterBar mock additionally exposes a button that drives onChange, so the
// filtered-empty transition can be exercised through the page's real state.
// ---------------------------------------------------------------------------
const h = vi.hoisted(() => ({
  accounts: [] as unknown[],
  expenseCategories: [] as unknown[],
  incomeCategories: [] as unknown[],
  incomeSources: [] as unknown[],
  calendarPref: "gregorian" as "gregorian" | "jalali",
  listReturn: {} as Record<string, unknown>,
  summaryReturn: {} as Record<string, unknown>,
  infiniteQuerySpy: vi.fn(),
  fetchNextPage: vi.fn(),
  deleteTransaction: vi.fn(),
  createTransaction: vi.fn(),
  deleteTransfer: vi.fn(),
  createTransfer: vi.fn(),
  filterBarProps: null as Record<string, unknown> | null,
  summaryProps: null as Record<string, unknown> | null,
  dialogProps: null as Record<string, unknown> | null,
  indicatorProps: [] as { target: { type: string; id: number }; summary: unknown[] }[],
}));

vi.mock("../shared/AttachmentIndicator", async () => {
  const { createElement } = await import("react");
  return {
    AttachmentIndicator: (props: {
      target: { type: string; id: number };
      summary: unknown[];
    }) => {
      h.indicatorProps.push(props);
      return createElement("div", {
        "data-testid": "attachment-indicator",
        "data-type": props.target.type,
        "data-id": String(props.target.id),
        "data-count": String(props.summary.length),
      });
    },
  };
});

vi.mock("./FilterBar", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./FilterBar")>();
  const { createElement } = await import("react");
  return {
    ...actual,
    FilterBar: (props: {
      filters: TransactionFilters;
      onChange: (next: TransactionFilters) => void;
      defaultFilters: TransactionFilters;
    }) => {
      h.filterBarProps = props as unknown as Record<string, unknown>;
      return createElement(
        "div",
        { "data-testid": "filter-bar" },
        createElement(
          "button",
          {
            "data-testid": "simulate-filter-change",
            onClick: () => props.onChange({ ...props.filters, account: 1 }),
          },
          "simulate filter change",
        ),
      );
    },
  };
});

vi.mock("./SummarySection", async () => {
  const { createElement } = await import("react");
  return {
    SummarySection: (props: { filters: TransactionFilters }) => {
      h.summaryProps = props as unknown as Record<string, unknown>;
      return createElement("div", { "data-testid": "summary-section" });
    },
  };
});

vi.mock("./AddTransactionDialog", async () => {
  const { createElement } = await import("react");
  return {
    AddTransactionDialog: (props: {
      open: boolean;
      onSaved: (key: string) => void;
      onError: (key: string) => void;
    }) => {
      h.dialogProps = props as unknown as Record<string, unknown>;
      if (!props.open) return null;
      return createElement(
        "div",
        { "data-testid": "transaction-dialog" },
        createElement(
          "button",
          { "data-testid": "dialog-saved", onClick: () => props.onSaved("transactionSaved") },
          "saved",
        ),
        createElement(
          "button",
          { "data-testid": "dialog-error", onClick: () => props.onError("transactionSaveError") },
          "error",
        ),
      );
    },
  };
});

vi.mock("../../lib/api/useTransactions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useTransactions")>();
  return {
    ...actual,
    useTransactionsInfiniteQuery: (filters: TransactionFilters) => {
      h.infiniteQuerySpy(filters);
      return h.listReturn;
    },
    useTransactionsSummaryQuery: () => h.summaryReturn,
    useDeleteTransaction: () => ({ mutateAsync: h.deleteTransaction, isPending: false }),
    useCreateTransaction: () => ({ mutateAsync: h.createTransaction, isPending: false }),
    useDeleteTransfer: () => ({ mutateAsync: h.deleteTransfer, isPending: false }),
    useCreateTransfer: () => ({ mutateAsync: h.createTransfer, isPending: false }),
  };
});

vi.mock("../../lib/api/useAccounts", () => ({
  useAccountsQuery: () => ({ data: h.accounts, isLoading: false, isError: false }),
}));

vi.mock("../../lib/api/useCategories", () => ({
  useCategoriesQuery: (categoryType: "expense" | "income") => ({
    data: categoryType === "income" ? h.incomeCategories : h.expenseCategories,
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("../../lib/api/useIncomeSources", () => ({
  useIncomeSourcesQuery: () => ({ data: h.incomeSources, isLoading: false, isError: false }),
}));

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: h.calendarPref, default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
function makeAccount(overrides: Partial<Account>): Account {
  return {
    id: 1,
    name: "Account",
    currency: "IRR",
    opening_balance: "0",
    current_balance: "0",
    is_archived: false,
    owner: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeCategory(overrides: Partial<Category>): Category {
  return {
    id: 10,
    name: "Category",
    category_type: "expense",
    owner: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeIncomeSource(overrides: Partial<IncomeSource>): IncomeSource {
  return {
    id: 30,
    name: "Source",
    is_archived: false,
    owner: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeTransaction(overrides: Partial<Transaction>): Transaction {
  return {
    id: 99,
    kind: "expense",
    account: 1,
    category: 10,
    income_source: null,
    amount: "-5000.000",
    date: "2025-03-21",
    note: "",
    transfer_group: null,
    transfer_peer_account_name: null,
    owner: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

const TRANSFER_GROUP = "f47ac10b-58cc-4372-a567-0e02b2c3d479";

const expenseRow = makeTransaction({
  id: 101,
  kind: "expense",
  account: 1,
  category: 10,
  amount: "-5000.000",
  date: "2025-03-21",
  note: "weekly",
});
const incomeRow = makeTransaction({
  id: 102,
  kind: "income",
  account: 3,
  category: 20,
  income_source: 30,
  amount: "250.000",
  date: "2025-03-20",
});
const transferOutLeg = makeTransaction({
  id: 103,
  kind: "transfer",
  account: 1,
  category: null,
  amount: "-2500.000",
  date: "2025-03-19",
  note: "move",
  transfer_group: TRANSFER_GROUP,
  transfer_peer_account_name: "Beta IRR",
});
const transferInLeg = makeTransaction({
  id: 104,
  kind: "transfer",
  account: 2,
  category: null,
  amount: "2500.000",
  date: "2025-03-19",
  note: "move",
  transfer_group: TRANSFER_GROUP,
  transfer_peer_account_name: "Alpha IRR",
});

function page(results: Transaction[], next: string | null = null): TransactionPage {
  return { count: results.length, next, previous: null, results };
}

function listReturn(overrides?: Record<string, unknown>): Record<string, unknown> {
  return {
    data: { pages: [page([expenseRow, incomeRow, transferOutLeg, transferInLeg])], pageParams: [null] },
    isLoading: false,
    isError: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: h.fetchNextPage,
    ...overrides,
  };
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <TransactionsPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("TransactionsPage", () => {
  beforeEach(() => {
    h.accounts = [
      makeAccount({ id: 1, name: "Alpha IRR", currency: "IRR" }),
      makeAccount({ id: 2, name: "Beta IRR", currency: "IRR" }),
      makeAccount({ id: 3, name: "Cash USD", currency: "USD" }),
    ];
    h.expenseCategories = [makeCategory({ id: 10, name: "Groceries", category_type: "expense" })];
    h.incomeCategories = [makeCategory({ id: 20, name: "Salary", category_type: "income" })];
    h.incomeSources = [makeIncomeSource({ id: 30, name: "Acme Corp" })];
    h.calendarPref = "gregorian";
    h.listReturn = listReturn();
    // Default: no summary data -> no month-spend hero (the existing suite runs
    // exactly as before). The hero tests below set this per case.
    h.summaryReturn = { data: undefined, isLoading: false, isError: false };
    h.infiniteQuerySpy.mockReset();
    h.fetchNextPage.mockReset();
    h.deleteTransaction.mockReset();
    h.createTransaction.mockReset();
    h.deleteTransfer.mockReset();
    h.createTransfer.mockReset();
    h.filterBarProps = null;
    h.summaryProps = null;
    h.dialogProps = null;
    h.indicatorProps = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("composes heading+CTA, FilterBar, SummarySection and the list in order, feeding ONE filters object to all (D-09)", () => {
    renderPage();

    // The almanac Masthead renders its serif title as a div (component="div"),
    // so it is queried by text rather than by heading role (SP-1 re-skin).
    expect(screen.getByText(/^transactions$/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add transaction/i })).toBeInTheDocument();
    const filterBar = screen.getByTestId("filter-bar");
    const summary = screen.getByTestId("summary-section");
    expect(filterBar).toBeInTheDocument();
    expect(summary).toBeInTheDocument();

    // Section order: FilterBar before SummarySection before the first row.
    expect(
      filterBar.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const firstRow = screen.getByText("Groceries");
    expect(
      summary.compareDocumentPosition(firstRow) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // THE D-09 contract: the identical filters object (same reference)
    // reaches FilterBar, SummarySection, and the infinite list query.
    const listFilters = h.infiniteQuerySpy.mock.calls.at(-1)?.[0];
    expect(listFilters).toBeDefined();
    expect(h.summaryProps?.filters).toBe(listFilters);
    expect(h.filterBarProps?.filters).toBe(listFilters);
    // Default range is Gregorian ISO on both bounds (thisMonthRange output).
    expect((listFilters as TransactionFilters).date_from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((listFilters as TransactionFilters).date_to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("renders kind-styled rows: expense with −, income with + in success color, transfer legs with peer text", () => {
    renderPage();

    // Expense: category name primary, formatMoney'd amount with the − sign.
    expect(screen.getByText("Groceries")).toBeInTheDocument();
    const expenseAmount = screen.getByText("-IRR 5,000");
    expect(expenseAmount).toBeInTheDocument();

    // Income: + prefix, success.main color, income source on the secondary line.
    expect(screen.getByText("Salary")).toBeInTheDocument();
    const incomeAmount = screen.getByText("+$250.00");
    expect(incomeAmount).toBeInTheDocument();
    expect(screen.getByText(/acme corp/i)).toBeInTheDocument();

    // Transfer legs: direction text from the peer name, per leg.
    expect(screen.getByText("Transfer to Beta IRR")).toBeInTheDocument();
    expect(screen.getByText("Transfer from Alpha IRR")).toBeInTheDocument();
    expect(screen.getByText("-IRR 2,500")).toBeInTheDocument();
    expect(screen.getByText("IRR 2,500")).toBeInTheDocument();

    // Kind badge: SwapHoriz on the two transfer rows ONLY.
    expect(screen.getAllByTestId("SwapHorizIcon")).toHaveLength(2);

    // Dates render via apiToDateObject in the user's calendar -- never new Date(iso).
    expect(screen.getByText(/2025\/03\/21/)).toBeInTheDocument();
    expect(screen.getByText(/2025\/03\/20/)).toBeInTheDocument();
  });

  it("shows account chips only while the account filter is unset", async () => {
    renderPage();
    const user = userEvent.setup();

    // "All accounts": every row carries its account-name chip.
    expect(screen.getAllByTestId("account-chip")).toHaveLength(4);

    // Setting an account filter (via FilterBar's onChange) hides the chips.
    await user.click(screen.getByTestId("simulate-filter-change"));
    await waitFor(() => expect(screen.queryAllByTestId("account-chip")).toHaveLength(0));
  });

  it("paginates via Load more: button while hasNextPage, spinner while fetching, nothing when exhausted", async () => {
    h.listReturn = listReturn({ hasNextPage: true });
    renderPage();
    const user = userEvent.setup();

    const loadMore = screen.getByRole("button", { name: /load more/i });
    await user.click(loadMore);
    expect(h.fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it("shows a spinner instead of Load more while the next page is in flight", () => {
    h.listReturn = listReturn({ hasNextPage: true, isFetchingNextPage: true });
    renderPage();
    expect(screen.queryByRole("button", { name: /load more/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole("progressbar").length).toBeGreaterThan(0);
  });

  it("shows nothing below the list when pagination is exhausted", () => {
    h.listReturn = listReturn({ hasNextPage: false });
    renderPage();
    expect(screen.queryByRole("button", { name: /load more/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("renders the four distinct list states with DIFFERENT empty copy (never-used vs filtered)", async () => {
    // 1. Initial loading.
    h.listReturn = listReturn({ data: undefined, isLoading: true });
    const { unmount: unmountLoading } = (() => {
      renderPage();
      return { unmount: () => document.body.replaceChildren() };
    })();
    expect(screen.getByLabelText(/loading transactions/i)).toBeInTheDocument();
    unmountLoading();

    // 2. Error.
    h.listReturn = listReturn({ data: undefined, isError: true });
    renderPage();
    expect(screen.getByRole("alert")).toHaveTextContent(/something went wrong/i);
    document.body.replaceChildren();

    // 3 + 4. Never-used empty (defaults) -> filtered empty (non-default filters).
    h.listReturn = listReturn({ data: { pages: [page([])], pageParams: [null] } });
    renderPage();
    const user = userEvent.setup();

    // Never-used: heading + body + centered CTA; the filtered copy is absent.
    expect(screen.getByText(/no transactions yet/i)).toBeInTheDocument();
    expect(
      screen.getByText(/add your first transaction to start tracking your money\./i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add transaction/i })).toBeInTheDocument();
    expect(screen.queryByText(/no transactions match these filters\./i)).not.toBeInTheDocument();

    // Make filters differ from the defaults: the copy MUST switch.
    await user.click(screen.getByTestId("simulate-filter-change"));
    expect(await screen.findByText(/no transactions match these filters\./i)).toBeInTheDocument();
    expect(screen.queryByText(/no transactions yet/i)).not.toBeInTheDocument();

    // The filtered-empty state offers Clear filters; clicking restores the
    // defaults and therefore the never-used empty state.
    await user.click(screen.getByRole("button", { name: /clear filters/i }));
    expect(await screen.findByText(/no transactions yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/no transactions match these filters\./i)).not.toBeInTheDocument();
  });

  it("opens the dialog with editTarget for an expense row and with BOTH legs for a transfer leg", async () => {
    renderPage();
    const user = userEvent.setup();

    // CTA -> create mode (no targets).
    await user.click(screen.getByRole("button", { name: /add transaction/i }));
    expect(h.dialogProps?.open).toBe(true);
    expect(h.dialogProps?.editTarget ?? null).toBeNull();
    expect(h.dialogProps?.transferLegs ?? null).toBeNull();
    document.body.replaceChildren();

    renderPage();
    // Edit on the expense row -> editTarget is that row.
    const editButtons = screen.getAllByRole("button", { name: /^edit$/i });
    await user.click(editButtons[0]);
    expect(h.dialogProps?.open).toBe(true);
    expect(h.dialogProps?.editTarget).toEqual(expenseRow);
    expect(h.dialogProps?.transferLegs ?? null).toBeNull();
    document.body.replaceChildren();

    renderPage();
    // Edit on the INCOMING transfer leg -> the dialog receives the whole pair
    // (peer found among loaded rows by transfer_group).
    const editAgain = screen.getAllByRole("button", { name: /^edit$/i });
    await user.click(editAgain[3]);
    expect(h.dialogProps?.open).toBe(true);
    expect(h.dialogProps?.editTarget ?? null).toBeNull();
    expect(h.dialogProps?.transferLegs).toEqual(
      expect.arrayContaining([transferOutLeg, transferInLeg]),
    );
    expect((h.dialogProps?.transferLegs as Transaction[]).length).toBe(2);
  });

  it("passes the single loaded leg when the peer is not in any loaded page (documented fallback)", async () => {
    h.listReturn = listReturn({
      data: { pages: [page([transferOutLeg])], pageParams: [null] },
    });
    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    expect(h.dialogProps?.transferLegs).toEqual([transferOutLeg]);
  });

  it("deletes a plain transaction with an undoable Snackbar that re-creates the original", async () => {
    h.deleteTransaction.mockResolvedValue(undefined);
    h.createTransaction.mockResolvedValue({});
    renderPage();
    const user = userEvent.setup();

    const deleteButtons = screen.getAllByRole("button", { name: /^delete$/i });
    await user.click(deleteButtons[0]); // the expense row

    await waitFor(() => expect(h.deleteTransaction).toHaveBeenCalledWith(101));
    expect(await screen.findByText(/transaction deleted/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^undo$/i }));
    await waitFor(() =>
      expect(h.createTransaction).toHaveBeenCalledWith({
        kind: "expense",
        account: 1,
        category: 10,
        amount: "5000.000", // UNSIGNED magnitude of the stored signed value
        date: "2025-03-21",
        note: "weekly",
      }),
    );
  });

  it("deletes a transfer PAIR from either leg and re-creates the pair on Undo", async () => {
    h.deleteTransfer.mockResolvedValue(undefined);
    h.createTransfer.mockResolvedValue({});
    renderPage();
    const user = userEvent.setup();

    // Delete from the INCOMING (positive) leg: still a pair-level delete.
    const deleteButtons = screen.getAllByRole("button", { name: /^delete$/i });
    await user.click(deleteButtons[3]);

    await waitFor(() => expect(h.deleteTransfer).toHaveBeenCalledWith(TRANSFER_GROUP));
    expect(h.deleteTransaction).not.toHaveBeenCalled(); // never a per-leg delete
    expect(await screen.findByText(/transfer deleted/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^undo$/i }));
    await waitFor(() =>
      expect(h.createTransfer).toHaveBeenCalledWith({
        from_account: 1, // negative leg's account
        to_account: 2, // positive leg's account
        amount: "2500.000",
        date: "2025-03-19",
        note: "move",
      }),
    );
  });

  it("shows the generic error Snackbar when an undo fails (try/catch on every undo handler)", async () => {
    h.deleteTransaction.mockResolvedValue(undefined);
    h.createTransaction.mockRejectedValue(new Error("boom"));
    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getAllByRole("button", { name: /^delete$/i })[0]);
    await user.click(await screen.findByRole("button", { name: /^undo$/i }));

    expect(await screen.findByText(/something went wrong\. please try again\./i)).toBeInTheDocument();
  });

  it("shows the delete-error copy when the delete itself fails", async () => {
    h.deleteTransaction.mockRejectedValue(new Error("boom"));
    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getAllByRole("button", { name: /^delete$/i })[0]);
    expect(
      await screen.findByText(/couldn't delete this transaction\. please try again\./i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^undo$/i })).not.toBeInTheDocument();
  });

  it("routes the dialog's onSaved/onError callbacks into success/error Snackbars", async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /add transaction/i }));
    await user.click(screen.getByTestId("dialog-saved"));
    expect(await screen.findByText(/transaction saved/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /add transaction/i }));
    await user.click(screen.getByTestId("dialog-error"));
    expect(
      await screen.findByText(/couldn't save this transaction\. please try again\./i),
    ).toBeInTheDocument();
  });

  it("renders an AttachmentIndicator in each row from the embedded attachments summary (D-09)", () => {
    const withAtt = makeTransaction({
      id: 201,
      kind: "expense",
      account: 1,
      category: 10,
      amount: "-100.000",
      attachments: [{ id: 5, thumbnail_url: "http://x/t.jpg", content_type: "image/jpeg" }],
    });
    const withoutAtt = makeTransaction({
      id: 202,
      kind: "expense",
      account: 1,
      category: 10,
      amount: "-200.000",
      attachments: [],
    });
    h.listReturn = listReturn({
      data: { pages: [page([withAtt, withoutAtt])], pageParams: [null] },
    });
    renderPage();

    const indicators = screen.getAllByTestId("attachment-indicator");
    expect(indicators).toHaveLength(2);

    // A row WITH a summary shows the populated variant (count 1); the target is
    // this row's own id (T-07-08: never a mis-scoped id).
    const populated = indicators.find((n) => n.getAttribute("data-id") === "201")!;
    expect(populated).toHaveAttribute("data-type", "transaction");
    expect(populated).toHaveAttribute("data-count", "1");

    // A row WITHOUT attachments shows the empty/attach affordance (count 0).
    const empty = indicators.find((n) => n.getAttribute("data-id") === "202")!;
    expect(empty).toHaveAttribute("data-count", "0");

    // The indicator receives the row's OWN embedded summary array by reference.
    const populatedProps = h.indicatorProps.find((p) => p.target.id === 201)!;
    expect(populatedProps.summary).toBe(withAtt.attachments);
  });

  it("colors income amounts success.main and transfer-leg amounts text.secondary", () => {
    renderPage();

    const incomeAmount = screen.getByText("+$250.00");
    const transferAmount = screen.getByText("-IRR 2,500");
    const expenseAmount = screen.getByText("-IRR 5,000");

    // Colors track the LIVE almanac theme (v1.1 dark palette, Phase 13): income uses
    // success.main, transfer uses text.secondary (muted), expense uses text.primary
    // (ivory). Derived from the theme so these follow the design system rather than
    // stale v1.0 light-mode hexes — the component's token choices are unchanged.
    const hexToRgb = (hex: string) => {
      const n = parseInt(hex.replace("#", ""), 16);
      return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
    };
    const { palette } = createAppTheme("ltr");
    expect(incomeAmount.closest("p, span, div")).toHaveStyle({ color: hexToRgb(palette.success.main) });
    expect(transferAmount.closest("p, span, div")).toHaveStyle({ color: hexToRgb(palette.text.secondary) });
    expect(expenseAmount.closest("p, span, div")).toHaveStyle({ color: hexToRgb(palette.text.primary) });
  });

  it("renders the month-spend count-up hero for a SINGLE-currency summary (D-05)", () => {
    h.summaryReturn = {
      data: {
        spend_by_category: {
          IRR: [
            { category: 10, name: "Groceries", total: "5000.000" },
            { category: 11, name: "Rent", total: "20000.000" },
          ],
        },
        income_by_source: {},
      },
      isLoading: false,
      isError: false,
    };
    renderPage();

    // 5,000 + 20,000 = 25,000, summed via addDecimals and re-typeset through
    // formatMoney (never Number()); the eyebrow labels it as the month spend.
    expect(screen.getByText(formatMoney("25000.000", "IRR", "en"))).toBeInTheDocument();
    expect(screen.getByText(/this month/i)).toBeInTheDocument();
  });

  it("renders STATIC per-currency subtotals with NO blended figure for a MULTI-currency summary (the guard)", () => {
    h.summaryReturn = {
      data: {
        spend_by_category: {
          IRR: [{ category: 10, name: "Groceries", total: "5000.000" }],
          USD: [{ category: 12, name: "Cloud", total: "30.00" }],
        },
        income_by_source: {},
      },
      isLoading: false,
      isError: false,
    };
    renderPage();

    // Each currency's own subtotal renders separately...
    expect(screen.getByText(formatMoney("5000.000", "IRR", "en"))).toBeInTheDocument();
    expect(screen.getByText(formatMoney("30.00", "USD", "en"))).toBeInTheDocument();
    // ...and there is NO blended single figure -- a naive numeric blend
    // (5000 + 30 = 5030) must never appear in ANY currency (T-17-02-01).
    expect(screen.queryByText(formatMoney("5030.000", "IRR", "en"))).not.toBeInTheDocument();
    expect(screen.queryByText(formatMoney("5030.00", "USD", "en"))).not.toBeInTheDocument();
  });

  it("shows the final month-spend figure immediately under reduced motion (final state)", () => {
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
      h.summaryReturn = {
        data: {
          spend_by_category: { IRR: [{ category: 10, name: "Groceries", total: "5000.000" }] },
          income_by_source: {},
        },
        isLoading: false,
        isError: false,
      };
      renderPage();
      expect(screen.getByText(formatMoney("5000.000", "IRR", "en"))).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });
});
