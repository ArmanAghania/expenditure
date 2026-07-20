import { Box, Stack, Typography } from "@mui/material";
// Icon export verified in the running container against @mui/icons-material before
// import (UI-SPEC Note #8): Stars.js present. Non-directional glyph -- never mirrors
// under RTL.
import Stars from "@mui/icons-material/Stars";
import { useTranslation } from "react-i18next";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { useLocale } from "../locale/LocaleProvider";

// PointsTally (GAME-02/03 / D-07, UI-SPEC §2b) -- a monotonic "you've done a lot"
// integer on an almanac `background.paper` surface + `leaf` hairline. It is emphatically NOT
// money: no money formatter, no currency, no decimals, no grouping, and never the income accent
// tint (that accent is reserved for income / income-asset figures) -- a NEUTRAL serif
// sectionHeading figure with a muted Stars glyph and a "points" caption. There is NO count-up here
// (the streak is the screen's one count-up). Every numeral via toPersianDigits (fa) / ASCII (en),
// <bdi>-wrapped for RTL.

export type PointsTallyProps = {
  points: number; // plain int -- NEVER routed through the money formatter
};

export function PointsTally({ points }: PointsTallyProps) {
  const { t } = useTranslation("achievements");
  const { locale } = useLocale();

  const value = locale === "fa" ? toPersianDigits(points) : String(points);

  return (
    <Box sx={{ bgcolor: "background.paper", border: "1px solid", borderColor: "leaf.main", p: 3 }}>
      <Stack spacing={1} sx={{ alignItems: "center", textAlign: "center" }}>
        <Stars sx={{ fontSize: 32, color: "text.secondary" }} />
        {/* Almanac sectionHeading figure, NEUTRAL text.primary -- a plain integer, not money,
            never the income accent. No count-up (the streak owns the screen's one count-up). */}
        <Typography
          variant="sectionHeading"
          component="div"
          className="figure"
          sx={{ color: "text.primary", fontVariantNumeric: "tabular-nums" }}
        >
          <bdi>{value}</bdi>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t("points.caption")}
        </Typography>
      </Stack>
    </Box>
  );
}
