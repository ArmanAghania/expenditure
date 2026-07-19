---
phase: 13-design-system-foundation
plan: 03
subsystem: ui
tags: [mui, theme, typography, module-augmentation, rtl, design-tokens, almanac]

# Dependency graph
requires:
  - phase: 13-02
    provides: "@fontsource side-effect imports in main.tsx (Playfair Display, JetBrains Mono, Vazirmatn Variable) — the faces the theme's family stacks resolve to"
provides:
  - "Extended createAppTheme(direction) carrying the full almanac palette (mode dark; background ink/panel, text ivory/muted/faint, error garnet), custom gold/turq/grow/leaf tokens, the 5-variant type scale, low radius, and hairline leaf component overrides — applied app-wide via the existing LocaleProvider <ThemeProvider>, both LTR/RTL"
  - "theme/tokens.ts — raw almanac hexes verbatim from ALMANAC-DESIGN-SYSTEM.md"
  - "theme/augmentation.d.ts — MUI v9 module augmentation typing gold/turq/grow/leaf + microLabel/sectionHeading/headlineFigure (no `as any`)"
  - "theme/theme.test.ts — Wave 0 unit assertions for UITH-01 + the figure-family/ligature half of UITH-02"
affects: [14-signature-primitives, 15-dashboard, ui-reskin, ordinary-button-primary-finalization]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "MUI v9 module augmentation (declare module @mui/material/styles + @mui/material/Typography) for custom palette entries + typography variants"
    - "Direction-agnostic theme overrides: physical-agnostic props (border/borderColor) + theme.direction, never left/right/row-reverse"
    - "Persian-digit figure fallback stack: JetBrains Mono (Latin) → Vazirmatn Variable (Persian) → monospace, ligatures off"

key-files:
  created:
    - frontend/src/theme/tokens.ts
    - frontend/src/theme/augmentation.d.ts
    - frontend/src/theme/theme.test.ts
  modified:
    - frontend/src/theme/index.ts

key-decisions:
  - "Interim primary.main = turq (#48C4B0), a restrained within-palette accent — v1.0 blue removed; ordinary-button/primary treatment is finalized in Phase 14 (UICO-01). Gold stays the reserved custom `gold` token, NEVER primary."
  - "augmentation.d.ts placed under theme/ (not src/types/) to keep the almanac theme cohesive; the repo's other ambient d.ts live under src/types/ — both valid per RESEARCH/PATTERNS."
  - "Heading roles (h1–h6) re-typeset to the Playfair serif family (Persian falls through to Vazirmatn) so existing screens adopt the almanac look with no per-screen change."

patterns-established:
  - "5-variant type scale frozen as the app-wide MUI typography ramp: microLabel (mono), body1, subtitle1, sectionHeading (serif), headlineFigure (serif) — Phases 14–18 consume these, never a 6th ad-hoc size."
  - "Flat almanac surfaces: MuiPaper elevation 0 + backgroundImage:none + 1px leaf hairline; MuiDivider leaf borderColor; differentiate by ink→panel value step, not shadows."

requirements-completed: [UITH-01, UITH-02]

# Metrics
duration: ~50min
completed: 2026-07-19
---

# Phase 13 Plan 03: Design-system foundation — almanac theme Summary

**Extended `createAppTheme(direction)` in place with the full almanac design system — mode-dark palette (ink/panel/gold/turq/grow/garnet/ivory/leaf), a type-safe 5-variant type scale with the Persian-digit mono figure fallback stack (ligatures off), low radius, and hairline `leaf` component overrides — all direction-agnostic and applied app-wide through the single existing LocaleProvider `<ThemeProvider>`.**

## Performance

- **Duration:** ~50 min
- **Completed:** 2026-07-19
- **Tasks:** 3
- **Files modified:** 4 (3 created, 1 modified)

## Accomplishments
- `tokens.ts` exports every almanac hex verbatim from the LOCKED `ALMANAC-DESIGN-SYSTEM.md` (ink `#0C1330`, panel `#111A3D`, gold `#E3C06A`, gold-deep, garnet `#D06D63`, turq, grow, ivory `#F2ECD8`, muted, faint, leaf `rgba(227,192,106,.22)`).
- `augmentation.d.ts` teaches TypeScript the custom `gold`/`turq`/`grow`/`leaf` palette entries and the `microLabel`/`sectionHeading`/`headlineFigure` typography variants — `tsc` clean, **no `as any`**.
- `createAppTheme` now carries `palette.mode: "dark"`, the mapped background/text/error tokens, the four custom palette entries, the 5-variant scale (mono figure stack `"JetBrains Mono", "Vazirmatn Variable", monospace` + `tabular-nums` + `"liga" 0, "calt" 0`), `shape.borderRadius: 3`, and hairline `MuiPaper`/`MuiDivider` + a `.figure` `CssBaseline` global rule — every override direction-agnostic.
- `theme.test.ts` (8 tests) asserts the palette tokens, the custom variants, the figure fallback stack + ligature-off, and no hardcoded physical-direction props in either direction. 13-02's `fonts.test.ts` (5 tests) still green — no regression.

## Task Commits

1. **Task 1: token + type contracts (tokens.ts + augmentation.d.ts)** — `6ee23c0` (feat)
2. **Task 3 / TDD RED: theme.test.ts (authored as the failing gate for Task 2)** — `ad4a353` (test)
3. **Task 2 / TDD GREEN: extend createAppTheme** — `aa79a79` (feat)

_TDD order: the comprehensive `theme.test.ts` (Task 3's deliverable) was written first as the RED gate for the `tdd="true"` Task 2, verified failing (6/8), then made green by the theme extension. This satisfies both tasks with the mandated test→feat commit sequence._

**Plan metadata:** committed with this SUMMARY.

## Files Created/Modified
- `frontend/src/theme/tokens.ts` — raw almanac hex tokens (pure named-export module).
- `frontend/src/theme/augmentation.d.ts` — MUI v9 module augmentation (Palette + Typography).
- `frontend/src/theme/index.ts` — extended `createAppTheme` (palette/typography/shape/components).
- `frontend/src/theme/theme.test.ts` — Wave 0 unit test (UITH-01 + figure-family/ligature half of UITH-02).

## Decisions Made
- **Interim `primary.main = turq`** — the v1.0 blue is superseded and removed; the almanac doc names no ordinary-button hex and the Button restyle is Phase 14 (UICO-01), so primary is the restrained within-palette turq (`contrastText: ink`). **Gold stays the reserved custom `gold` token, never `primary`.** Ordinary-button/primary treatment is finalized in Phase 14.
- **`augmentation.d.ts` lives under `theme/`** (not `src/types/`) to keep the theme cohesive — noted as a valid choice per RESEARCH/PATTERNS (the repo's other ambient d.ts sit under `src/types/`).
- **Heading roles (h1–h6) re-typeset to serif** so existing screens adopt the almanac look with no per-screen edit; Persian headings fall through to Vazirmatn via the serif fallback stack.

## Deviations from Plan

### Auto-fixed / logged Issues

**1. [Scope boundary — deferred, not fixed] `fonts.test.ts` breaks `tsc`/`npm run build` (missing `@types/node`)**
- **Found during:** Task 1 verification (`tsc --noEmit`) and Task 2 verification (`npm run build`).
- **Issue:** 13-02's committed `frontend/src/theme/fonts.test.ts` imports `node:fs`/`node:path` and uses `__dirname`, but `@types/node` is absent from `frontend/package.json` and the single `tsconfig.json` (`include: ["src"]`) type-checks test files → 3 pre-existing `tsc` errors. Because `npm run build` is `tsc && vite build`, this blocks the build gate.
- **Why not fixed here:** Not caused by plan 13-03 (a different plan's test); adding `@types/node` injects Node globals app-wide in a browser/Vite project (e.g. changes `setTimeout`'s return type to `NodeJS.Timeout`), a test-infra config decision that risks cascading type changes across unrelated files — out of scope for the theme plan.
- **How 13-03's gate was satisfied instead:** confirmed 13-03's own files produce **0** `tsc` errors (non-`fonts.test.ts` error count = 0), and proved "no screen breaks" by running the real bundle `vite build` directly (exit 0, all screens compile, fonts bundled).
- **Logged in:** `.planning/phases/13-design-system-foundation/deferred-items.md` with a suggested fix for the test-infra owner (add `@types/node` scoped via tsconfig `types`, or exclude `*.test.ts` from the app `tsc` include).

---

**Total deviations:** 1 logged (deferred, out-of-scope pre-existing issue). 0 code deviations to 13-03's own files.
**Impact on plan:** None on 13-03's deliverables. The almanac theme is complete, type-safe, and does not break any screen. Only the composite `npm run build` command is red due to the pre-existing 13-02 `fonts.test.ts`/`@types/node` gap.

## Issues Encountered
- The `#1565C0` acceptance grep initially returned 1 because the removed hex was mentioned in a code comment; the comment was rewritten to drop the literal so `grep -c '#1565C0'` returns 0.

## Font selection (recorded for UIQA-01)
- Serif display = **Playfair Display** (OFL), mono figures = **JetBrains Mono** (OFL), Persian body/digits = **Vazirmatn Variable** (OFL) — all self-hosted via `@fontsource` (imported in `main.tsx` by 13-02). Persian digits resolve through the figure fallback stack to Vazirmatn tabular numerals.

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- The almanac palette, the frozen 5-variant type scale, and the hairline `leaf` treatment are available app-wide and type-safe for Phase 14 (signature primitives, YearWheel, x-charts ink-line).
- **Phase 14 owns** the ordinary-button/`primary` finalization (interim = turq today).
- **Visual gate still pending:** the mixed FA/EN ledger-column tabular-alignment + RTL check is a `checkpoint:human-verify` in the `/dev/almanac` gallery (plan 13-04) — jsdom cannot assert font rendering.
- **Test-infra follow-up:** resolve the deferred `@types/node`/`fonts.test.ts` `tsc` gap so the composite `npm run build` is green.

## Self-Check: PASSED

- All 4 created/modified files verified present on disk.
- All 3 task commits verified in git history (`6ee23c0`, `ad4a353`, `aa79a79`).

---
*Phase: 13-design-system-foundation*
*Completed: 2026-07-19*
