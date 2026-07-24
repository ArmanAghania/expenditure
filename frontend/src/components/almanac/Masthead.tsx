import { useRef, type ReactNode } from "react";
import { Box, Typography, useTheme } from "@mui/material";
import { useGSAP, draw } from "../../motion";

export type MastheadProps = {
  /** Serif identity title (sectionHeading). */
  title: string;
  /** Optional microLabel eyebrow (season / period label). */
  eyebrow?: string;
  /** Optional microLabel dateline (Jalali period). */
  dateline?: string;
  /** Optional slot rendered at the logical end (e.g. an ordinary Button). */
  action?: ReactNode;
};

/**
 * Masthead (UICO-01) — the editorial identity band: a serif `sectionHeading` title with
 * an optional `microLabel` eyebrow/dateline and a gold identity rule that sweeps in via
 * `draw({ direction })` from the logical start (mirrors under RTL). No drop-shadow —
 * differentiated by the hairline + value step. Presentational; all copy arrives via props.
 */
export function Masthead({ title, eyebrow, dateline, action }: MastheadProps) {
  const theme = useTheme();
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      // Sweep origin follows the logical direction so the rule draws from the start
      // and mirrors under RTL; reduced-motion snaps it to full scale (draw's guard).
      draw(".masthead-rule", { direction: theme.direction });
    },
    { scope, dependencies: [theme.direction] },
  );

  return (
    <Box ref={scope}>
      <Box
        sx={{
          display: "flex",
          // Responsive: on xs the title + action stack (action drops below the title, so a
          // wide primary Button never clips off the viewport edge); md+ keeps the original
          // side-by-side space-between row unchanged.
          flexDirection: { xs: "column", md: "row" },
          justifyContent: { md: "space-between" },
          alignItems: { xs: "stretch", md: "flex-start" },
          gap: 2,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          {eyebrow && (
            <Typography
              variant="microLabel"
              component="div"
              sx={{ color: theme.palette.text.secondary }}
            >
              {eyebrow}
            </Typography>
          )}
          <Typography variant="sectionHeading" component="div">
            {title}
          </Typography>
          {dateline && (
            <Typography
              variant="microLabel"
              component="div"
              sx={{ color: theme.palette.text.disabled }}
            >
              {dateline}
            </Typography>
          )}
        </Box>
        {action && <Box>{action}</Box>}
      </Box>
      <Box
        className="masthead-rule"
        sx={{
          height: 3,
          width: 220,
          backgroundColor: theme.palette.gold.main,
          mt: 0.5,
        }}
      />
    </Box>
  );
}
