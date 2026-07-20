import { Box, Stack, Typography, useTheme, type Theme } from "@mui/material";
import { useTranslation } from "react-i18next";
import { StatFigure } from "../../components/almanac";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { absDecimal } from "../../lib/money/decimalMath";
import { useLocale } from "../locale/LocaleProvider";
import { StalePriceBadge } from "../assets/StalePriceBadge";

// Headline (UISC-01, 15-UI-SPEC §B/C/D) -- the front page's dominant editorial block:
//   * the hero net-worth figure as a NEUTRAL IVORY StatFigure -- a total is NOT income, so it
//     never uses gold (the LOCKED "gold is not the big number's color" rule). It is the ONLY
//     count-up on the page (StatFigure's opt-in `settle`); reduced-motion renders the final value.
//     A NEGATIVE total colors the figure garnet (error.main) with the leading "-" formatMoney
//     already renders -- the sign is decided from the total STRING, NEVER via numeric coercion (T-15-12);
//   * the drop-cap serif-italic lede (frontpage.lede.{positive|negative|flat} by delta.direction);
//   * 2-3 movers -- the period net move (grow/garnet by direction) + the top composition
//     contributors (grow when positive, garnet when negative), each null-guarded.
// Presentational + props-driven: the assembly (15-06) owns the hooks + the orchestrated timeline.
export type HeadlineProps = {
  /** Signed decimal-STRING net-worth total in default_currency; null → neutral em-dash. */
  total: string | null;
  /** The user's default_currency pivot for formatMoney. */
  defaultCurrency: string;
  /** Aggregate any-component-stale flag driving the reused StalePriceBadge. */
  isStale: boolean;
  /** Oldest stale source's ISO timestamp (feeds the badge), or null. */
  lastFetch: string | null;
  /** The period net-worth move (movers.periodDelta), or null → the lede omits the delta clause. */
  delta: { amount: string; percent: string; direction: "up" | "down" | "flat" } | null;
  /** Top current composition contributors (movers.selectContributors); null amounts are omitted. */
  contributors: { key: string; amount: string | null }[];
  /** When true, the headline StatFigure renders the final value with no count-up animation. */
  reducedMotion: boolean;
};

export function Headline({
  total,
  defaultCurrency,
  isStale,
  lastFetch,
  delta,
  contributors,
  reducedMotion,
}: HeadlineProps) {
  const theme = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation(["frontpage", "networth"]);
  const currency = defaultCurrency as CurrencyCode;

  // Sign from the STRING (starts-with "-"), never numeric coercion -- a large IRR figure must never
  // round-trip a float (T-15-12). A null total is neutral (em-dash), never negative-colored.
  const isNegative = total != null && total.trim().startsWith("-");

  // The lede: positive/negative interpolate the total + the ABSOLUTE move + a percent; the flat
  // (or no-delta) variant carries only the total. The direction word carries the sign, so the
  // move magnitude is the absolute value (absDecimal, decimal-exact -- no numeric coercion).
  const totalStr = formatMoney(total, currency, locale);
  const ledeKey =
    delta == null || delta.direction === "flat"
      ? "flat"
      : delta.direction === "up"
        ? "positive"
        : "negative";
  const ledeText =
    delta != null && delta.direction !== "flat"
      ? t(`lede.${ledeKey}`, {
          total: totalStr,
          amount: formatMoney(absDecimal(delta.amount), currency, locale),
          percent: formatPercent(delta.percent, locale),
        })
      : t("lede.flat", { total: totalStr });

  // The visible movers: the period net move first (neutral em-dash when null), then up to three
  // non-null composition contributors, each colored by the sign of its own decimal string.
  const contributorMovers = contributors
    .filter((c): c is { key: string; amount: string } => c.amount != null)
    .slice(0, 3);

  return (
    <Stack spacing={3}>
      {/* B -- the hero figure. IVORY (neutral) by default; a negative total overrides the figure
          color to garnet via `& .figure` (StatFigure tags the numeral Typography `.figure`). No
          new hex -- error.main is the theme garnet token. */}
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, flexWrap: "wrap" }}>
        <Box sx={isNegative ? { "& .figure": { color: "error.main" } } : undefined}>
          <StatFigure
            label={t("networth:total.label")}
            value={total ?? ""}
            currency={currency}
            emphasis="neutral"
            // The ONE count-up on the page: on only for a real figure with motion allowed.
            countUp={total != null && !reducedMotion}
          />
        </Box>
        {/* Stale signal beside the figure -- the total is always shown (never blanked). */}
        {isStale && (
          <StalePriceBadge lastSuccessfulFetchAt={lastFetch} isStale={isStale} />
        )}
      </Box>

      {/* C -- the drop-cap serif-italic lede. `::first-letter` floats at the LOGICAL start so it
          reads correctly in both LTR and RTL (the first Latin/Persian glyph enlarges). Sized off
          the inherited headlineFigure family -- no new type token. */}
      <Typography
        variant="subtitle1"
        component="p"
        sx={{
          fontStyle: "italic",
          color: "text.primary",
          "&::first-letter": {
            float: "inline-start",
            fontFamily: theme.typography.headlineFigure?.fontFamily,
            fontSize: "2.6em",
            fontWeight: 600,
            lineHeight: 1,
            marginInlineEnd: "0.5rem",
          },
        }}
      >
        {ledeText}
      </Typography>

      {/* D -- movers. "This period" net move + top composition contributors; sign is the message. */}
      <Box>
        <Typography variant="microLabel" component="div" sx={{ color: "text.secondary" }}>
          {t("movers.heading")}
        </Typography>
        {/* Period net move -- grow up / garnet down / neutral flat; em-dash when unavailable. */}
        {delta != null ? (
          <Typography
            variant="body2"
            component="div"
            style={{ color: moverColor(theme, delta.direction) }}
          >
            <bdi>{formatMoney(delta.amount, currency, locale)}</bdi>
          </Typography>
        ) : (
          <Typography variant="body2" component="div" sx={{ color: "text.secondary" }}>
            <bdi>{formatMoney(null, currency, locale)}</bdi>
          </Typography>
        )}
        {/* Top contributors -- each colored by the sign of its own decimal string. */}
        {contributorMovers.map((c) => (
          <Typography
            key={c.key}
            variant="body2"
            component="div"
            style={{
              color: moverColor(theme, c.amount.trim().startsWith("-") ? "down" : "up"),
            }}
          >
            {t(`networth:breakdown.${c.key}`)}{" "}
            <bdi>{formatMoney(c.amount, currency, locale)}</bdi>
          </Typography>
        ))}
      </Box>
    </Stack>
  );
}

// grow (up) / garnet (down) / neutral (flat) -- inline so the color reads deterministically
// (mirrors StatFigure's delta idiom). No new hex: the tokens come from the theme palette.
function moverColor(theme: Theme, direction: "up" | "down" | "flat"): string {
  if (direction === "up") return theme.palette.grow.main;
  if (direction === "down") return theme.palette.error.main;
  return theme.palette.text.secondary;
}

// The percentage is a plain ratio string (e.g. "12.0"), NEVER money-formatted. Persian digits in
// fa via the existing pipeline; a plain "%"/"٪" suffix -- pure string work, no numeric coercion.
function formatPercent(percent: string, locale: "en" | "fa"): string {
  return locale === "fa" ? `${toPersianDigits(percent)}٪` : `${percent}%`;
}
