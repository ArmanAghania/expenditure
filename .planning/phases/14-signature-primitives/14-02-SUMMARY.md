---
phase: 14-signature-primitives
plan: 02
subsystem: ui
tags: [react, mui, gsap, typescript, rtl, jalali, formatMoney, design-system, vitest]

# Dependency graph
requires:
  - phase: 13-design-system-foundation
    provides: almanac theme tokens (gold/turq/grow/leaf), 5 typography variants, motion helpers (settle/draw/prefersReducedMotion), formatMoney + toPersianDigits pipeline
  - phase: 14-signature-primitives (plan 01)
    provides: components/almanac/ dir + Card/Button/Chip/Dialog theme overrides + DestructiveConfirmDialog
provides:
  - StatFigure primitive (headline figure with opt-in settle count-up, D-04)
  - Masthead primitive (editorial identity band with gold draw() rule sweep)
  - Stamp primitive (garnet rotated status callout keyed by tone)
affects: [15-dashboard-reskin, 16-forward-looking-reskin, 17-ledger-reskin, 18-shell-auth-reskin]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Opt-in count-up: settle() gated behind a countUp prop (default false); display-only proxy re-typeset through formatMoney every frame; onComplete/reduced-motion land on the exact Decimal string"
    - "draw()-swept identity rule via a .masthead-rule className + theme.direction origin"
    - "Semantic tone->token color mapping on an outlined Chip, rotation on the element itself (RTL flow intact)"
    - "Colocated *.test.tsx per primitive: I18nextProvider+LocaleProvider harness for locale-aware primitives, ThemeProvider-only for pure presentational; per-test matchMedia reduced-motion override"

key-files:
  created:
    - frontend/src/components/almanac/StatFigure.tsx
    - frontend/src/components/almanac/StatFigure.test.tsx
    - frontend/src/components/almanac/Masthead.tsx
    - frontend/src/components/almanac/Masthead.test.tsx
    - frontend/src/components/almanac/Stamp.tsx
    - frontend/src/components/almanac/Stamp.test.tsx
  modified: []

key-decisions:
  - "StatFigure count-up frames re-typeset through formatMoney (currency + Persian digits), not a bare toLocaleString number, so the reduced-motion final state IS the true formatMoney figure (honors the D-04 reduced-motion contract that the indicative gallery snippet would have violated)"
  - "StatFigure lands EXACTLY on the true Decimal figure at rest via tween.onComplete (motion) or immediate set (reduced-motion), since the rounded display proxy can differ from the true value for decimal currencies"
  - "delta caption color applied inline (theme.palette token, no literal hex) so grow/garnet is deterministically testable"
  - "Stamp color + rotation applied via inline style (theme tokens) for element-level, testable RTL-safe rotation; borderColor/typography via sx"

patterns-established:
  - "Presentational almanac primitive: props in -> theme tokens + motion + formatMoney out; no data fetching; colocated test"
  - "Opt-in motion (not motion-on-everything): count-up only when explicitly requested; every helper no-ops to final state under reduced motion"

requirements-completed: [UICO-01]

# Metrics
duration: 12min
completed: 2026-07-19
---

# Phase 14 Plan 02: Signature primitives (StatFigure / Masthead / Stamp) Summary

**Three generic, data-agnostic UICO-01 primitives in `components/almanac/` — StatFigure (opt-in settle count-up, D-04), Masthead (gold draw() rule sweep), and Stamp (garnet element-rotated status callout) — each rendering figures via formatMoney + Persian digits + `<bdi>`, honoring reduced-motion, with a green colocated test and zero new dependency.**

## Performance

- **Duration:** ~12 min
- **Started:** 2026-07-19T20:04:49Z
- **Completed:** 2026-07-19T20:16:25Z
- **Tasks:** 3 (all TDD: RED test -> GREEN impl)
- **Files modified:** 6 created

## Accomplishments
- **StatFigure** — serif `headlineFigure` figure with a `microLabel` eyebrow and optional `body2` delta caption. Count-up is opt-in per instance (`countUp`, default false -> static formatMoney render). When enabled, `settle` animates a display-only numeric proxy re-typeset through `formatMoney` each frame; the true figure at rest is the exact Decimal string (onComplete under motion, immediate under reduced-motion). Emphasis gold for income/gold-asset figures; delta grow up / garnet down.
- **Masthead** — editorial identity band: serif `sectionHeading` title + optional `microLabel` eyebrow/dateline, and a gold `.masthead-rule` that sweeps in via `draw({ direction: theme.direction })` from the logical start (RTL-mirrored). Action slot at the logical end; logical props only.
- **Stamp** — garnet, element-rotated cheque-stamp callout: outlined leaf-hairline Chip, uppercase `microLabel` label via props, `tone` -> color (due/overdue/bounced garnet, paid grow, neutral muted); rotation on the Chip element itself so RTL flow stays intact; `aria-label` carries the meaning.
- 15 colocated tests green; `tsc --noEmit` exit 0; zero new npm dependency; no raw hex in any component.

## Task Commits

Each task was committed atomically (TDD RED -> GREEN):

1. **Task 1: StatFigure** — `aa5804b` (test) -> `7955a7a` (feat)
2. **Task 2: Masthead** — `c656174` (test) -> `fc9957b` (feat)
3. **Task 3: Stamp** — `452f43f` (test) -> `59c81fe` (feat)
4. **tsc fix (Masthead Stack -> Box):** `573fa46` (fix)

## Files Created/Modified
- `frontend/src/components/almanac/StatFigure.tsx` - Headline-figure primitive with opt-in count-up (D-04)
- `frontend/src/components/almanac/StatFigure.test.tsx` - Static default, reduced-motion final state, fa Persian digits, delta grow/garnet
- `frontend/src/components/almanac/Masthead.tsx` - Editorial identity band with gold rule sweep
- `frontend/src/components/almanac/Masthead.test.tsx` - Title/eyebrow/dateline, rule present, draw() on mount, reduced-motion, action slot
- `frontend/src/components/almanac/Stamp.tsx` - Garnet rotated status callout
- `frontend/src/components/almanac/Stamp.test.tsx` - Label + aria-label, tone->color mapping, element-level rotation

## Decisions Made
- **formatMoney-routed count-up frames.** The plan's indicative gallery snippet rendered count-up frames as a bare `toLocaleString` number (no currency), which under reduced motion would replace the figure with a naked number — violating the D-04 requirement that reduced-motion lands on the *final formatMoney string*. Frames are instead re-typeset through `formatMoney(String(Math.round(v)), currency, locale)`, and the resting DOM is forced to the exact `formatMoney(value)` (onComplete / reduced-motion set). Faithful to the behavior contract, not the indicative code.
- **Inline style for testable, non-directional visual props.** StatFigure delta color and Stamp color+rotation use inline `style` with `theme.palette` tokens (no literal hex) so grow/garnet and element-level rotation are deterministically assertable in jsdom; directional/hairline/typography styling stays in `sx`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Masthead `Stack` overload rejected by tsc**
- **Found during:** Overall verification (Task 2 output, `tsc --noEmit`)
- **Issue:** This MUI version's `Stack` typing rejected the `justifyContent`/`alignItems` props ("No overload matches this call"), breaking `tsc --noEmit`.
- **Fix:** Replaced `Stack` with `Box` + `sx` flex (`display:flex`, `justifyContent:space-between`, `alignItems:flex-start`, `gap:2`) — logical-props-only, same layout.
- **Files modified:** frontend/src/components/almanac/Masthead.tsx
- **Verification:** `tsc --noEmit` exit 0; Masthead test still 4/4 green; physical-props grep still 0.
- **Committed in:** `573fa46`

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** Necessary for the typecheck gate; layout and logical-props contract unchanged. No scope creep.

## Issues Encountered
- A benign React `act(...)` warning surfaces from the shared `LocaleProvider` harness (its `document.dir`/`lang` effect) during StatFigure tests — not a failure; all assertions pass. Consistent with existing repo test harnesses.

## Known Stubs
None — all three primitives are complete, generic, and fully wired to props/tokens/motion. (These are library primitives; consuming screens supply real data starting Phase 15, by design.)

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- StatFigure / Masthead / Stamp are ready to compose into the `/dev/almanac` gallery demos and the Phase 15 Dashboard re-skin.
- Remaining Phase 14 deliverables (LedgerTable/LedgerRow, YearWheel + a11y fallback, ink-line chart config) are separate plans in this phase.

## Self-Check: PASSED

- All 6 primitive/test files present on disk.
- All 7 task commits (3 test + 3 feat + 1 fix) present in git history.
- 15/15 colocated tests green; `tsc --noEmit` exit 0; `git diff` on package.json/package-lock.json empty (zero new dependency).

---
*Phase: 14-signature-primitives*
*Completed: 2026-07-19*
