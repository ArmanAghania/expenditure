import { Alert, Box, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import {
  InkLineChart,
  LedgerTable,
  type LedgerColumn,
  type LedgerEntry,
} from "../../components/almanac";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { subtractDecimals } from "../../lib/money/decimalMath";
import { apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { useLocale } from "../locale/LocaleProvider";
import type { NetWorthBreakdownRow, NetWorthTrend } from "../../lib/api/useNetWorth";

// LedgerBand (UISC-01, 15-UI-SPEC §F/G) -- the composition LedgerTable + the ink-line trend.
// Two dense-data bands, presentational + props-driven (the assembly, 15-06, owns the hooks +
// the orchestrated motion; LedgerTable owns its own reduced-motion-guarded row stagger):
//
//   F -- the composition ledger via the frozen LedgerTable/LedgerRow primitive: the signed
//        breakdown[] rows (assets then liabilities, exact-zero rows omitted via a STRING guard),
//        each figure a `formatMoney` Decimal string (Persian digits in fa, <bdi>-wrapped) -- a
//        null amount (missing FX pivot, CR-01) renders the neutral em-dash, never crashes. The
//        breakdown.gold row carries the gold-assay emphasis (the reserved gold-asset tone). The
//        total row (the summed net worth) sits above the ONE gold border-top -- the table's one
//        gold moment. Sign is read from the STRING (formatMoney renders the leading "-"), never
//        via numeric coercion (T-15-14); the summed total uses exact BigInt decimalMath, never a
//        float coercion -- a single null amount degrades the total to the em-dash.
//
//   G -- the trend via the SHIPPED charts/InkLineChart wrapper (ivory ink stroke, leaf hairline
//        grid, the single gold endpoint dot). Driven by trend.points; a null point value is a
//        GAP (never a false 0). Fewer than 2 points, or no trend, degrades to the trend.empty
//        copy; trendIsError shows the shared error idiom. The DISPLAYED figure routes through
//        formatMoney (the original Decimal string) via the forwarded valueFormatter -- the chart
//        Number-coerces only for plot GEOMETRY (unary +, like the live Trend path), never for a
//        displayed figure. The live Trend.tsx / its accuracy-boundary treatment is NOT edited.
export type LedgerBandProps = {
  /** The signed net-worth composition rows (useNetWorthQuery breakdown). */
  breakdown: NetWorthBreakdownRow[];
  /** The user's default_currency pivot for formatMoney. */
  defaultCurrency: string;
  /** The reconstructed trend series (useNetWorthTrendQuery), or undefined while loading. */
  trend: NetWorthTrend | undefined;
  /** The trend query error flag → the shared error idiom (never a blank chart). */
  trendIsError: boolean;
};

// Group membership mirrors CompositionBreakdown: receivables INCREASE net worth (assets),
// payables + installment debt DECREASE it (liabilities). Ordering is stable + deterministic.
const ASSET_KEYS = ["accounts", "currency", "gold", "crypto", "tse", "manual", "chequesReceivable"];
const LIABILITY_KEYS = ["chequesPayable", "installmentDebt"];

// A zero contribution as a STRING (never numeric coercion): "0" / "0.00" / "-0" / "+0.0" all count.
// A NULL amount is NOT a zero -- it is unconvertible-but-present (the FX pivot is missing, CR-01):
// the row is KEPT and rendered with a neutral em-dash, never dropped and never crashed on.
function isZeroAmount(amount: string | null): boolean {
  return amount != null && /^[+-]?0*(\.0*)?$/.test(amount.trim());
}

// Negate a signed Decimal string by toggling its leading sign -- pure string work, no coercion.
function negate(value: string): string {
  const t = value.trim();
  return t.startsWith("-") ? t.slice(1) : `-${t}`;
}

// a + b, exact, as a Decimal string: a - (-b) via the BigInt-backed subtractDecimals (no float).
function addDecimals(a: string, b: string): string {
  return subtractDecimals(a, negate(b));
}

export function LedgerBand({ breakdown, defaultCurrency, trend, trendIsError }: LedgerBandProps) {
  const { t } = useTranslation(["networth", "common"]);
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const currency = defaultCurrency as CurrencyCode;

  // Jalali at the display boundary (D-06): the axis labels format via the calendar config, the
  // pref from UserSettings or a locale-derived fallback pre-settings (fa → jalali).
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const byKey = new Map(breakdown.map((r) => [r.key, r]));

  // Assets then liabilities, exact-zero rows omitted (string guard); null rows are KEPT (em-dash).
  const rows: LedgerEntry[] = [...ASSET_KEYS, ...LIABILITY_KEYS]
    .map((key) => byKey.get(key))
    .filter((r): r is NetWorthBreakdownRow => r != null && !isZeroAmount(r.amount))
    .map((r) => ({
      label: t(`breakdown.${r.key}` as `breakdown.${string}`),
      // formatMoney turns a null/empty figure into the neutral em-dash -- no per-row branching.
      figure: r.amount ?? "",
      currency,
      // Gold-assay: ONLY the gold-asset row is tinted gold (the reserved-for tone); the total's
      // gold moment is the border-top, and every ordinary row stays neutral ivory ink.
      emphasis: r.key === "gold" ? ("gold" as const) : ("neutral" as const),
    }));

  // The summed net-worth total (exact BigInt decimalMath). A single null contribution (missing
  // pivot, CR-01) makes the sum indeterminate → the total figure degrades to the em-dash.
  const totalFigure = ((): string => {
    let acc = "0";
    for (const row of breakdown) {
      if (row.amount == null) return "";
      acc = addDecimals(acc, row.amount);
    }
    return acc;
  })();

  const columns: LedgerColumn[] = [
    { label: t("breakdown.heading") },
    { label: "", align: "end" },
  ];

  const totalRow: LedgerEntry = {
    label: t("total.label"),
    figure: totalFigure,
    currency,
    emphasis: "neutral",
  };

  // --- Trend (element G) -----------------------------------------------------
  const points = trend?.points ?? [];
  // A stored Gregorian ISO → the calendar-pref display string (Persian digits in Jalali).
  const formatDate = (iso: string): string =>
    apiToDateObject(iso, calendar, dateLocale).format("YYYY/MM/DD");
  // Number-coerce for PLOT GEOMETRY ONLY (unary +, mirroring the live Trend path); a null/empty
  // value (missing as-of rate) is a GAP, NEVER a false crash-to-zero dip (WR-01). Displayed
  // figures stay Decimal strings via the forwarded valueFormatter.
  const toNum = (v: string | null): number | null => (v == null || v === "" ? null : +v);
  const chartData = points.map((p) => toNum(p.value));
  const xData = points.map((p) => formatDate(p.date));
  const valueFormatter = (_value: number | null, ctx: { dataIndex: number }): string => {
    const p = points[ctx.dataIndex];
    if (!p || p.value == null) return t("trend.noData");
    return formatMoney(p.value, currency, locale);
  };

  const trendContent = (() => {
    if (trendIsError) {
      return <Alert severity="error">{t("common:genericError")}</Alert>;
    }
    // Fewer than ~2 reconstructable points → no trend to draw (UI-SPEC §G, mirrors Trend.tsx).
    if (points.length < 2) {
      return (
        <Typography variant="body2" color="text.secondary" data-testid="trend-empty">
          {t("trend.empty")}
        </Typography>
      );
    }
    return (
      <Box sx={{ width: "100%" }}>
        <InkLineChart data={chartData} xData={xData} valueFormatter={valueFormatter} />
      </Box>
    );
  })();

  return (
    <Stack spacing={4}>
      <Stack spacing={2}>
        <Typography variant="sectionHeading" component="h2">
          {t("breakdown.heading")}
        </Typography>
        <LedgerTable
          columns={columns}
          rows={rows}
          totalRow={totalRow}
          emptyHeading={t("breakdown.heading")}
          emptyBody={t("breakdown.noneAssets")}
        />
      </Stack>

      <Stack spacing={2}>
        <Typography variant="sectionHeading" component="h2">
          {t("trend.heading")}
        </Typography>
        {trendContent}
      </Stack>
    </Stack>
  );
}
