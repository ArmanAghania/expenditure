import { useRef } from "react";
import { Box, Stack, Typography, useTheme } from "@mui/material";
// Icon export verified in the running container against @mui/icons-material before
// import (UI-SPEC Note #8): LocalFireDepartment.js present. Non-directional glyph --
// never mirrors under RTL.
import LocalFireDepartment from "@mui/icons-material/LocalFireDepartment";
import { useTranslation } from "react-i18next";
import { useGSAP, settle } from "../../motion";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { useLocale } from "../locale/LocaleProvider";

// StreakHero (GAME-01 / D-02 / D-03, UI-SPEC §2a Achievements) -- the screen's focal figure,
// re-skinned into the almanac language: it ADOPTS the almanac headline-figure visual grammar (a
// serif headlineFigure count on a `background.paper` surface + gold `leaf` hairline) but must NOT
// pass through the almanac money-figure primitive (which money-formats its value) -- the streak is
// a plain integer, never money (D-07). It is also the screen's ONE count-up (D-03): the current-
// streak day count settles into place via the RAW `settle` helper wired onto a DISPLAY-ONLY
// numeric proxy, re-typeset every frame through `num()` (Persian digits in fa / ASCII in en). The
// at-rest figure is the exact `num(streak.current)`; reduced-motion → that final integer, with no
// animation (settle's own guard renders final state and returns undefined).
//
// Active = success-tinted flame + neutral ivory count. Paused (D-03, non-punitive) = the flame
// drops to muted `text.disabled` + a NEUTRAL "paused -- pick it back up" line; NEVER red, NEVER a
// broken flame, and the longest/total sub-lines stay foregrounded and unchanged (progress is
// never erased). Every numeral renders <bdi>-wrapped so the numeral run never reorders in RTL.

export type StreakHeroProps = {
  streak: { current: number; longest: number; total: number; paused: boolean };
};

export function StreakHero({ streak }: StreakHeroProps) {
  const { t } = useTranslation("achievements");
  const { locale } = useLocale();
  const theme = useTheme();
  const scope = useRef<HTMLDivElement>(null);
  const figureRef = useRef<HTMLElement>(null);

  // Plain-integer display; NEVER routed through the money formatter -- streak is not
  // money (D-07). The exact at-rest figure, re-typeset never re-computed.
  const num = (n: number) => (locale === "fa" ? toPersianDigits(n) : String(n));
  // i18next interpolates {{count}} as ASCII digits; in fa we convert the whole
  // translated string (Persian copy carries no ASCII digits, so this only touches the
  // numeral run) so the count matches the numeral rule.
  const digits = (s: string) => (locale === "fa" ? toPersianDigits(s) : s);

  const exactFigure = num(streak.current);

  // D-03: the screen's ONE count-up. Mirrors the almanac money-figure's settle wiring, but on a
  // PLAIN integer re-typeset through num() (never the money formatter): a numeric proxy settles
  // from 0 to streak.current, each frame written into figureRef via num(Math.round(v)); onComplete
  // lands EXACTLY on num(streak.current). Reduced-motion → settle renders final state + returns
  // undefined, so setExact runs immediately (no animation).
  useGSAP(
    () => {
      const setExact = () => {
        if (figureRef.current) figureRef.current.textContent = exactFigure;
      };
      const tween = settle(streak.current, (v) => {
        if (figureRef.current) figureRef.current.textContent = num(Math.round(v));
      });
      if (tween) tween.eventCallback("onComplete", setExact);
      else setExact();
    },
    { scope, dependencies: [streak.current, locale] },
  );

  return (
    <Box
      ref={scope}
      sx={{
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "leaf.main",
        p: 3,
      }}
    >
      <Stack spacing={1} sx={{ alignItems: "center", textAlign: "center" }}>
        {/* Flame at the logical start: success tint when active, muted (NOT red) when
            paused -- the D-03 non-punitive rule. */}
        <LocalFireDepartment
          sx={{ fontSize: 40, color: streak.paused ? "text.disabled" : "success.main" }}
        />
        {/* Current-streak day count -- the almanac headline figure, NEUTRAL ivory
            (text.primary), never colored/blanked. Initial content is the exact figure so the
            at-rest / reduced-motion render is correct before any tween runs. A paused run may
            legitimately render as ۰/0. */}
        <Typography
          variant="headlineFigure"
          component="div"
          className="figure"
          sx={{ color: theme.palette.text.primary, fontVariantNumeric: "tabular-nums" }}
        >
          <bdi ref={figureRef}>{exactFigure}</bdi>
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
    </Box>
  );
}
