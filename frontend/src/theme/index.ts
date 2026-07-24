import { createTheme } from "@mui/material/styles";
import { darkTokens, lightTokens } from "./tokens";

// Which MUI `<Link>` colors resolve to `primary.main` (= turq fill) and therefore
// need the darkened text-turquoise ink in light mode. `undefined` is included because
// MUI's Link defaults `color="primary"` implicitly.
const PRIMARY_LINK_COLORS = new Set<unknown>([undefined, "primary"]);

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

export function createAppTheme(direction: "ltr" | "rtl", mode: "light" | "dark" = "dark") {
  // D-03 (UISC-04): ONE factory, two token groups. `mode` selects the group;
  // every palette slot below reads from `p.*` so typography/shape/components
  // (which read palette SLOTS, value-agnostic) re-skin for free. Default stays
  // "dark" — the almanac identity default, so no existing call site changes.
  const p = mode === "light" ? lightTokens : darkTokens;
  return createTheme({
    direction,
    palette: {
      // Drives MUI's auto-computed contrast for any un-themed slot (Pitfall 5/7).
      mode: mode,
      // Interim: the v1.0 blue is superseded and removed. The almanac doc names
      // no dedicated ordinary-button hex and the Button restyle is Phase 14 (UICO-01), so
      // primary is the restrained within-palette turq. Gold stays the reserved custom
      // identity accent — NEVER primary. Ordinary-button/primary is finalized in Phase 14.
      primary: { main: p.turq, contrastText: p.onDark },
      background: { default: p.ground, paper: p.surface },
      text: { primary: p.textPrimary, secondary: p.textSecondary, disabled: p.textDisabled },
      error: { main: p.garnet, contrastText: p.onGarnet },
      // Custom almanac tokens (typed via theme/augmentation.d.ts — no `as any`).
      gold: { main: p.gold, dark: p.goldDeep, contrastText: p.onDark },
      turq: { main: p.turq, contrastText: p.onDark },
      grow: { main: p.grow, contrastText: p.onDark },
      leaf: { main: p.leaf },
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
        // Responsive display figure: the lower clamp bound is small enough that a long
        // money figure (grouped IRR + Persian digits) still fits a 360px viewport without
        // forcing horizontal page scroll; it scales up to the same 4.4rem ceiling on desktop.
        fontFamily: serifFamily,
        fontSize: "clamp(1.9rem, 7vw, 4.4rem)",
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
      // UIQA-01 BLOCKER fix — light-mode link legibility. `<Link color="primary">`
      // (the sole recovery affordance on 404 / verify-email / auth cross-links) resolves
      // to primary.main = turq fill #48C4B0, which is only 1.85:1 as TEXT on ivory
      // (illegible). In LIGHT mode only, repoint primary-colored link text to the
      // darkened text-turquoise ink `lightTokens.turqText` (#1F6F62 = 5.16 ivory /
      // 4.67 parchment, AA-clean). Dark mode is untouched (returns {} — link stays the
      // AA-safe turq-on-ink), so the dark theme renders byte-identically.
      MuiLink: {
        styleOverrides: {
          root: ({ theme, ownerState }) =>
            theme.palette.mode === "light" && PRIMARY_LINK_COLORS.has(ownerState.color)
              ? { color: lightTokens.turqText, textDecorationColor: lightTokens.turqText }
              : {},
        },
      },
      // D-14-01 (LOCKED) — the ordinary-Button / `primary` treatment, finalizing the
      // Phase-13 interim `primary.main = turq` (line 38). Outlined = manuscript default
      // (leaf hairline + ivory text); contained + color="primary" already resolves to a
      // turq fill / ink text via primary.main = turq — kept and finalized here. Garnet
      // (color="error") is the destructive fill. Gold-filled buttons are BANNED — gold is
      // identity-only (reserved-for list). Low radius is inherited (shape.borderRadius: 3).
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          outlined: ({ theme }) => ({
            borderColor: theme.palette.leaf.main,
            color: theme.palette.text.primary,
          }),
          text: ({ theme }) => ({ color: theme.palette.text.primary }),
          // contained/primary intentionally un-overridden: it already = turq fill / ink
          // text. No gold-filled variant is defined, by design.
        },
      },
      // Card — flat panel surface + leaf hairline inherited from MuiPaper; pin the low
      // manuscript radius explicitly, keep elevation 0 (no heavy shadow).
      MuiCard: {
        styleOverrides: {
          root: ({ theme }) => ({ borderRadius: theme.shape.borderRadius }),
        },
      },
      // Chip — leaf-bordered outlined default (mirrors the cheque-status chip idiom).
      // Semantic grow/turq/garnet come from per-usage `color`/`sx`. No filled-gold chip.
      MuiChip: {
        defaultProps: { variant: "outlined", size: "small" },
        styleOverrides: {
          outlined: ({ theme }) => ({ borderColor: theme.palette.leaf.main }),
        },
      },
      // Dialog — the paper inherits the MuiPaper panel + leaf hairline; give the title the
      // serif `sectionHeading` treatment so every confirm surface reads as manuscript.
      MuiDialogTitle: {
        styleOverrides: {
          root: ({ theme }) => ({ ...theme.typography.sectionHeading }),
        },
      },
      // Global rule for raw figure elements — same fallback stack + tabular + ligatures off.
      MuiCssBaseline: {
        styleOverrides: {
          // Global no-horizontal-page-scroll guard (responsive foundation): the root/body
          // never scrolls sideways on any screen at 360px. `clip` (not `hidden`) contains
          // overflow WITHOUT establishing a scroll container, so page-level `position: sticky`
          // still works. Any wide element (dense tables, charts) must scroll inside its OWN
          // `overflow-x: auto` container, never push the page width.
          "html, body, #root": {
            overflowX: "clip",
            maxWidth: "100%",
          },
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
