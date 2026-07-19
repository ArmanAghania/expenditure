import { Card, Stack, Typography } from "@mui/material";
import type { SvgIconComponent } from "@mui/icons-material";
// Icon export names verified in the running container against @mui/icons-material
// before import (UI-SPEC Note #8): LocalFireDepartment / PriceCheck / TrackChanges /
// AutoAwesome / ReceiptLong / EventAvailable / EmojiEvents / CheckCircleOutlined /
// LockOutlined all present. All are non-directional glyphs -- they never mirror in RTL.
import LocalFireDepartment from "@mui/icons-material/LocalFireDepartment";
import PriceCheck from "@mui/icons-material/PriceCheck";
import TrackChanges from "@mui/icons-material/TrackChanges";
import AutoAwesome from "@mui/icons-material/AutoAwesome";
import ReceiptLong from "@mui/icons-material/ReceiptLong";
import EventAvailable from "@mui/icons-material/EventAvailable";
import EmojiEvents from "@mui/icons-material/EmojiEvents";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import LockOutlined from "@mui/icons-material/LockOutlined";
import { useTranslation } from "react-i18next";
import type { AchievementBadge } from "../../lib/api/useAchievements";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { useLocale } from "../locale/LocaleProvider";

// BadgeCard (GAME-02/03 / D-08, UI-SPEC §2c) -- one badge, earned or locked.
//   * Earned = white Card, full-opacity family glyph, Body name, a Positive
//     CheckCircleOutlined marker at the logical end, an optional neutral earned-on date.
//   * Locked = grey.100 Card, reduced-opacity glyph (text.disabled), LockOutlined
//     marker, the "Not yet earned" caption + the criterion hint -- an honestly-labeled
//     NOT-YET, never a misleading-empty slot, never dimmed-to-shame, never red.
// Non-money: the money formatter is never used anywhere in this feature.

export type BadgeCardProps = {
  badge: AchievementBadge;
};

// family -> its verified, non-directional glyph.
const FAMILY_GLYPH: Record<string, SvgIconComponent> = {
  streak: LocalFireDepartment,
  under_budget: PriceCheck,
  goal: TrackChanges,
  feature: AutoAwesome,
  volume: ReceiptLong,
  on_time: EventAvailable,
};

// slug -> the criterion-hint i18n key (+ interpolation vars). volume_* slugs carry the
// threshold in the suffix and drive the pluralized criteria.volume copy; the rest are a
// static map. Falls back to the family label so a never-before-seen slug still renders
// a hint rather than a blank.
function criterionKey(slug: string): { key: string; vars?: Record<string, unknown> } {
  if (slug.startsWith("volume_")) {
    const count = Number.parseInt(slug.slice("volume_".length), 10);
    return { key: "criteria.volume", vars: { count: Number.isNaN(count) ? 0 : count } };
  }
  const STATIC: Record<string, string> = {
    streak7: "criteria.streak7",
    streak30: "criteria.streak30",
    streak100: "criteria.streak100",
    under_budget_t1: "criteria.underBudget",
    under_budget_t2: "criteria.underBudget2",
    goal_reached: "criteria.goalReached",
    on_time: "criteria.onTime",
  };
  if (slug in STATIC) return { key: STATIC[slug] };
  if (slug.startsWith("feature")) return { key: "criteria.feature" };
  return { key: "criteria.feature" };
}

export function BadgeCard({ badge }: BadgeCardProps) {
  const { t } = useTranslation("achievements");
  const { locale } = useLocale();

  const Glyph = FAMILY_GLYPH[badge.family] ?? EmojiEvents;
  const familyLabel = t(`family.${badge.family}`, { defaultValue: t("family.feature") });

  const digits = (s: string) => (locale === "fa" ? toPersianDigits(s) : s);

  return (
    <Card
      variant="outlined"
      sx={{
        bgcolor: badge.earned ? "background.paper" : "grey.100",
        p: 2,
        height: "100%",
      }}
    >
      <Stack spacing={1} sx={{ alignItems: "center", textAlign: "center" }}>
        <Glyph
          sx={{
            fontSize: 36,
            color: badge.earned ? "text.primary" : "text.disabled",
            opacity: badge.earned ? 1 : 0.5,
          }}
        />
        {/* Body-role family name -- neutral for both states. */}
        <Typography variant="body1" color="text.primary">
          {familyLabel}
        </Typography>

        {badge.earned ? (
          <Stack spacing={0.5} sx={{ alignItems: "center" }}>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
              {/* Positive marker -- the sparing celebratory tint (no new hex). */}
              <CheckCircleOutlined sx={{ fontSize: 18, color: "success.main" }} />
              <Typography variant="caption" color="text.secondary">
                {t("badge.earned")}
              </Typography>
            </Stack>
            {badge.earned_at && (
              <Typography variant="caption" color="text.secondary">
                <EarnedOnDate iso={badge.earned_at} />
              </Typography>
            )}
          </Stack>
        ) : (
          <Stack spacing={0.5} sx={{ alignItems: "center" }}>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
              {/* Neutral locked marker -- never red, never shame (D-08). */}
              <LockOutlined sx={{ fontSize: 18, color: "text.disabled" }} />
              <Typography variant="caption" color="text.secondary">
                {t("badge.locked")}
              </Typography>
            </Stack>
            {/* The criterion hint -- an honest NOT-YET, never a blank slot. */}
            <Typography variant="caption" color="text.secondary">
              {(() => {
                const c = criterionKey(badge.slug);
                return digits(t(c.key, c.vars ?? {}));
              })()}
            </Typography>
          </Stack>
        )}
      </Stack>
    </Card>
  );
}

// The earned-on date, formatted in the user's calendar_pref at the display boundary.
// A tiny sub-component so useCalendarConfig runs unconditionally (Rules of Hooks).
function EarnedOnDate({ iso }: { iso: string }) {
  const { t } = useTranslation("achievements");
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);
  const formatted = apiToDateObject(iso, calendar, dateLocale).format("YYYY/MM/DD");
  return <>{t("badge.earnedOn", { date: formatted })}</>;
}
