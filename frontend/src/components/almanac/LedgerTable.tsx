import { useRef, type ReactNode } from "react";
import { Box, CircularProgress, Typography, useTheme, type SxProps, type Theme } from "@mui/material";
import { useGSAP, stagger } from "../../motion";
import { LedgerRow, type LedgerMiniBar } from "./LedgerRow";
import type { CurrencyCode } from "../../lib/money/formatMoney";

/** A single ledger line's data — presentational, arrives via typed props. */
export type LedgerEntry = {
  label: string;
  /** OPTIONAL (D-01): absent → the row renders no money cell (name-only SIMPLE screens). */
  figure?: string;
  /** Present when `figure` is; drives formatMoney precision. */
  currency?: CurrencyCode;
  emphasis?: "gold" | "neutral";
  miniBar?: LedgerMiniBar;
  /** Logical-START meta beside the label (currency chip / type tag / archived chip). */
  meta?: ReactNode;
  /** Logical-END actions slot (per-row Edit / Archive / Delete IconButtons, 44×44). */
  actions?: ReactNode;
  /**
   * Per-row sx merged into the row root — lets the SIMPLE screens (Accounts / Income
   * sources) apply archived-row dimming (`opacity: 0.6`) without owning this primitive.
   */
  sx?: SxProps<Theme>;
};

/** A column header. `align: "end"` marks a logical-end (figure) column. */
export type LedgerColumn = {
  label: string;
  align?: "start" | "end";
};

export type LedgerTableProps = {
  /** Column headers (microLabel); figure columns use `align: "end"`. */
  columns: LedgerColumn[];
  /** The body rows. Empty → the empty state. */
  rows: LedgerEntry[];
  /** Optional total row — sits above the one gold border-top (the table's one gold moment). */
  totalRow?: LedgerEntry;
  /** Opt-in inline mini-bars (turq spend / gold income) by display geometry. */
  showMiniBars?: boolean;
  /** Denser body typography for long ledgers. */
  dense?: boolean;
  /** Loading → a spinner instead of rows. */
  loading?: boolean;
  /** aria-label for the loading spinner (caller supplies i18n copy). */
  loadingLabel?: string;
  /** Empty-state heading (caller supplies i18n copy — never a generic "No data"). */
  emptyHeading?: string;
  /** Empty-state body (caller supplies i18n copy). */
  emptyBody?: string;
  /**
   * Optional min-width (px) applied to the inner column region so a dense multi-column
   * ledger keeps its columns legible and SCROLLS HORIZONTALLY inside its own container on
   * a narrow (mobile) viewport instead of crushing the columns — the page body never
   * scrolls sideways. Simple name-only ledgers omit it (natural flex fit, no scroll).
   */
  minWidth?: number;
};

/**
 * LedgerTable (UICO-01) — the dense typographic data-column primitive. Renders a
 * `microLabel` header row, one {@link LedgerRow} per entry (right-aligned tabular
 * `formatMoney` figures on `leaf` hairline rules), and an optional total row above a
 * gold `border-top` — the one gold moment in the table. Presentational and data-agnostic:
 * every figure is a Decimal string, all copy (headers, empty/loading/total labels) arrives
 * via props. Four render states: loading, empty, populated, and the total row.
 */
export function LedgerTable({
  columns,
  rows,
  totalRow,
  showMiniBars = false,
  dense = false,
  loading = false,
  loadingLabel,
  emptyHeading,
  emptyBody,
  minWidth,
}: LedgerTableProps) {
  const theme = useTheme();
  const scope = useRef<HTMLDivElement>(null);

  // Reveal rows in order (short fade+rise); the stagger guard snaps every row to its
  // final visible state under reduced motion, so the same rows show statically.
  //
  // Depend on the row COUNT, not the array identity. `rows` (buildRows(...)) is a fresh
  // array reference on every render, so `dependencies: [rows]` re-ran useGSAP every render —
  // reverting and restarting the `gsap.from` reveal each time — which left every `.ledger-row`
  // stuck near opacity 0 (never allowed to finish animating to 1). The reveal only needs to
  // replay when the number of rows changes.
  useGSAP(
    () => {
      stagger(".ledger-row");
    },
    { scope, dependencies: [rows.length] },
  );

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
        <CircularProgress aria-label={loadingLabel} />
      </Box>
    );
  }

  if (rows.length === 0) {
    return (
      <Box sx={{ textAlign: "center", py: 4 }}>
        {emptyHeading && (
          <Typography variant="body1" component="div" sx={{ color: theme.palette.text.primary }}>
            {emptyHeading}
          </Typography>
        )}
        {emptyBody && (
          <Typography
            variant="body2"
            component="div"
            sx={{ color: theme.palette.text.secondary, mt: 0.5 }}
          >
            {emptyBody}
          </Typography>
        )}
      </Box>
    );
  }

  return (
    // Horizontal-scroll container (responsive foundation): when `minWidth` is set the dense
    // column region scrolls sideways WITHIN this card on a narrow viewport (`overflow-x: auto`);
    // the page body stays put. Simple ledgers pass no minWidth and never scroll.
    <Box ref={scope} sx={{ overflowX: "auto", minWidth: 0 }}>
      <Box sx={{ minWidth: minWidth ? `${minWidth}px` : undefined }}>
      {/* Header row — microLabel; figure columns stay logical-end aligned. */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 2,
          pb: 0.5,
          borderBottom: `1px solid ${theme.palette.leaf.main}`,
        }}
      >
        {columns.map((column, index) => (
          <Typography
            key={index}
            variant="microLabel"
            component="div"
            sx={{
              flex: column.align === "end" ? "0 0 auto" : 1,
              ...(column.align === "end" ? { marginInlineStart: "auto" } : null),
              textAlign: column.align ?? "start",
              color: theme.palette.text.secondary,
            }}
          >
            {column.label}
          </Typography>
        ))}
      </Box>

      {rows.map((row, index) => (
        <LedgerRow
          key={index}
          label={row.label}
          figure={row.figure}
          currency={row.currency}
          meta={row.meta}
          actions={row.actions}
          emphasis={row.emphasis}
          dense={dense}
          miniBar={row.miniBar}
          showMiniBars={showMiniBars}
          sx={row.sx}
        />
      ))}

      {totalRow && (
        <LedgerRow
          className="ledger-total-row"
          label={totalRow.label}
          figure={totalRow.figure}
          currency={totalRow.currency}
          emphasis={totalRow.emphasis}
          dense={dense}
          bold
          // The one gold moment: the total sits above a gold border-top (not a fill).
          sx={{ borderTop: `1px solid ${theme.palette.gold.main}`, borderBottom: "none" }}
        />
      )}
      </Box>
    </Box>
  );
}
