import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

// The gamification wire contract (12-05 backend, AchievementsView; owner-scoped read of
// the caller's own progress). Points and streak counts are PLAIN INTEGERS -- they are
// NOT money, so they are NEVER routed through formatMoney/Decimal-string handling; they
// are rendered downstream via toPersianDigits in the fa locale. The backend lands in
// Wave 4; until then this is a mockable, stable contract the surface plans (12-08/09/10)
// build against.

// One badge in the catalog, with the caller's earned state stamped on. `earned_at` is a
// server date STRING (or null when not yet earned) -- formatted at the display boundary,
// never parsed to a numeric type. `family` groups it (streak / under_budget / goal /
// feature / volume / on_time) for the i18n family + criteria copy, and `slug` IS the
// criteria key. `tier`/`points` are optional catalog metadata the current surfaces do not
// consume (the achievements endpoint omits them; badge criteria/tier are derived from the
// slug) -- kept optional so the declared type matches the real payload.
export type AchievementBadge = {
  slug: string;
  family: string;
  tier?: number;
  points?: number;
  earned: boolean;
  earned_at: string | null;
};

// The full achievements payload for the current user: the streak block (current/longest/
// total days logged, and whether the current run is paused -- GAME-04 / D-03 neutral
// state), the points total, and the badge catalog with earned state.
export type Achievements = {
  streak: { current: number; longest: number; total: number; paused: boolean };
  points: number; // plain int -- NOT money, never formatMoney
  badges: AchievementBadge[];
};

// GET the caller's achievements. Keyed ["achievements"]. Mirrors useSpendForecastQuery's
// throw-on-!ok idiom; auth is the shared apiFetch bearer (no new auth surface, T-12-auth).
export function useAchievementsQuery() {
  return useQuery({
    queryKey: ["achievements"],
    queryFn: async (): Promise<Achievements> => {
      const res = await apiFetch("/api/gamification/achievements/");
      if (!res.ok) throw new Error("Failed to load achievements");
      return res.json();
    },
  });
}
