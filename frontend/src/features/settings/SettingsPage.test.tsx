import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { ThemeModeProvider } from "../theme/ThemeModeProvider";
import { SettingsPage } from "./SettingsPage";
import { useAuthStore } from "../../auth/authStore";

const SETTINGS_PATH = "/api/users/me/settings/";
const PREFERENCES_PATH = "/api/notifications/preferences/";
const TELEGRAM_PATH = "/api/notifications/telegram/";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

/** Stateful mock of the settings + preferences + telegram REST surface. */
function createMockApi(overrides?: { failSettings?: boolean; failPrefs?: boolean }) {
  const settings = {
    locale: "en",
    calendar_pref: "jalali",
    default_currency: "IRR",
    gamification_enabled: true,
  };
  const prefs = {
    in_app_enabled: true,
    email_enabled: true,
    telegram_enabled: true,
    lead_time_days: 3,
  };

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();

    if (url === SETTINGS_PATH && method === "GET") return json(settings);
    if (url === SETTINGS_PATH && method === "PATCH") {
      if (overrides?.failSettings) return json({ detail: "boom" }, 500);
      Object.assign(settings, JSON.parse((init!.body as string) ?? "{}"));
      return json(settings);
    }
    if (url === PREFERENCES_PATH && method === "GET") return json(prefs);
    if (url === PREFERENCES_PATH && method === "PATCH") {
      if (overrides?.failPrefs) return json({ detail: "boom" }, 500);
      Object.assign(prefs, JSON.parse((init!.body as string) ?? "{}"));
      return json(prefs);
    }
    if (url === TELEGRAM_PATH && method === "GET")
      return json({ configured: true, linked: false, bot_username: "TestBot" });
    return json({});
  });

  return fetchMock;
}

function patchCalls(fetchMock: ReturnType<typeof createMockApi>, path: string) {
  return fetchMock.mock.calls.filter(
    ([url, init]) => String(url) === path && (init?.method ?? "GET").toUpperCase() === "PATCH",
  );
}

function renderPage(fetchMock: ReturnType<typeof createMockApi>) {
  vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock as typeof fetch);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <ThemeModeProvider>
          <LocaleProvider>
            <SettingsPage />
          </LocaleProvider>
        </ThemeModeProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("SettingsPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders exactly 4 currency options", async () => {
    renderPage(createMockApi());
    const user = userEvent.setup();
    await waitFor(() => screen.getByRole("combobox"));
    await user.click(screen.getByRole("combobox"));
    const options = await screen.findAllByRole("option");
    expect(options).toHaveLength(4);
  });

  it("disables Save until the form is dirty", async () => {
    renderPage(createMockApi());
    await waitFor(() => screen.getByRole("button", { name: /save changes/i }));
    expect(screen.getByRole("button", { name: /save changes/i })).toBeDisabled();
  });

  it("renders the Notifications section", async () => {
    renderPage(createMockApi());
    expect(await screen.findByRole("switch", { name: /in-app/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /send test notification/i })).toBeInTheDocument();
  });

  it("editing only a preference PATCHes preferences but NOT settings", async () => {
    const fetchMock = createMockApi();
    renderPage(fetchMock);
    const user = userEvent.setup();

    const emailSwitch = await screen.findByRole("switch", { name: /email/i });
    await user.click(emailSwitch); // pref-only edit

    const save = screen.getByRole("button", { name: /save changes/i });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);

    await waitFor(() => expect(patchCalls(fetchMock, PREFERENCES_PATH)).toHaveLength(1));
    expect(patchCalls(fetchMock, SETTINGS_PATH)).toHaveLength(0);
  });

  it("editing only a setting PATCHes settings but NOT preferences", async () => {
    const fetchMock = createMockApi();
    renderPage(fetchMock);
    const user = userEvent.setup();

    await screen.findByRole("switch", { name: /in-app/i }); // both queries resolved
    await user.click(screen.getByRole("button", { name: /gregorian/i })); // settings-only edit

    const save = screen.getByRole("button", { name: /save changes/i });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);

    await waitFor(() => expect(patchCalls(fetchMock, SETTINGS_PATH)).toHaveLength(1));
    expect(patchCalls(fetchMock, PREFERENCES_PATH)).toHaveLength(0);
  });

  it("preferences PATCH body carries only preference fields with a numeric lead time", async () => {
    const fetchMock = createMockApi();
    renderPage(fetchMock);
    const user = userEvent.setup();

    const emailSwitch = await screen.findByRole("switch", { name: /email/i });
    await user.click(emailSwitch);

    const save = screen.getByRole("button", { name: /save changes/i });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);

    await waitFor(() => expect(patchCalls(fetchMock, PREFERENCES_PATH)).toHaveLength(1));
    const body = JSON.parse(patchCalls(fetchMock, PREFERENCES_PATH)[0][1]!.body as string);
    expect(Object.keys(body).sort()).toEqual(
      ["email_enabled", "in_app_enabled", "lead_time_days", "telegram_enabled"].sort(),
    );
    expect(typeof body.lead_time_days).toBe("number");
    expect(body.email_enabled).toBe(false);
  });

  it("renders the Theme section with a Light/Dark/System toggle", async () => {
    renderPage(createMockApi());
    // Both queries resolved -> the page is fully hydrated.
    await screen.findByRole("switch", { name: /in-app/i });

    const group = screen.getByRole("group", { name: /theme/i });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /light/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /dark/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /system/i })).toBeInTheDocument();
  });

  it("changing the theme applies immediately and does NOT dirty the form / enable Save", async () => {
    renderPage(createMockApi());
    const user = userEvent.setup();

    // Wait until BOTH queries resolve (form baseline is set) and Save is disabled.
    await screen.findByRole("switch", { name: /in-app/i });
    const save = screen.getByRole("button", { name: /save changes/i });
    expect(save).toBeDisabled();

    // Toggle the theme (client-state, outside RHF) — Light then Dark.
    await user.click(screen.getByRole("button", { name: /light/i }));
    await user.click(screen.getByRole("button", { name: /dark/i }));

    // The theme control must never trip the RHF dirty/valid gate.
    expect(save).toBeDisabled();
  });

  it("keeps the form dirty and shows an error when a PATCH fails", async () => {
    const fetchMock = createMockApi({ failPrefs: true });
    renderPage(fetchMock);
    const user = userEvent.setup();

    const emailSwitch = await screen.findByRole("switch", { name: /email/i });
    await user.click(emailSwitch);

    const save = screen.getByRole("button", { name: /save changes/i });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);

    expect(await screen.findByText(/something went wrong|couldn't save|failed/i)).toBeInTheDocument();
    // Form stays dirty -> Save remains enabled for a retry.
    expect(save).toBeEnabled();
  });
});
