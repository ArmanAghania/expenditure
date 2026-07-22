import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { AccountsPage } from "./AccountsPage";
import { useAuthStore } from "../../auth/authStore";
import type { Account } from "../../lib/api/useAccounts";

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <AccountsPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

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

/** Stateful mock of the /api/accounts/ REST surface, backed by an in-memory array. */
function createMockApi(initial: Account[]) {
  let accounts = [...initial];
  let nextId = accounts.reduce((max, a) => Math.max(max, a.id), 0) + 1;

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();

    if (url === "/api/accounts/" && method === "GET") {
      return new Response(
        JSON.stringify({ count: accounts.length, next: null, previous: null, results: accounts }),
        { status: 200 },
      );
    }
    if (url === "/api/accounts/" && method === "POST") {
      const body = JSON.parse((init!.body as string) ?? "{}");
      // A freshly created account has no transactions, so its live balance
      // equals its opening balance (matching the backend's D-02 annotation).
      const created = makeAccount({
        id: nextId++,
        ...body,
        current_balance: body.opening_balance ?? "0",
      });
      accounts = [...accounts, created];
      return new Response(JSON.stringify(created), { status: 201 });
    }
    const patchMatch = url.match(/^\/api\/accounts\/(\d+)\/$/);
    if (patchMatch && method === "PATCH") {
      const id = Number(patchMatch[1]);
      const body = JSON.parse((init!.body as string) ?? "{}");
      accounts = accounts.map((a) => (a.id === id ? { ...a, ...body } : a));
      const updated = accounts.find((a) => a.id === id)!;
      return new Response(JSON.stringify(updated), { status: 200 });
    }
    throw new Error(`Unhandled request in mock: ${method} ${url}`);
  });

  vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock as unknown as typeof fetch);
  return fetchMock;
}

describe("AccountsPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows a loading indicator (not the empty state) while the initial fetch is in flight", async () => {
    let resolveFetch!: (value: Response) => void;
    vi.spyOn(globalThis, "fetch").mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );
    renderPage();

    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /no accounts yet/i })).not.toBeInTheDocument();

    resolveFetch(
      new Response(JSON.stringify({ count: 0, next: null, previous: null, results: [] }), { status: 200 }),
    );

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /no accounts yet/i })).toBeInTheDocument(),
    );
  });

  it("shows a generic error message (not the empty state) when the accounts request fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 500 }));
    renderPage();

    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /no accounts yet/i })).not.toBeInTheDocument();
  });

  it("renders the empty state with a centered CTA and no list when there are no accounts", async () => {
    createMockApi([]);
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /no accounts yet/i })).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /add account/i })).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("renders active accounts sorted alphabetically with a currency chip and formatted balance, archived hidden by default", async () => {
    createMockApi([
      // current_balance deliberately differs from opening_balance here:
      // D-02 -- the row must render the LIVE balance, never the opening one.
      makeAccount({
        id: 1,
        name: "Zeta Cash",
        currency: "USD",
        opening_balance: "1000.00",
        current_balance: "1250.00",
      }),
      makeAccount({
        id: 2,
        name: "Alpha Bank",
        currency: "IRR",
        opening_balance: "1250000",
        current_balance: "1250000",
      }),
      makeAccount({
        id: 3,
        name: "Old Wallet",
        currency: "EUR",
        opening_balance: "500.00",
        current_balance: "500.00",
        is_archived: true,
      }),
    ]);
    const { container } = renderPage();

    await waitFor(() => expect(screen.getByText("Alpha Bank")).toBeInTheDocument());

    // The extended LedgerTable renders each account as a `.ledger-row`; assert order
    // and each row's own per-currency balance (figures are scoped to the row so the
    // per-currency hero subtotals do not collide with these assertions).
    const rows = Array.from(container.querySelectorAll<HTMLElement>(".ledger-row"));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Alpha Bank");
    expect(rows[0]).toHaveTextContent("IRR 1,250,000");
    expect(rows[1]).toHaveTextContent("Zeta Cash");
    // The rendered figure is current_balance ($1,250.00) -- the opening
    // balance ($1,000.00) must NOT appear anywhere in the row.
    expect(rows[1]).toHaveTextContent("$1,250.00");
    expect(screen.queryByText("$1,000.00")).not.toBeInTheDocument();
    expect(screen.queryByText("Old Wallet")).not.toBeInTheDocument();
  });

  it("reveals archived accounts (with an Archived chip, reduced opacity) only after the toggle is switched on", async () => {
    createMockApi([
      makeAccount({ id: 1, name: "Alpha Bank", currency: "IRR", opening_balance: "1000" }),
      makeAccount({ id: 2, name: "Old Wallet", currency: "EUR", opening_balance: "500.00", is_archived: true }),
    ]);
    renderPage();

    await waitFor(() => expect(screen.getByText("Alpha Bank")).toBeInTheDocument());
    expect(screen.queryByText("Old Wallet")).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole("switch", { name: /show archived accounts/i }));

    await waitFor(() => expect(screen.getByText("Old Wallet")).toBeInTheDocument());
    expect(screen.getByText("Archived")).toBeInTheDocument();
  });

  it("creates a new account through the Add Account dialog, gating the primary button until valid", async () => {
    createMockApi([]);
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: /add account/i }));

    const dialog = await screen.findByRole("dialog");
    const addButton = within(dialog).getByRole("button", { name: /^add account$/i });
    expect(addButton).toBeDisabled();

    await user.type(within(dialog).getByLabelText(/^name/i), "Savings");
    await user.type(within(dialog).getByLabelText(/opening balance/i), "500");

    await waitFor(() => expect(addButton).toBeEnabled());
    await user.click(addButton);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText(/account saved/i)).toBeInTheDocument();
    expect(await screen.findByText("Savings")).toBeInTheDocument();
  });

  it("opens the Edit dialog pre-filled with Opening balance read-only, gating Save until dirty", async () => {
    createMockApi([makeAccount({ id: 1, name: "Alpha Bank", currency: "IRR", opening_balance: "1000" })]);
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Alpha Bank")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^edit$/i }));

    const dialog = await screen.findByRole("dialog");
    const balanceField = within(dialog).getByLabelText(/opening balance/i);
    expect(balanceField).toBeDisabled();
    expect(within(dialog).getByText(/set when the account was created/i)).toBeInTheDocument();

    const saveButton = within(dialog).getByRole("button", { name: /save changes/i });
    expect(saveButton).toBeDisabled();

    const nameField = within(dialog).getByLabelText(/^name/i);
    await user.clear(nameField);
    await user.type(nameField, "Alpha Bank Renamed");

    await waitFor(() => expect(saveButton).toBeEnabled());
    await user.click(saveButton);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText(/account saved/i)).toBeInTheDocument();
    expect(await screen.findByText("Alpha Bank Renamed")).toBeInTheDocument();
  });

  it("archives an account immediately (no confirmation) and shows an Undo action that unarchives it", async () => {
    const fetchMock = createMockApi([
      makeAccount({ id: 2, name: "Alpha Bank", currency: "IRR", opening_balance: "1000" }),
    ]);
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Alpha Bank")).toBeInTheDocument());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^archive$/i }));

    await waitFor(() => {
      const archiveCall = fetchMock.mock.calls.find(
        ([url, init]) => url === "/api/accounts/2/" && (init as RequestInit)?.method === "PATCH",
      );
      expect(archiveCall).toBeDefined();
      expect(JSON.parse((archiveCall![1] as RequestInit).body as string)).toEqual({ is_archived: true });
    });

    expect(await screen.findByText(/account archived/i)).toBeInTheDocument();
    const undoButton = screen.getByRole("button", { name: /undo/i });
    await user.click(undoButton);

    await waitFor(() => {
      const unarchiveCall = fetchMock.mock.calls.find(([url, init]) => {
        const reqInit = init as RequestInit | undefined;
        return (
          url === "/api/accounts/2/" &&
          reqInit?.method === "PATCH" &&
          JSON.parse((reqInit.body as string) ?? "{}").is_archived === false
        );
      });
      expect(unarchiveCall).toBeDefined();
    });
  });

  it("shows a save-error Snackbar (not an unhandled rejection) when Undo's unarchive call fails", async () => {
    createMockApi([
      makeAccount({ id: 2, name: "Alpha Bank", currency: "IRR", opening_balance: "1000" }),
    ]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const originalImpl = fetchMock.getMockImplementation()!;
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Alpha Bank")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^archive$/i }));
    expect(await screen.findByText(/account archived/i)).toBeInTheDocument();

    fetchMock.mockImplementation(async (input, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (String(input) === "/api/accounts/2/" && method === "PATCH") {
        return new Response(null, { status: 500 });
      }
      return originalImpl(input, init);
    });

    await user.click(screen.getByRole("button", { name: /undo/i }));

    expect(await screen.findByText(/couldn't save this account/i)).toBeInTheDocument();
  });

  it("unarchiving an archived row directly shows a distinct 'restored' feedback with no Undo action", async () => {
    createMockApi([
      makeAccount({ id: 1, name: "Alpha Bank", currency: "IRR", opening_balance: "1000" }),
      makeAccount({ id: 2, name: "Old Wallet", currency: "EUR", opening_balance: "500.00", is_archived: true }),
    ]);
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Alpha Bank")).toBeInTheDocument());
    await user.click(screen.getByRole("switch", { name: /show archived accounts/i }));
    await waitFor(() => expect(screen.getByText("Old Wallet")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /^unarchive$/i }));

    expect(await screen.findByText(/account restored/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /undo/i })).not.toBeInTheDocument();
  });

  it("rejects an Opening Balance with more decimal places than the selected currency allows (IRR = 0 places)", async () => {
    createMockApi([]);
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: /add account/i }));
    const dialog = await screen.findByRole("dialog");
    const addButton = within(dialog).getByRole("button", { name: /^add account$/i });

    await user.type(within(dialog).getByLabelText(/^name/i), "Savings");
    await user.type(within(dialog).getByLabelText(/opening balance/i), "50.5");

    await waitFor(() =>
      expect(within(dialog).getByText(/enter a valid amount/i)).toBeInTheDocument(),
    );
    expect(addButton).toBeDisabled();
  });

  it("accepts an Opening Balance with exactly the currency's allowed decimal places (USD = 2 places)", async () => {
    createMockApi([]);
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: /add account/i }));
    const dialog = await screen.findByRole("dialog");
    const addButton = within(dialog).getByRole("button", { name: /^add account$/i });

    await user.type(within(dialog).getByLabelText(/^name/i), "Savings");
    await user.click(within(dialog).getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: /us dollar/i }));
    await user.type(within(dialog).getByLabelText(/opening balance/i), "100.567");

    await waitFor(() =>
      expect(within(dialog).getByText(/enter a valid amount/i)).toBeInTheDocument(),
    );
    expect(addButton).toBeDisabled();

    await user.clear(within(dialog).getByLabelText(/opening balance/i));
    await user.type(within(dialog).getByLabelText(/opening balance/i), "100.56");

    await waitFor(() => expect(addButton).toBeEnabled());
    expect(within(dialog).queryByText(/enter a valid amount/i)).not.toBeInTheDocument();
  });

  it("renders a single count-up total-balance hero when every active account shares one currency", async () => {
    createMockApi([
      makeAccount({ id: 1, name: "Alpha Bank", currency: "IRR", opening_balance: "1000", current_balance: "1000" }),
      makeAccount({ id: 2, name: "Beta Wallet", currency: "IRR", opening_balance: "500", current_balance: "500" }),
    ]);
    const { container } = renderPage();

    await waitFor(() => expect(screen.getByText("Alpha Bank")).toBeInTheDocument());

    // Single currency present -> the hero sums the per-account current_balance
    // (1000 + 500 = 1500) via decimal-exact addDecimals and re-typesets it through
    // formatMoney -- NOT the naive opening balances, never Number(). The count-up
    // lands EXACTLY on the true figure (waited past the ~1.4s settle).
    expect(screen.getByText(/total balance/i)).toBeInTheDocument();
    expect(await screen.findByText("IRR 1,500", {}, { timeout: 3000 })).toBeInTheDocument();
    // The hero figure is not one of the row figures (each row shows its own balance).
    const rows = Array.from(container.querySelectorAll<HTMLElement>(".ledger-row"));
    expect(rows.some((r) => r.textContent?.includes("IRR 1,500"))).toBe(false);
  });

  it("shows static per-currency subtotals with NO blended single figure when currencies differ", async () => {
    createMockApi([
      makeAccount({ id: 1, name: "Rial Cash", currency: "IRR", opening_balance: "1000", current_balance: "1000" }),
      makeAccount({ id: 2, name: "Dollar Cash", currency: "USD", opening_balance: "200.00", current_balance: "200.00" }),
    ]);
    renderPage();

    await waitFor(() => expect(screen.getByText("Rial Cash")).toBeInTheDocument());

    // Each currency keeps its own subtotal, rendered separately.
    expect(screen.getAllByText("IRR 1,000").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("$200.00").length).toBeGreaterThanOrEqual(1);
    // The guard: NO element is a blended single figure. A naive cross-currency sum
    // (1000 + 200 = 1200) must appear in neither currency's formatting anywhere.
    expect(screen.queryByText("IRR 1,200")).not.toBeInTheDocument();
    expect(screen.queryByText("$1,200.00")).not.toBeInTheDocument();
  });

  it("renders the total-balance hero's final figure immediately under reduced motion", async () => {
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
      createMockApi([
        makeAccount({ id: 1, name: "Alpha Bank", currency: "IRR", opening_balance: "1000", current_balance: "1000" }),
        makeAccount({ id: 2, name: "Beta Wallet", currency: "IRR", opening_balance: "500", current_balance: "500" }),
      ]);
      renderPage();

      // Reduced motion -> the exact final figure is present with no count-up animation.
      expect(await screen.findByText("IRR 1,500")).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });

  it("normalizes Persian digits typed into the Opening Balance field to ASCII", async () => {
    createMockApi([]);
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: /add account/i }));
    const dialog = await screen.findByRole("dialog");
    const balanceField = within(dialog).getByLabelText(/opening balance/i) as HTMLInputElement;

    await user.type(balanceField, "۱۲۳");

    expect(balanceField.value).toBe("123");
  });
});
