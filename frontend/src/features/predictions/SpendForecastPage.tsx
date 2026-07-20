import { Alert, Box, CircularProgress, Container, Typography } from "@mui/material";
import Insights from "@mui/icons-material/Insights";
import { useTranslation } from "react-i18next";
import { Masthead } from "../../components/almanac";
import { useSpendForecastQuery } from "../../lib/api/useSpendForecast";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { type CurrencyCode } from "../../lib/money/formatMoney";
import { apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { PredictedVsActualCard } from "./PredictedVsActualCard";

// SpendForecastPage (PRED-01/PRED-02, UI-SPEC §3) -- the read-only predicted-vs-actual
// surface for the current month. It mirrors NetWorthPage's Container + four visually
// distinct states (loading / error / empty / populated); there is deliberately NO CTA
// (the locked monthly PredictionSnapshot is the source of truth -- no recompute, D-04).
// The "This month" period label renders in the user's calendar_pref (Jalali month name
// + Persian digits in fa). Empty = no snapshot yet (the beat hasn't produced this
// month's forecast, or no history) -> the explicit empty state, never a 500 (Pitfall 6).

export function SpendForecastPage() {
  const { t } = useTranslation(["predictions", "common"]);
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const currency = (settings?.default_currency ?? "IRR") as CurrencyCode;
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const { data, isLoading, isError } = useSpendForecastQuery();

  // The current month in calendar_pref (Jalali month name in fa, Gregorian in en) --
  // the single date-formatting path, mirroring Trend.tsx's formatDate. The wire is
  // Gregorian ISO; the display calendar is applied only at this boundary.
  const todayIso = new Date().toISOString().slice(0, 10);
  const monthLabel = apiToDateObject(todayIso, calendar, dateLocale).format("MMMM YYYY");

  const content = (() => {
    if (isLoading) {
      return (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
          <CircularProgress aria-label={t("predictions:loading")} />
        </Box>
      );
    }
    if (isError || !data) {
      return (
        <Box sx={{ mt: 4 }}>
          <Alert severity="error">{t("common:genericError")}</Alert>
        </Box>
      );
    }
    // Empty = no snapshot for this period yet (an empty array from the endpoint).
    if (data.length === 0) {
      return (
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <Insights sx={{ fontSize: 48, color: "text.secondary" }} />
          <Typography variant="h6" sx={{ mt: 1 }}>
            {t("predictions:empty.heading")}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {t("predictions:empty.body")}
          </Typography>
        </Box>
      );
    }
    return <PredictedVsActualCard rows={data} currency={currency} />;
  })();

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      {/* Almanac masthead: the serif "Spend forecast" identity (predictions:nav) with a
          Jalali period eyebrow (dateline → microLabel), the gold rule self-drawing. No CTA
          — the locked monthly PredictionSnapshot is read-only (D-04). The card title
          "Predicted vs. actual" (predictions:heading) still lives inside the card (§3a). */}
      <Masthead
        title={t("predictions:nav")}
        dateline={t("predictions:period", { month: monthLabel })}
      />
      {content}
    </Container>
  );
}
