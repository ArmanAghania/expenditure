import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { useForm } from "react-hook-form";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import { NotificationsSection, type SettingsFormValues } from "./NotificationsSection";
import { useAuthStore } from "../../auth/authStore";
import type { TelegramStatus } from "../../lib/api/useNotifications";
import type { NotificationPreferences } from "../../lib/api/useNotificationPreferences";

type MockState = {
  telegram: TelegramStatus;
  prefs: NotificationPreferences;
  testStatus: number;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function createMockFetch(state: MockState) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url === "/api/notifications/telegram/" && method === "GET") return json(state.telegram);
    if (url === "/api/notifications/preferences/" && method === "GET") return json(state.prefs);
    if (url === "/api/notifications/telegram/link-code/" && method === "POST")
      return json(
        { code: "abc123", deep_link: "https://t.me/TestBot?start=abc123", expires_at: "2026-07-16T00:15:00Z" },
        201,
      );
    if (url === "/api/notifications/telegram/unlink/" && method === "POST")
      return json({ linked: false });
    if (url === "/api/notifications/test/" && method === "POST") {
      if (state.testStatus >= 400) return new Response(JSON.stringify({ code: "err" }), { status: state.testStatus });
      return json({ queued: true });
    }
    return json({});
  });
}

function Harness({ formDirty = false, defaults }: { formDirty?: boolean; defaults?: Partial<SettingsFormValues> }) {
  const { control } = useForm<SettingsFormValues>({
    mode: "onChange",
    defaultValues: {
      calendar_pref: "jalali",
      default_currency: "IRR",
      in_app_enabled: true,
      email_enabled: true,
      telegram_enabled: true,
      lead_time_days: "3",
      ...defaults,
    },
  });
  return <NotificationsSection control={control} formDirty={formDirty} />;
}

function renderSection(
  opts: {
    formDirty?: boolean;
    defaults?: Partial<SettingsFormValues>;
    telegram?: Partial<TelegramStatus>;
    prefs?: Partial<NotificationPreferences>;
    testStatus?: number;
  } = {},
) {
  const state: MockState = {
    telegram: { configured: true, linked: false, bot_username: "TestBot", ...opts.telegram },
    prefs: {
      in_app_enabled: true,
      email_enabled: true,
      telegram_enabled: true,
      lead_time_days: 3,
      ...opts.prefs,
    },
    testStatus: opts.testStatus ?? 200,
  };
  const fetchMock = createMockFetch(state);
  vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock as typeof fetch);

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <Harness formDirty={opts.formDirty} defaults={opts.defaults} />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { ...utils, queryClient, state, fetchMock };
}

describe("NotificationsSection", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders three channel toggles (In-app, Email, Telegram)", async () => {
    renderSection();
    expect(await screen.findByRole("switch", { name: /in-app/i })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /email/i })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /telegram/i })).toBeInTheDocument();
  });

  it("normalizes Persian digits in the lead-time field", async () => {
    renderSection();
    const user = userEvent.setup();
    const field = (await screen.findByLabelText(/reminder lead time/i)) as HTMLInputElement;
    await user.clear(field);
    await user.type(field, "۱۲");
    expect(field.value).toBe("12");
  });

  it("shows the validation copy for an out-of-range lead time", async () => {
    renderSection();
    const user = userEvent.setup();
    const field = await screen.findByLabelText(/reminder lead time/i);
    await user.clear(field);
    await user.type(field, "31");
    expect(await screen.findByText(/whole number between 0 and 30/i)).toBeInTheDocument();
  });

  it("not-configured: Telegram switch + Connect disabled, caption shown, no chip", async () => {
    renderSection({ telegram: { configured: false, linked: false } });
    await waitFor(() => expect(screen.getByRole("switch", { name: /telegram/i })).toBeDisabled());
    expect(screen.getByRole("button", { name: /connect telegram/i })).toBeDisabled();
    expect(screen.getByText(/aren't set up on this server/i)).toBeInTheDocument();
    expect(screen.queryByText("Not linked")).not.toBeInTheDocument();
    expect(screen.queryByText("Linked")).not.toBeInTheDocument();
  });

  it("unlinked: Not-linked chip + enabled Connect that opens the deep link and enters waiting", async () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    renderSection({ telegram: { configured: true, linked: false } });
    const user = userEvent.setup();
    expect(await screen.findByText("Not linked")).toBeInTheDocument();
    const connect = screen.getByRole("button", { name: /connect telegram/i });
    expect(connect).toBeEnabled();
    await user.click(connect);
    await waitFor(() =>
      expect(openSpy).toHaveBeenCalledWith(
        "https://t.me/TestBot?start=abc123",
        "_blank",
        "noopener",
      ),
    );
    expect(await screen.findByText(/waiting for you to tap start/i)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });

  it("linked flipping true while waiting shows the success feedback + Linked chip + Unlink", async () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    const { queryClient, state } = renderSection({ telegram: { configured: true, linked: false } });
    const user = userEvent.setup();
    await screen.findByText("Not linked");
    const connect = screen.getByRole("button", { name: /connect telegram/i });
    expect(connect).toBeEnabled();
    await user.click(connect);
    await screen.findByText(/waiting for you to tap start/i);

    // Simulate the 5s poll landing after the user tapped Start in Telegram.
    state.telegram = { configured: true, linked: true, bot_username: "TestBot" };
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["notifications", "telegram-status"] });
    });

    expect(await screen.findByText("Telegram linked")).toBeInTheDocument();
    expect(screen.getByText("Linked")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /unlink/i })).toBeInTheDocument();
  });

  it("linked: Unlink posts immediately (no confirm) and shows unlinked feedback", async () => {
    renderSection({ telegram: { configured: true, linked: true } });
    const user = userEvent.setup();
    const unlinkBtn = await screen.findByRole("button", { name: /unlink/i });
    await user.click(unlinkBtn);
    expect(await screen.findByText("Telegram unlinked")).toBeInTheDocument();
  });

  it("shows the on-but-unlinked warning when saved prefs enable Telegram but it is not linked", async () => {
    renderSection({
      telegram: { configured: true, linked: false },
      prefs: { telegram_enabled: true },
    });
    expect(await screen.findByText(/telegram is on but not linked yet/i)).toBeInTheDocument();
  });

  it("test button disabled while the form is dirty with the dirty caption", async () => {
    renderSection({ formDirty: true });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /send test notification/i })).toBeDisabled(),
    );
    expect(screen.getByText("Save your changes first.")).toBeInTheDocument();
  });

  it("test button disabled when all saved channels are off with the no-channels caption", async () => {
    renderSection({
      prefs: { in_app_enabled: false, email_enabled: false, telegram_enabled: false },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /send test notification/i })).toBeDisabled(),
    );
    expect(screen.getByText("Turn on at least one channel first.")).toBeInTheDocument();
  });

  it("test send success shows the queued-semantics feedback", async () => {
    renderSection();
    const user = userEvent.setup();
    const btn = await screen.findByRole("button", { name: /send test notification/i });
    await waitFor(() => expect(btn).toBeEnabled());
    await user.click(btn);
    expect(await screen.findByText(/check your enabled channels/i)).toBeInTheDocument();
  });

  it("test send 429 shows the rate-limited copy", async () => {
    renderSection({ testStatus: 429 });
    const user = userEvent.setup();
    const btn = await screen.findByRole("button", { name: /send test notification/i });
    await waitFor(() => expect(btn).toBeEnabled());
    await user.click(btn);
    expect(await screen.findByText(/sending test notifications too quickly/i)).toBeInTheDocument();
  });

  it("test send other error shows the generic test error copy", async () => {
    renderSection({ testStatus: 500 });
    const user = userEvent.setup();
    const btn = await screen.findByRole("button", { name: /send test notification/i });
    await waitFor(() => expect(btn).toBeEnabled());
    await user.click(btn);
    expect(await screen.findByText(/couldn't send the test notification/i)).toBeInTheDocument();
  });
});
