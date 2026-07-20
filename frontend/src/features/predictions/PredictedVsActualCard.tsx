import { Box, Card, Stack, Typography, useTheme } from "@mui/material";
import { BarChart } from "@mui/x-charts";
import { useTranslation } from "react-i18next";
import type { SpendForecastRow } from "../../lib/api/useSpendForecast";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { useLocale } from "../locale/LocaleProvider";
import { absDecimal, isZeroDecimal } from "../../lib/money/decimalMath";

// PredictedVsActualCard (PRED-02, UI-SPEC §3a) -- the honest "we predicted X, you've
// spent Y" comparison for the current month. It REUSES the Phase-10 @mui/x-charts
// BarChart (Trend.tsx is the only other chart in the repo -- no second chart lib, no
// new dependency) in a horizontal layout: the category on the band (y) axis, two
// series -- Predicted (neutral text.disabled token) and Actual-so-far (primary.main).
// The over/under MEANING lives ONLY in the colored delta text beside each category,
// never in a re-colored bar, so the whole chart never reads alarm-red.
//
// Money discipline (T-11-float): every DISPLAYED figure formats the original decimal
// STRING via formatMoney; the chart parses to Number ONLY for the bar plot geometry
// (mirrors Trend.tsx:71-76). Axis + tooltip numerals route through the chart
// valueFormatter -> formatMoney (Persian digits in fa), never a raw locale formatter.
//
// Delta-only color (T-11-alarm, §Color): the per-category delta is the ONLY colored
// element -- over-budget = Attention error.main "+…over", under-budget = Positive
// success.main "−…under", parity = neutral text.secondary "On track" (no sign). The
// predicted + actual value figures themselves stay NEUTRAL text.primary (facts).

const CHART_HEIGHT = 320;

export function PredictedVsActualCard({
  rows,
  currency,
}: {
  rows: SpendForecastRow[];
  currency: CurrencyCode;
}) {
  const { t } = useTranslation(["predictions", "common"]);
  const theme = useTheme();
  const { locale } = useLocale();

  // Categories WITH a locked prediction feed the comparison bars; a category with
  // predicted === null (too little history, PRED-01) renders as a neutral empty row
  // below -- never a misleading zero-height bar (T-11-empty).
  const predicted = rows.filter((r) => r.predicted != null);
  const noPrediction = rows.filter((r) => r.predicted == null);

  // Explicit category order so RTL mirrors the FRAME, not the data (Trend.tsx:66-67).
  const categoryNames = predicted.map((r) => r.category_name);

  // Number() is used ONLY for the bar plot geometry (the one allowed coercion,
  // mirrors Trend.tsx) -- a null value maps to a GAP, never a false 0 bar.
  const num = (v: string | null): number | null =>
    v == null || v === "" ? null : Number(v);
  const predictedData = predicted.map((r) => num(r.predicted));
  const actualData = predicted.map((r) => num(r.actual));

  // The single money path for every axis/tooltip numeral: the plot-geometry number is
  // re-stringified and localized via formatMoney (signed, Persian digits in fa) --
  // never a raw locale-numeral formatter (Pitfall 8.4 / T-11-float).
  const moneyFormatter = (v: number | null): string =>
    v == null ? "" : formatMoney(String(v), currency, locale);

  // The per-category delta -- the ONLY colored element. Over-budget (delta > 0) =
  // Attention; under-budget (delta < 0, leading "-") = Positive; parity = neutral, no
  // sign. The +/- and label come from the copy template; the magnitude is formatMoney.
  const renderDelta = (delta: string | null) => {
    if (delta == null || isZeroDecimal(delta)) {
      return (
        <Typography variant="body2" color="text.secondary">
          {t("predictions:delta.onTrack")}
        </Typography>
      );
    }
    const isUnder = delta.startsWith("-");
    const magnitude = formatMoney(absDecimal(delta), currency, locale);
    const color = isUnder ? "success.main" : "error.main";
    const label = isUnder
      ? t("predictions:delta.under", { amount: magnitude })
      : t("predictions:delta.over", { amount: magnitude });
    return (
      <Typography variant="body2" sx={{ color }}>
        <bdi>{label}</bdi>
      </Typography>
    );
  };

  // A single category figures line: predicted + actual, both NEUTRAL text.primary.
  const figuresLine = (row: SpendForecastRow) => (
    <Typography variant="body2" color="text.primary">
      <bdi>
        {t("predictions:series.predicted")}: {formatMoney(row.predicted, currency, locale)}
      </bdi>
      {" · "}
      <bdi>
        {t("predictions:series.actual")}: {formatMoney(row.actual, currency, locale)}
      </bdi>
    </Typography>
  );

  return (
    <Card sx={{ p: 3, mt: 3, bgcolor: "grey.100" }}>
      <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
        {t("predictions:heading")}
      </Typography>

      {predicted.length > 0 && (
        <Box sx={{ width: "100%", height: CHART_HEIGHT }}>
          <BarChart
            height={CHART_HEIGHT}
            layout="horizontal"
            margin={{ left: 8, right: 8 }}
            yAxis={[{ data: categoryNames, scaleType: "band" }]}
            xAxis={[
              {
                // The value axis: ticks localize via formatMoney -- the tick value is
                // plot geometry only (Pitfall 8.4).
                valueFormatter: moneyFormatter,
              },
            ]}
            series={[
              {
                data: predictedData,
                label: t("predictions:series.predicted"),
                // Neutral/secondary token -- the predicted bar is a reference, not a
                // semantic state (§Color; no new hex).
                color: theme.palette.text.disabled,
                valueFormatter: moneyFormatter,
              },
              {
                data: actualData,
                label: t("predictions:series.actual"),
                color: theme.palette.primary.main,
                valueFormatter: moneyFormatter,
              },
            ]}
          />
        </Box>
      )}

      <Stack spacing={1} sx={{ mt: 2 }}>
        {predicted.map((row) => (
          <Box
            key={row.category}
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1,
              py: 0.5,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body1" color="text.primary">
                <bdi>{row.category_name}</bdi>
              </Typography>
              {figuresLine(row)}
            </Box>
            {renderDelta(row.delta)}
          </Box>
        ))}

        {/* Per-category empty treatment (PRED-01): a category present this month but
            with NO PredictionSnapshot shows a clear neutral row + caption, NOT a
            misleading zero bar. */}
        {noPrediction.map((row) => (
          <Box
            key={row.category}
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1,
              py: 0.5,
            }}
          >
            <Typography variant="body1" color="text.primary">
              <bdi>{row.category_name}</bdi>
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t("predictions:noPrediction")}
            </Typography>
          </Box>
        ))}
      </Stack>
    </Card>
  );
}
