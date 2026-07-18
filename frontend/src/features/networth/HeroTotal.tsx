import { Box, Card, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { useLocale } from "../locale/LocaleProvider";
import { StalePriceBadge } from "../assets/StalePriceBadge";

// HeroTotal (NETW-01, UI-SPEC §2a) -- the screen's focal figure. It is honesty-driven:
//   * the total is ALWAYS shown via formatMoney (never blanked, even when stale/negative --
//     D-09 / T-10-blank-fe); a stale leg contributes its last-known value and the reused
//     StalePriceBadge signals it (D-09 / Note #3);
//   * NEUTRAL text.primary when the total is >= 0 (a fact, like the Phase-8 value figure) and
//     Attention error.main WITH its leading "-" when < 0 (a needs-awareness state, D-01) --
//     never colored green, never a heavier weight, never clamped;
//   * the sign is decided from the STRING (starts-with "-"), never via numeric coercion (T-10-precision-fe);
//   * it reuses the existing Display role + Positive/Attention tokens -- no new hex (T-10-newhex).
// The total figure is <bdi>-wrapped so the numeral run (incl. its "-") never reorders in RTL.

export type HeroTotalProps = {
  /**
   * Signed decimal STRING net-worth total in default_currency -- never parsed to
   * Number. NULL when the FX pivot to default_currency is unavailable (CR-01):
   * the figure renders as a neutral em-dash placeholder, never blanked into a crash.
   */
  total: string | null;
  /** Aggregate any-component-stale flag driving the reused StalePriceBadge. */
  isStale: boolean;
  /** Oldest stale source's ISO timestamp (feeds the badge), or null. */
  lastSuccessfulFetchAt: string | null;
  /** The user's default_currency pivot for formatMoney. */
  defaultCurrency: CurrencyCode;
};

export function HeroTotal({
  total,
  isStale,
  lastSuccessfulFetchAt,
  defaultCurrency,
}: HeroTotalProps) {
  const { t } = useTranslation("networth");
  const { locale } = useLocale();

  // Sign from the STRING, not numeric coercion -- a large IRR figure must never round-trip a float
  // (T-10-precision-fe). formatMoney already renders the leading "-" on a negative string, and
  // renders a neutral em-dash for a null total (CR-01) -- so a null is never negative-colored.
  const isNegative = total != null && total.trim().startsWith("-");
  const color = isNegative ? "error.main" : "text.primary";

  return (
    <Card sx={{ p: 3, bgcolor: "grey.100" }}>
      <Stack spacing={1} sx={{ alignItems: "center", textAlign: "center" }}>
        {/* Eyebrow (Label role, text.secondary). */}
        <Typography variant="body2" color="text.secondary">
          {t("total.label")}
        </Typography>
        {/* The total (Display role); NEUTRAL >= 0 / Attention < 0, never blanked. */}
        <Typography variant="h4" sx={{ color }}>
          <bdi>{formatMoney(total, defaultCurrency, locale)}</bdi>
        </Typography>
        {/* Aggregate stale signal -- the reused badge (renders null when fresh); total stays shown. */}
        {isStale && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap", justifyContent: "center" }}>
            <StalePriceBadge lastSuccessfulFetchAt={lastSuccessfulFetchAt} isStale={isStale} />
            <Typography variant="caption" color="text.secondary">
              {t("stale.aggregateCaption")}
            </Typography>
          </Box>
        )}
      </Stack>
    </Card>
  );
}
