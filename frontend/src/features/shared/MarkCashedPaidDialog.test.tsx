import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { Account } from "../../lib/api/useAccounts";
import type { Category } from "../../lib/api/useCategories";
import type { IncomeSource } from "../../lib/api/useIncomeSources";
import type { Cheque } from "../../lib/api/useCheques";
import type { Occurrence, RecurringItem } from "../../lib/api/useRecurring";
import { MarkCashedPaidDialog } from "./MarkCashedPaidDialog";

// ---------------------------------------------------------------------------
// Hoisted mock state: every data + mutation hook the dialog consumes is
// module-mocked so each test declares its fixtures and asserts the EXACT
// transition-endpoint payload. Crucially the transaction hooks are NOT mocked
// (the dialog must never touch /api/transactions/) -- instead we assert the
// cash/pay hooks are the only ones invoked. DateObject/apiDate stay REAL so
// the Jalali<->Gregorian conversion the submit tests assert is genuine.
// ---------------------------------------------------------------------------
const h = vi.hoisted(() => ({
  accounts: [] as unknown[],
  expenseCategories: [] as unknown[],
  incomeCategories: [] as unknown[],
  incomeSources: [] as unknown[],
  calendarPref: "gregorian" as "gregorian" | "jalali",
  cashCheque: vi.fn(),
  payOccurrence: vi.fn(),
  createIncomeSource: vi.fn(),
}));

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
  useCreateIncomeSource: () => ({ mutateAsync: h.createIncomeSource, isPending: false }),
}));

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: h.calendarPref, default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("../../lib/api/useCheques", () => ({
  useCashCheque: () => ({ mutateAsync: h.cashCheque, isPending: false }),
}));

vi.mock("../../lib/api/useRecurring", () => ({
  usePayOccurrence: () => ({ mutateAsync: h.payOccurrence, isPending: false }),
}));

// Deterministic stand-in for react-multi-date-picker's popup calendar (jsdom
// can't drive the real popup). DateObject stays REAL.
vi.mock("react-multi-date-picker", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-multi-date-picker")>();
  const { createElement } = await import("react");
  function MockDatePicker(props: {
    id?: string;
    value?: InstanceType<typeof actual.DateObject> | null;
    onChange: (d: unknown) => void;
    calendar?: unknown;
    locale?: unknown;
    ["aria-label"]?: string;
  }) {
    return createElement("input", {
      id: props.id,
      "aria-label": props["aria-label"] ?? "date",
      value: props.value ? props.value.format("YYYY/MM/DD") : "",
      onChange: (e: { target: { value: string } }) => {
        const [year, month, day] = e.target.value.split("/").map((p) => parseInt(p, 10));
        props.onChange(
          new actual.DateObject({
            calendar: props.calendar as never,
            locale: props.locale as never,
            year,
            month,
            day,
          }),
        );
      },
    });
  }
  return { ...actual, default: MockDatePicker };
});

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

function makeCheque(overrides: Partial<Cheque>): Cheque {
  return {
    id: 500,
    direction: "issued",
    counterparty: "Landlord",
    amount: "5000.000",
    currency: "IRR",
    due_date: "2025-03-21",
    linked_account: 1,
    cheque_number: "",
    bank_name: "",
    note: "",
    status: "pending",
    transaction: null,
    owner: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeItem(overrides: Partial<RecurringItem>): RecurringItem {
  return {
    id: 700,
    kind: "bill",
    name: "Electricity",
    amount: "1200.000",
    currency: "IRR",
    linked_account: 2,
    category: 10,
    start_date: "2025-01-01",
    next_due_date: "2025-03-21",
    installment_count: null,
    is_active: true,
    owner: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeOccurrence(overrides: Partial<Occurrence>): Occurrence {
  return {
    id: 800,
    recurring_item: 700,
    period: "2025-03",
    due_date: "2025-03-21",
    expected_amount: "1200.000",
    status: "unpaid",
    transaction: null,
    ...overrides,
  };
}

const alphaIrr = makeAccount({ id: 1, name: "Alpha IRR", currency: "IRR" });
const betaIrr = makeAccount({ id: 2, name: "Beta IRR", currency: "IRR" });

type Source =
  | { type: "cheque"; cheque: Cheque }
  | { type: "occurrence"; occurrence: Occurrence; item: RecurringItem };

function renderDialog(source: Source) {
  const onClose = vi.fn();
  const onRecorded = vi.fn();
  const onError = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <MarkCashedPaidDialog
            open
            onClose={onClose}
            source={source}
            onRecorded={onRecorded}
            onError={onError}
          />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onClose, onRecorded, onError };
}

async function selectOption(
  user: ReturnType<typeof userEvent.setup>,
  comboboxName: RegExp,
  optionName: string | RegExp,
) {
  await user.click(screen.getByRole("combobox", { name: comboboxName }));
  await user.click(await screen.findByRole("option", { name: optionName }));
}

describe("MarkCashedPaidDialog", () => {
  beforeEach(() => {
    h.accounts = [alphaIrr, betaIrr];
    h.expenseCategories = [makeCategory({ id: 10, name: "Rent", category_type: "expense" })];
    h.incomeCategories = [makeCategory({ id: 20, name: "Rental income", category_type: "income" })];
    h.incomeSources = [makeIncomeSource({ id: 30, name: "Landlord" })];
    h.calendarPref = "gregorian";
    h.cashCheque.mockReset();
    h.payOccurrence.mockReset();
    h.createIncomeSource.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("issued cheque: titled 'Record cashed cheque', prefills amount/account/date, requires an expense category, no income source, primary 'Record payment'", async () => {
    renderDialog({ type: "cheque", cheque: makeCheque({ direction: "issued" }) });

    expect(screen.getByText(/record cashed cheque/i)).toBeInTheDocument();

    // Prefills: amount (unsigned, trimmed), account (linked_account), date.
    expect((screen.getByLabelText(/^amount/i) as HTMLInputElement).value).toBe("5000");
    expect(screen.getByRole("combobox", { name: /^account/i })).toHaveTextContent("Alpha IRR");
    expect((screen.getByLabelText(/^date/i) as HTMLInputElement).value).toBe("2025/03/21");

    // Expense categories only; no income source select for an issued cheque.
    expect(screen.queryByRole("combobox", { name: /income source/i })).not.toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox", { name: /^category/i }));
    const listbox = await screen.findByRole("listbox");
    expect(within(listbox).getByRole("option", { name: "Rent" })).toBeInTheDocument();
    expect(within(listbox).queryByRole("option", { name: "Rental income" })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");

    expect(screen.getByRole("button", { name: /^record payment$/i })).toBeInTheDocument();
  });

  it("received cheque: shows a required Income source prefilled to the matching payer, primary 'Record deposit'", () => {
    renderDialog({
      type: "cheque",
      cheque: makeCheque({ direction: "received", counterparty: "Landlord" }),
    });

    // D-12: income source select present and prefilled from the payer match.
    expect(screen.getByRole("combobox", { name: /income source/i })).toHaveTextContent("Landlord");
    expect(screen.getByRole("button", { name: /^record deposit$/i })).toBeInTheDocument();
  });

  it("received cheque with no matching source: offers an inline 'Create' affordance that creates + selects the source", async () => {
    h.incomeSources = [makeIncomeSource({ id: 30, name: "Someone Else" })];
    h.createIncomeSource.mockResolvedValue(makeIncomeSource({ id: 42, name: "New Payer" }));
    renderDialog({
      type: "cheque",
      cheque: makeCheque({ direction: "received", counterparty: "New Payer" }),
    });
    const user = userEvent.setup();

    // Unselected initially; the create affordance names the payer.
    await user.click(screen.getByRole("combobox", { name: /income source/i }));
    const listbox = await screen.findByRole("listbox");
    const createOption = within(listbox).getByRole("option", { name: /create .*New Payer/i });
    await user.click(createOption);

    await waitFor(() => expect(h.createIncomeSource).toHaveBeenCalledWith({ name: "New Payer" }));
    // The newly created source is selected.
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: /income source/i })).toHaveTextContent(
        "New Payer",
      ),
    );
  });

  it("occurrence: titled 'Record payment', prefills the item's category + expected amount, primary 'Record payment'", () => {
    renderDialog({
      type: "occurrence",
      occurrence: makeOccurrence({ expected_amount: "1200.000" }),
      item: makeItem({ category: 10 }),
    });

    expect(screen.getByRole("heading", { name: /record payment/i })).toBeInTheDocument();
    expect((screen.getByLabelText(/^amount/i) as HTMLInputElement).value).toBe("1200");
    expect(screen.getByRole("combobox", { name: /^category/i })).toHaveTextContent("Rent");
    expect(screen.queryByRole("combobox", { name: /income source/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^record payment$/i })).toBeInTheDocument();
  });

  it("submits a cashed issued cheque via useCashCheque to the transition endpoint (id + confirmed payload), never /api/transactions/", async () => {
    h.cashCheque.mockResolvedValue({});
    const { onRecorded, onClose } = renderDialog({
      type: "cheque",
      cheque: makeCheque({ direction: "issued" }),
    });
    const user = userEvent.setup();

    await selectOption(user, /^category/i, "Rent");
    await user.click(screen.getByRole("button", { name: /^record payment$/i }));

    await waitFor(() =>
      expect(h.cashCheque).toHaveBeenCalledWith({
        id: 500,
        payload: {
          account: 1,
          category: 10,
          amount: "5000",
          date: "2025-03-21",
          note: "",
        },
      }),
    );
    expect(h.payOccurrence).not.toHaveBeenCalled();
    expect(onRecorded).toHaveBeenCalledWith("cheque");
    expect(onClose).toHaveBeenCalled();
  });

  it("submits a paid occurrence via usePayOccurrence with the prefilled item category + expected amount", async () => {
    h.payOccurrence.mockResolvedValue({});
    const { onRecorded } = renderDialog({
      type: "occurrence",
      occurrence: makeOccurrence({ id: 800, expected_amount: "1200.000" }),
      item: makeItem({ category: 10 }),
    });
    const user = userEvent.setup();

    await selectOption(user, /^account/i, "Alpha IRR");
    await user.click(screen.getByRole("button", { name: /^record payment$/i }));

    await waitFor(() =>
      expect(h.payOccurrence).toHaveBeenCalledWith({
        id: 800,
        payload: {
          account: 1,
          category: 10,
          amount: "1200",
          date: "2025-03-21",
          note: "",
        },
      }),
    );
    expect(h.cashCheque).not.toHaveBeenCalled();
    expect(onRecorded).toHaveBeenCalledWith("occurrence");
  });

  it("submits a received cheque as income with the required income_source in the payload", async () => {
    h.cashCheque.mockResolvedValue({});
    renderDialog({
      type: "cheque",
      cheque: makeCheque({ direction: "received", counterparty: "Landlord" }),
    });
    const user = userEvent.setup();

    await selectOption(user, /^category/i, "Rental income");
    await user.click(screen.getByRole("button", { name: /^record deposit$/i }));

    await waitFor(() =>
      expect(h.cashCheque).toHaveBeenCalledWith({
        id: 500,
        payload: {
          account: 1,
          category: 20,
          amount: "5000",
          date: "2025-03-21",
          income_source: 30,
          note: "",
        },
      }),
    );
  });

  it("on a 409 invalid_transition, calls onError('invalidTransition') and closes for a refetch", async () => {
    h.cashCheque.mockRejectedValue(
      Object.assign(new Error("Failed to cash cheque"), {
        status: 409,
        body: { detail: "invalid_transition" },
      }),
    );
    const { onError, onClose, onRecorded } = renderDialog({
      type: "cheque",
      cheque: makeCheque({ direction: "issued" }),
    });
    const user = userEvent.setup();

    await selectOption(user, /^category/i, "Rent");
    await user.click(screen.getByRole("button", { name: /^record payment$/i }));

    await waitFor(() => expect(onError).toHaveBeenCalledWith("invalidTransition"));
    expect(onRecorded).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("on a non-409 error, calls onError('recordError') and keeps the dialog open", async () => {
    h.payOccurrence.mockRejectedValue(
      Object.assign(new Error("boom"), { status: 500, body: {} }),
    );
    const { onError, onClose } = renderDialog({
      type: "occurrence",
      occurrence: makeOccurrence({}),
      item: makeItem({ category: 10 }),
    });
    const user = userEvent.setup();

    await selectOption(user, /^account/i, "Alpha IRR");
    await user.click(screen.getByRole("button", { name: /^record payment$/i }));

    await waitFor(() => expect(onError).toHaveBeenCalledWith("recordError"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("keeps the primary button disabled until every required field is valid", async () => {
    renderDialog({
      type: "cheque",
      cheque: makeCheque({ direction: "received", counterparty: "Unknown" }),
    });
    const user = userEvent.setup();

    const submit = screen.getByRole("button", { name: /^record deposit$/i });
    // Received cheque needs account (prefilled) + category + income source.
    expect(submit).toBeDisabled();

    await selectOption(user, /^category/i, "Rental income");
    expect(submit).toBeDisabled(); // still missing the required income source

    await selectOption(user, /income source/i, "Landlord");
    await waitFor(() => expect(submit).toBeEnabled());
  });
});
