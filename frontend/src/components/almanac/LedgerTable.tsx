import { useRef } from "react";
import { Box, CircularProgress, Typography, useTheme } from "@mui/material";
import { useGSAP, stagger } from "../../motion";
import { LedgerRow, type LedgerMiniBar } from "./LedgerRow";
import type { CurrencyCode } from "../../lib/money/formatMoney";

/** A single ledger line's data — presentational, arrives via typed props. */
export type LedgerEntry = {
  label: string;
  figure: string;
  currency: CurrencyCode;
  emphasis?: "gold" | "neutral";
  miniBar?: LedgerMiniBar;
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
}: LedgerTableProps) {
  const theme = useTheme();
  const scope = useRef<HTMLDivElement>(null);

  // Reveal rows in order (short fade+rise); the stagger guard snaps every row to its
  // final visible state under reduced motion, so the same rows show statically.
  useGSAP(
    () => {
      stagger(".ledger-row");
    },
    { scope, dependencies: [rows] },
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
    <Box ref={scope}>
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
          emphasis={row.emphasis}
          dense={dense}
          miniBar={row.miniBar}
          showMiniBars={showMiniBars}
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
  );
}
