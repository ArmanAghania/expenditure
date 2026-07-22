import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { Cheque, ChequeFilters } from "../../lib/api/useCheques";
import { ChequesPage } from "./ChequesPage";

// ---------------------------------------------------------------------------
// The page's own logic -- Tabs, status filter, rows, chips, pending-only
// transitions, delete+Undo, the four distinct states -- runs for real against
// mocked hooks. The three child dialogs are stubbed so we can assert the page
// OPENS the right one with the right props (Cash -> MarkCashedPaidDialog with
// source={type:"cheque"}) without wiring their internal data hooks.
// ---------------------------------------------------------------------------
const h = vi.hoisted(() => ({
  issued: [] as Cheque[],
  received: [] as Cheque[],
  calendarPref: "gregorian" as "gregorian" | "jalali",
  deleteCheque: vi.fn(),
  createCheque: vi.fn(),
  refetch: vi.fn(),
  markCashedProps: null as Record<string, unknown> | null,
  transitionProps: null as Record<string, unknown> | null,
  addProps: null as Record<string, unknown> | null,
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

vi.mock("../../lib/api/useCheques", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useCheques")>();
  return {
    ...actual,
    useChequesQuery: (filters: ChequeFilters = {}) => ({
      data: filters.direction === "received" ? h.received : h.issued,
      isLoading: false,
      isError: false,
      refetch: h.refetch,
    }),
    useDeleteCheque: () => ({ mutateAsync: h.deleteCheque, isPending: false }),
    useCreateCheque: () => ({ mutateAsync: h.createCheque, isPending: false }),
  };
});

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: h.calendarPref, default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("./AddChequeDialog", async () => {
  const { createElement } = await import("react");
  return {
    AddChequeDialog: (props: { open: boolean }) => {
      h.addProps = props as unknown as Record<string, unknown>;
      return props.open ? createElement("div", { "data-testid": "add-cheque-dialog" }) : null;
    },
  };
});

vi.mock("./ChequeTransitionDialogs", async () => {
  const { createElement } = await import("react");
  return {
    ChequeTransitionDialog: (props: { open: boolean; kind: string }) => {
      h.transitionProps = props as unknown as Record<string, unknown>;
      return props.open
        ? createElement("div", { "data-testid": "transition-dialog", "data-kind": props.kind })
        : null;
    },
  };
});

vi.mock("../shared/MarkCashedPaidDialog", async () => {
  const { createElement } = await import("react");
  return {
    MarkCashedPaidDialog: (props: { open: boolean }) => {
      h.markCashedProps = props as unknown as Record<string, unknown>;
      return props.open ? createElement("div", { "data-testid": "mark-cashed-dialog" }) : null;
    },
  };
});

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
          <ChequesPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

// setup.ts's shared matchMedia stub ALWAYS returns matches:false, so a reduce=TRUE
// case needs a per-test override read at the helper's CALL time (LedgerTable idiom).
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

// The Stamp's semantic tone is applied as an inline `color` on the Chip root; read it
// back to prove the status → tone mapping (cashed=paid, bounced/overdue=garnet,
// pending-future=neutral) without hardcoding theme hex.
function stampColor(labelMatcher: RegExp): string {
  const root = screen.getByText(labelMatcher).closest(".MuiChip-root") as HTMLElement;
  return root.style.color;
}

describe("ChequesPage", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.issued = [];
    h.received = [];
    h.markCashedProps = null;
    h.transitionProps = null;
    h.addProps = null;
    h.indicatorProps = [];
    h.deleteCheque.mockReset().mockResolvedValue(undefined);
    h.createCheque.mockReset().mockResolvedValue(undefined);
    h.refetch.mockReset();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await i18n.changeLanguage("en");
  });

  it("renders the Issued and Received tabs", () => {
    renderPage();
    expect(screen.getByRole("tab", { name: /issued/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /received/i })).toBeInTheDocument();
  });

  it("shows Cash/Bounce/Cancel on a pending cheque but no transitions on a cashed one", () => {
    h.issued = [makeCheque({ status: "pending" })];
    const { unmount } = renderPage();
    expect(screen.getByRole("button", { name: /^cash$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^bounce$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^cancel$/i })).toBeInTheDocument();
    unmount();

    h.issued = [makeCheque({ id: 2, status: "cashed" })];
    renderPage();
    expect(screen.queryByRole("button", { name: /^cash$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^bounce$/i })).not.toBeInTheDocument();
    // The color-coded Cashed chip is present in place of the transitions.
    expect(screen.getByText(/^cashed$/i)).toBeInTheDocument();
  });

  it("opens the shared MarkCashedPaidDialog with a cheque source when Cash is clicked", async () => {
    const user = userEvent.setup();
    h.issued = [makeCheque({ status: "pending" })];
    renderPage();

    expect(screen.queryByTestId("mark-cashed-dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^cash$/i }));

    expect(await screen.findByTestId("mark-cashed-dialog")).toBeInTheDocument();
    expect((h.markCashedProps?.source as { type: string }).type).toBe("cheque");
  });

  it("opens the neutral bounce confirm dialog when Bounce is clicked", async () => {
    const user = userEvent.setup();
    h.issued = [makeCheque({ status: "pending" })];
    renderPage();

    await user.click(screen.getByRole("button", { name: /^bounce$/i }));
    const dialog = await screen.findByTestId("transition-dialog");
    expect(dialog).toHaveAttribute("data-kind", "bounce");
  });

  it("deletes a cheque and offers an Undo action", async () => {
    const user = userEvent.setup();
    h.issued = [makeCheque({ status: "pending" })];
    renderPage();

    await user.click(screen.getByRole("button", { name: /delete/i }));

    await waitFor(() => expect(h.deleteCheque).toHaveBeenCalledWith(1));
    expect(await screen.findByText(/cheque deleted/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /undo/i })).toBeInTheDocument();
  });

  it("renders an AttachmentIndicator per cheque row from the embedded attachments summary (D-09)", () => {
    h.issued = [
      makeCheque({
        id: 41,
        status: "pending",
        attachments: [{ id: 9, thumbnail_url: null, content_type: "application/pdf" }],
      }),
      makeCheque({ id: 42, status: "cashed", attachments: [] }),
    ];
    renderPage();

    const indicators = screen.getAllByTestId("attachment-indicator");
    expect(indicators).toHaveLength(2);

    const populated = indicators.find((n) => n.getAttribute("data-id") === "41")!;
    expect(populated).toHaveAttribute("data-type", "cheque");
    expect(populated).toHaveAttribute("data-count", "1");

    const empty = indicators.find((n) => n.getAttribute("data-id") === "42")!;
    expect(empty).toHaveAttribute("data-count", "0");
  });

  it("renders the direction-empty copy when the tab has no cheques", () => {
    h.issued = [];
    renderPage();
    expect(screen.getByText(/no issued cheques yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/no cheques match this status/i)).not.toBeInTheDocument();
  });

  it("renders the filtered-empty copy with a Clear filter reset when a status filter excludes all", async () => {
    const user = userEvent.setup();
    h.issued = [makeCheque({ status: "pending" })];
    renderPage();

    // The pending cheque is visible under the default "All statuses" filter.
    expect(screen.getByText(/to acme ltd/i)).toBeInTheDocument();

    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("option", { name: /^cashed$/i }));

    expect(screen.getByText(/no cheques match this status/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /clear filter/i })).toBeInTheDocument();
    // Distinct from the direction-empty copy.
    expect(screen.queryByText(/no issued cheques yet/i)).not.toBeInTheDocument();
  });

  it("maps cheque status to the Stamp tone: cashed=paid, bounced/pending-overdue=garnet, pending-future=neutral", () => {
    // A cashed cheque -> the `paid` tone (grow).
    h.issued = [makeCheque({ id: 1, status: "cashed" })];
    const { unmount: u1 } = renderPage();
    const cashedColor = stampColor(/^cashed$/i);
    u1();

    // A bounced cheque -> the `bounced` tone (garnet).
    h.issued = [makeCheque({ id: 2, status: "bounced" })];
    const { unmount: u2 } = renderPage();
    const bouncedColor = stampColor(/^bounced$/i);
    u2();

    // A pending cheque whose due_date is well before tehranToday() -> `overdue` (garnet),
    // derived CLIENT-SIDE (it is not a server status field).
    h.issued = [makeCheque({ id: 3, status: "pending", due_date: "2000-01-01" })];
    const { unmount: u3 } = renderPage();
    const overdueColor = stampColor(/^pending$/i);
    u3();

    // A pending cheque due far in the future -> `neutral`, NOT overdue.
    h.issued = [makeCheque({ id: 4, status: "pending", due_date: "2999-12-31" })];
    renderPage();
    const futureColor = stampColor(/^pending$/i);

    // paid differs from garnet; overdue reads garnet exactly like bounced; a future
    // pending is neutral (neither paid nor garnet).
    expect(cashedColor).not.toBe(bouncedColor);
    expect(overdueColor).toBe(bouncedColor);
    expect(futureColor).not.toBe(bouncedColor);
    expect(futureColor).not.toBe(cashedColor);
  });

  it("renders the amount as Persian digits inside a <bdi> under the fa locale", async () => {
    await i18n.changeLanguage("fa");
    h.issued = [makeCheque({ status: "pending", amount: "5000.000", currency: "IRR" })];
    const { container } = renderPage();

    const figure = container.querySelector(".figure");
    expect(figure).not.toBeNull();
    // Money rides inside a <bdi> (RTL-safe) and reads in Persian digits.
    expect(figure!.querySelector("bdi")).not.toBeNull();
    expect(figure!.textContent ?? "").toMatch(/[۰-۹]/);
  });

  it("keeps the ledger rows visible (final state) under prefers-reduced-motion", () => {
    stubReducedMotion(true);
    h.issued = [makeCheque({ status: "pending" })];
    renderPage();

    // The stagger helper snaps every row to its final visible state under reduce;
    // the row content stays in the DOM (same information, statically).
    expect(screen.getByText(/to acme ltd/i)).toBeInTheDocument();
    expect(screen.getByText(/^pending$/i)).toBeInTheDocument();
  });
});
