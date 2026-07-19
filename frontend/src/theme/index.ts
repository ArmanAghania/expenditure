import { createTheme } from "@mui/material/styles";
import {
  ink,
  panel,
  gold,
  goldDeep,
  garnet,
  turq,
  grow,
  ivory,
  muted,
  faint,
  leaf,
} from "./tokens";

// Font-family stacks (registered face names — RESEARCH Pitfall 2, use EXACTLY):
//   Fontsource variable packages register as "<Name> Variable" (Vazirmatn); the static
//   packages register the bare display name ("Playfair Display", "JetBrains Mono").
//   Verify visually via devtools computed font-family if glyphs fall back.
const bodyFamily = '"Vazirmatn Variable", "Roboto", "Segoe UI", Arial, sans-serif';
const serifFamily = '"Playfair Display", "Vazirmatn Variable", serif';
// Figures/data — Latin digits resolve to JetBrains Mono, Persian digits (no glyph in
// JetBrains Mono) fall through to Vazirmatn's tabular numerals (D-03). Ligatures OFF
// (D-02) so "->"/"!=" never render as glyphs in money.
const figureFamily = '"JetBrains Mono", "Vazirmatn Variable", monospace';
const figureFeatures = '"liga" 0, "calt" 0';

export function createAppTheme(direction: "ltr" | "rtl") {
  return createTheme({
    direction,
    palette: {
      // Dark so MUI computes correct contrast for any un-themed slot (Pitfall 5/7).
      mode: "dark",
      // Interim: the v1.0 blue is superseded and removed. The almanac doc names
      // no dedicated ordinary-button hex and the Button restyle is Phase 14 (UICO-01), so
      // primary is the restrained within-palette turq. Gold stays the reserved custom
      // identity accent — NEVER primary. Ordinary-button/primary is finalized in Phase 14.
      primary: { main: turq, contrastText: ink },
      background: { default: ink, paper: panel },
      text: { primary: ivory, secondary: muted, disabled: faint },
      error: { main: garnet, contrastText: ink },
      // Custom almanac tokens (typed via theme/augmentation.d.ts — no `as any`).
      gold: { main: gold, dark: goldDeep, contrastText: ink },
      turq: { main: turq, contrastText: ink },
      grow: { main: grow, contrastText: ink },
      leaf: { main: leaf },
    },
    typography: {
      // D-04: keep the existing Latin/Persian body stack; no new body face.
      fontFamily: bodyFamily,
      // Serif display for the heading roles — existing screens re-typeset, nothing recomputed.
      h1: { fontFamily: serifFamily, fontWeight: 600, lineHeight: 1.2 },
      h2: { fontFamily: serifFamily, fontWeight: 600, lineHeight: 1.2 },
      h3: { fontFamily: serifFamily, fontWeight: 600, lineHeight: 1.2 },
      h4: { fontFamily: serifFamily, fontWeight: 600, lineHeight: 1.2 },
      h5: { fontFamily: serifFamily, fontWeight: 600, lineHeight: 1.2 },
      h6: { fontFamily: serifFamily, fontWeight: 600, lineHeight: 1.2 },
      subtitle1: { fontSize: "20px", fontWeight: 400, lineHeight: 1.4 },
      body1: { fontSize: "16px", fontWeight: 400, lineHeight: 1.5 },
      // Custom scale variants (the three net-new roles of the 5-variant ramp).
      microLabel: {
        fontFamily: figureFamily,
        fontSize: "12px",
        fontWeight: 400,
        lineHeight: 1.4,
        letterSpacing: "0.16em",
        textTransform: "uppercase",
        fontVariantNumeric: "tabular-nums",
        fontFeatureSettings: figureFeatures,
      },
      sectionHeading: {
        fontFamily: serifFamily,
        fontSize: "24px",
        fontWeight: 600,
        lineHeight: 1.2,
      },
      headlineFigure: {
        fontFamily: serifFamily,
        fontSize: "clamp(2.6rem, 7.5vw, 4.4rem)",
        fontWeight: 600,
        lineHeight: 1.05,
      },
    },
    // Low radius — hairline, near-square manuscript feel (down from MUI default).
    shape: { borderRadius: 3 },
    components: {
      // Custom variants need a semantic HTML element mapping.
      MuiTypography: {
        defaultProps: {
          variantMapping: {
            microLabel: "span",
            sectionHeading: "h2",
            headlineFigure: "p",
          },
        },
      },
      // Flat surfaces: kill the dark-mode elevation overlay (Pitfall 5); differentiate by
      // the ink→panel value step + a gold `leaf` hairline, not shadows. `border` is a
      // physical-agnostic all-sides prop (RTL-safe).
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundImage: "none",
            border: `1px solid ${theme.palette.leaf.main}`,
          }),
        },
      },
      MuiDivider: {
        styleOverrides: {
          root: ({ theme }) => ({ borderColor: theme.palette.leaf.main }),
        },
      },
      // Global rule for raw figure elements — same fallback stack + tabular + ligatures off.
      MuiCssBaseline: {
        styleOverrides: {
          ".figure": {
            fontFamily: figureFamily,
            fontVariantNumeric: "tabular-nums",
            fontFeatureSettings: figureFeatures,
          },
        },
      },
    },
  });
}
