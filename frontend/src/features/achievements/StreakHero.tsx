import { Paper, Stack, Typography } from "@mui/material";
// Icon export verified in the running container against @mui/icons-material before
// import (UI-SPEC Note #8): LocalFireDepartment.js present. Non-directional glyph --
// never mirrors under RTL.
import LocalFireDepartment from "@mui/icons-material/LocalFireDepartment";
import { useTranslation } from "react-i18next";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { useLocale } from "../locale/LocaleProvider";

// StreakHero (GAME-01 / D-02 / D-03, UI-SPEC §2a) -- the screen's focal figure,
// mirroring HeroTotal's Display-role figure on a grey.100 secondary surface BUT with
// every money concern (the money formatter / StalePriceBadge) stripped: the streak is a
// plain integer count, never money. Active = Positive-tinted flame + neutral count.
// Paused (D-03, non-punitive) = the flame drops to muted text.disabled + a NEUTRAL
// "paused -- pick it back up" line; NEVER red, NEVER a broken flame, and the
// longest/total sub-lines stay foregrounded and unchanged (progress never erased).
// Every numeral renders via toPersianDigits (fa) / ASCII (en), <bdi>-wrapped so the
// numeral run never reorders in RTL.

export type StreakHeroProps = {
  streak: { current: number; longest: number; total: number; paused: boolean };
};

export function StreakHero({ streak }: StreakHeroProps) {
  const { t } = useTranslation("achievements");
  const { locale } = useLocale();

  // Plain-integer display; NEVER routed through the money formatter -- streak is not
  // money (D-07).
  const num = (n: number) => (locale === "fa" ? toPersianDigits(n) : String(n));
  // i18next interpolates {{count}} as ASCII digits; in fa we convert the whole
  // translated string (Persian copy carries no ASCII digits, so this only touches the
  // numeral run) so the count matches the numeral rule.
  const digits = (s: string) => (locale === "fa" ? toPersianDigits(s) : s);

  return (
    <Paper sx={{ bgcolor: "grey.100", p: 3 }}>
      <Stack spacing={1} sx={{ alignItems: "center", textAlign: "center" }}>
        {/* Flame at the logical start: Positive tint when active, muted (NOT red) when
            paused -- the D-03 non-punitive rule. */}
        <LocalFireDepartment
          sx={{ fontSize: 40, color: streak.paused ? "text.disabled" : "success.main" }}
        />
        {/* Current-streak day count -- Display role (h4), NEUTRAL text.primary, never
            colored/blanked. A paused run may legitimately render as ۰/0. */}
        <Typography variant="h4" sx={{ color: "text.primary" }}>
          <bdi>{num(streak.current)}</bdi>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t("streak.unit")}
        </Typography>
        {/* Paused = neutral Label copy; no red, no shame (D-03). */}
        {streak.paused && (
          <Typography variant="body2" color="text.secondary">
            {t("streak.paused")}
          </Typography>
        )}
        {/* Longest + total FOREGROUNDED as two neutral sub-lines -- progress is never
            erased, even while paused (D-03). */}
        <Typography variant="body2" color="text.primary">
          <bdi>{digits(t("streak.longest", { count: streak.longest }))}</bdi>
        </Typography>
        <Typography variant="body2" color="text.primary">
          <bdi>{digits(t("streak.total", { count: streak.total }))}</bdi>
        </Typography>
      </Stack>
    </Paper>
  );
}
