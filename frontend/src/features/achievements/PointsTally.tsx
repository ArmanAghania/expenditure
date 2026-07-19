import { Paper, Stack, Typography } from "@mui/material";
// Icon export verified in the running container against @mui/icons-material before
// import (UI-SPEC Note #8): Stars.js present. Non-directional glyph -- never mirrors
// under RTL.
import Stars from "@mui/icons-material/Stars";
import { useTranslation } from "react-i18next";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { useLocale } from "../locale/LocaleProvider";

// PointsTally (GAME-02/03 / D-07, UI-SPEC §2b) -- a monotonic "you've done a lot"
// integer on a grey.100 secondary surface. It is emphatically NOT money: no money
// formatter, no currency, no decimals, no grouping, no Positive/accent tint -- a
// NEUTRAL Heading-role figure with a neutral Stars glyph and a "points" caption. Every
// numeral via toPersianDigits (fa) / ASCII (en), <bdi>-wrapped for RTL.

export type PointsTallyProps = {
  points: number; // plain int -- NEVER routed through the money formatter
};

export function PointsTally({ points }: PointsTallyProps) {
  const { t } = useTranslation("achievements");
  const { locale } = useLocale();

  const value = locale === "fa" ? toPersianDigits(points) : String(points);

  return (
    <Paper sx={{ bgcolor: "grey.100", p: 3 }}>
      <Stack spacing={1} sx={{ alignItems: "center", textAlign: "center" }}>
        <Stars sx={{ fontSize: 32, color: "text.secondary" }} />
        {/* Heading role (h6), NEUTRAL text.primary -- a plain integer, not money. */}
        <Typography variant="h6" sx={{ color: "text.primary" }}>
          <bdi>{value}</bdi>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t("points.caption")}
        </Typography>
      </Stack>
    </Paper>
  );
}
