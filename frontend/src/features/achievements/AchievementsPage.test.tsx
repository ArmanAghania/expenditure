import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { createAppTheme } from "../../theme";
import enAchievements from "../../i18n/locales/en/achievements.json";
import faAchievements from "../../i18n/locales/fa/achievements.json";
import { LocaleProvider } from "../locale/LocaleProvider";
import { useAuthStore } from "../../auth/authStore";
import type { Achievements } from "../../lib/api/useAchievements";
import type { UserSettings } from "../../lib/api/useUserSettings";
import { AchievementsPage } from "./AchievementsPage";

// The page's FIVE distinct states (loading / error / opted-out / first-run empty /
// populated) run for real against the two mocked hooks. The opted-out row proves D-05
// (the toggle OFF hides the gallery, showing a neutral notice), and the populated row
// proves the D-07 money-free points figure (a plain integer, never grouped, never a
// currency). The achievements namespace is registered by 12-07; the test re-seeds it so
// the real copy renders.
const h = vi.hoisted(() => ({
  data: undefined as Achievements | undefined,
  isLoading: false,
  isError: false,
  settings: undefined as UserSettings | undefined,
}));

vi.mock("../../lib/api/useAchievements", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useAchievements")>();
  return {
    ...actual,
    useAchievementsQuery: () => ({ data: h.data, isLoading: h.isLoading, isError: h.isError }),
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

const enabledSettings: UserSettings = {
  locale: "en",
  calendar_pref: "gregorian",
  default_currency: "IRR",
  gamification_enabled: true,
};

const theme = createAppTheme("ltr");

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <I18nextProvider i18n={i18n}>
          <LocaleProvider>
            <AchievementsPage />
          </LocaleProvider>
        </I18nextProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe("AchievementsPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    h.data = undefined;
    h.isLoading = false;
    h.isError = false;
    h.settings = enabledSettings;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the loading state", () => {
    h.isLoading = true;
    renderPage();
    expect(screen.getByLabelText(/loading your achievements/i)).toBeInTheDocument();
  });

  it("renders the error state", () => {
    h.isError = true;
    renderPage();
    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();
  });

  it("renders the opted-out notice (not the gallery) when gamification_enabled is false", () => {
    h.settings = { ...enabledSettings, gamification_enabled: false };
    // Data is present, but the opt-out must win: no gallery, no streak.
    h.data = {
      streak: { current: 5, longest: 9, total: 40, paused: false },
      points: 1234,
      badges: [{ slug: "streak7", family: "streak", tier: 1, points: 10, earned: true, earned_at: "2026-01-01" }],
    };
    renderPage();
    expect(screen.getByText(/achievements are turned off/i)).toBeInTheDocument();
    // The neutral notice offers a Settings link (the only affordance in this state).
    expect(screen.getByRole("link", { name: /open settings/i })).toBeInTheDocument();
    // The gallery title must NOT appear -- the surface is hidden (D-05).
    expect(screen.queryByText(/^Badges$/)).not.toBeInTheDocument();
    // And no streak unit line leaks through.
    expect(screen.queryByText(/day streak/i)).not.toBeInTheDocument();
  });

  it("renders the heading via the almanac Masthead (gold rule), not a plain h4", () => {
    h.data = {
      streak: { current: 5, longest: 9, total: 40, paused: false },
      points: 1234,
      badges: [{ slug: "streak7", family: "streak", tier: 1, points: 10, earned: true, earned_at: "2026-01-01" }],
    };
    const { container } = renderPage();
    // The Masthead's signature gold identity rule element is present (the h4 heading is gone).
    expect(container.querySelector(".masthead-rule")).not.toBeNull();
    expect(container.querySelector("h4")).toBeNull();
    expect(screen.getByText(/^Achievements$/)).toBeInTheDocument();
  });

  it("renders the first-run empty state when there is no streak and no earned badge", () => {
    h.data = {
      streak: { current: 0, longest: 0, total: 0, paused: false },
      points: 0,
      badges: [{ slug: "streak7", family: "streak", tier: 1, points: 10, earned: false, earned_at: null }],
    };
    renderPage();
    expect(screen.getByText(/no achievements yet/i)).toBeInTheDocument();
    // No gallery in the first-run empty state.
    expect(screen.queryByText(/^Badges$/)).not.toBeInTheDocument();
  });

  it("renders the populated state with streak, points and gallery; points is a plain integer, not money", () => {
    h.data = {
      streak: { current: 5, longest: 9, total: 40, paused: false },
      points: 1234,
      badges: [
        { slug: "streak7", family: "streak", tier: 1, points: 10, earned: true, earned_at: "2026-01-01" },
        { slug: "goal_reached", family: "goal", tier: 1, points: 20, earned: false, earned_at: null },
      ],
    };
    renderPage();
    // Streak hero + gallery composed in.
    expect(screen.getByText(/day streak/i)).toBeInTheDocument();
    expect(screen.getByText(/^Badges$/)).toBeInTheDocument();
    // Points render as a PLAIN integer -- no grouping (no "1,234"), no currency (no "IRR").
    expect(screen.getByText("1234")).toBeInTheDocument();
    expect(screen.queryByText(/1,234/)).not.toBeInTheDocument();
    expect(screen.queryByText(/IRR/)).not.toBeInTheDocument();
    // The locked badge shows its criterion hint, never a blank slot.
    expect(screen.getByText(/not yet earned/i)).toBeInTheDocument();
  });
});
