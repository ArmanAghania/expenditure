import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { IncomeSourcesPage } from "./IncomeSourcesPage";
import { useAuthStore } from "../../auth/authStore";
import type { IncomeSource } from "../../lib/api/useIncomeSources";

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <IncomeSourcesPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

function makeSource(overrides: Partial<IncomeSource>): IncomeSource {
  return {
    id: 1,
    name: "Source",
    is_archived: false,
    owner: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

/** Stateful mock of the /api/income-sources/ REST surface, backed by an in-memory array. */
function createMockApi(initial: IncomeSource[]) {
  let sources = [...initial];
  let nextId = sources.reduce((max, s) => Math.max(max, s.id), 0) + 1;

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();

    if (url === "/api/income-sources/" && method === "GET") {
      return new Response(
        JSON.stringify({ count: sources.length, next: null, previous: null, results: sources }),
        { status: 200 },
      );
    }
    if (url === "/api/income-sources/" && method === "POST") {
      const body = JSON.parse((init!.body as string) ?? "{}");
      const created = makeSource({ id: nextId++, ...body });
      sources = [...sources, created];
      return new Response(JSON.stringify(created), { status: 201 });
    }
    const patchMatch = url.match(/^\/api\/income-sources\/(\d+)\/$/);
    if (patchMatch && method === "PATCH") {
      const id = Number(patchMatch[1]);
      const body = JSON.parse((init!.body as string) ?? "{}");
      sources = sources.map((s) => (s.id === id ? { ...s, ...body } : s));
      const updated = sources.find((s) => s.id === id)!;
      return new Response(JSON.stringify(updated), { status: 200 });
    }
    throw new Error(`Unhandled request in mock: ${method} ${url}`);
  });

  vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock as unknown as typeof fetch);
  return fetchMock;
}

describe("IncomeSourcesPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows a loading indicator with an aria-label (not the empty state) while the initial fetch is in flight", async () => {
    let resolveFetch!: (value: Response) => void;
    vi.spyOn(globalThis, "fetch").mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );
    renderPage();

    expect(screen.getByRole("progressbar", { name: /loading income sources/i })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /no income sources yet/i })).not.toBeInTheDocument();

    resolveFetch(
      new Response(JSON.stringify({ count: 0, next: null, previous: null, results: [] }), { status: 200 }),
    );

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /no income sources yet/i })).toBeInTheDocument(),
    );
  });

  it("shows a generic error message (not the empty state) when the income sources request fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 500 }));
    renderPage();

    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /no income sources yet/i })).not.toBeInTheDocument();
  });

  it("renders the empty state with the body copy and a centered CTA and no list when there are no sources", async () => {
    createMockApi([]);
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /no income sources yet/i })).toBeInTheDocument(),
    );
    expect(screen.getByText(/add the jobs or clients you receive income from/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add income source/i })).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("renders active sources sorted alphabetically with Edit + Archive actions and NO delete action, archived hidden by default", async () => {
    createMockApi([
      makeSource({ id: 1, name: "Zeta Client" }),
      makeSource({ id: 2, name: "Alpha Job" }),
      makeSource({ id: 3, name: "Old Gig", is_archived: true }),
    ]);
    const { container } = renderPage();

    await waitFor(() => expect(screen.getByText("Alpha Job")).toBeInTheDocument());

    // The extended LedgerTable renders each source as a figure-absent `.ledger-row`
    // (name-only); assert order and that archived rows stay hidden by default.
    const rows = Array.from(container.querySelectorAll<HTMLElement>(".ledger-row"));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Alpha Job");
    expect(rows[1]).toHaveTextContent("Zeta Client");
    expect(screen.queryByText("Old Gig")).not.toBeInTheDocument();

    // Each active row: Edit + Archive only.
    expect(screen.getAllByRole("button", { name: /^edit$/i })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^archive$/i })).toHaveLength(2);
    // D-05: archive is the ONLY removal path -- no delete affordance anywhere.
    expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
    // Figure-absent rows render no money cell (never formatMoney(""), never an em-dash).
    expect(container.querySelector(".figure")).toBeNull();
  });

  it("renders 44×44 Edit + Archive action buttons with NO delete affordance (archive is the only removal path)", async () => {
    createMockApi([makeSource({ id: 1, name: "Alpha Job" })]);
    renderPage();

    await waitFor(() => expect(screen.getByText("Alpha Job")).toBeInTheDocument());

    const editButton = screen.getByRole("button", { name: /^edit$/i });
    const archiveButton = screen.getByRole("button", { name: /^archive$/i });
    expect(editButton).toHaveStyle({ width: "44px", height: "44px" });
    expect(archiveButton).toHaveStyle({ width: "44px", height: "44px" });
    // D-05 / Pitfall 5: no hard-delete affordance is ever introduced on this screen.
    expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
  });

  it("keeps the figure-absent name rows visible (final state) under reduced motion", async () => {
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
        makeSource({ id: 1, name: "Alpha Job" }),
        makeSource({ id: 2, name: "Zeta Client" }),
      ]);
      const { container } = renderPage();

      await waitFor(() => expect(screen.getByText("Alpha Job")).toBeInTheDocument());

      // Reduced motion -> the stagger guard snaps every row to its final visible state;
      // no row is dropped, and the name-only rows carry no money cell.
      const rows = Array.from(container.querySelectorAll<HTMLElement>(".ledger-row"));
      expect(rows).toHaveLength(2);
      expect(screen.getByText("Zeta Client")).toBeInTheDocument();
      expect(container.querySelector(".figure")).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });

  it("reveals archived sources (with an Archived chip, keeping Edit + Unarchive) only after the toggle is switched on", async () => {
    createMockApi([
      makeSource({ id: 1, name: "Alpha Job" }),
      makeSource({ id: 2, name: "Old Gig", is_archived: true }),
    ]);
    renderPage();

    await waitFor(() => expect(screen.getByText("Alpha Job")).toBeInTheDocument());
    expect(screen.queryByText("Old Gig")).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole("switch", { name: /show archived income sources/i }));

    await waitFor(() => expect(screen.getByText("Old Gig")).toBeInTheDocument());
    expect(screen.getByText("Archived")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^unarchive$/i })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^edit$/i })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
  });

  it("creates a new source through the Add dialog, gating the primary button until the name is non-empty", async () => {
    createMockApi([]);
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: /add income source/i }));

    const dialog = await screen.findByRole("dialog");
    const addButton = within(dialog).getByRole("button", { name: /^add income source$/i });
    expect(addButton).toBeDisabled();

    await user.type(within(dialog).getByLabelText(/^name/i), "Freelance Studio");

    await waitFor(() => expect(addButton).toBeEnabled());
    await user.click(addButton);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText(/income source saved/i)).toBeInTheDocument();
    expect(await screen.findByText("Freelance Studio")).toBeInTheDocument();
  });

  it("shows the save-error feedback when creating a source fails", async () => {
    createMockApi([]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const originalImpl = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (String(input) === "/api/income-sources/" && method === "POST") {
        return new Response(null, { status: 500 });
      }
      return originalImpl(input, init);
    });
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: /add income source/i }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText(/^name/i), "Doomed");
    await user.click(within(dialog).getByRole("button", { name: /^add income source$/i }));

    expect(await screen.findByText(/couldn't save this income source/i)).toBeInTheDocument();
  });

  it("opens the Edit dialog pre-filled, gating Save changes until dirty, and renames the source", async () => {
    createMockApi([makeSource({ id: 1, name: "Alpha Job" })]);
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Alpha Job")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^edit$/i }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/edit income source/i)).toBeInTheDocument();

    const saveButton = within(dialog).getByRole("button", { name: /save changes/i });
    expect(saveButton).toBeDisabled();

    const nameField = within(dialog).getByLabelText(/^name/i);
    expect(nameField).toHaveValue("Alpha Job");
    await user.clear(nameField);
    await user.type(nameField, "Alpha Job Renamed");

    await waitFor(() => expect(saveButton).toBeEnabled());
    await user.click(saveButton);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText(/income source saved/i)).toBeInTheDocument();
    expect(await screen.findByText("Alpha Job Renamed")).toBeInTheDocument();
  });

  it("archives a source immediately (no confirmation) and Undo unarchives it, showing the restored feedback", async () => {
    const fetchMock = createMockApi([makeSource({ id: 2, name: "Alpha Job" })]);
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Alpha Job")).toBeInTheDocument());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^archive$/i }));

    await waitFor(() => {
      const archiveCall = fetchMock.mock.calls.find(
        ([url, init]) => url === "/api/income-sources/2/" && (init as RequestInit)?.method === "PATCH",
      );
      expect(archiveCall).toBeDefined();
      expect(JSON.parse((archiveCall![1] as RequestInit).body as string)).toEqual({ is_archived: true });
    });

    expect(await screen.findByText(/income source archived/i)).toBeInTheDocument();
    const undoButton = screen.getByRole("button", { name: /undo/i });
    await user.click(undoButton);

    await waitFor(() => {
      const unarchiveCall = fetchMock.mock.calls.find(([url, init]) => {
        const reqInit = init as RequestInit | undefined;
        return (
          url === "/api/income-sources/2/" &&
          reqInit?.method === "PATCH" &&
          JSON.parse((reqInit.body as string) ?? "{}").is_archived === false
        );
      });
      expect(unarchiveCall).toBeDefined();
    });
    expect(await screen.findByText(/income source restored/i)).toBeInTheDocument();
  });

  it("shows the save-error Snackbar (not an unhandled rejection) when Undo's unarchive call fails", async () => {
    createMockApi([makeSource({ id: 2, name: "Alpha Job" })]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const originalImpl = fetchMock.getMockImplementation()!;
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Alpha Job")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^archive$/i }));
    expect(await screen.findByText(/income source archived/i)).toBeInTheDocument();

    fetchMock.mockImplementation(async (input, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (String(input) === "/api/income-sources/2/" && method === "PATCH") {
        return new Response(null, { status: 500 });
      }
      return originalImpl(input, init);
    });

    await user.click(screen.getByRole("button", { name: /undo/i }));

    expect(await screen.findByText(/couldn't save this income source/i)).toBeInTheDocument();
  });

  it("unarchiving an archived row directly shows the 'restored' feedback with no Undo action", async () => {
    createMockApi([
      makeSource({ id: 1, name: "Alpha Job" }),
      makeSource({ id: 2, name: "Old Gig", is_archived: true }),
    ]);
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Alpha Job")).toBeInTheDocument());
    await user.click(screen.getByRole("switch", { name: /show archived income sources/i }));
    await waitFor(() => expect(screen.getByText("Old Gig")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /^unarchive$/i }));

    expect(await screen.findByText(/income source restored/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /undo/i })).not.toBeInTheDocument();
  });
});
