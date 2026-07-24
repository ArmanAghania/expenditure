import type { ReactNode } from "react";
import { Box, Typography, useTheme, type SxProps, type Theme } from "@mui/material";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { useLocale } from "../../features/locale/LocaleProvider";

/** An optional inline proportional bar drawn beside a figure — GEOMETRY only. */
export type LedgerMiniBar = {
  /** Display ratio 0..1 of the bar's own track — a geometry value, NEVER a money figure. */
  fraction: number;
  /** turq = spend, gold = income (the reserved-for income tone). */
  tone: "turq" | "gold";
};

export type LedgerRowProps = {
  /** Logical-start label (caller supplies i18n copy). */
  label: string;
  /**
   * The figure — a Decimal STRING, never a number (money contract, CLAUDE.md).
   * OPTIONAL (D-01): when absent, NO figure cell is rendered at all (the SIMPLE
   * name-only screens — Categories / Income sources — pass no figure; never an
   * em-dash, never `formatMoney("")`).
   */
  figure?: string;
  /** Currency the figure is expressed in; drives formatMoney precision. Present when `figure` is. */
  currency?: CurrencyCode;
  /**
   * Optional logical-START meta node beside the label (before the figure column) —
   * the Accounts currency Chip, the Categories type tag, the `archived` chip (D-01).
   */
  meta?: ReactNode;
  /**
   * Optional logical-END actions slot after the figure column — the per-row
   * Edit / Archive / Delete IconButtons (44×44 preserved by the caller) (D-01).
   */
  actions?: ReactNode;
  /** "gold" tints the figure for income / gold-asset rows; spending rows never do. */
  emphasis?: "gold" | "neutral";
  /** Denser label typography (body2) for long ledgers; default body1. */
  dense?: boolean;
  /** Weight-600 figure — used by the total row. */
  bold?: boolean;
  /** Optional inline mini-bar; only drawn when the table opts in via showMiniBars. */
  miniBar?: LedgerMiniBar;
  /** Table-level opt-in for the mini-bars. */
  showMiniBars?: boolean;
  /** sx merged into the row root — the table supplies the gold border-top for the total. */
  sx?: SxProps<Theme>;
  /** Extra class appended to the row root (e.g. the total-row marker). */
  className?: string;
};

/**
 * LedgerRow (UICO-01) — a single dense ledger line: a logical-start label plus a
 * logical-end (`textAlign: "end"`, never physical `right`) tabular figure on the mono
 * `.figure` stack, separated from the next row by a `leaf` hairline. The figure is always
 * a `formatMoney` Decimal string (Persian digits in fa, `<bdi>`-wrapped) — re-typeset,
 * never re-computed. The optional mini-bar's width is a display-geometry ratio, never a
 * money value. Every row carries the `ledger-row` class so the table can stagger it in.
 */
export function LedgerRow({
  label,
  figure,
  currency,
  meta,
  actions,
  emphasis = "neutral",
  dense = false,
  bold = false,
  miniBar,
  showMiniBars = false,
  sx,
  className,
}: LedgerRowProps) {
  const theme = useTheme();
  const { locale } = useLocale();

  const rootClass = className ? `ledger-row ${className}` : "ledger-row";
  // Clamp to [0,1] — a geometry ratio, NOT a money figure (Number() only on the bar width).
  const barFraction = miniBar ? Math.max(0, Math.min(1, miniBar.fraction)) : 0;

  return (
    // Responsive row (mobile-stack foundation): at xs the row REFLOWS into a vertical
    // stack — label(+meta) line, figure line, then the actions on their OWN line — so
    // every per-row action button stays fully on-screen (no horizontal scroll, no
    // off-screen buttons). At sm+ it is the original single-line columnar row, unchanged.
    <Box
      className={rootClass}
      sx={{
        display: "flex",
        flexDirection: { xs: "column", sm: "row" },
        alignItems: { xs: "stretch", sm: "center" },
        gap: { xs: 1, sm: 2 },
        py: 1,
        // Hairline row rule — leaf, logical (bottom is direction-neutral).
        borderBottom: `1px solid ${theme.palette.leaf.main}`,
        ...sx,
      }}
    >
      {/* Label + meta stay on one line together (logical start) at every breakpoint. */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flex: { sm: 1 }, minWidth: 0 }}>
        <Typography
          variant={dense ? "body2" : "body1"}
          component="div"
          sx={{ flex: 1, minWidth: 0, textAlign: "start", color: theme.palette.text.primary }}
        >
          {label}
        </Typography>
        {/* Optional logical-START meta beside the label (currency chip / type tag / archived chip). */}
        {meta !== undefined && (
          <Box sx={{ display: "flex", alignItems: "center", flexShrink: 0 }}>{meta}</Box>
        )}
      </Box>
      {/* Figure column — rendered ONLY when a figure is supplied (D-01: absent → no money cell).
          Aligns to the logical start on xs (stacked), logical end on sm+ (columnar). */}
      {figure !== undefined && (
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: { xs: "flex-start", sm: "flex-end" }, gap: 0.5, flexShrink: 0 }}>
          <Typography
            className="figure"
            component="div"
            sx={{
              textAlign: "end",
              fontVariantNumeric: "tabular-nums",
              fontWeight: bold ? 600 : 400,
              color: emphasis === "gold" ? theme.palette.gold.main : theme.palette.text.primary,
            }}
          >
            {/* currency is guaranteed present alongside figure by the caller contract; the
                `?? "IRR"` only satisfies the optional type — never a real fallback path. */}
            <bdi>{formatMoney(figure, currency ?? "IRR", locale)}</bdi>
          </Typography>
          {showMiniBars && miniBar && (
            <Box sx={{ width: 96, display: "flex", justifyContent: "flex-end" }}>
              <Box
                className="ledger-minibar"
                sx={{
                  width: `${barFraction * 100}%`, // GEOMETRY only — never the money figure
                  height: 4,
                  borderRadius: 1,
                  backgroundColor:
                    miniBar.tone === "gold" ? theme.palette.gold.main : theme.palette.turq.main,
                }}
              />
            </Box>
          )}
        </Box>
      )}
      {/* Optional logical-END actions (Edit / Archive / Delete IconButtons, 44×44 from caller).
          On xs they sit on their own full-width line and wrap, so no button is ever off-screen. */}
      {actions !== undefined && (
        <Box sx={{ display: "flex", alignItems: "center", flexShrink: 0, flexWrap: "wrap" }}>
          {actions}
        </Box>
      )}
    </Box>
  );
}
