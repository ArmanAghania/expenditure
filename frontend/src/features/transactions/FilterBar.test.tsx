import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { Account } from "../../lib/api/useAccounts";
import type { Category } from "../../lib/api/useCategories";
import type { TransactionFilters } from "../../lib/api/useTransactions";
import { FilterBar } from "./FilterBar";

// ---------------------------------------------------------------------------
// Hoisted mock state. dateObjectToApi/apiToDateObject/DateObject are NOT
// mocked -- the Jalali -> Gregorian conversion the contract test asserts is
// the real one (Pitfall 6).
// ---------------------------------------------------------------------------
const h = vi.hoisted(() => ({
  accounts: [] as unknown[],
  expenseCategories: [] as unknown[],
  incomeCategories: [] as unknown[],
  calendarPref: "gregorian" as "gregorian" | "jalali",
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

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: h.calendarPref, default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

// Deterministic stand-in for react-multi-date-picker's popup calendar (jsdom
// can't drive the real popup). DateObject stays REAL: typing "YYYY/MM/DD"
// constructs a genuine DateObject in whatever calendar/locale the FilterBar
// passed down, so the contract test proves the bar wires the user's calendar
// into the picker AND converts via the real dateObjectToApi.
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

const DEFAULT_FILTERS: TransactionFilters = {
  date_from: "2025-03-01",
  date_to: "2025-03-25",
};

// Stateful harness: FilterBar's controls are controlled by the filters prop,
// so the harness feeds each onChange back in (exactly what TransactionsPage
// does) while the spy records every emitted filter object.
function Harness({
  initialFilters = DEFAULT_FILTERS,
  defaultFilters = DEFAULT_FILTERS,
  onChangeSpy,
}: {
  initialFilters?: TransactionFilters;
  defaultFilters?: TransactionFilters;
  onChangeSpy: (next: TransactionFilters) => void;
}) {
  const [filters, setFilters] = useState<TransactionFilters>(initialFilters);
  return (
    <FilterBar
      filters={filters}
      defaultFilters={defaultFilters}
      onChange={(next) => {
        onChangeSpy(next);
        setFilters(next);
      }}
    />
  );
}

function renderBar(props?: {
  initialFilters?: TransactionFilters;
  defaultFilters?: TransactionFilters;
}) {
  const onChangeSpy = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <Harness onChangeSpy={onChangeSpy} {...props} />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onChangeSpy };
}

describe("FilterBar", () => {
  beforeEach(() => {
    h.accounts = [
      makeAccount({ id: 1, name: "Alpha IRR", currency: "IRR" }),
      makeAccount({ id: 2, name: "Beta USD", currency: "USD" }),
      makeAccount({ id: 4, name: "Old Bank", currency: "IRR", is_archived: true }),
    ];
    h.expenseCategories = [makeCategory({ id: 10, name: "Groceries", category_type: "expense" })];
    h.incomeCategories = [makeCategory({ id: 20, name: "Salary", category_type: "income" })];
    h.calendarPref = "gregorian";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("emits the GREGORIAN conversion of a Jalali-picked From date (Pitfall 6 contract)", () => {
    h.calendarPref = "jalali";
    const { onChangeSpy } = renderBar();

    // Live-verified pair: Jalali 1404-01-01 <-> Gregorian 2025-03-21. The
    // mocked picker builds a REAL DateObject in the bar's own calendar
    // (persian, because calendar_pref === "jalali"); the emitted filter value
    // MUST be the Gregorian ISO conversion, never the raw Jalali string.
    fireEvent.change(screen.getByLabelText(/^from date/i), { target: { value: "1404/01/01" } });

    expect(onChangeSpy).toHaveBeenCalledTimes(1);
    const emitted = onChangeSpy.mock.calls[0][0] as TransactionFilters;
    expect(emitted.date_from).toBe("2025-03-21");
    // The To-date bound is untouched by a From pick.
    expect(emitted.date_to).toBe(DEFAULT_FILTERS.date_to);
  });

  it("lists All accounts + active accounts only; selecting emits the id, All removes the key", async () => {
    const { onChangeSpy } = renderBar();
    const user = userEvent.setup();

    await user.click(screen.getByRole("combobox", { name: /^account/i }));
    const listbox = await screen.findByRole("listbox");
    const optionNames = within(listbox)
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(optionNames).toEqual(["All accounts", "Alpha IRR", "Beta USD"]); // archived excluded

    await user.click(within(listbox).getByRole("option", { name: "Beta USD" }));
    expect(onChangeSpy).toHaveBeenLastCalledWith({ ...DEFAULT_FILTERS, account: 2 });

    await user.click(screen.getByRole("combobox", { name: /^account/i }));
    await user.click(await screen.findByRole("option", { name: "All accounts" }));
    const lastEmitted = onChangeSpy.mock.calls.at(-1)?.[0] as TransactionFilters;
    expect("account" in lastEmitted).toBe(false);
  });

  it("lists All categories + BOTH category types; min/max amounts are LTR, digit-normalized strings", async () => {
    const { onChangeSpy } = renderBar();
    const user = userEvent.setup();

    await user.click(screen.getByRole("combobox", { name: /^category/i }));
    const listbox = await screen.findByRole("listbox");
    const optionNames = within(listbox)
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(optionNames).toEqual(["All categories", "Groceries", "Salary"]); // both types

    await user.click(within(listbox).getByRole("option", { name: "Groceries" }));
    expect(onChangeSpy).toHaveBeenLastCalledWith({ ...DEFAULT_FILTERS, category: 10 });

    const minField = screen.getByLabelText(/min amount/i) as HTMLInputElement;
    const maxField = screen.getByLabelText(/max amount/i) as HTMLInputElement;
    expect(minField).toHaveAttribute("dir", "ltr");
    expect(maxField).toHaveAttribute("dir", "ltr");

    // Persian keyboard digits normalize to ASCII before entering filter state.
    await user.type(minField, "۵۰۰");
    expect(minField.value).toBe("500");
    let lastEmitted = onChangeSpy.mock.calls.at(-1)?.[0] as TransactionFilters;
    expect(lastEmitted.amount_min).toBe("500");

    await user.type(maxField, "900");
    lastEmitted = onChangeSpy.mock.calls.at(-1)?.[0] as TransactionFilters;
    expect(lastEmitted.amount_max).toBe("900");
    expect(typeof lastEmitted.amount_max).toBe("string");
  });

  // WR-01 (04-REVIEW.md): invalid amount text must NEVER be committed to
  // filter state -- the same object feeds the list + summary queries, and
  // django-filter 400s an unparseable amount_min/amount_max, dropping both
  // panels into their error state mid-typing.
  it("never commits invalid amount text to filter state, but still shows the inline error (WR-01)", async () => {
    const { onChangeSpy } = renderBar();
    const user = userEvent.setup();

    const minField = screen.getByLabelText(/min amount/i) as HTMLInputElement;
    await user.type(minField, "abc");

    // The text stays visible locally, with the inline error helper...
    expect(minField.value).toBe("abc");
    expect(screen.getByText("Enter a valid amount.")).toBeInTheDocument();
    // ...but NO emitted filter object ever carried an amount bound.
    expect(onChangeSpy).not.toHaveBeenCalled();

    // A leading-dot value ("." then ".5") is also wire-invalid: still nothing.
    await user.clear(minField);
    await user.type(minField, ".5");
    expect(minField.value).toBe(".5");
    expect(screen.getByText("Enter a valid amount.")).toBeInTheDocument();
    for (const call of onChangeSpy.mock.calls) {
      expect("amount_min" in (call[0] as TransactionFilters)).toBe(false);
    }
  });

  it("drops a previously-committed bound when the text turns invalid, re-commits when valid again (WR-01)", async () => {
    const { onChangeSpy } = renderBar();
    const user = userEvent.setup();

    // Valid input commits exactly as before.
    const maxField = screen.getByLabelText(/max amount/i) as HTMLInputElement;
    await user.type(maxField, "900");
    let lastEmitted = onChangeSpy.mock.calls.at(-1)?.[0] as TransactionFilters;
    expect(lastEmitted.amount_max).toBe("900");

    // "900." fails the unsigned decimal pattern -- the committed bound is
    // REMOVED from filter state (never sent to the API) while the error shows.
    await user.type(maxField, ".");
    expect(maxField.value).toBe("900.");
    lastEmitted = onChangeSpy.mock.calls.at(-1)?.[0] as TransactionFilters;
    expect("amount_max" in lastEmitted).toBe(false);
    expect(screen.getByText("Enter a valid amount.")).toBeInTheDocument();

    // Completing the decimal re-commits and clears the error.
    await user.type(maxField, "5");
    lastEmitted = onChangeSpy.mock.calls.at(-1)?.[0] as TransactionFilters;
    expect(lastEmitted.amount_max).toBe("900.5");
    expect(screen.queryByText("Enter a valid amount.")).not.toBeInTheDocument();
  });

  it("shows Clear filters only when filters differ from defaults; clicking emits the defaults", async () => {
    const { onChangeSpy } = renderBar();
    const user = userEvent.setup();

    // At the default state: no Clear filters affordance.
    expect(screen.queryByRole("button", { name: /clear filters/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: /^account/i }));
    await user.click(await screen.findByRole("option", { name: "Alpha IRR" }));

    const clearButton = await screen.findByRole("button", { name: /clear filters/i });
    await user.click(clearButton);

    expect(onChangeSpy).toHaveBeenLastCalledWith(DEFAULT_FILTERS);
    // Back at defaults: the button disappears again.
    expect(screen.queryByRole("button", { name: /clear filters/i })).not.toBeInTheDocument();
  });
});
