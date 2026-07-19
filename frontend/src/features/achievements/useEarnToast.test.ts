import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import enAchievements from "../../i18n/locales/en/achievements.json";
import faAchievements from "../../i18n/locales/fa/achievements.json";
import type { Achievements } from "../../lib/api/useAchievements";
import type { UserSettings } from "../../lib/api/useUserSettings";
import { useEarnToast } from "./useEarnToast";

// useEarnToast (D-06) is a PURELY client-side localStorage last-seen compare -- it fires
// a Snackbar for a badge newer than the marker, is suppressed when opted out, and never
// re-fires for an already-seen badge. It NEVER creates a NotificationEvent and NEVER
// calls the server (the mocked hooks below feed it data; no fetch is involved). These
// tests assert exactly those three behaviours plus the marker advance.
const h = vi.hoisted(() => ({
  data: undefined as Achievements | undefined,
  settings: undefined as UserSettings | undefined,
}));

vi.mock("../../lib/api/useAchievements", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useAchievements")>();
  return {
    ...actual,
    useAchievementsQuery: () => ({ data: h.data, isLoading: false, isError: false }),
  };
});

vi.mock("../../lib/api/useUserSettings", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useUserSettings")>();
  return {
    ...actual,
    useUserSettingsQuery: () => ({ data: h.settings, isLoading: false, isError: false }),
  };
});

beforeAll(() => {
  i18n.addResourceBundle("en", "achievements", enAchievements, true, true);
  i18n.addResourceBundle("fa", "achievements", faAchievements, true, true);
});

const enabled: UserSettings = {
  locale: "en",
  calendar_pref: "gregorian",
  default_currency: "IRR",
  gamification_enabled: true,
};

const LAST_SEEN_KEY = "achievements:lastSeen";

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(
    QueryClientProvider,
    { client: queryClient },
    createElement(I18nextProvider, { i18n }, children),
  );
}

function badges(earnedAt: string | null) {
  return {
    streak: { current: 3, longest: 3, total: 3, paused: false },
    points: 30,
    badges: [
      { slug: "streak7", family: "streak", tier: 1, points: 10, earned: earnedAt !== null, earned_at: earnedAt },
    ],
  } as Achievements;
}

describe("useEarnToast", () => {
  beforeEach(() => {
    localStorage.clear();
    h.data = undefined;
    h.settings = enabled;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("fires a success toast for a badge newer than the last-seen marker", () => {
    localStorage.setItem(LAST_SEEN_KEY, "2026-01-01T00:00:00Z");
    h.data = badges("2026-05-01T00:00:00Z");
    const { result } = renderHook(() => useEarnToast(), { wrapper });
    expect(result.current.open).toBe(true);
    expect(result.current.title).toMatch(/streak milestone/i);
    // The marker is advanced past the earned badge so it will not re-fire.
    expect(localStorage.getItem(LAST_SEEN_KEY)).toBe("2026-05-01T00:00:00Z");
  });

  it("fires for the first-ever earned badge when no marker exists yet", () => {
    h.data = badges("2026-05-01T00:00:00Z");
    const { result } = renderHook(() => useEarnToast(), { wrapper });
    expect(result.current.open).toBe(true);
    expect(localStorage.getItem(LAST_SEEN_KEY)).toBe("2026-05-01T00:00:00Z");
  });

  it("does NOT fire when the gamification opt-out is OFF", () => {
    h.settings = { ...enabled, gamification_enabled: false };
    h.data = badges("2026-05-01T00:00:00Z");
    const { result } = renderHook(() => useEarnToast(), { wrapper });
    expect(result.current.open).toBe(false);
    // Suppressed entirely -- the marker is not even touched.
    expect(localStorage.getItem(LAST_SEEN_KEY)).toBeNull();
  });

  it("does NOT fire for an already-seen badge (marker at/after its earned_at)", () => {
    localStorage.setItem(LAST_SEEN_KEY, "2026-05-01T00:00:00Z");
    h.data = badges("2026-05-01T00:00:00Z");
    const { result } = renderHook(() => useEarnToast(), { wrapper });
    expect(result.current.open).toBe(false);
  });
});
