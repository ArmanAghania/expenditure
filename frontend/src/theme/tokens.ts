// Raw almanac palette tokens — the single source of hexes for createAppTheme().
//
// Every value below is taken VERBATIM from the LOCKED design system,
// `.planning/design/ALMANAC-DESIGN-SYSTEM.md` (locked 2026-07-19), surfaced through
// `.planning/phases/13-design-system-foundation/13-UI-SPEC.md`'s token→MUI-slot map.
// This phase invents NO color not in that document. Pure module — no side effects.
//
// Mirrors the repo idiom for a small pure constants module (see lib/date/persianDigits.ts):
// module-level named exports, no runtime behavior.

// 60 / 30 / 10 split
export const ink = "#0C1330"; // Ground (lapis night) → background.default (60%)
export const panel = "#111A3D"; // Raised surface → background.paper (30%)
export const gold = "#E3C06A"; // Identity accent → CUSTOM palette.gold.main (NEVER primary)
export const goldDeep = "#C99B3F"; // Gold pressed/secondary → palette.gold.dark
export const garnet = "#D06D63"; // Liabilities / negative / چک-due → error.main

// Semantic (kept distinct from the gold identity accent)
export const turq = "#48C4B0"; // Spending / secondary data series → CUSTOM palette.turq.main
export const grow = "#C9D18A"; // Positive delta (gold-green, not neon) → CUSTOM palette.grow.main

// Text & hairline
export const ivory = "#F2ECD8"; // Primary text → text.primary (passes 4.5:1 on ink/panel)
export const muted = "#9AA4C6"; // Secondary text (NON-ESSENTIAL only) → text.secondary
export const faint = "#5C6690"; // Tertiary / season labels (decorative) → text.disabled
export const leaf = "rgba(227,192,106,.22)"; // Gold hairline rules/borders → CUSTOM palette.leaf.main

// ---------------------------------------------------------------------------
// Palette-mode token GROUPS consumed by createAppTheme(direction, mode).
//
// `darkTokens` is ASSEMBLED from the existing dark exports above — it invents no
// new dark hex. `lightTokens` are the D-03 "ivory paper" light deltas, taken
// VERBATIM from `.planning/phases/18-shell-auth-polish/18-UI-SPEC.md §Color`
// (APPROVED — the ONE sanctioned new-token surface this phase; every essential
// value is AA ≥ 4.5:1 on its ground, re-verified by UIQA-01). The two groups
// share identical slot keys so the factory branches on `mode` alone.
//
// contrastText discipline (light): turq/gold/grow contained fills keep an
// ink-dark `onDark` contrastText (ink-on-turq passes AA); error.main keeps an
// ivory `onGarnet` contrastText.

export const darkTokens = {
  ground: ink,
  surface: panel,
  textPrimary: ivory,
  textSecondary: muted,
  textDisabled: faint,
  gold,
  goldDeep,
  garnet,
  turq,
  // Dark-mode link/text turquoise = the fill hex: turq-on-ink ≈ 6–7:1 (AA-clean),
  // so no separate darkened ink is needed. Present only for slot-key parity with
  // `lightTokens.turqText`; the MuiLink override consumes it in light mode only.
  turqText: turq,
  grow,
  leaf,
  onDark: ink,
  onGarnet: ink,
};

export const lightTokens = {
  ground: "#F4EEDD", // background.default (warm ivory ground)
  surface: "#EAE3CF", // background.paper (parchment)
  textPrimary: "#0C1330", // text.primary (lapis ink)
  textSecondary: "#4C5680", // text.secondary
  textDisabled: "#7E87A6", // text.disabled
  // UIQA-01 fix: darkened so body-size figure/text inks clear AA 4.5:1 on the LIGHTEST
  // ground each renders on — verified on parchment (#EAE3CF, the worse card/table ground):
  //   gold #7A5A1C = 4.96, gold.dark #63481A = 6.63, grow #5C6626 = 4.84, garnet #A63E36 = 4.87.
  gold: "#7A5A1C", // gold.main (deep antique-gold ink — AA on ivory/parchment)
  goldDeep: "#63481A", // gold.dark (pressed — darker than gold.main)
  garnet: "#A63E36", // error.main (deep garnet — AA text on ivory/parchment + safe as fill)
  turq: "#48C4B0", // turq.main (CONTAINED-FILL only: ink-on-turq = 8.51, AA-safe; NOT for text)
  // UIQA-01 BLOCKER fix: separate darkened turquoise INK for text/links. The fill hex
  // #48C4B0 is only 1.85:1 as text on ivory (illegible); #1F6F62 = 5.16 ivory / 4.67
  // parchment. Consumed by the light-mode MuiLink override (theme/index.ts) so every
  // `<Link color="primary">` recovery affordance is legible in light mode.
  turqText: "#1F6F62",
  grow: "#5C6626", // grow.main (deep olive — AA on ivory/parchment)
  leaf: "rgba(154,115,39,.32)", // leaf hairline
  onDark: "#0C1330", // ink contrastText on turq/gold/grow fills
  onGarnet: "#F4EEDD", // ivory contrastText on error fill (ivory-on-garnet = 5.39, AA-safe)
};
