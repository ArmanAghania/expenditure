import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, useLocation } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { Notification } from "../../lib/api/useNotifications";
import { NotificationBell } from "./NotificationBell";

// Combined harness (05-PATTERNS §frontend tests): I18nextProvider +
// QueryClientProvider (retry-disabled) + LocaleProvider + MemoryRouter, auth
// driven via the store, network driven via a fetch spy routed by URL.

const RECENT = new Date(Date.now() - 5 * 60_000).toISOString();

function makeNotification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: 1,
    title: "Test notification",
    body: "Your notification channels are working.",
    link: null,
    read_at: null,
    created_at: RECENT,
    ...overrides,
  };
}

type StubOpts = {
  count?: number;
  list?: Notification[];
  listStatus?: number;
  listPending?: boolean;
  markStatus?: number;
};

function stubFetch(opts: StubOpts = {}) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("unread-count")) {
      return Promise.resolve(new Response(JSON.stringify({ count: opts.count ?? 0 }), { status: 200 }));
    }
    if (url.includes("mark-read")) {
      return Promise.resolve(
        new Response(JSON.stringify({ id: 1, read_at: "2026-07-16T12:00:00Z" }), {
          status: opts.markStatus ?? 200,
        }),
      );
    }
    if (url.includes("/api/users/me/settings/")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ locale: "en", calendar_pref: "gregorian", default_currency: "IRR" }),
          { status: 200 },
        ),
      );
    }
    if (url === "/api/notifications/") {
      if (opts.listPending) return new Promise<Response>(() => {});
      if (opts.listStatus && opts.listStatus >= 400) {
        return Promise.resolve(new Response(null, { status: opts.listStatus }));
      }
      const results = opts.list ?? [];
      return Promise.resolve(
        new Response(JSON.stringify({ count: results.length, next: null, previous: null, results }), {
          status: 200,
        }),
      );
    }
    return Promise.resolve(new Response("{}", { status: 200 }));
  });
}

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location">{loc.pathname}</div>;
}

function renderBell() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>
          <MemoryRouter initialEntries={["/"]}>
            <NotificationBell />
            <LocationProbe />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("NotificationBell", () => {
  beforeEach(async () => {
    useAuthStore.setState({ accessToken: "fake", status: "authenticated" });
    await i18n.changeLanguage("en");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("hides the badge and uses the zero label when there are no unread", async () => {
    stubFetch({ count: 0 });
    renderBell();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument(),
    );
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });

  it("shows the unread count and the exact count in the accessible name", async () => {
    stubFetch({ count: 3 });
    renderBell();
    await waitFor(() => expect(screen.getByText("3")).toBeInTheDocument());
    expect(
      screen.getByRole("button", { name: "Notifications (3 unread)" }),
    ).toBeInTheDocument();
  });

  it("caps the badge at 9+ (LTR run) while keeping the exact count in the label", async () => {
    stubFetch({ count: 11 });
    renderBell();
    await waitFor(() => expect(screen.getByText("9+")).toBeInTheDocument());
    expect(screen.getByText("9+").getAttribute("dir")).toBe("ltr");
    expect(
      screen.getByRole("button", { name: "Notifications (11 unread)" }),
    ).toBeInTheDocument();
  });

  it("renders the badge count in Persian digits in fa", async () => {
    await i18n.changeLanguage("fa");
    stubFetch({ count: 5 });
    renderBell();
    await waitFor(() => expect(screen.getByText("۵")).toBeInTheDocument());
  });

  it("shows the loading state while the list query is in flight", async () => {
    stubFetch({ listPending: true });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button"));
    expect(await screen.findByLabelText("Loading notifications")).toBeInTheDocument();
  });

  it("shows the error state when the list request fails", async () => {
    stubFetch({ listStatus: 500 });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button"));
    expect(
      await screen.findByText("Something went wrong. Please try again."),
    ).toBeInTheDocument();
  });

  it("shows the empty state when there are no notifications", async () => {
    stubFetch({ list: [] });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button"));
    expect(await screen.findByText("No notifications yet")).toBeInTheDocument();
    expect(screen.getByText("Reminders and updates will appear here.")).toBeInTheDocument();
  });

  it("renders an unread dot only for unread rows", async () => {
    stubFetch({
      list: [
        makeNotification({ id: 1, title: "Unread one", read_at: null }),
        makeNotification({ id: 2, title: "Read one", read_at: "2026-07-01T00:00:00Z" }),
      ],
    });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button"));
    await screen.findByText("Unread one");
    expect(screen.getAllByTestId("notification-unread-dot")).toHaveLength(1);
  });

  it("marks a linkless unread row read WITHOUT closing the dropdown", async () => {
    const fetchMock = stubFetch({
      list: [makeNotification({ id: 7, link: null, read_at: null })],
    });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button"));
    await user.click(await screen.findByText("Test notification"));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes("/7/mark-read/")),
      ).toBe(true),
    );
    // dropdown header still present => menu stayed open
    expect(screen.getByText("Notifications")).toBeInTheDocument();
    expect(screen.getByTestId("location").textContent).toBe("/");
  });

  it("marks read, navigates, and closes when clicking a linked unread row", async () => {
    const fetchMock = stubFetch({
      list: [makeNotification({ id: 9, link: "/transactions", read_at: null })],
    });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button"));
    await user.click(await screen.findByText("Test notification"));

    await waitFor(() =>
      expect(screen.getByTestId("location").textContent).toBe("/transactions"),
    );
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/9/mark-read/"))).toBe(true);
    await waitFor(() => expect(screen.queryByText("Notifications")).not.toBeInTheDocument());
  });

  it("navigates a linked READ row WITHOUT calling mark-read", async () => {
    const fetchMock = stubFetch({
      list: [makeNotification({ id: 4, link: "/accounts", read_at: "2026-07-01T00:00:00Z" })],
    });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button"));
    await user.click(await screen.findByText("Test notification"));

    await waitFor(() =>
      expect(screen.getByTestId("location").textContent).toBe("/accounts"),
    );
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("mark-read"))).toBe(false);
  });

  it("does nothing for a linkless READ row", async () => {
    const fetchMock = stubFetch({
      list: [makeNotification({ id: 5, link: null, read_at: "2026-07-01T00:00:00Z" })],
    });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button"));
    await user.click(await screen.findByText("Test notification"));

    // still open, no navigation, no mark-read
    expect(screen.getByText("Notifications")).toBeInTheDocument();
    expect(screen.getByTestId("location").textContent).toBe("/");
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("mark-read"))).toBe(false);
  });

  it("surfaces a generic error Snackbar when mark-read fails and keeps the menu open", async () => {
    stubFetch({
      list: [makeNotification({ id: 8, link: null, read_at: null })],
      markStatus: 500,
    });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button"));
    await user.click(await screen.findByText("Test notification"));

    expect(
      await screen.findByText("Something went wrong. Please try again."),
    ).toBeInTheDocument();
    expect(screen.getByText("Notifications")).toBeInTheDocument();
  });
});
