import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { CategoriesPage } from "./CategoriesPage";
import { useAuthStore } from "../../auth/authStore";
import type { Category } from "../../lib/api/useCategories";

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <CategoriesPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

function makeCategory(overrides: Partial<Category>): Category {
  return {
    id: 1,
    name: "Category",
    category_type: "expense",
    owner: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

/** Stateful mock of the /api/categories/ REST surface, backed by an in-memory array. */
function createMockApi(initial: Category[]) {
  let categories = [...initial];
  let nextId = categories.reduce((max, c) => Math.max(max, c.id), 0) + 1;

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    const parsed = new URL(url, "http://localhost");

    if (parsed.pathname === "/api/categories/" && method === "GET") {
      const type = parsed.searchParams.get("category_type");
      const filtered = categories.filter((c) => c.category_type === type);
      return new Response(
        JSON.stringify({ count: filtered.length, next: null, previous: null, results: filtered }),
        { status: 200 },
      );
    }
    if (parsed.pathname === "/api/categories/" && method === "POST") {
      const body = JSON.parse((init!.body as string) ?? "{}");
      const created = makeCategory({ id: nextId++, ...body });
      categories = [...categories, created];
      return new Response(JSON.stringify(created), { status: 201 });
    }
    const patchMatch = parsed.pathname.match(/^\/api\/categories\/(\d+)\/$/);
    if (patchMatch && method === "PATCH") {
      const id = Number(patchMatch[1]);
      const body = JSON.parse((init!.body as string) ?? "{}");
      categories = categories.map((c) => (c.id === id ? { ...c, ...body } : c));
      const updated = categories.find((c) => c.id === id)!;
      return new Response(JSON.stringify(updated), { status: 200 });
    }
    if (patchMatch && method === "DELETE") {
      const id = Number(patchMatch[1]);
      const existed = categories.some((c) => c.id === id);
      categories = categories.filter((c) => c.id !== id);
      return new Response(null, { status: existed ? 204 : 404 });
    }
    throw new Error(`Unhandled request in mock: ${method} ${url}`);
  });

  vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock as unknown as typeof fetch);
  return fetchMock;
}

describe("CategoriesPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows a loading indicator (not the empty states) while the initial fetch is in flight", async () => {
    const resolvers: Array<(value: Response) => void> = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolvers.push(resolve);
        }),
    );
    renderPage();

    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /^expense categories$/i })).not.toBeInTheDocument();

    const emptyResponse = () =>
      new Response(JSON.stringify({ count: 0, next: null, previous: null, results: [] }), { status: 200 });
    resolvers.forEach((resolve) => resolve(emptyResponse()));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /^expense categories$/i })).toBeInTheDocument(),
    );
  });

  it("shows a generic error message (not the empty states) when a category request fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 500 }));
    renderPage();

    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /^expense categories$/i })).not.toBeInTheDocument();
  });

  it("renders both column headings with independent empty states when both lists are empty", async () => {
    createMockApi([]);
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /^expense categories$/i })).toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { name: /^income categories$/i })).toBeInTheDocument();
    expect(screen.getByText(/no expense categories yet/i)).toBeInTheDocument();
    expect(screen.getByText(/no income categories yet/i)).toBeInTheDocument();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("renders each column's categories sorted alphabetically, with zero cross-contamination between lists", async () => {
    createMockApi([
      makeCategory({ id: 1, name: "Zeta Expense", category_type: "expense" }),
      makeCategory({ id: 2, name: "Alpha Expense", category_type: "expense" }),
      makeCategory({ id: 3, name: "Salary", category_type: "income" }),
    ]);
    renderPage();

    await waitFor(() => expect(screen.getByText("Alpha Expense")).toBeInTheDocument());

    const expenseHeading = screen.getByRole("heading", { name: /^expense categories$/i });
    const expensePanel = expenseHeading.closest("[class*=MuiPaper]") as HTMLElement;
    const expenseRows = within(expensePanel).getAllByRole("listitem");
    expect(expenseRows).toHaveLength(2);
    expect(expenseRows[0]).toHaveTextContent("Alpha Expense");
    expect(expenseRows[1]).toHaveTextContent("Zeta Expense");

    const incomeHeading = screen.getByRole("heading", { name: /^income categories$/i });
    const incomePanel = incomeHeading.closest("[class*=MuiPaper]") as HTMLElement;
    const incomeRows = within(incomePanel).getAllByRole("listitem");
    expect(incomeRows).toHaveLength(1);
    expect(incomeRows[0]).toHaveTextContent("Salary");

    // No expense category should ever leak into the income panel or vice versa.
    expect(within(incomePanel).queryByText("Alpha Expense")).not.toBeInTheDocument();
    expect(within(expensePanel).queryByText("Salary")).not.toBeInTheDocument();
  });

  it("opens the Add dialog titled for whichever column's Add button was clicked, and creates a category into that column only", async () => {
    createMockApi([]);
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: /add income category/i }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/^add income category$/i)).toBeInTheDocument();

    const addButton = within(dialog).getByRole("button", { name: /^add category$/i });
    expect(addButton).toBeDisabled();

    await user.type(within(dialog).getByLabelText(/^name/i), "Freelance");
    await waitFor(() => expect(addButton).toBeEnabled());
    await user.click(addButton);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText(/category saved/i)).toBeInTheDocument();

    const incomeHeading = screen.getByRole("heading", { name: /^income categories$/i });
    const incomePanel = incomeHeading.closest("[class*=MuiPaper]") as HTMLElement;
    expect(within(incomePanel).getByText("Freelance")).toBeInTheDocument();

    const expenseHeading = screen.getByRole("heading", { name: /^expense categories$/i });
    const expensePanel = expenseHeading.closest("[class*=MuiPaper]") as HTMLElement;
    expect(within(expensePanel).queryByText("Freelance")).not.toBeInTheDocument();
  });

  it("opens the Edit dialog pre-filled, gating Save until dirty, and updates the row in place", async () => {
    createMockApi([makeCategory({ id: 1, name: "Groceries", category_type: "expense" })]);
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Groceries")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^edit$/i }));

    const dialog = await screen.findByRole("dialog");
    const saveButton = within(dialog).getByRole("button", { name: /save changes/i });
    expect(saveButton).toBeDisabled();

    const nameField = within(dialog).getByLabelText(/^name/i);
    await user.clear(nameField);
    await user.type(nameField, "Groceries & Household");

    await waitFor(() => expect(saveButton).toBeEnabled());
    await user.click(saveButton);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText(/category saved/i)).toBeInTheDocument();
    expect(await screen.findByText("Groceries & Household")).toBeInTheDocument();
  });

  it("renders Edit and Delete icon buttons per row, with Delete using the destructive error color and a 44x44 hit target", async () => {
    createMockApi([makeCategory({ id: 1, name: "Groceries", category_type: "expense" })]);
    renderPage();

    await waitFor(() => expect(screen.getByText("Groceries")).toBeInTheDocument());

    const editButton = screen.getByRole("button", { name: /^edit$/i });
    const deleteButton = screen.getByRole("button", { name: /^delete$/i });

    expect(editButton).toHaveStyle({ width: "44px", height: "44px" });
    expect(deleteButton).toHaveStyle({ width: "44px", height: "44px" });
    expect(deleteButton.className).toMatch(/colorError/i);
  });

  it("opens a Delete confirmation dialog on the row's Delete icon click, without deleting yet", async () => {
    const fetchMock = createMockApi([makeCategory({ id: 1, name: "Groceries", category_type: "expense" })]);
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Groceries")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^delete$/i }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/delete category\?/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/this can't be undone/i)).toBeInTheDocument();
    expect(screen.getByText("Groceries")).toBeInTheDocument();

    const deleteCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "DELETE",
    );
    expect(deleteCall).toBeUndefined();
  });

  it("defaults focus to Cancel (not Delete) in the confirmation dialog, so an accidental Enter keypress does not delete", async () => {
    const fetchMock = createMockApi([makeCategory({ id: 1, name: "Groceries", category_type: "expense" })]);
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Groceries")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^delete$/i }));

    const dialog = await screen.findByRole("dialog");
    const cancelButton = within(dialog).getByRole("button", { name: /^cancel$/i });
    await waitFor(() => expect(cancelButton).toHaveFocus());

    await user.keyboard("{Enter}");

    const deleteCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "DELETE",
    );
    expect(deleteCall).toBeUndefined();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("clicking Cancel closes the confirmation dialog with no API call made", async () => {
    const fetchMock = createMockApi([makeCategory({ id: 1, name: "Groceries", category_type: "expense" })]);
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Groceries")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^delete$/i }));

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Groceries")).toBeInTheDocument();
    const deleteCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "DELETE",
    );
    expect(deleteCall).toBeUndefined();
  });

  it("clicking Delete calls the delete mutation, removes the row, and shows a 'Category deleted' Snackbar", async () => {
    const fetchMock = createMockApi([makeCategory({ id: 1, name: "Groceries", category_type: "expense" })]);
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Groceries")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^delete$/i }));

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^delete$/i }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText(/category deleted/i)).toBeInTheDocument();
    expect(screen.queryByText("Groceries")).not.toBeInTheDocument();

    const deleteCall = fetchMock.mock.calls.find(
      ([url, init]) => url === "/api/categories/1/" && (init as RequestInit | undefined)?.method === "DELETE",
    );
    expect(deleteCall).toBeDefined();
  });

  it("shows the specific in-use copy (not the generic delete error) when deleting an in-use category returns 409", async () => {
    createMockApi([makeCategory({ id: 1, name: "Groceries", category_type: "expense" })]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const originalImpl = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (String(input) === "/api/categories/1/" && method === "DELETE") {
        // Backend 409 contract (04-06): PROTECTed in-use category.
        return new Response(JSON.stringify({ detail: "in_use" }), { status: 409 });
      }
      return originalImpl(input, init);
    });
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Groceries")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^delete$/i }));

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^delete$/i }));

    // The exact UI-SPEC §4 contract copy -- and NOT the generic error.
    expect(
      await screen.findByText("This category is used by existing transactions and can't be deleted."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/couldn't delete this category/i)).not.toBeInTheDocument();

    // Confirmation dialog closed, row intact (nothing was deleted).
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Groceries")).toBeInTheDocument();
  });

  it("shows a 'Couldn't delete this category' error Snackbar and leaves the row intact on a failed delete", async () => {
    createMockApi([makeCategory({ id: 1, name: "Groceries", category_type: "expense" })]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const originalImpl = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (String(input) === "/api/categories/1/" && method === "DELETE") {
        return new Response(null, { status: 500 });
      }
      return originalImpl(input, init);
    });
    renderPage();
    const user = userEvent.setup();

    await waitFor(() => expect(screen.getByText("Groceries")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^delete$/i }));

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^delete$/i }));

    expect(await screen.findByText(/couldn't delete this category/i)).toBeInTheDocument();
    expect(screen.getByText("Groceries")).toBeInTheDocument();
  });
});
