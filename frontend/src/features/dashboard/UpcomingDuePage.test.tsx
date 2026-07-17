import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { Upcoming, UpcomingRow } from "../../lib/api/useUpcoming";
import type { Cheque } from "../../lib/api/useCheques";
import type { RecurringItem, Occurrence } from "../../lib/api/useRecurring";
import { UpcomingDuePage } from "./UpcomingDuePage";

// ---------------------------------------------------------------------------
// The page's own logic -- the neutral per-currency Expected strip (D-03), the
// Overdue-then-Upcoming grouping, the quick actions, and the four distinct
// states -- runs for real against mocked hooks. The shared confirm dialog and
// the row-resolution hooks (useChequesQuery / useRecurring) are mocked so we
// assert the page OPENS the dialog with the right source without wiring their
// internals. react-router's useNavigate is mocked to assert the bounced "View".
// ---------------------------------------------------------------------------
const h = vi.hoisted(() => ({
  upcoming: { expected: {}, overdue: [], upcoming: [] } as Upcoming,
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
  cheques: [] as Cheque[],
  items: [] as RecurringItem[],
  occurrences: [] as Occurrence[],
  navigate: vi.fn(),
  markProps: null as Record<string, unknown> | null,
}));

vi.mock("../../lib/api/useUpcoming", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useUpcoming")>();
  return {
    ...actual,
    useUpcomingQuery: () => ({
      data: h.upcoming,
      isLoading: h.isLoading,
      isError: h.isError,
      refetch: h.refetch,
    }),
  };
});

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: "gregorian", default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("../../lib/api/useCheques", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useCheques")>();
  return { ...actual, useChequesQuery: () => ({ data: h.cheques }) };
});

vi.mock("../../lib/api/useRecurring", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useRecurring")>();
  return {
    ...actual,
    useRecurringItemsQuery: () => ({ data: h.items }),
    useOccurrencesQuery: () => ({ data: h.occurrences }),
  };
});

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return { ...actual, useNavigate: () => h.navigate };
});

vi.mock("../shared/MarkCashedPaidDialog", async () => {
  const { createElement } = await import("react");
  return {
    MarkCashedPaidDialog: (props: { open: boolean }) => {
      h.markProps = props as unknown as Record<string, unknown>;
      return props.open ? createElement("div", { "data-testid": "mark-dialog" }) : null;
    },
  };
});

function chequeRow(overrides: Partial<UpcomingRow>): UpcomingRow {
  return {
    type: "cheque",
    kind: "issued",
    id: 1,
    name: "Acme Ltd",
    amount: "5000.000",
    currency: "IRR",
    due_date: "2026-08-01",
    status: "pending",
    ...overrides,
  };
}

function makeCheque(overrides: Partial<Cheque>): Cheque {
  return {
    id: 1,
    direction: "issued",
    counterparty: "Acme Ltd",
    amount: "5000.000",
    currency: "IRR",
    due_date: "2026-08-01",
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

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <MemoryRouter>
            <UpcomingDuePage />
          </MemoryRouter>
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("UpcomingDuePage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.upcoming = { expected: {}, overdue: [], upcoming: [] };
    h.isLoading = false;
    h.isError = false;
    h.cheques = [];
    h.items = [];
    h.occurrences = [];
    h.markProps = null;
    h.refetch.mockReset();
    h.navigate.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders per-currency Incoming/Outgoing Expected figures in neutral (never-green) text", () => {
    h.upcoming = {
      expected: { IRR: { incoming: "5000", outgoing: "3000" } },
      overdue: [],
      upcoming: [],
    };
    renderPage();

    expect(screen.getByText(/incoming/i)).toBeInTheDocument();
    expect(screen.getByText(/outgoing/i)).toBeInTheDocument();
    expect(screen.getByText("IRR 5,000")).toBeInTheDocument();
    expect(screen.getByText("IRR 3,000")).toBeInTheDocument();

    // D-03: the figures are NEVER styled with the Positive/success token.
    const figures = screen.getAllByTestId("expected-figure");
    expect(figures.length).toBeGreaterThan(0);
    figures.forEach((el) => {
      expect(el.className).not.toMatch(/success/i);
    });
  });

  it("shows only the funded direction when a currency has cheques one way", () => {
    h.upcoming = {
      expected: { USD: { incoming: "0", outgoing: "20" } },
      overdue: [],
      upcoming: [],
    };
    renderPage();

    expect(screen.getByText(/outgoing/i)).toBeInTheDocument();
    expect(screen.getByText("$20.00")).toBeInTheDocument();
    // The zero incoming direction is omitted entirely.
    expect(screen.queryByText(/incoming/i)).not.toBeInTheDocument();
  });

  it("renders two currencies as separate figures, never blended into one total", () => {
    h.upcoming = {
      expected: {
        IRR: { incoming: "5000", outgoing: "0" },
        USD: { incoming: "0", outgoing: "20" },
      },
      overdue: [],
      upcoming: [],
    };
    renderPage();

    // Two distinct per-currency figures -- no combined cross-currency total.
    expect(screen.getAllByTestId("expected-figure")).toHaveLength(2);
    expect(screen.getByText("IRR 5,000")).toBeInTheDocument();
    expect(screen.getByText("$20.00")).toBeInTheDocument();
    // Both currency codes appear as their own chips (structurally per-currency).
    expect(screen.getByText("IRR")).toBeInTheDocument();
    expect(screen.getByText("USD")).toBeInTheDocument();
  });

  it("renders the Overdue group before the Upcoming group", () => {
    h.upcoming = {
      expected: {},
      overdue: [chequeRow({ id: 1, name: "Overdue Co", due_date: "2020-01-01" })],
      upcoming: [chequeRow({ id: 2, name: "Future Co", due_date: "2027-01-01" })],
    };
    renderPage();

    const overdueHeading = screen.getByRole("heading", { name: /^overdue$/i });
    const upcomingHeading = screen.getByRole("heading", { name: /^upcoming$/i });
    expect(overdueHeading).toBeInTheDocument();
    expect(upcomingHeading).toBeInTheDocument();
    // Overdue comes first in the document (overdue-first grouping, D-09).
    expect(
      overdueHeading.compareDocumentPosition(upcomingHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("opens the shared confirm dialog with a cheque source from a pending row's Mark cashed", async () => {
    const user = userEvent.setup();
    h.upcoming = {
      expected: {},
      overdue: [],
      upcoming: [chequeRow({ id: 7, status: "pending" })],
    };
    h.cheques = [makeCheque({ id: 7 })];
    renderPage();

    expect(screen.queryByTestId("mark-dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /mark cashed/i }));

    expect(await screen.findByTestId("mark-dialog")).toBeInTheDocument();
    expect((h.markProps?.source as { type: string }).type).toBe("cheque");
  });

  it("shows a View action (not a mark action) on a bounced cheque row", async () => {
    const user = userEvent.setup();
    h.upcoming = {
      expected: {},
      overdue: [chequeRow({ id: 9, status: "bounced", name: "Bad Debtor" })],
      upcoming: [],
    };
    renderPage();

    expect(screen.getByRole("button", { name: /^view$/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /mark cashed/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^view$/i }));
    expect(h.navigate).toHaveBeenCalledWith("/cheques");
  });

  it("resolves an occurrence row to its parent item by id, not name (WR-02)", async () => {
    const user = userEvent.setup();
    // Two items share the name "Rent"; the row points at the SECOND one by id.
    const makeItem = (id: number): RecurringItem => ({
      id,
      kind: "bill",
      name: "Rent",
      amount: "1500.000",
      currency: "IRR",
      linked_account: 1,
      category: 1,
      start_date: "2026-07-01",
      next_due_date: "2026-08-01",
      installment_count: null,
      is_active: true,
      owner: 1,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    });
    h.items = [makeItem(1), makeItem(2)];
    h.occurrences = [
      {
        id: 55,
        recurring_item: 2,
        period: "1405-05",
        due_date: "2026-08-01",
        expected_amount: "1500.000",
        status: "unpaid",
        transaction: null,
      },
    ];
    h.upcoming = {
      expected: {},
      overdue: [],
      upcoming: [
        {
          type: "occurrence",
          kind: "bill",
          id: 55,
          recurring_item: 2,
          name: "Rent",
          amount: "1500.000",
          currency: "IRR",
          due_date: "2026-08-01",
          status: "unpaid",
        },
      ],
    };
    renderPage();

    await user.click(screen.getByRole("button", { name: /mark paid/i }));

    expect(await screen.findByTestId("mark-dialog")).toBeInTheDocument();
    const source = h.markProps?.source as { type: string; item: RecurringItem };
    expect(source.type).toBe("occurrence");
    // Matched the SECOND item (id 2) via row.recurring_item, not the first by name.
    expect(source.item.id).toBe(2);
  });

  it("renders the positive 'all caught up' empty state when nothing is overdue or upcoming", () => {
    h.upcoming = { expected: {}, overdue: [], upcoming: [] };
    renderPage();

    expect(screen.getByText(/you're all caught up/i)).toBeInTheDocument();
    expect(screen.getByText(/no cheques or payments are due soon/i)).toBeInTheDocument();
    // The Expected strip stays present (stable layout) with its empty line.
    expect(screen.getByText(/no pending cheques/i)).toBeInTheDocument();
  });
});
