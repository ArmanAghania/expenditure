import { useRef } from "react";
import { Box, Typography, useTheme } from "@mui/material";
import { useGSAP, settle } from "../../motion";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { useLocale } from "../../features/locale/LocaleProvider";

export type StatFigureProps = {
  /** microLabel eyebrow above the figure (caller supplies i18n copy). */
  label: string;
  /** The TRUE figure — a Decimal STRING, never a number (money contract, CLAUDE.md). */
  value: string;
  /** Currency the figure is expressed in; drives formatMoney precision. */
  currency: CurrencyCode;
  /** Optional delta caption; sign/color is the message (grow up / garnet down). */
  delta?: { value: string; direction: "up" | "down" };
  /**
   * Opt-in count-up (D-04). Default false → a STATIC formatMoney Decimal render.
   * Only when true does the figure settle in; reduced-motion forces the final
   * figure regardless (the settle guard renders final state).
   */
  countUp?: boolean;
  /** "gold" for income / gold-asset figures only; spending figures never use gold. */
  emphasis?: "gold" | "neutral";
};

/**
 * StatFigure (UICO-01) — the headline-figure primitive: a serif `headlineFigure`
 * number with a `microLabel` eyebrow and an optional `body2` delta caption.
 *
 * Presentational and data-agnostic: every value arrives as a Decimal STRING via props
 * and is displayed through `formatMoney` (Persian digits in fa, `<bdi>`-wrapped,
 * tabular). The count-up is OPT-IN per instance (D-04, default off) — the LOCKED "only
 * count-up on any screen" motion; it animates a DISPLAY-ONLY numeric proxy while the
 * true figure at rest stays the exact formatMoney string. Reduced-motion → final state.
 */
export function StatFigure({
  label,
  value,
  currency,
  delta,
  countUp = false,
  emphasis = "neutral",
}: StatFigureProps) {
  const theme = useTheme();
  const { locale } = useLocale();
  const scope = useRef<HTMLDivElement>(null);
  const figureRef = useRef<HTMLElement>(null);

  // The exact, at-rest figure — the single source of truth, re-typeset never re-computed.
  const trueFigure = formatMoney(value, currency, locale);

  useGSAP(
    () => {
      if (!countUp) return; // D-04: count-up is opt-in per instance (default static)
      const setExact = () => {
        if (figureRef.current) figureRef.current.textContent = trueFigure;
      };
      // Each frame is re-typeset through formatMoney so even the reduced-motion final
      // state is the true Decimal figure; the sole Number() is a proxy, never money math.
      const tween = settle(Number(value), (v) => { // display-proxy target; true figure stays formatMoney
        if (figureRef.current) {
          figureRef.current.textContent = formatMoney(String(Math.round(v)), currency, locale);
        }
      });
      // Land EXACTLY on the true figure: onComplete under motion, immediately when the
      // reduced-motion guard already rendered final state (settle returns undefined).
      if (tween) tween.eventCallback("onComplete", setExact);
      else setExact();
    },
    { scope, dependencies: [countUp, value, locale] },
  );

  return (
    <Box ref={scope}>
      <Typography
        variant="microLabel"
        component="div"
        sx={{ color: theme.palette.text.secondary }}
      >
        {label}
      </Typography>
      <Typography
        variant="headlineFigure"
        component="div"
        className="figure"
        sx={{
          color: emphasis === "gold" ? theme.palette.gold.main : theme.palette.text.primary,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <bdi ref={figureRef}>{trueFigure}</bdi>
      </Typography>
      {delta && (
        <Typography
          variant="body2"
          component="div"
          // Color is the message; inline so it reads deterministically (grow / garnet).
          style={{
            color:
              delta.direction === "up" ? theme.palette.grow.main : theme.palette.error.main,
          }}
        >
          <bdi>{delta.value}</bdi>
        </Typography>
      )}
    </Box>
  );
}
