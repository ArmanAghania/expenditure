import { Box, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { AchievementBadge } from "../../lib/api/useAchievements";
import { BadgeCard } from "./BadgeCard";

// BadgeGallery (GAME-02/03 / D-08, UI-SPEC §2c) -- a Heading-role titled section over a
// responsive grid of BadgeCards, ordered EARNED-FIRST-then-locked. The order is set
// EXPLICITLY (a stable sort, not the payload order) so RTL mirrors the frame, not the
// data -- and so the earned cards always lead regardless of how the API returns them.

export type BadgeGalleryProps = {
  badges: AchievementBadge[];
};

export function BadgeGallery({ badges }: BadgeGalleryProps) {
  const { t } = useTranslation("achievements");

  // Explicit earned-first ordering (stable): earned (true) sorts before locked (false).
  const ordered = [...badges].sort(
    (a, b) => Number(b.earned) - Number(a.earned),
  );

  return (
    <Stack spacing={2}>
      <Typography variant="h6">{t("badges.title")}</Typography>
      <Box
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
          <BadgeCard key={badge.slug} badge={badge} />
        ))}
      </Box>
    </Stack>
  );
}
