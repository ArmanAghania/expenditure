import { Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { useLocale } from "../locale/LocaleProvider";

// PullQuote (UISC-01, 15-UI-SPEC §I, D-03) -- the conditional editorial pull-quote. It renders a
// SINGLE serif-italic quote ONLY when the insight selector returns a genuine insight, and renders
// NOTHING when the insight is null -- the pull-quote is never decoration, so a page with no honest
// insight simply omits it (D-03). The composition (15-06) passes the pre-selected insight down.
//
// The 0-based Jalali `month` index (from the heaviest-spend insight) is mapped to a localized
// Jalali month name here at the display boundary; any interpolated figure is Persian-digit
// rendered in fa and the whole quote is <bdi>-wrapped so a mixed-direction run stays legible.
export type PullQuoteProps = {
  /** The selected insight (features/frontpage/insight.selectInsight), or null → render nothing. */
  insight: { key: string; values: Record<string, string | number> } | null;
};

// Persian-month names, index 0 = فروردین … 11 = اسفند (mirrors YearWheelSection; the frozen
// primitive keeps its own private copy). The heaviest-spend insight carries a 0-based index.
const MONTHS_FA = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
];
const MONTHS_EN = [
  "Farvardin", "Ordibehesht", "Khordad", "Tir", "Mordad", "Shahrivar",
  "Mehr", "Aban", "Azar", "Dey", "Bahman", "Esfand",
];

export function PullQuote({ insight }: PullQuoteProps) {
  const { t } = useTranslation("frontpage");
  const { locale } = useLocale();

  // D-03: no genuine insight → the pull-quote is omitted ENTIRELY (never a decorative placeholder).
  if (insight == null) return null;

  // Map the 0-based Jalali month index → its localized month name at the display boundary.
  const values: Record<string, string | number> = { ...insight.values };
  if (typeof values.month === "number") {
    const months = locale === "fa" ? MONTHS_FA : MONTHS_EN;
    values.month = months[values.month] ?? values.month;
  }

  const raw = t(insight.key as "pullQuote.heaviestSpend", values);
  // Persian digits for any interpolated figure in fa (the ZWNJ-carrying copy is preserved as-is).
  const text = locale === "fa" ? toPersianDigits(raw) : raw;

  return (
    <Typography
      variant="subtitle1"
      component="p"
      data-testid="pull-quote"
      sx={{ fontStyle: "italic", color: "text.primary" }}
    >
      <bdi>{text}</bdi>
    </Typography>
  );
}
