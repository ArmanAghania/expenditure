import { useRef } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useGSAP, stagger } from "../../motion";
import type { AchievementBadge } from "../../lib/api/useAchievements";
import { BadgeCard } from "./BadgeCard";

// BadgeGallery (GAME-02/03 / D-08, UI-SPEC §Achievements) -- a Heading-role titled section
// over a responsive grid of BadgeCards, ordered EARNED-FIRST-then-locked. The order is set
// EXPLICITLY (a stable sort, not the payload order) so RTL mirrors the frame, not the
// data -- and so the earned cards always lead regardless of how the API returns them.
// The seals stagger in on load (mirroring the LedgerTable `stagger(".ledger-row")` idiom);
// the stagger helper self-guards reduced-motion -> static (opacity 1), so nothing is lost.

export type BadgeGalleryProps = {
  badges: AchievementBadge[];
};

export function BadgeGallery({ badges }: BadgeGalleryProps) {
  const { t } = useTranslation("achievements");
  const scope = useRef<HTMLDivElement>(null);

  // Explicit earned-first ordering (stable): earned (true) sorts before locked (false).
  const ordered = [...badges].sort(
    (a, b) => Number(b.earned) - Number(a.earned),
  );

  // Reveal the seals in order (short fade+rise); reduced-motion snaps every seal to its
  // final visible state, so the same badges show statically.
  useGSAP(
    () => {
      stagger(".badge-seal");
    },
    { scope, dependencies: [ordered] },
  );

  return (
    <Stack spacing={2}>
      <Typography variant="h6">{t("badges.title")}</Typography>
      <Box
        ref={scope}
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "repeat(2, 1fr)",
            sm: "repeat(3, 1fr)",
            md: "repeat(4, 1fr)",
          },
          gap: 2,
        }}
      >
        {ordered.map((badge) => (
          <Box key={badge.slug} className="badge-seal">
            <BadgeCard badge={badge} />
          </Box>
        ))}
      </Box>
    </Stack>
  );
}
