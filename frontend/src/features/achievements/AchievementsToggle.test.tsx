import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { SettingsPage } from "../settings/SettingsPage";
import { useAuthStore } from "../../auth/authStore";

// The opt-out toggle (GAME-04 / D-05) is a `UserSettings` field wired through the
// SettingsPage form. These tests prove the full round-trip against the real
// SettingsPage so the Pitfall-6 wiring (defaults / hydrate / mergedSettings PATCH)
// is exercised end-to-end -- if any wiring point is missed the toggle silently
// resets and one of these fails.
const SETTINGS_PATH = "/api/users/me/settings/";
const PREFERENCES_PATH = "/api/notifications/preferences/";
const TELEGRAM_PATH = "/api/notifications/telegram/";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

/** Stateful mock of the settings + preferences + telegram REST surface. */
function createMockApi(initial?: { gamification_enabled?: boolean }) {
  const settings = {
    locale: "en",
    calendar_pref: "jalali",
    default_currency: "IRR",
    gamification_enabled: initial?.gamification_enabled ?? true,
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
      Object.assign(settings, JSON.parse((init!.body as string) ?? "{}"));
      return json(settings);
    }
    if (url === PREFERENCES_PATH && method === "GET") return json(prefs);
    if (url === PREFERENCES_PATH && method === "PATCH") {
      Object.assign(prefs, JSON.parse((init!.body as string) ?? "{}"));
      return json(prefs);
    }
    if (url === TELEGRAM_PATH && method === "GET")
      return json({ configured: true, linked: false, bot_username: "TestBot" });
    return json({});
  });

  return { fetchMock, getSettings: () => settings };
}

function patchCalls(fetchMock: ReturnType<typeof createMockApi>["fetchMock"], path: string) {
  return fetchMock.mock.calls.filter(
    ([url, init]) => String(url) === path && (init?.method ?? "GET").toUpperCase() === "PATCH",
  );
}

function renderPage(fetchMock: ReturnType<typeof createMockApi>["fetchMock"]) {
  vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock as typeof fetch);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <SettingsPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("AchievementsToggle (Settings opt-out wiring)", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("hydrates the toggle ON from loaded settings (default)", async () => {
    const { fetchMock } = createMockApi({ gamification_enabled: true });
    renderPage(fetchMock);
    const toggle = await screen.findByRole("switch", { name: /achievements & streaks/i });
    expect(toggle).toBeChecked();
  });

  it("hydrates the toggle OFF when the persisted value is false (no silent reset — Pitfall 6)", async () => {
    const { fetchMock } = createMockApi({ gamification_enabled: false });
    renderPage(fetchMock);
    const toggle = await screen.findByRole("switch", { name: /achievements & streaks/i });
    // If any wiring point were missing, the toggle would stay at its default ON.
    // The hydrate effect flips it to the persisted false once the query resolves.
    await waitFor(() => expect(toggle).not.toBeChecked());
  });

  it("toggling OFF and saving PATCHes settings with gamification_enabled=false", async () => {
    const mock = createMockApi({ gamification_enabled: true });
    renderPage(mock.fetchMock);
    const user = userEvent.setup();

    const toggle = await screen.findByRole("switch", { name: /achievements & streaks/i });
    await user.click(toggle); // turn OFF

    const save = screen.getByRole("button", { name: /save changes/i });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);

    await waitFor(() => expect(patchCalls(mock.fetchMock, SETTINGS_PATH)).toHaveLength(1));
    const body = JSON.parse(patchCalls(mock.fetchMock, SETTINGS_PATH)[0][1]!.body as string);
    expect(body.gamification_enabled).toBe(false);
    // The mutation routes through the settings endpoint, not the preferences one.
    expect(patchCalls(mock.fetchMock, PREFERENCES_PATH)).toHaveLength(0);
    // Server truth reflects the change.
    expect(mock.getSettings().gamification_enabled).toBe(false);
  });

  it("re-hydrates the persisted value after save (Save disables — form is clean)", async () => {
    const { fetchMock } = createMockApi({ gamification_enabled: true });
    renderPage(fetchMock);
    const user = userEvent.setup();

    const toggle = await screen.findByRole("switch", { name: /achievements & streaks/i });
    await user.click(toggle);

    const save = screen.getByRole("button", { name: /save changes/i });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);

    // After the successful save the form resets to the persisted baseline
    // (which now includes gamification_enabled) so Save goes clean again.
    await waitFor(() => expect(save).toBeDisabled());
    expect(toggle).not.toBeChecked();
  });
});
