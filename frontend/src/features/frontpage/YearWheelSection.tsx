import { Box, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { YearWheel } from "../../components/almanac";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { useLocale } from "../locale/LocaleProvider";
import type { YearWheelData } from "../../lib/api/useYearWheel";

// YearWheelSection (UISC-01, 15-UI-SPEC §E) -- the wrapper that wires the LIVE Phase-14 YearWheel
// primitive and, critically, enforces the frozen-primitive null-boundary (D-01a/D-01b / Pitfall 4):
//
//   The wire type `YearWheelData.income/spend` is `(string | null)[]` -- WIDER than the FROZEN
//   `<YearWheel income spend>` props, which are `string[]` and are fed straight into
//   `subtractDecimals` / `Number()` for the net figure + petal geometry. Passing a `null` in would
//   throw. So this layer computes a "degraded" boolean (error / undefined / ANY null figure) and,
//   when degraded, renders its OWN accessible tabular fallback (em-dashes for the missing cells)
//   WITHOUT ever mounting `<YearWheel/>`. Only when ALL 24 figures are non-null does it narrow to
//   `string[]` and render the live wheel. The frozen primitive (components/almanac/YearWheel.tsx)
//   is NOT edited by this plan.
export type YearWheelSectionProps = {
  /** The year-wheel feed (useYearWheelQuery). `undefined` while loading → degraded. */
  data: YearWheelData | undefined;
  /** The query error flag → degraded (render the fallback table, never the wheel). */
  isError: boolean;
};

// Persian-month labels, index 0 = فروردین … 11 = اسفند -- the fallback table's row labels (the
// frozen primitive keeps its own copy internally; it is not exported, so the fallback mirrors it).
const MONTHS_FA = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
];
const MONTHS_EN = [
  "Farvardin", "Ordibehesht", "Khordad", "Tir", "Mordad", "Shahrivar",
  "Mehr", "Aban", "Azar", "Dey", "Bahman", "Esfand",
];

export function YearWheelSection({ data, isError }: YearWheelSectionProps) {
  const { locale } = useLocale();
  const { t } = useTranslation("frontpage");

  // The null-boundary: degrade on error, on no-data-yet, OR on ANY null month figure. A single
  // missing FX pivot (D-01a) means the wheel cannot be fed -- the whole section degrades to the
  // a11y table rather than fabricating a false 0 or crashing the frozen primitive.
  const degraded =
    isError ||
    data === undefined ||
    data.income.some((v) => v == null) ||
    data.spend.some((v) => v == null);

  const heading = (
    <Typography variant="sectionHeading" component="h2">
      {t("heading.yearWheel")}
    </Typography>
  );

  if (!degraded) {
    // ALL 24 figures are non-null → safe to narrow `(string|null)[]` to `string[]` and feed the
    // live frozen primitive (it owns the petal draw + its own always-in-DOM a11y table).
    const d = data as YearWheelData;
    return (
      <Stack spacing={2}>
        {heading}
        <YearWheel
          income={d.income as string[]}
          spend={d.spend as string[]}
          currentMonth={d.current_month}
          currency={d.default_currency as CurrencyCode}
        />
      </Stack>
    );
  }

  // Degraded → the section's OWN accessible tabular fallback. Present figures render through
  // formatMoney (Persian digits in fa, <bdi>-wrapped); missing (null) figures show a neutral
  // em-dash. NEVER mounts <YearWheel/>, so no null crosses into the frozen primitive.
  const isFa = locale === "fa";
  const months = isFa ? MONTHS_FA : MONTHS_EN;
  const currency = (data?.default_currency ?? "IRR") as CurrencyCode;
  const income = data?.income;
  const spend = data?.spend;
  const headers = isFa
    ? { month: "ماه", income: "درآمد", spend: "هزینه" }
    : { month: "Month", income: "Income", spend: "Spending" };
  const caption = isFa
    ? "درآمد و هزینه به تفکیک ماه شمسی"
    : "Income and spending by Persian month";

  // formatMoney renders the neutral em-dash for a null/empty figure -- so a missing month cell is
  // an em-dash without any per-cell branching, and the numeral run stays <bdi>-wrapped.
  const cell = (v: string | null | undefined) => (
    <bdi className="figure" style={{ fontVariantNumeric: "tabular-nums" }}>
      {formatMoney(v, currency, locale)}
    </bdi>
  );

  return (
    <Stack spacing={2}>
      {heading}
      <Box data-testid="yearwheel-fallback" component="div">
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <caption style={{ textAlign: "start" }}>{caption}</caption>
          <thead>
            <tr>
              <th scope="col" style={{ textAlign: "start" }}>{headers.month}</th>
              <th scope="col" style={{ textAlign: "end" }}>{headers.income}</th>
              <th scope="col" style={{ textAlign: "end" }}>{headers.spend}</th>
            </tr>
          </thead>
          <tbody>
            {months.map((month, i) => (
              <tr key={i} data-testid="yearwheel-fallback-row">
                <th scope="row" style={{ textAlign: "start", fontWeight: 400 }}>{month}</th>
                <td style={{ textAlign: "end" }}>{cell(income?.[i])}</td>
                <td style={{ textAlign: "end" }}>{cell(spend?.[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Box>
    </Stack>
  );
}
