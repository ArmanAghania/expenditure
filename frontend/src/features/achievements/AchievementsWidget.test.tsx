import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import i18n from "../../i18n";
import enAchievements from "../../i18n/locales/en/achievements.json";
import faAchievements from "../../i18n/locales/fa/achievements.json";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { Achievements } from "../../lib/api/useAchievements";
import { AchievementsWidget } from "./AchievementsWidget";

// The compact Dashboard widget (D-04, UI-SPEC §3) runs for real against the mocked
// achievements hook: it shows the at-a-glance streak + the latest-badge line, its OWN
// first-run empty state, and the D-03 non-punitive paused state (neutral copy, never
// red). The opt-out gate itself lives at the mount site (UpcomingDuePage), so the widget
// always renders here.
const h = vi.hoisted(() => ({ data: undefined as Achievements | undefined }));

vi.mock("../../lib/api/useAchievements", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useAchievements")>();
  return {
    ...actual,
    useAchievementsQuery: () => ({ data: h.data, isLoading: false, isError: false }),
  };
});

beforeAll(() => {
  i18n.addResourceBundle("en", "achievements", enAchievements, true, true);
  i18n.addResourceBundle("fa", "achievements", faAchievements, true, true);
});

function renderWidget() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <MemoryRouter>
            <AchievementsWidget />
          </MemoryRouter>
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("AchievementsWidget", () => {
  beforeEach(() => {
    h.data = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the current streak and the latest earned badge", () => {
    h.data = {
      streak: { current: 5, longest: 9, total: 40, paused: false },
      points: 1234,
      badges: [
        { slug: "streak7", family: "streak", tier: 1, points: 10, earned: true, earned_at: "2026-01-01" },
        { slug: "goal_reached", family: "goal", tier: 1, points: 20, earned: true, earned_at: "2026-03-01" },
      ],
    };
    renderWidget();
    // Streak count + unit at a glance.
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText(/day streak/i)).toBeInTheDocument();
    // Latest badge = the most-recently-earned (goal, 2026-03-01), not the older streak.
    expect(screen.getByText(/goal milestone/i)).toBeInTheDocument();
    // The "Go to Achievements" link is always present.
    expect(screen.getByText(/go to achievements/i)).toBeInTheDocument();
  });

  it("renders the real glyph + label for a wire-shaped under_budget latest badge (not the fallback)", () => {
    // Regression guard: the backend sends snake_case families ("under_budget"). If the
    // widget's FAMILY_GLYPH / family.* keys drift back to camelCase, this line falls
    // through to the EmojiEvents glyph + "Getting started" fallback.
    h.data = {
      streak: { current: 3, longest: 9, total: 40, paused: false },
      points: 500,
      badges: [
        { slug: "under_budget_t1", family: "under_budget", tier: 1, points: 15, earned: true, earned_at: "2026-04-01" },
      ],
    };
    renderWidget();
    expect(screen.getByTestId("PriceCheckIcon")).toBeInTheDocument();
    expect(screen.queryByTestId("EmojiEventsIcon")).not.toBeInTheDocument();
    expect(screen.getByText(/under budget/i)).toBeInTheDocument();
    expect(screen.queryByText(/getting started/i)).not.toBeInTheDocument();
  });

  it("renders its own first-run empty state when there is no streak and no earned badge", () => {
    h.data = {
      streak: { current: 0, longest: 0, total: 0, paused: false },
      points: 0,
      badges: [{ slug: "streak7", family: "streak", tier: 1, points: 10, earned: false, earned_at: null }],
    };
    renderWidget();
    expect(screen.getByText(/log a transaction to start your streak/i)).toBeInTheDocument();
    expect(screen.queryByText(/day streak/i)).not.toBeInTheDocument();
  });

  it("renders the paused streak neutrally (D-03) -- neutral copy, no red/broken flame", () => {
    h.data = {
      streak: { current: 0, longest: 12, total: 30, paused: true },
      points: 100,
      badges: [{ slug: "streak7", family: "streak", tier: 1, points: 10, earned: true, earned_at: "2026-01-01" }],
    };
    renderWidget();
    // The neutral paused (short) copy, never a "day streak" active unit line.
    expect(screen.getByText(/paused — pick it back up/i)).toBeInTheDocument();
    expect(screen.queryByText(/^day streak$/i)).not.toBeInTheDocument();
  });
});
