import { useRef } from "react";
import {
  Alert,
  Box,
  CircularProgress,
  Container,
  Link,
  Stack,
  Typography,
} from "@mui/material";
// Icon export verified in the running container against @mui/icons-material before
// import (UI-SPEC Note #8): EmojiEvents.js present. Non-directional glyph -- never
// mirrors under RTL.
import EmojiEvents from "@mui/icons-material/EmojiEvents";
import { useTranslation } from "react-i18next";
import { Masthead } from "../../components/almanac";
import { useGSAP, prefersReducedMotion } from "../../motion";
import { useAchievementsQuery } from "../../lib/api/useAchievements";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { StreakHero } from "./StreakHero";
import { PointsTally } from "./PointsTally";
import { BadgeGallery } from "./BadgeGallery";

// AchievementsPage (GAME-01/02/03/04, UI-SPEC §2) -- the read-only gamification surface,
// mirroring GoalsPage's Container shell + a `content` IIFE state-machine, but with a
// NET-NEW 5th state (opted-out) over GoalsPage's four. The state order is deliberate:
//   1. opted-out (settings.gamification_enabled === false) wins over everything -- D-05
//      hides ALL surfaces, so even when the endpoint still returns data we show the
//      neutral notice + a Settings link, NEVER the gallery.
//   2. loading -> CircularProgress (aria-labelled).
//   3. error -> generic Alert.
//   4. first-run empty (no streak days AND no earned badge yet) -> the EmojiEvents
//      encouragement, never a crash.
//   5. populated -> StreakHero -> PointsTally -> BadgeGallery, in section order.
// Read-only: no CTA (the surface reflects computed history, like /spend-forecast).

export function AchievementsPage() {
  const { t } = useTranslation(["achievements", "common"]);
  const { data, isLoading, isError } = useAchievementsQuery();
  const { data: settings } = useUserSettingsQuery();
  const scope = useRef<HTMLDivElement>(null);
  // Call-time reduced-motion read (the hard motion guard): the child primitives self-suppress,
  // and the page's own phase mirrors it below.
  const reducedMotion = prefersReducedMotion();

  // The ONE orchestrated load sequence, hosted on the page scope: the Masthead self-draws its
  // gold identity rule, StreakHero owns the screen's ONE settle count-up, and BadgeGallery
  // self-runs its badge-seal stagger -- each reduced-motion-guarded at its own call site. This
  // scope composes those child-owned phases as a single mount sequence; under reduced motion
  // there is no extra page-level timeline to suppress here.
  useGSAP(
    () => {
      if (reducedMotion) return;
    },
    { scope, dependencies: [reducedMotion] },
  );

  const content = (() => {
    // 1. Opt-out wins first (D-05): the page shows a neutral notice, not the gallery,
    //    even if the owner-scoped endpoint still serves data.
    if (settings && settings.gamification_enabled === false) {
      return (
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <Typography variant="h6" sx={{ mt: 1 }}>
            {t("achievements:optedOut.heading")}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2 }}>
            {t("achievements:optedOut.body")}
          </Typography>
          <Link href="/settings" underline="hover">
            {t("achievements:optedOut.link")}
          </Link>
        </Box>
      );
    }

    // 2. Loading.
    if (isLoading) {
      return (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
          <CircularProgress aria-label={t("achievements:loading")} />
        </Box>
      );
    }

    // 3. Error.
    if (isError || !data) {
      return (
        <Box sx={{ mt: 4 }}>
          <Alert severity="error">{t("common:genericError")}</Alert>
        </Box>
      );
    }

    // 4. First-run empty: no streak days accrued AND no badge earned yet.
    const hasEarnedBadge = data.badges.some((b) => b.earned);
    if (data.streak.total === 0 && !hasEarnedBadge) {
      return (
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <EmojiEvents sx={{ fontSize: 48, color: "text.secondary" }} />
          <Typography variant="h6" sx={{ mt: 1 }}>
            {t("achievements:empty.heading")}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {t("achievements:empty.body")}
          </Typography>
        </Box>
      );
    }

    // 5. Populated: streak hero -> points tally -> badge gallery (section order).
    return (
      <Stack spacing={3} sx={{ mt: 2 }}>
        <StreakHero streak={data.streak} />
        <PointsTally points={data.points} />
        <BadgeGallery badges={data.badges} />
      </Stack>
    );
  })();

  return (
    <Container ref={scope} maxWidth="md" sx={{ py: 4 }}>
      <Box sx={{ mb: 3 }}>
        <Masthead title={t("achievements:heading")} />
      </Box>
      {content}
    </Container>
  );
}
