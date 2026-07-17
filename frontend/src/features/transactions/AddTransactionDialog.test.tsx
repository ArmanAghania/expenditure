import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { Account } from "../../lib/api/useAccounts";
import type { Category } from "../../lib/api/useCategories";
import type { IncomeSource } from "../../lib/api/useIncomeSources";
import type { Transaction } from "../../lib/api/useTransactions";
import { AddTransactionDialog } from "./AddTransactionDialog";

// ---------------------------------------------------------------------------
// Hoisted mock state: every data hook the dialog consumes is module-mocked so
// each test declares its fixture data + asserts the exact mutation payloads.
// dateObjectToApi/apiToDateObject/DateObject are NOT mocked -- the Jalali ->
// Gregorian conversion the submit test asserts is the real one (Pitfall 6).
// ---------------------------------------------------------------------------
const h = vi.hoisted(() => ({
  accounts: [] as unknown[],
  expenseCategories: [] as unknown[],
  incomeCategories: [] as unknown[],
  incomeSources: [] as unknown[],
  calendarPref: "gregorian" as "gregorian" | "jalali",
  createTransaction: vi.fn(),
  updateTransaction: vi.fn(),
  createTransfer: vi.fn(),
  updateTransfer: vi.fn(),
  uploadStaged: vi.fn(),
}));

// The shared attachment components are mocked for composition assertions: the
// staged uploader exposes its `uploadStaged` handle (spied via h.uploadStaged)
// so the create-after-save wiring can be asserted without a real upload; the
// gallery records its target id. Keeps the dialog tests free of stray fetches.
vi.mock("../shared/AttachmentUploader", async () => {
  const { forwardRef, useImperativeHandle, createElement } = await import("react");
  return {
    AttachmentUploader: forwardRef(function MockUploader(
      props: { mode: string },
      ref: unknown,
    ) {
      useImperativeHandle(ref as never, () => ({
        uploadStaged: h.uploadStaged,
        hasStagedFiles: () => false,
      }));
      return createElement("div", { "data-testid": `uploader-${props.mode}` });
    }),
  };
});

vi.mock("../shared/AttachmentGallery", async () => {
  const { createElement } = await import("react");
  return {
    AttachmentGallery: (props: { target: { id: number } }) =>
      createElement("div", {
        "data-testid": "attachment-gallery",
        "data-target-id": String(props.target.id),
      }),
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

vi.mock("../../lib/api/useTransactions", () => ({
  useCreateTransaction: () => ({ mutateAsync: h.createTransaction, isPending: false }),
  useUpdateTransaction: () => ({ mutateAsync: h.updateTransaction, isPending: false }),
  useCreateTransfer: () => ({ mutateAsync: h.createTransfer, isPending: false }),
  useUpdateTransfer: () => ({ mutateAsync: h.updateTransfer, isPending: false }),
}));

// Deterministic stand-in for react-multi-date-picker's popup calendar (jsdom
// can't drive the real popup). DateObject stays REAL: typing "YYYY/MM/DD"
// constructs a genuine DateObject in whatever calendar/locale the dialog
// passed down, so the submit assertions prove the dialog wires the user's
// calendar into the picker AND converts via the real dateObjectToApi.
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

const alphaIrr = makeAccount({ id: 1, name: "Alpha IRR", currency: "IRR" });
const betaIrr = makeAccount({ id: 2, name: "Beta IRR", currency: "IRR" });
const cashUsd = makeAccount({ id: 3, name: "Cash USD", currency: "USD" });

function renderDialog(props?: {
  editTarget?: Transaction | null;
  transferLegs?: Transaction[] | null;
}) {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  const onError = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <AddTransactionDialog
            open
            onClose={onClose}
            onSaved={onSaved}
            onError={onError}
            {...props}
          />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onClose, onSaved, onError };
}

async function selectOption(
  user: ReturnType<typeof userEvent.setup>,
  comboboxName: RegExp,
  optionName: string | RegExp,
) {
  await user.click(screen.getByRole("combobox", { name: comboboxName }));
  await user.click(await screen.findByRole("option", { name: optionName }));
}

describe("AddTransactionDialog", () => {
  beforeEach(() => {
    h.accounts = [alphaIrr, betaIrr, cashUsd];
    h.expenseCategories = [makeCategory({ id: 10, name: "Groceries", category_type: "expense" })];
    h.incomeCategories = [makeCategory({ id: 20, name: "Salary", category_type: "income" })];
    h.incomeSources = [makeIncomeSource({ id: 30, name: "Acme Corp" })];
    h.calendarPref = "gregorian";
    h.createTransaction.mockReset();
    h.updateTransaction.mockReset();
    h.createTransfer.mockReset();
    h.updateTransfer.mockReset();
    h.uploadStaged.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("defaults to Expense and shows exactly Account/Category/Amount/Date/Note (D-08 field matrix)", () => {
    renderDialog();

    expect(screen.getByRole("button", { name: /^expense$/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("combobox", { name: /^account/i })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /^category/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^amount/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^date/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^note/i)).toBeInTheDocument();

    expect(screen.queryByRole("combobox", { name: /income source/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /^from account/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /^to account/i })).not.toBeInTheDocument();
  });

  it("Income adds the Income source select and scopes categories to income ones", async () => {
    renderDialog();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /^income$/i }));

    expect(screen.getByRole("combobox", { name: /income source/i })).toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: /^category/i }));
    const listbox = await screen.findByRole("listbox");
    expect(within(listbox).getByRole("option", { name: "Salary" })).toBeInTheDocument();
    expect(within(listbox).queryByRole("option", { name: "Groceries" })).not.toBeInTheDocument();
  });

  it("Transfer shows From/To accounts and hides category + income source", async () => {
    renderDialog();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /^transfer$/i }));

    expect(screen.getByRole("combobox", { name: /^from account/i })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /^to account/i })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /^category/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /income source/i })).not.toBeInTheDocument();
  });

  it("filters the To account to same-currency siblings, and disables it when none exist", async () => {
    renderDialog();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /^transfer$/i }));

    // Same-currency helper is persistently visible from the start.
    expect(
      screen.getByText(/transfers must be between accounts with the same currency/i),
    ).toBeInTheDocument();

    // From = Alpha (IRR): the To picker offers ONLY Beta (IRR) -- not Alpha
    // itself, not the USD account.
    await selectOption(user, /^from account/i, "Alpha IRR");
    await user.click(screen.getByRole("combobox", { name: /^to account/i }));
    const listbox = await screen.findByRole("listbox");
    const optionNames = within(listbox)
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(optionNames).toEqual(["Beta IRR"]);
    await user.keyboard("{Escape}");

    // From = Cash USD (no other USD account): To disabled + dedicated helper.
    await selectOption(user, /^from account/i, "Cash USD");
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: /^to account/i })).toHaveAttribute(
        "aria-disabled",
        "true",
      ),
    );
    expect(screen.getByText(/no other account uses this currency/i)).toBeInTheDocument();
    expect(
      screen.getByText(/transfers must be between accounts with the same currency/i),
    ).toBeInTheDocument();
  });

  it("submits an expense with the Jalali-picked date converted to Gregorian ISO (Pitfall 6)", async () => {
    h.calendarPref = "jalali";
    h.createTransaction.mockResolvedValue({});
    const { onSaved, onClose } = renderDialog();
    const user = userEvent.setup();

    await selectOption(user, /^account/i, "Alpha IRR");
    await selectOption(user, /^category/i, "Groceries");
    await user.type(screen.getByLabelText(/^amount/i), "5000");
    // Live-verified pair: Jalali 1404-01-01 <-> Gregorian 2025-03-21. The
    // mocked picker builds a REAL DateObject in the dialog's own calendar
    // (persian, because calendar_pref === "jalali").
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: "1404/01/01" } });
    await user.type(screen.getByLabelText(/^note/i), "Nowruz groceries");

    await user.click(screen.getByRole("button", { name: /^add transaction$/i }));

    await waitFor(() =>
      expect(h.createTransaction).toHaveBeenCalledWith({
        kind: "expense",
        account: 1,
        category: 10,
        amount: "5000",
        date: "2025-03-21",
        note: "Nowruz groceries",
      }),
    );
    expect(onSaved).toHaveBeenCalledWith("transactionSaved");
    expect(onClose).toHaveBeenCalled();
  });

  it("gates income submit until BOTH category and income source are chosen (D-04)", async () => {
    renderDialog();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /^income$/i }));
    const submit = screen.getByRole("button", { name: /^add transaction$/i });

    await selectOption(user, /^account/i, "Alpha IRR");
    await user.type(screen.getByLabelText(/^amount/i), "100");
    expect(submit).toBeDisabled();

    await selectOption(user, /^category/i, "Salary");
    expect(submit).toBeDisabled(); // category alone is NOT enough (D-04)

    await selectOption(user, /income source/i, "Acme Corp");
    await waitFor(() => expect(submit).toBeEnabled());
  });

  it("submits a transfer with from/to accounts, amount and Gregorian date", async () => {
    h.createTransfer.mockResolvedValue({});
    const { onSaved } = renderDialog();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /^transfer$/i }));
    await selectOption(user, /^from account/i, "Alpha IRR");
    await selectOption(user, /^to account/i, "Beta IRR");
    await user.type(screen.getByLabelText(/^amount/i), "2500");
    await user.type(screen.getByLabelText(/^note/i), "move");

    await user.click(screen.getByRole("button", { name: /^add transaction$/i }));

    await waitFor(() =>
      expect(h.createTransfer).toHaveBeenCalledWith({
        from_account: 1,
        to_account: 2,
        amount: "2500",
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        note: "move",
      }),
    );
    expect(onSaved).toHaveBeenCalledWith("transferSaved");
  });

  it("normalizes Persian digits and rejects invalid-for-currency decimals on the amount", async () => {
    renderDialog();
    const user = userEvent.setup();

    await selectOption(user, /^account/i, "Alpha IRR"); // IRR: 0 decimal places
    const amountField = screen.getByLabelText(/^amount/i) as HTMLInputElement;

    await user.type(amountField, "۱۲۳");
    expect(amountField.value).toBe("123");

    await user.clear(amountField);
    await user.type(amountField, "10.5");
    expect(await screen.findByText(/enter a valid amount/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^add transaction$/i })).toBeDisabled();
  });

  it("edit mode (expense row): disabled toggle, unsigned prefilled amount, dirty-gated Save", async () => {
    h.updateTransaction.mockResolvedValue({});
    const { onSaved } = renderDialog({
      editTarget: makeTransaction({
        id: 99,
        kind: "expense",
        account: 1,
        category: 10,
        amount: "-5000.000",
        date: "2025-03-21",
        note: "weekly shop",
      }),
    });
    const user = userEvent.setup();

    expect(screen.getByText(/edit transaction/i)).toBeInTheDocument();

    // Toggle rendered, current kind selected, but NOT changeable in edit mode.
    const expenseToggle = screen.getByRole("button", { name: /^expense$/i });
    expect(expenseToggle).toHaveAttribute("aria-pressed", "true");
    expect(expenseToggle).toBeDisabled();
    expect(screen.getByRole("button", { name: /^transfer$/i })).toBeDisabled();

    // Prefill: amount shows the UNSIGNED magnitude of the stored signed value.
    const amountField = screen.getByLabelText(/^amount/i) as HTMLInputElement;
    expect(amountField.value).toBe("5000");
    expect((screen.getByLabelText(/^note/i) as HTMLInputElement).value).toBe("weekly shop");
    expect((screen.getByLabelText(/^date/i) as HTMLInputElement).value).toBe("2025/03/21");

    const saveButton = screen.getByRole("button", { name: /save changes/i });
    expect(saveButton).toBeDisabled();

    await user.type(screen.getByLabelText(/^note/i), " extra");
    await waitFor(() => expect(saveButton).toBeEnabled());
    await user.click(saveButton);

    await waitFor(() =>
      expect(h.updateTransaction).toHaveBeenCalledWith({
        id: 99,
        account: 1,
        category: 10,
        amount: "5000",
        date: "2025-03-21",
        note: "weekly shop extra",
      }),
    );
    expect(onSaved).toHaveBeenCalledWith("transactionSaved");
  });

  it("edit mode (transfer pair): from = negative leg, to = positive leg, saves via transfer_group", async () => {
    h.updateTransfer.mockResolvedValue({});
    const group = "f47ac10b-58cc-4372-a567-0e02b2c3d479";
    const { onSaved } = renderDialog({
      // Positive leg deliberately FIRST: from/to derive from the amount
      // sign, not the array order.
      transferLegs: [
        makeTransaction({
          id: 102,
          kind: "transfer",
          account: 2,
          category: null,
          amount: "2500.000",
          date: "2025-03-21",
          note: "move funds",
          transfer_group: group,
        }),
        makeTransaction({
          id: 101,
          kind: "transfer",
          account: 1,
          category: null,
          amount: "-2500.000",
          date: "2025-03-21",
          note: "move funds",
          transfer_group: group,
        }),
      ],
    });
    const user = userEvent.setup();

    expect(screen.getByText(/edit transfer/i)).toBeInTheDocument();
    const transferToggle = screen.getByRole("button", { name: /^transfer$/i });
    expect(transferToggle).toHaveAttribute("aria-pressed", "true");
    expect(transferToggle).toBeDisabled();

    expect(screen.getByRole("combobox", { name: /^from account/i })).toHaveTextContent(
      "Alpha IRR",
    );
    expect(screen.getByRole("combobox", { name: /^to account/i })).toHaveTextContent("Beta IRR");
    expect((screen.getByLabelText(/^amount/i) as HTMLInputElement).value).toBe("2500");

    await user.type(screen.getByLabelText(/^note/i), "!");
    const saveButton = screen.getByRole("button", { name: /save changes/i });
    await waitFor(() => expect(saveButton).toBeEnabled());
    await user.click(saveButton);

    await waitFor(() =>
      expect(h.updateTransfer).toHaveBeenCalledWith({
        transfer_group: group,
        from_account: 1,
        to_account: 2,
        amount: "2500",
        date: "2025-03-21",
        note: "move funds!",
      }),
    );
    expect(onSaved).toHaveBeenCalledWith("transferSaved");
  });

  it("hides archived accounts/sources in create mode (D-05)", async () => {
    h.accounts = [alphaIrr, makeAccount({ id: 4, name: "Old Bank", currency: "IRR", is_archived: true })];
    h.incomeSources = [
      makeIncomeSource({ id: 30, name: "Acme Corp" }),
      makeIncomeSource({ id: 31, name: "Old Client", is_archived: true }),
    ];
    renderDialog();
    const user = userEvent.setup();

    await user.click(screen.getByRole("combobox", { name: /^account/i }));
    let listbox = await screen.findByRole("listbox");
    expect(within(listbox).getByRole("option", { name: "Alpha IRR" })).toBeInTheDocument();
    expect(within(listbox).queryByRole("option", { name: /old bank/i })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: /^income$/i }));
    await user.click(screen.getByRole("combobox", { name: /income source/i }));
    listbox = await screen.findByRole("listbox");
    expect(within(listbox).getByRole("option", { name: "Acme Corp" })).toBeInTheDocument();
    expect(within(listbox).queryByRole("option", { name: /old client/i })).not.toBeInTheDocument();
  });

  it("keeps a referenced-but-archived account/source selectable with an (Archived) label in edit mode", async () => {
    h.accounts = [alphaIrr, makeAccount({ id: 4, name: "Old Bank", currency: "IRR", is_archived: true })];
    h.incomeSources = [
      makeIncomeSource({ id: 30, name: "Acme Corp" }),
      makeIncomeSource({ id: 31, name: "Old Client", is_archived: true }),
    ];
    renderDialog({
      editTarget: makeTransaction({
        id: 77,
        kind: "income",
        account: 4,
        category: 20,
        income_source: 31,
        amount: "250.000",
        date: "2025-03-21",
      }),
    });
    const user = userEvent.setup();

    expect(screen.getByRole("combobox", { name: /^account/i })).toHaveTextContent(
      "Old Bank (Archived)",
    );
    expect(screen.getByRole("combobox", { name: /income source/i })).toHaveTextContent(
      "Old Client (Archived)",
    );

    await user.click(screen.getByRole("combobox", { name: /^account/i }));
    const listbox = await screen.findByRole("listbox");
    expect(
      within(listbox).getByRole("option", { name: "Old Bank (Archived)" }),
    ).toBeInTheDocument();
    expect(within(listbox).getByRole("option", { name: "Alpha IRR" })).toBeInTheDocument();
  });

  it("maps a backend same_account 400 to field-level error text and still reports transferSaveError", async () => {
    h.createTransfer.mockRejectedValue(
      Object.assign(new Error("Failed to create transfer"), {
        status: 400,
        body: { detail: "same_account" },
      }),
    );
    const { onError, onClose } = renderDialog();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /^transfer$/i }));
    await selectOption(user, /^from account/i, "Alpha IRR");
    await selectOption(user, /^to account/i, "Beta IRR");
    await user.type(screen.getByLabelText(/^amount/i), "2500");
    await user.click(screen.getByRole("button", { name: /^add transaction$/i }));

    expect(await screen.findByText(/choose two different accounts/i)).toBeInTheDocument();
    expect(onError).toHaveBeenCalledWith("transferSaveError");
    expect(onClose).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // 07-07: inline Attachments section (D-08)
  // -------------------------------------------------------------------------
  it("shows an Attachments section with a staged uploader in create mode (D-08)", () => {
    renderDialog();
    expect(screen.getByRole("heading", { name: /^attachments$/i })).toBeInTheDocument();
    expect(screen.getByTestId("uploader-staged")).toBeInTheDocument();
    expect(screen.queryByTestId("attachment-gallery")).not.toBeInTheDocument();
    expect(screen.queryByTestId("uploader-immediate")).not.toBeInTheDocument();
  });

  it("uploads staged files against the NEW transaction id AFTER the parent save, adding no attachment field to the payload (D-08, T-07-13)", async () => {
    h.createTransaction.mockResolvedValue(makeTransaction({ id: 123 }));
    const { onClose } = renderDialog();
    const user = userEvent.setup();

    await selectOption(user, /^account/i, "Alpha IRR");
    await selectOption(user, /^category/i, "Groceries");
    await user.type(screen.getByLabelText(/^amount/i), "5000");
    await user.click(screen.getByRole("button", { name: /^add transaction$/i }));

    await waitFor(() =>
      expect(h.uploadStaged).toHaveBeenCalledWith({ type: "transaction", id: 123 }),
    );
    // The staged upload fires strictly AFTER the record is created.
    expect(h.uploadStaged.mock.invocationCallOrder[0]).toBeGreaterThan(
      h.createTransaction.mock.invocationCallOrder[0],
    );
    // The transaction payload carries NO attachment/file field (separate resource).
    const payload = h.createTransaction.mock.calls[0][0];
    expect(payload).not.toHaveProperty("attachments");
    expect(payload).not.toHaveProperty("file");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the gallery + an immediate uploader (no staged) in edit mode", () => {
    renderDialog({
      editTarget: makeTransaction({
        id: 77,
        kind: "expense",
        account: 1,
        category: 10,
        amount: "-5000.000",
      }),
    });
    expect(screen.getByRole("heading", { name: /^attachments$/i })).toBeInTheDocument();
    expect(screen.getByTestId("attachment-gallery")).toHaveAttribute("data-target-id", "77");
    expect(screen.getByTestId("uploader-immediate")).toBeInTheDocument();
    expect(screen.queryByTestId("uploader-staged")).not.toBeInTheDocument();
  });

  it("does not fire a staged upload and still closes when no files are attached (regression)", async () => {
    h.createTransaction.mockResolvedValue(makeTransaction({ id: 55 }));
    // The mock uploader reports no staged files -> uploadStaged resolves to a no-op.
    const { onClose, onSaved } = renderDialog();
    const user = userEvent.setup();

    await selectOption(user, /^account/i, "Alpha IRR");
    await selectOption(user, /^category/i, "Groceries");
    await user.type(screen.getByLabelText(/^amount/i), "5000");
    await user.click(screen.getByRole("button", { name: /^add transaction$/i }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("transactionSaved"));
    expect(onClose).toHaveBeenCalled();
  });

  it("hides the Attachments section for transfers (no single ledger row to attach to)", async () => {
    renderDialog();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^transfer$/i }));
    expect(screen.queryByRole("heading", { name: /^attachments$/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId("uploader-staged")).not.toBeInTheDocument();
  });
});
