import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { Occurrence, RecurringItem } from "../../lib/api/useRecurring";
import { RecurringPage } from "./RecurringPage";

// ---------------------------------------------------------------------------
// The page's own logic -- kind badges, Accordions, the kind filter, the
// distinct states, the hard-confirm delete (DestructiveConfirmDialog, no Undo),
// and the completed-item treatment -- runs for real against mocked hooks. The
// DestructiveConfirmDialog renders for real. OccurrenceList runs for real (it is the tested
// occurrence rendering + overdue-at-read logic); only the shared confirm
// dialog and the add/edit dialog are stubbed so we can assert the page/list
// OPENS the right dialog with the right props without wiring their data hooks.
// ---------------------------------------------------------------------------
const h = vi.hoisted(() => ({
  items: [] as RecurringItem[],
  occurrencesByItem: {} as Record<number, Occurrence[]>,
  calendarPref: "gregorian" as "gregorian" | "jalali",
  deleteItem: vi.fn(),
  createItem: vi.fn(),
  refetch: vi.fn(),
  markPaidProps: null as Record<string, unknown> | null,
  addProps: null as Record<string, unknown> | null,
}));

vi.mock("../../lib/api/useRecurring", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useRecurring")>();
  return {
    ...actual,
    useRecurringItemsQuery: () => ({ data: h.items, isLoading: false, isError: false }),
    useOccurrencesQuery: (id: number) => ({
      data: h.occurrencesByItem[id] ?? [],
      isLoading: false,
      isError: false,
      refetch: h.refetch,
    }),
    useCreateRecurringItem: () => ({ mutateAsync: h.createItem, isPending: false }),
    useDeleteRecurringItem: () => ({ mutateAsync: h.deleteItem, isPending: false }),
  };
});

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: h.calendarPref, default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("./AddRecurringDialog", async () => {
  const { createElement } = await import("react");
  return {
    AddRecurringDialog: (props: { open: boolean }) => {
      h.addProps = props as unknown as Record<string, unknown>;
      return props.open ? createElement("div", { "data-testid": "add-recurring-dialog" }) : null;
    },
  };
});

vi.mock("../shared/MarkCashedPaidDialog", async () => {
  const { createElement } = await import("react");
  return {
    MarkCashedPaidDialog: (props: { open: boolean }) => {
      h.markPaidProps = props as unknown as Record<string, unknown>;
      return props.open ? createElement("div", { "data-testid": "mark-paid-dialog" }) : null;
    },
  };
});

function makeItem(overrides: Partial<RecurringItem>): RecurringItem {
  return {
    id: 1,
    kind: "bill",
    name: "Rent",
    amount: "5000.000",
    currency: "IRR",
    linked_account: 2,
    category: 3,
    start_date: "2026-01-01",
    next_due_date: "2026-08-01",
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
    id: 10,
    recurring_item: 1,
    period: "2026-08",
    due_date: "2999-01-01", // far future -> not overdue unless overridden
    expected_amount: "5000.000",
    status: "unpaid",
    transaction: null,
    ...overrides,
  };
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <RecurringPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("RecurringPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.items = [];
    h.occurrencesByItem = {};
    h.markPaidProps = null;
    h.addProps = null;
    h.deleteItem.mockReset().mockResolvedValue(undefined);
    h.createItem.mockReset().mockResolvedValue(undefined);
    h.refetch.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders items with kind badges as Accordions", () => {
    h.items = [
      makeItem({ id: 1, name: "Rent", kind: "bill" }),
      makeItem({ id: 2, name: "Car loan", kind: "installment", installment_count: 36 }),
    ];
    renderPage();

    expect(screen.getByRole("heading", { name: "Rent" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Car loan" })).toBeInTheDocument();
    // Kind badges (Bill + Installment) appear in the collapsed summaries.
    expect(screen.getByText("Bill")).toBeInTheDocument();
    expect(screen.getByText("Installment")).toBeInTheDocument();
  });

  it("reveals the occurrence rows (Mark paid action) only when an item is expanded", async () => {
    const user = userEvent.setup();
    h.items = [makeItem({ id: 1, name: "Rent" })];
    h.occurrencesByItem = { 1: [makeOccurrence({ id: 10, status: "unpaid" })] };
    renderPage();

    // Collapsed: the occurrence row / Mark paid button is not mounted.
    expect(screen.queryByRole("button", { name: /mark paid/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("heading", { name: "Rent" }));

    expect(await screen.findByRole("button", { name: /mark paid/i })).toBeInTheDocument();
  });

  it("opens the shared confirm dialog with an occurrence source when Mark paid is clicked", async () => {
    const user = userEvent.setup();
    h.items = [makeItem({ id: 1, name: "Rent" })];
    h.occurrencesByItem = { 1: [makeOccurrence({ id: 10, status: "unpaid" })] };
    renderPage();

    await user.click(screen.getByRole("heading", { name: "Rent" }));
    await user.click(await screen.findByRole("button", { name: /mark paid/i }));

    expect(await screen.findByTestId("mark-paid-dialog")).toBeInTheDocument();
    expect((h.markPaidProps?.source as { type: string }).type).toBe("occurrence");
  });

  it("renders the Overdue chip for an unpaid occurrence whose due date is past (derived at read)", async () => {
    const user = userEvent.setup();
    h.items = [makeItem({ id: 1, name: "Rent" })];
    h.occurrencesByItem = {
      1: [makeOccurrence({ id: 10, status: "unpaid", due_date: "2020-01-01" })],
    };
    renderPage();

    await user.click(screen.getByRole("heading", { name: "Rent" }));
    // The Overdue chip is derived at read (shown in both the due-now summary
    // affordance and the expanded occurrence row).
    expect((await screen.findAllByText("Overdue")).length).toBeGreaterThan(0);
  });

  it("shows completed items only under the Show completed toggle, with a Completed chip", async () => {
    const user = userEvent.setup();
    h.items = [
      makeItem({ id: 1, name: "Rent", is_active: true }),
      makeItem({
        id: 2,
        name: "Paid-off loan",
        kind: "installment",
        installment_count: 12,
        is_active: false,
      }),
    ];
    renderPage();

    // The completed item is hidden until the toggle is switched on.
    expect(screen.queryByRole("heading", { name: "Paid-off loan" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: /show completed/i }));

    expect(await screen.findByRole("heading", { name: "Paid-off loan" })).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();
  });

  it("filters the list by kind", async () => {
    const user = userEvent.setup();
    h.items = [
      makeItem({ id: 1, name: "Rent", kind: "bill" }),
      makeItem({ id: 2, name: "Car loan", kind: "installment", installment_count: 36 }),
    ];
    renderPage();

    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("option", { name: "Installment" }));

    expect(screen.queryByRole("heading", { name: "Rent" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Car loan" })).toBeInTheDocument();
  });

  it("routes delete through a hard-confirm dialog (no Undo) and removes the item on confirm", async () => {
    const user = userEvent.setup();
    h.items = [makeItem({ id: 1, name: "Rent" })];
    renderPage();

    // The row delete button OPENS the DestructiveConfirmDialog -- it does NOT
    // immediately delete + offer Undo (the D-03 / Open-Q2 behavior change).
    const summary = screen
      .getByRole("heading", { name: "Rent" })
      .closest(".MuiAccordionSummary-root");
    await user.click(within(summary as HTMLElement).getByRole("button", { name: /^delete$/i }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Delete Rent?")).toBeInTheDocument();
    // Nothing is deleted until the garnet confirm is pressed.
    expect(h.deleteItem).not.toHaveBeenCalled();

    // Confirming performs the hard delete and closes the dialog.
    await user.click(within(dialog).getByRole("button", { name: /^delete$/i }));
    await waitFor(() => expect(h.deleteItem).toHaveBeenCalledWith(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // The reversible Undo path is REMOVED (Open Q2): no undo snackbar ever
    // appears after confirm.
    expect(screen.queryByRole("button", { name: /undo/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/recurring item deleted/i)).not.toBeInTheDocument();
  });

  it("closes the confirm dialog without deleting when cancelled", async () => {
    const user = userEvent.setup();
    h.items = [makeItem({ id: 1, name: "Rent" })];
    renderPage();

    const summary = screen
      .getByRole("heading", { name: "Rent" })
      .closest(".MuiAccordionSummary-root");
    await user.click(within(summary as HTMLElement).getByRole("button", { name: /^delete$/i }));

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /cancel/i }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(h.deleteItem).not.toHaveBeenCalled();
  });

  it("renders the empty state when there are no recurring items", () => {
    h.items = [];
    renderPage();
    expect(screen.getByText(/no recurring items yet/i)).toBeInTheDocument();
  });
});
