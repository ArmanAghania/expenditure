import { useState } from "react";
import {
  Alert,
  Box,
  Card,
  CircularProgress,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme,
} from "@mui/material";
import { LineChart, ChartsReferenceLine, lineClasses } from "@mui/x-charts";
import { useTranslation } from "react-i18next";
import { useNetWorthTrendQuery, type TrendRange } from "../../lib/api/useNetWorth";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";

// Trend (NETW-02, UI-SPEC §2b) -- the reconstructed daily net-worth LineChart, the
// codebase's first chart. The whole chart is honesty-driven:
//   * the x-axis stays CHRONOLOGICAL (oldest->newest) with an EXPLICIT data order so
//     RTL mirrors the frame, not time (UI-SPEC RTL table row "Trend LineChart");
//   * a y=0 ChartsReferenceLine keeps a NEGATIVE net worth legible below the line --
//     never clamped to zero (D-01 / T-10-clampneg);
//   * the accuracy boundary (D-05 / T-10-approxauth) is split at exact_from into an
//     APPROXIMATE dashed + reduced-opacity segment and an EXACT solid segment, plus a
//     vertical boundary line + caption -- pre-exact_from points are never authoritative;
//   * EVERY numeral routes through valueFormatter -> formatMoney / the calendar utils,
//     never a raw locale-numeral formatter (Pitfall 8.4 / T-10-precision-fe);
//   * the line stroke binds to theme.palette.primary.main -- no new hex (T-10-newhex).
// The chart parses the signed decimal STRINGS to Number ONLY for plotting geometry; every
// DISPLAYED figure (tooltip, boundary caption) formats the original string via formatMoney.

const RANGES: TrendRange[] = ["1m", "3m", "6m", "1y", "all"];
const CHART_HEIGHT = 300;

export function Trend() {
  const { t } = useTranslation(["networth", "common"]);
  const theme = useTheme();
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const [range, setRange] = useState<TrendRange>("all");

  const { data, isLoading, isError } = useNetWorthTrendQuery(range);

  const currency = (settings?.default_currency ?? "IRR") as CurrencyCode;
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  // A stored Gregorian ISO -> the user's calendar_pref display string (Persian digits
  // in Jalali). The single date-formatting path for axis labels, tooltips, and captions.
  const formatDate = (iso: string): string =>
    apiToDateObject(iso, calendar, dateLocale).format("YYYY/MM/DD");

  const points = data?.points ?? [];
  const exactFrom = data?.exact_from ?? null;
  const hasApprox = points.some((p) => p.approximate);
  // The first EXACT point -- the boundary the dashed segment reaches to so it visually
  // connects to the solid segment (both share this point).
  const boundaryIndex = points.findIndex((p) => !p.approximate);

  // Chronological labels, explicit oldest->newest order (RTL mirrors the frame, not time).
  const labels = points.map((p) => formatDate(p.date));
  // Number() is used ONLY for the plot geometry (allowed) -- displayed money stays a string.
  // A null/empty value (the as-of pivot rate is missing at that date) maps to a GAP (null data
  // point), NEVER 0 -- Number(null)===0 would draw a false crash-to-zero dip (WR-01).
  const num = (v: string | null): number | null =>
    v == null || v === "" ? null : Number(v);
  const approxData = points.map((p, i) =>
    p.approximate || (hasApprox && i === boundaryIndex) ? num(p.value) : null,
  );
  const exactData = points.map((p) => (p.approximate ? null : num(p.value)));
  const boundaryLabel = exactFrom ? formatDate(exactFrom) : null;

  // The tooltip figure: the ORIGINAL decimal string through formatMoney (signed, Persian
  // digits in fa) + an "Approximate" tag for pre-boundary points -- never raw Number.
  const tooltipFormatter = (
    _value: number | null,
    ctx: { dataIndex: number },
  ): string => {
    const p = points[ctx.dataIndex];
    if (!p) return "";
    // WR-01: a null value (missing as-of rate) has no figure to format -- show an
    // explicit no-data label rather than calling formatMoney on null (which the
    // gap already omits from the plot; this only fires if a null point is hovered).
    if (p.value == null) return t("trend.noData");
    const money = formatMoney(p.value, currency, locale);
    return p.approximate ? `${money} · ${t("trend.tooltipApprox")}` : money;
  };

  const chart = (
    <>
      <Box sx={{ width: "100%", height: CHART_HEIGHT }}>
        <LineChart
          height={CHART_HEIGHT}
          margin={{ left: 8, right: 8 }}
          xAxis={[{ data: labels, scaleType: "point", id: "trend-x" }]}
          yAxis={[
            {
              // Axis ticks localize via formatMoney (Persian digits in fa, signed) --
              // never a raw locale-numeral formatter (Pitfall 8.4). The tick value
              // is plot geometry only.
              valueFormatter: (v: number) => formatMoney(String(v), currency, locale),
              width: 72,
            },
          ]}
          series={[
            {
              id: "exact",
              data: exactData,
              color: theme.palette.primary.main,
              connectNulls: false,
              showMark: false,
              valueFormatter: tooltipFormatter,
            },
            {
              id: "approx",
              data: approxData,
              color: theme.palette.primary.main,
              connectNulls: false,
              showMark: false,
              valueFormatter: tooltipFormatter,
            },
          ]}
          sx={{
            // The APPROXIMATE segment is dashed + reduced-opacity so it is visually
            // distinguished and never reads as authoritative (D-05 / T-10-approxauth).
            [`& .${lineClasses.line}[data-series-id="approx"]`]: {
              strokeDasharray: "6 5",
              opacity: 0.5,
            },
          }}
        >
          {/* y=0 so a NEGATIVE net worth dips below it, never clamped (D-01). */}
          <ChartsReferenceLine
            y={0}
            lineStyle={{ stroke: theme.palette.divider, strokeDasharray: "3 3" }}
          />
          {/* The vertical accuracy boundary at exact_from. */}
          {boundaryLabel && labels.includes(boundaryLabel) && (
            <ChartsReferenceLine
              x={boundaryLabel}
              lineStyle={{ stroke: theme.palette.text.disabled, strokeDasharray: "4 4" }}
            />
          )}
        </LineChart>
      </Box>
      {exactFrom && (
        <Stack sx={{ mt: 1 }} spacing={0.25}>
          <Typography variant="caption" color="text.secondary">
            {t("trend.boundary", { date: formatDate(exactFrom) })}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {t("trend.approxCaption", { date: formatDate(exactFrom) })}
          </Typography>
        </Stack>
      )}
    </>
  );

  const content = (() => {
    if (isLoading) {
      return (
        <Box
          sx={{ display: "flex", justifyContent: "center", alignItems: "center", height: CHART_HEIGHT }}
        >
          <CircularProgress aria-label={t("loading")} />
        </Box>
      );
    }
    if (isError) {
      return (
        <Box sx={{ py: 2 }}>
          <Alert severity="error">{t("common:genericError")}</Alert>
        </Box>
      );
    }
    // Fewer than ~2 reconstructable points -> no trend to draw (UI-SPEC §2b).
    if (points.length < 2) {
      return (
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            height: CHART_HEIGHT,
            textAlign: "center",
          }}
        >
          <Typography variant="body2" color="text.secondary">
            {t("trend.empty")}
          </Typography>
        </Box>
      );
    }
    return chart;
  })();

  return (
    <Card sx={{ p: 3 }}>
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1,
          mb: 2,
        }}
      >
        <Typography variant="h6" component="h2">
          {t("trend.heading")}
        </Typography>
        <ToggleButtonGroup
          value={range}
          exclusive
          size="small"
          color="primary"
          sx={{ flexWrap: "wrap" }}
          onChange={(_, next: TrendRange | null) => {
            if (next) setRange(next);
          }}
        >
          {RANGES.map((value) => (
            <ToggleButton key={value} value={value}>
              {t(`trend.range.${value}` as
                | "trend.range.1m"
                | "trend.range.3m"
                | "trend.range.6m"
                | "trend.range.1y"
                | "trend.range.all")}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Box>
      {content}
    </Card>
  );
}
