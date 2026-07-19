---
phase: 14-signature-primitives
plan: 03
subsystem: ui
tags: [react, mui, gsap, typescript, rtl, jalali, formatMoney, design-system, vitest, stagger]

# Dependency graph
requires:
  - phase: 13-design-system-foundation
    provides: almanac theme tokens (gold/turq/leaf/text), 5 typography variants (microLabel/body1/body2), stagger() motion helper + prefersReducedMotion guard, formatMoney + toPersianDigits pipeline, .figure mono CssBaseline rule
  - phase: 14-signature-primitives (plan 01)
    provides: components/almanac/ dir + Card/Button/Chip/Dialog theme overrides
  - phase: 14-signature-primitives (plan 02)
    provides: StatFigure/Masthead/Stamp primitives + the colocated-test harness idiom (I18nextProvider+LocaleProvider, per-test matchMedia reduced-motion override, motion-helper call-through spy)
provides:
  - LedgerRow primitive (label + logical-end tabular formatMoney figure, leaf hairline, optional geometry mini-bar)
  - LedgerTable primitive (microLabel headers, gold border-top total row, loading/empty/populated states, staggered row reveal)
affects: [15-dashboard-reskin, 16-forward-looking-reskin, 17-ledger-reskin, 18-shell-auth-reskin]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Dense ledger idiom established fresh (repo had NO MUI <Table>): flex label + logical-end .figure column; the table is the reusable tabular surface Phases 15/17 compose and the YearWheel a11y fallback reuses"
    - "The one gold moment: gold applied ONLY as the total row's border-top (never a fill); leaf hairlines rule every other row"
    - "stagger('.ledger-row') in a scoped useGSAP(dependencies:[rows]); reduced-motion guard snaps rows to visible final state so none is dropped"
    - "Mini-bar width is a clamped display-geometry fraction (Number() on geometry only) — the money figure is never coerced"

key-files:
  created:
    - frontend/src/components/almanac/LedgerRow.tsx
    - frontend/src/components/almanac/LedgerTable.tsx
    - frontend/src/components/almanac/LedgerTable.test.tsx
  modified: []

key-decisions:
  - "columns modeled as a LedgerColumn[] header spec (align:'end' marks figure columns); rows as a LedgerEntry[] each carrying its own currency — keeps the primitive data-agnostic and per-row currency-correct"
  - "Gold border-top string lives in LedgerTable.tsx (passed to the total LedgerRow via sx) so the 'one gold moment' is owned by the table, while LedgerRow stays a generic line with a leaf border-bottom"
  - "Mini-bar support colocated in LedgerRow (per the plan's action) but gated behind the table-level showMiniBars opt-in AND a per-row miniBar; shipped in the Task-1 LedgerRow, wired/tested in Task 2"
  - "loadingLabel/emptyHeading/emptyBody are props (never hardcoded product copy); the demo/consuming screens supply the UI-SPEC bilingual strings"

patterns-established:
  - "Presentational almanac data-table primitive: columns+rows+states in -> theme tokens + formatMoney + stagger out; no data fetching; colocated test"
  - "Four-state table render (loading spinner w/ aria-label, distinct empty heading+body, populated, gold total row) with all copy prop-supplied"

requirements-completed: [UICO-01]

# Metrics
duration: 18min
completed: 2026-07-19
---

# Phase 14 Plan 03: LedgerTable / LedgerRow Summary

**A generic, data-agnostic almanac data-table primitive — right-aligned tabular formatMoney figures on leaf hairlines, a gold border-top total row (the one gold moment), four render states, staggered reveal with a reduced-motion static fallback, and optional geometry-driven turq/gold mini-bars.**

## Performance

- **Duration:** ~18 min
- **Tasks:** 2 (both TDD: RED test -> GREEN feat)
- **Files created:** 3
- **Files modified:** 0 (zero new dependency; no theme/foundation touched)

## Accomplishments
- Established the app's tabular ledger idiom fresh — the repo had NO MUI `<Table>`; LedgerRow/LedgerTable are flex Paper-style rows per the UI-SPEC, ready for Phases 15/17 and the YearWheel a11y fallback to compose.
- Every figure renders through `formatMoney` (Decimal string) with Persian digits in `fa`, `<bdi>`-wrapped, on the `.figure` mono `tabular-nums` stack, logical-end aligned (`textAlign: "end"`, never physical `right`).
- The one gold moment: the optional total row's gold `border-top`; all other rows use `leaf` hairlines. Gold stays identity-only, never a fill.
- Rows reveal via the shipped `stagger('.ledger-row')` helper in a scoped `useGSAP`; reduced-motion snaps every row to its visible final state (no row hidden).
- Optional inline mini-bars (turq spend / gold income) sized by a clamped display-geometry fraction — geometry-only, never on the money figure.

## Task Commits

Each task was committed atomically (TDD: test -> feat):

1. **Task 1 (RED): LedgerTable core tests** - `2a5779d` (test)
2. **Task 1 (GREEN): LedgerRow + LedgerTable core** - `64c8776` (feat)
3. **Task 2 (RED): stagger + mini-bar tests** - `5585435` (test)
4. **Task 2 (GREEN): stagger reveal + mini-bars** - `4214123` (feat)

## Files Created/Modified
- `frontend/src/components/almanac/LedgerRow.tsx` - Single ledger line: logical-start label + logical-end tabular `formatMoney` figure (`.figure`/`<bdi>`), `leaf` hairline row rule, `ledger-row` class for staggering, optional clamped-geometry mini-bar (turq/gold).
- `frontend/src/components/almanac/LedgerTable.tsx` - Dense table primitive: `microLabel` headers (figure columns logical-end), one LedgerRow per entry, gold `border-top` total row, loading/empty/populated states, scoped `useGSAP` + `stagger('.ledger-row')`.
- `frontend/src/components/almanac/LedgerTable.test.tsx` - 9 colocated tests: right-aligned figure, headers, gold total border, empty state, loading aria-label, fa Persian digits, stagger-on-mount, reduced-motion rows-visible, mini-bar gating + tone color.

## Verification
- `docker compose exec -T frontend npm test -- src/components/almanac/LedgerTable.test.tsx` -> 9/9 green.
- `docker compose exec -T frontend npx tsc --noEmit` -> exit 0.
- `git diff --stat frontend/package.json frontend/package-lock.json` -> no changes (zero new dependency; T-14-03-01 supply-chain gate satisfied).
- Grep gates: `textAlign:"end"` present, no `"right"`; `borderTop` + `gold.main` in LedgerTable; `leaf.main` + `formatMoney(` + `<bdi` in LedgerRow; `stagger('.ledger-row')` present; no `parseFloat`/`Number(` on money; no raw hex; no physical left/right props.

## Deviations from Plan
None functionally significant. Note: the mini-bar rendering (a Task-2 concern in the plan) was authored inside `LedgerRow.tsx` during Task 1's GREEN commit to avoid rewriting the component twice; it stayed inert until Task 2 wired the `showMiniBars` opt-in path and added its tests. No behavior shipped ahead of its test — the mini-bar test lives in the Task-2 RED commit.

## Bilingual Copy Note
The primitive renders NO hardcoded product copy: `emptyHeading`/`emptyBody`/`loadingLabel`/total-row label all arrive via props. Consuming screens (and the `/dev/almanac` demo) supply the UI-SPEC bilingual, ZWNJ-preserved strings ("No entries yet"/«هنوز ثبتی نیست», "Loading…"/«در حال بارگذاری…», "Total"/«جمع»). Figures already carry Persian digits via `formatMoney` in `fa`.

## Known Stubs
None. The primitive is presentational-by-design (props in, no data source) — no placeholder/mock data flows to rendering.

## TDD Gate Compliance
Both tasks followed RED -> GREEN. Git log shows a `test(14-03)` commit preceding each `feat(14-03)` commit (2a5779d -> 64c8776, 5585435 -> 4214123). No REFACTOR commit was needed.

## Self-Check: PASSED
- FOUND: frontend/src/components/almanac/LedgerRow.tsx
- FOUND: frontend/src/components/almanac/LedgerTable.tsx
- FOUND: frontend/src/components/almanac/LedgerTable.test.tsx
- FOUND commits: 2a5779d, 64c8776, 5585435, 4214123
