import { Box, Link, Stack, Typography } from "@mui/material";
import type { SvgIconComponent } from "@mui/icons-material";
// Icon export names verified in the running container against @mui/icons-material
// before import (UI-SPEC Note #8): LocalFireDepartment / PriceCheck / TrackChanges /
// AutoAwesome / ReceiptLong / EventAvailable / EmojiEvents all present. All are
// non-directional glyphs -- they never mirror under RTL.
import LocalFireDepartment from "@mui/icons-material/LocalFireDepartment";
import PriceCheck from "@mui/icons-material/PriceCheck";
import TrackChanges from "@mui/icons-material/TrackChanges";
import AutoAwesome from "@mui/icons-material/AutoAwesome";
import ReceiptLong from "@mui/icons-material/ReceiptLong";
import EventAvailable from "@mui/icons-material/EventAvailable";
import EmojiEvents from "@mui/icons-material/EmojiEvents";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useAchievementsQuery, type AchievementBadge } from "../../lib/api/useAchievements";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { useLocale } from "../locale/LocaleProvider";

// AchievementsWidget (D-04, UI-SPEC §3) -- the compact Dashboard-landing surface, the
// second of the two gamification surfaces alongside the /achievements page. It is
// mounted on the UpcomingDuePage ONLY when the opt-out is ON (that gate lives at the
// mount site); its OWN concern is the first-run empty state + the at-a-glance streak +
// latest-badge lines + the "Go to Achievements" link.
//   * Line 1 -- current streak: LocalFireDepartment (Positive tint active / muted
//     text.disabled paused) + the current count in the COMPACT Heading role (variant
//     h6, NEUTRAL text.primary, never colored/blanked) + the streak.unit label; paused
//     (D-03, non-punitive) swaps in the neutral streak.pausedShort copy -- never red,
//     never a broken flame.
//   * Line 2 -- latest badge: the most-recently-earned badge's family glyph + its Body
//     name, or the widget.empty encouragement on first run.
// Every numeral renders via toPersianDigits (fa) / ASCII (en), <bdi>-wrapped. The money
// formatter is NEVER used here -- the streak is a plain integer, not money (D-07).

// family -> its verified, non-directional glyph (mirrors BadgeCard's map).
const FAMILY_GLYPH: Record<string, SvgIconComponent> = {
  streak: LocalFireDepartment,
  under_budget: PriceCheck,
  goal: TrackChanges,
  feature: AutoAwesome,
  volume: ReceiptLong,
  on_time: EventAvailable,
};

// The most-recently-earned badge (max earned_at among earned) -- the widget's Line 2.
function latestEarnedBadge(badges: AchievementBadge[]): AchievementBadge | null {
  const earned = badges.filter((b) => b.earned && b.earned_at);
  if (earned.length === 0) return null;
  return earned.reduce((a, b) => ((a.earned_at ?? "") >= (b.earned_at ?? "") ? a : b));
}

export function AchievementsWidget() {
  const { t } = useTranslation("achievements");
  const { locale } = useLocale();
  const navigate = useNavigate();
  const { data } = useAchievementsQuery();

  const num = (n: number) => (locale === "fa" ? toPersianDigits(n) : String(n));

  const streak = data?.streak;
  const latest = data ? latestEarnedBadge(data.badges) : null;
  // First run: no streak days accrued AND no badge earned yet.
  const firstRun = !streak || (streak.total === 0 && !latest);

  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "leaf.main",
        p: 3,
        mt: 3,
      }}
    >
      <Stack spacing={1}>
        {/* Almanac eyebrow (microLabel) heading -- the compact editorial band label. */}
        <Typography variant="microLabel" component="div" color="text.secondary">
          {t("widget.heading")}
        </Typography>

        {firstRun ? (
          // Own first-run empty state -- neutral encouragement, never a blank card.
          <Typography variant="body2" color="text.secondary">
            {t("widget.empty")}
          </Typography>
        ) : (
          <>
            {/* Line 1 -- current streak at a glance (compact Heading role). */}
            <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
              <LocalFireDepartment
                fontSize="small"
                sx={{ color: streak!.paused ? "text.disabled" : "success.main" }}
              />
              {/* Compact almanac figure for the at-a-glance count -- NEUTRAL, never money. */}
              <Typography
                variant="sectionHeading"
                component="div"
                className="figure"
                sx={{ color: "text.primary", fontVariantNumeric: "tabular-nums" }}
              >
                <bdi>{num(streak!.current)}</bdi>
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {streak!.paused ? t("streak.pausedShort") : t("streak.unit")}
              </Typography>
            </Stack>

            {/* Line 2 -- latest earned badge (family glyph + Body name). */}
            {latest && (
              <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                {(() => {
                  const Glyph = FAMILY_GLYPH[latest.family] ?? EmojiEvents;
                  return <Glyph fontSize="small" sx={{ color: "text.primary" }} />;
                })()}
                <Typography variant="body1" color="text.primary">
                  {t(`family.${latest.family}`, { defaultValue: t("family.feature") })}
                </Typography>
              </Stack>
            )}
          </>
        )}

        {/* "Go to Achievements" text-link (accent link allowance) -> /achievements. */}
        <Link
          component="button"
          type="button"
          underline="hover"
          sx={{ alignSelf: "flex-start" }}
          onClick={() => navigate("/achievements")}
        >
          {t("widget.goTo")}
        </Link>
      </Stack>
    </Box>
  );
}
