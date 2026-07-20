---
phase: 15-dashboard-net-worth-front-page
plan: 04
subsystem: ui
tags: [react, mui, gsap, almanac, frontpage, yearwheel, decimal, rtl, i18n]

# Dependency graph
requires:
  - phase: 15-03
    provides: "useYearWheelQuery ((string|null)[] wire), movers/insight selectors, frontpage i18n namespace, promoted decimalMath"
  - phase: 14
    provides: "components/almanac primitives (StatFigure, YearWheel + frozen a11y table), motion layer (settle/draw)"
provides:
  - "Headline.tsx — ivory net-worth StatFigure (the ONE settle count-up) + drop-cap serif-italic lede + null-guarded movers"
  - "YearWheelSection.tsx — live YearWheel when all 24 figures non-null, else its own a11y tabular fallback (frozen-primitive null-boundary)"
affects: [15-05, 15-06, frontpage-assembly]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Sign-from-STRING coloring: garnet + leading − decided from the total string (startsWith '-'), never numeric coercion"
    - "Frozen-primitive null-boundary: degrade to an own a11y table on any (string|null)[] null, never narrow-and-feed a null into string[] props"
    - "Inline React style for semantic delta color (grow/garnet) so it reads deterministically in tests"

key-files:
  created:
    - frontend/src/features/frontpage/Headline.tsx
    - frontend/src/features/frontpage/Headline.test.tsx
    - frontend/src/features/frontpage/YearWheelSection.tsx
    - frontend/src/features/frontpage/YearWheelSection.test.tsx
  modified: []

key-decisions:
  - "Headline figure kept NEUTRAL ivory (StatFigure emphasis='neutral'); a negative total overrides the numeral color to garnet via an `& .figure` sx on a wrapper — no new hex, error.main token, gold never touches the big number"
  - "count-up gated to a real figure with motion allowed (total != null && !reducedMotion) so a null (em-dash) never animates"
  - "YearWheelSection defines its own Persian/English month labels for the fallback table (the frozen primitive keeps its labels internal and unexported)"

patterns-established:
  - "Presentational, props-driven front-page sections: no data logic beyond composing shipped selectors/hooks; the assembly (15-06) owns the hooks + timeline"

requirements-completed: [UISC-01]

# Metrics
duration: ~20min
completed: 2026-07-20
---

# Phase 15 Plan 04: Headline block + YearWheelSection Summary

**Two presentational front-page sections: the ivory net-worth Headline (the ONE settle count-up + drop-cap lede + null-guarded movers) and the YearWheelSection that renders the live frozen YearWheel only when all 24 figures are non-null and otherwise degrades to its own a11y table — never feeding a null into the frozen primitive.**

## Performance

- **Duration:** ~20 min
- **Completed:** 2026-07-20
- **Tasks:** 2
- **Files modified:** 4 (all created)

## Accomplishments
- `Headline.tsx`: neutral-ivory `StatFigure` net-worth figure — the ONLY `settle` count-up on the page; garnet + leading − on a negative total with the sign decided from the STRING (no numeric coercion); a null total renders a neutral em-dash and never count-ups; `StalePriceBadge` preserved beside the figure; drop-cap serif-italic lede (`frontpage.lede.{positive|negative|flat}` by `delta.direction`, logical `::first-letter` for LTR/RTL); 2–3 null-guarded movers (period net move + top composition contributors) colored `grow`/`garnet` by sign. Every figure via `formatMoney` on Decimal strings + `<bdi>` + Persian digits; the percentage is a plain string. No new hex.
- `YearWheelSection.tsx`: computes a `degraded` boolean (`isError` OR `data === undefined` OR ANY `income`/`spend` entry `null`); when not degraded, narrows `(string|null)[]` → `string[]` and renders the live `<YearWheel/>`; when degraded, renders its OWN accessible 12-row tabular fallback (em-dashes for null cells, `formatMoney` for present figures, Persian digits + `<bdi>` + RTL) and NEVER mounts `<YearWheel/>`. The frozen `components/almanac/YearWheel.tsx` is untouched (git-diff-gated unchanged).

## Task Commits

1. **Task 1: Headline block — ivory StatFigure + drop-cap lede + movers** — `0ca4703` (feat)
2. **Task 2: YearWheelSection — live wheel + null-boundary degrade to the a11y table** — `af1e689` (feat)

**Plan metadata:** this docs commit.

## Files Created/Modified
- `frontend/src/features/frontpage/Headline.tsx` — headline StatFigure + drop-cap lede + movers (presentational, props-driven)
- `frontend/src/features/frontpage/Headline.test.tsx` — 7 cases (positive count-up, negative garnet+−, null em-dash + no-count-up, positive lede + grow up-mover, null-guarded/garnet contributors, stale badge preserved, reduced-motion final state)
- `frontend/src/features/frontpage/YearWheelSection.tsx` — YearWheel wrapper with the frozen-primitive null-boundary degrade
- `frontend/src/features/frontpage/YearWheelSection.test.tsx` — 3 cases (live render on all-convertible, degrade-on-error with no wheel, degrade-on-null with em-dash cell)

## Decisions Made
- The negative-figure garnet color is applied by an `& .figure` sx override on a wrapper Box (StatFigure tags the numeral Typography `.figure`); the descendant selector out-specifies StatFigure's own `text.primary`, so the token-only override (`error.main`) wins with no new hex and no edit to the frozen StatFigure.
- The drop-cap uses the inherited `headlineFigure` font family with a relative `2.6em` `::first-letter` enlargement floated at the LOGICAL start (`float: inline-start` + `marginInlineEnd`) — works in LTR and RTL, no new type/spacing token.
- The lede shows the ABSOLUTE move magnitude (`absDecimal`) because the direction word (up/down) already carries the sign; the percent is rendered as a plain string with a `%`/`٪` suffix (Persian digits in fa), never money-formatted.

## Deviations from Plan

None — plan executed exactly as written. (One benign grep-hygiene touch-up: four in-comment mentions of the numeric-coercion ban were reworded so the `parseFloat|Number(` precision gate counts only real code — no behavior change.)

## Issues Encountered
- `<Typography variant="sub">` does not typecheck — the almanac scale maps the lede's `sub` role onto MUI's built-in `subtitle1` (only `microLabel`/`sectionHeading`/`headlineFigure` are net-new registered variants). Used `variant="subtitle1"`.
- `ReturnType<typeof useTheme>` resolved to `unknown` for the `moverColor` helper param; typed it explicitly as `Theme` from `@mui/material`.

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- Both sections are presentational and props-driven, ready for the 15-06 assembly to wire the hooks (`useNetWorthQuery`, `useNetWorthTrendQuery`, `useYearWheelQuery`), the movers/insight selectors, and the orchestrated GSAP timeline.
- ZERO new npm dependency. Full frontend suite green (89 files / 633 tests); `tsc --noEmit` exit 0. The frozen `YearWheel.tsx` remains unmodified.

## Self-Check: PASSED
- Files: all 4 created files FOUND on disk (Headline.tsx/.test.tsx, YearWheelSection.tsx/.test.tsx).
- Commits: `0ca4703` (Task 1) and `af1e689` (Task 2) FOUND in git log.
- Gates: Headline greps (StatFigure≥1, StalePriceBadge≥1, hex=0, Number/parseFloat=0), YearWheelSection greps (YearWheel≥1, hex=0), frozen `YearWheel.tsx` git-diff EMPTY, `tsc --noEmit` exit 0, full FE suite 89/89 files · 633 tests green, ZERO new npm dependency.

---
*Phase: 15-dashboard-net-worth-front-page*
*Completed: 2026-07-20*
