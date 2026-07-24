import { useRef } from "react";
import { Box, Card, Typography, useTheme } from "@mui/material";
import { BarChart } from "@mui/x-charts";
import { useTranslation } from "react-i18next";
import type { SpendForecastRow } from "../../lib/api/useSpendForecast";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { useLocale } from "../locale/LocaleProvider";
import { absDecimal, addDecimals, isZeroDecimal } from "../../lib/money/decimalMath";
import { almanacBarChartSx, almanacBarSeries } from "../../components/almanac";
import { useGSAP, stagger } from "../../motion";

// PredictedVsActualCard (UISC-02, D-01/D-02) -- the honest "we predicted X, you've spent
// Y" comparison for the current month, re-skinned onto the almanac surface as a dense
// predicted/actual/delta LEDGER TABLE (D-01) shown ALONGSIDE an almanac-restyled
// @mui/x-charts BarChart (D-02 -- the user explicitly KEPT the chart, overriding the
// UI-SPEC's drop recommendation). It reuses LedgerBand's visual grammar (microLabel
// column heads, `.figure` mono tabular-nums cells on `leaf` hairline rules, the gold
// border-top total row) without forcing three figures through the single-figure
// LedgerTable primitive.
//
// Money discipline (T-16-09 / CLAUDE.md): every DISPLAYED figure formats the original
// decimal STRING via formatMoney; the gold total row sums with the BigInt-backed
// addDecimals (never a float coercion on money) and a single null contribution
// degrades the total to the neutral em-dash, never a false 0. The chart parses to
// Number ONLY for the bar plot geometry (mirrors Trend.tsx); a null value maps to a
// GAP. Axis + tooltip numerals route through valueFormatter -> formatMoney.
//
// Delta-only color (T-16-10, §Color): the per-category delta is the ONLY colored cell --
// over-budget = garnet error.main, under-budget = grow success.main, parity = muted
// text.secondary "On track". The predicted + actual figures stay NEUTRAL ivory
// text.primary (facts). The BarChart bars are NEVER re-colored to alarm-red: predicted
// is the faint reference token, actual the turq data-series token (16-01) -- the
// over/under MEANING lives only in the delta text.

const CHART_HEIGHT = 320;

// Figure-column geometry so header, body, and total cells align (logical-end figures).
const FIGURE_COL = { width: 116, flexShrink: 0, textAlign: "end" as const };
const DELTA_COL = { width: 140, flexShrink: 0, textAlign: "end" as const };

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
  const scope = useRef<HTMLDivElement>(null);

  // Reveal the ledger rows in order (short fade+rise); the stagger guard snaps every
  // row to its final visible state under reduced motion, so the same rows show
  // statically (parity with LedgerTable).
  useGSAP(
    () => {
      stagger(".ledger-row");
    },
    { scope, dependencies: [rows] },
  );

  // Categories WITH a locked prediction feed the comparison bars; a category with
  // predicted === null (too little history, PRED-01) renders as a neutral row below --
  // never a misleading zero-height bar (T-16-10).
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
  // never a raw locale-numeral formatter (Pitfall 8.4 / T-16-09).
  const moneyFormatter = (v: number | null): string =>
    v == null ? "" : formatMoney(String(v), currency, locale);

  // The per-category delta -- the ONLY colored cell. Over-budget (delta > 0) = garnet
  // Attention; under-budget (delta < 0, leading "-") = grow Positive; parity = muted, no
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

  // A neutral ivory `.figure` cell -- predicted + actual are FACTS, never budget-colored.
  // A null money value formats to the neutral em-dash (formatMoney), never a false 0.
  const figureCell = (value: string | null, bold = false) => (
    <Typography
      className="figure"
      component="div"
      sx={{
        ...FIGURE_COL,
        fontVariantNumeric: "tabular-nums",
        fontWeight: bold ? 600 : 400,
        color: theme.palette.text.primary,
      }}
    >
      <bdi>{formatMoney(value, currency, locale)}</bdi>
    </Typography>
  );

  // The summed predicted / actual totals (exact BigInt decimalMath, never Number() on
  // money). A single null contribution (a no-prediction category, or a not-yet-spent
  // actual) makes the sum indeterminate -> the total figure degrades to the em-dash,
  // never a false 0 (T-16-09, LedgerBand precedent).
  const sumOf = (key: "predicted" | "actual"): string => {
    let acc = "0";
    for (const row of rows) {
      const v = row[key];
      if (v == null) return "";
      acc = addDecimals(acc, v);
    }
    return acc;
  };
  const totalPredicted = sumOf("predicted");
  const totalActual = sumOf("actual");

  return (
    <Card
      ref={scope}
      sx={{
        p: { xs: 2, sm: 3 },
        mt: 3,
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "leaf.main",
      }}
    >
      <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
        {t("predictions:heading")}
      </Typography>

      {predicted.length > 0 && (
        <Box sx={{ width: "100%", height: CHART_HEIGHT }}>
          <BarChart
            height={CHART_HEIGHT}
            layout="horizontal"
            margin={{ left: 8, right: 8 }}
            // D-02 (KEPT chart): the almanac grid+axis skin (leaf hairline grid, minimal
            // leaf axes, mono tabular ticks) spread alongside -- distinct selector keys
            // compose per the inkLine merge contract; the ink-line series decorator is
            // line-only and is NOT applied to bars.
            grid={{ horizontal: true }}
            sx={{ ...almanacBarChartSx(theme) }}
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
                // Neutral/faint reference token (16-01 bar series) -- the predicted bar
                // is a reference, not a semantic state (§Color; no new hex).
                color: almanacBarSeries(theme).predicted,
                valueFormatter: moneyFormatter,
              },
              {
                data: actualData,
                label: t("predictions:series.actual"),
                // The turq data-series token (16-01) -- bars are NEVER re-colored to
                // alarm-red; the over/under meaning lives only in the delta text.
                color: almanacBarSeries(theme).actual,
                valueFormatter: moneyFormatter,
              },
            ]}
          />
        </Box>
      )}

      {/* D-01 -- the screen-local 3-figure ledger table (predicted · actual · delta),
          reusing LedgerBand's grammar without forcing three figures through the
          single-figure LedgerTable primitive. */}
      {/* Dense 3-figure ledger scrolls HORIZONTALLY within the card on a narrow viewport
          (locked decision): the columns keep their widths and scroll sideways, the page
          body never scrolls. minWidth floors the fixed figure/delta columns + category. */}
      <Box data-testid="forecast-table" sx={{ mt: 2, overflowX: "auto" }}>
        <Box sx={{ minWidth: 560 }}>
        {/* Header row -- microLabel columns; figure columns stay logical-end aligned. */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 2,
            pb: 0.5,
            borderBottom: `1px solid ${theme.palette.leaf.main}`,
          }}
        >
          <Typography
            variant="microLabel"
            component="div"
            sx={{ flex: 1, minWidth: 0, color: theme.palette.text.secondary }}
          >
            {t("predictions:series.category")}
          </Typography>
          <Typography
            variant="microLabel"
            component="div"
            sx={{ ...FIGURE_COL, color: theme.palette.text.secondary }}
          >
            {t("predictions:series.predicted")}
          </Typography>
          <Typography
            variant="microLabel"
            component="div"
            sx={{ ...FIGURE_COL, color: theme.palette.text.secondary }}
          >
            {t("predictions:series.actual")}
          </Typography>
          <Typography
            variant="microLabel"
            component="div"
            sx={{ ...DELTA_COL, color: theme.palette.text.secondary }}
          >
            {t("predictions:series.delta")}
          </Typography>
        </Box>

        {predicted.map((row) => (
          <Box
            key={row.category}
            className="ledger-row"
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              py: 1,
              borderBottom: `1px solid ${theme.palette.leaf.main}`,
            }}
          >
            <Typography
              variant="body1"
              component="div"
              sx={{ flex: 1, minWidth: 0, textAlign: "start", color: theme.palette.text.primary }}
            >
              <bdi>{row.category_name}</bdi>
            </Typography>
            {figureCell(row.predicted)}
            {figureCell(row.actual)}
            <Box sx={DELTA_COL}>{renderDelta(row.delta)}</Box>
          </Box>
        ))}

        {/* Per-category empty treatment (PRED-01): a category present this month but with
            NO PredictionSnapshot shows a clear neutral row + caption, NOT a zero figure. */}
        {noPrediction.map((row) => (
          <Box
            key={row.category}
            className="ledger-row"
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              py: 1,
              borderBottom: `1px solid ${theme.palette.leaf.main}`,
            }}
          >
            <Typography
              variant="body1"
              component="div"
              sx={{ flex: 1, minWidth: 0, color: theme.palette.text.primary }}
            >
              <bdi>{row.category_name}</bdi>
            </Typography>
            <Typography
              variant="body2"
              component="div"
              sx={{ color: theme.palette.text.secondary, textAlign: "end" }}
            >
              {t("predictions:noPrediction")}
            </Typography>
          </Box>
        ))}

        {/* The one gold moment: the total sits above a gold border-top (not a fill). */}
        <Box
          className="ledger-row ledger-total-row"
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 2,
            py: 1,
            borderTop: `1px solid ${theme.palette.gold.main}`,
          }}
        >
          <Typography
            variant="body1"
            component="div"
            sx={{ flex: 1, minWidth: 0, fontWeight: 600, color: theme.palette.text.primary }}
          >
            {t("predictions:total")}
          </Typography>
          {figureCell(totalPredicted, true)}
          {figureCell(totalActual, true)}
          <Box sx={DELTA_COL} />
        </Box>
        </Box>
      </Box>
    </Card>
  );
}
