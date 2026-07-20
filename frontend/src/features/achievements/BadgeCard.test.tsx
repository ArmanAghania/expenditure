import { describe, expect, it, beforeAll } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import enAchievements from "../../i18n/locales/en/achievements.json";
import faAchievements from "../../i18n/locales/fa/achievements.json";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { AchievementBadge } from "../../lib/api/useAchievements";
import { BadgeCard } from "./BadgeCard";

// Regression guard for the snake_case/camelCase family-key mismatch (12-VERIFICATION
// gap): the backend catalog (apps/gamification/catalog.py) emits snake_case family
// strings ("under_budget" / "on_time") and there is NO camelizing DRF renderer, so the
// wire delivers snake_case. If the frontend FAMILY_GLYPH / family.* i18n keys ever drift
// back to camelCase, these cards fall through to the EmojiEvents glyph + the
// "Getting started" (family.feature) fallback label. We assert on the REAL, wire-shaped
// family values so that regression can't recur silently.
beforeAll(() => {
  i18n.addResourceBundle("en", "achievements", enAchievements, true, true);
  i18n.addResourceBundle("fa", "achievements", faAchievements, true, true);
});

function renderBadge(badge: AchievementBadge) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <BadgeCard badge={badge} />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("BadgeCard family glyph + label (snake_case wire contract)", () => {
  it("renders the real PriceCheck glyph + 'Under budget' label for a wire-shaped under_budget badge (not the fallback)", () => {
    renderBadge({
      slug: "under_budget_t1",
      family: "under_budget",
      tier: 1,
      points: 15,
      earned: true,
      earned_at: null,
    });
    // Real family glyph, not the EmojiEvents fallback.
    expect(screen.getByTestId("PriceCheckIcon")).toBeInTheDocument();
    expect(screen.queryByTestId("EmojiEventsIcon")).not.toBeInTheDocument();
    // Real family label, not the "Getting started" (family.feature) fallback.
    expect(screen.getByText("Under budget")).toBeInTheDocument();
    expect(screen.queryByText("Getting started")).not.toBeInTheDocument();
  });

  it("renders the real EventAvailable glyph + 'On-time payment' label for a wire-shaped on_time badge (not the fallback)", () => {
    renderBadge({
      slug: "on_time",
      family: "on_time",
      tier: 1,
      points: 10,
      earned: true,
      earned_at: null,
    });
    expect(screen.getByTestId("EventAvailableIcon")).toBeInTheDocument();
    expect(screen.queryByTestId("EmojiEventsIcon")).not.toBeInTheDocument();
    expect(screen.getByText("On-time payment")).toBeInTheDocument();
    expect(screen.queryByText("Getting started")).not.toBeInTheDocument();
  });
});

// D-04 gold-seal contract: the earned treatment is a BESPOKE gold seal (a gold hairline
// ring + a gold-tinted family glyph, NEVER a gold fill, NEVER the Stamp primitive). A
// locked badge stays NEUTRAL (leaf/faint ring, LockOutlined, honest criterion hint) with
// NO gold token anywhere. These assert the load-bearing invariant: gold appears iff earned.
describe("BadgeCard D-04 gold-seal (earned) vs neutral locked", () => {
  it("renders the bespoke gold seal + CheckCircleOutlined marker for an earned badge (no lock)", () => {
    renderBadge({
      slug: "streak7",
      family: "streak",
      tier: 1,
      points: 20,
      earned: true,
      earned_at: null,
    });
    // The bespoke gold-seal frame is present ONLY when earned.
    expect(screen.getByTestId("badge-gold-seal")).toBeInTheDocument();
    // The positive earned marker, never the lock.
    expect(screen.getByTestId("CheckCircleOutlinedIcon")).toBeInTheDocument();
    expect(screen.queryByTestId("LockOutlinedIcon")).not.toBeInTheDocument();
  });

  it("renders a NEUTRAL locked badge (LockOutlined + criterion hint) with NO gold seal", () => {
    renderBadge({
      slug: "streak30",
      family: "streak",
      tier: 2,
      points: 50,
      earned: false,
      earned_at: null,
    });
    // No gold anywhere on a locked badge.
    expect(screen.queryByTestId("badge-gold-seal")).not.toBeInTheDocument();
    // The honest neutral NOT-YET marker, never the earned marker.
    expect(screen.getByTestId("LockOutlinedIcon")).toBeInTheDocument();
    expect(screen.queryByTestId("CheckCircleOutlinedIcon")).not.toBeInTheDocument();
    // The honest criterion hint (never a blank slot).
    expect(screen.getByText("Keep a 30-day streak.")).toBeInTheDocument();
  });
});
