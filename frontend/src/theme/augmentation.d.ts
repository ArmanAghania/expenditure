// MUI v9 module augmentation for the almanac design system.
//
// Without these ambient declarations, `tsc --noEmit` fails: `theme.palette.gold`,
// `theme.palette.turq`, `theme.palette.grow`, `theme.palette.leaf` and the three
// custom typography variants (`microLabel`, `sectionHeading`, `headlineFigure`) are
// not in MUI's default `@mui/material/styles` types, so every read/override would need
// an `as any` cast (banned) and `<Typography variant="microLabel">` would not typecheck.
//
// Carries the same "why this ambient file exists" convention as
// types/react-date-object-subpaths.d.ts. Placed under theme/ (not src/types/) to keep the
// almanac theme cohesive; the repo's other ambient d.ts live under src/types/ — either is
// valid (RESEARCH §Project Structure / 13-PATTERNS.md augmentation note). Recorded in SUMMARY.
//
// Sources:
//   https://mui.com/material-ui/customization/palette/#adding-new-colors
//   https://mui.com/material-ui/customization/typography/#adding-amp-disabling-variants
import type * as React from "react";
import "@mui/material/styles";

declare module "@mui/material/styles" {
  interface Palette {
    // Full colors (main/light/dark/contrastText) so future primitives can use them.
    gold: Palette["primary"];
    turq: Palette["primary"];
    grow: Palette["primary"];
    // Single-value hairline token (rgba) — a divider/border color, not a full color.
    leaf: { main: string };
  }
  interface PaletteOptions {
    gold?: PaletteOptions["primary"];
    turq?: PaletteOptions["primary"];
    grow?: PaletteOptions["primary"];
    leaf?: { main: string };
  }

  // The custom variants of the almanac 5-variant scale. `body` and `sub` reuse MUI's
  // existing `body1`/`subtitle1`; only these three are net-new variants.
  interface TypographyVariants {
    microLabel: React.CSSProperties;
    sectionHeading: React.CSSProperties;
    headlineFigure: React.CSSProperties;
  }
  interface TypographyVariantsOptions {
    microLabel?: React.CSSProperties;
    sectionHeading?: React.CSSProperties;
    headlineFigure?: React.CSSProperties;
  }
}

declare module "@mui/material/Typography" {
  interface TypographyPropsVariantOverrides {
    microLabel: true;
    sectionHeading: true;
    headlineFigure: true;
  }
}
