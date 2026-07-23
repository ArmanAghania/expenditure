import { Box, Typography, Link } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router";
import { Masthead } from "./almanac";

/**
 * NotFoundPage (UISC-04) — the almanac 404 catch-all. Static chrome: a compact
 * `Masthead` heading (`common:notFoundHeading`) + a `body1` explainer
 * (`common:notFoundBody`) + a turq **Back to dashboard** link to `/`. No data, no API.
 * Both themes (reads palette slots) and RTL-correct via the inherited logical layout.
 * Route-registered by the Wave-3 shell plan (18-06) as `<Route path="*" />`.
 */
export function NotFoundPage() {
  const { t } = useTranslation(["common"]);

  return (
    <Box sx={{ display: "flex", justifyContent: "center", pt: 8 }}>
      <Box sx={{ maxWidth: 440, width: "100%", px: 2 }}>
        <Masthead title={t("common:notFoundHeading")} />
        <Typography variant="body1" sx={{ mt: 2, mb: 2 }}>
          {t("common:notFoundBody")}
        </Typography>
        {/* Primary affordance = turq (MUI Link default color is `primary`, which is turq). */}
        <Link component={RouterLink} to="/" underline="hover">
          {t("common:backToDashboard")}
        </Link>
      </Box>
    </Box>
  );
}
