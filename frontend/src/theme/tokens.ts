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
