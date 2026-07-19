import { Chip, useTheme } from "@mui/material";

export type StampTone = "due" | "overdue" | "bounced" | "paid" | "neutral";

export type StampProps = {
  /** Uppercase microLabel copy — the caller passes real i18n copy (no product string here). */
  label: string;
  /** Semantic tone; the color + label IS the message (never decoration). */
  tone?: StampTone;
  /** Rotation applied to the stamp ELEMENT itself, in degrees (default -4). */
  rotate?: number;
};

/**
 * Stamp (UICO-01) — the چک/status callout: a garnet, slightly rotated stamp motif echoing a
 * physical cheque stamp. A `microLabel` (tracked, uppercase) label inside an outlined,
 * leaf-hairline Chip. Semantic-only — `tone` maps to color (due/overdue/bounced → garnet,
 * paid → grow, neutral → muted); the `aria-label` carries the meaning for screen readers.
 *
 * The rotation transform is applied to the Chip ELEMENT (not a wrapping container) so the
 * surrounding RTL/LTR flow stays intact. Presentational; the label arrives via props.
 */
export function Stamp({ label, tone = "neutral", rotate = -4 }: StampProps) {
  const theme = useTheme();

  // due/overdue/bounced are garnet (the cheque-stamp motif); paid is grow; neutral is muted.
  const toneColor =
    tone === "paid"
      ? theme.palette.grow.main
      : tone === "neutral"
        ? theme.palette.text.secondary
        : theme.palette.error.main;

  return (
    <Chip
      variant="outlined"
      size="small"
      label={label}
      aria-label={label}
      // Color + rotation applied to the element itself; RTL flow stays intact.
      style={{ color: toneColor, transform: `rotate(${rotate}deg)` }}
      sx={{
        borderColor: theme.palette.leaf.main,
        typography: "microLabel",
        textTransform: "uppercase",
      }}
    />
  );
}
