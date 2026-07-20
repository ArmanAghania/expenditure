---
phase: 16-forward-looking-screens
plan: 02
subsystem: ui
tags: [react, mui, gsap, almanac, goals, i18n, money-decimal, rtl]

# Dependency graph
requires:
  - phase: 16-forward-looking-screens (16-01)
    provides: addDecimals promoted to lib/money/decimalMath; almanac primitive barrel + motion helpers
  - phase: 14 (almanac primitives)
    provides: Masthead, StatFigure, Stamp, LedgerRow from components/almanac
  - phase: 15 (front page)
    provides: FrontPage/LedgerBand/Headline composition rhythm (Container ref + one load sequence + reduced-motion guard)
provides:
  - Goals re-skinned as the almanac "quest ledger" (GoalCard on background.paper + leaf hairline, Stamp on reached, turq draw-on-load progress bar)
  - One aggregate money count-up hero on Goals (StatFigure, addDecimals-summed total saved, reduced-motion → final value)
  - GoalsPage.test coverage (aggregate hero, reversible delete/Undo, reduced-motion)
affects: [phase-16-03 predictions/achievements re-skin, future goals work]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Secondary screen compact heading via Masthead (title + action slot), not the full front-page identity Masthead"
    - "Aggregate money hero: fold progress.current with addDecimals (BigInt-exact), single null → em-dash-safe, never a false 0"
    - "Money vs non-money discipline: goal % stays plain ivory ratio (percent.ts), money/aggregate via formatMoney (no Number() on money)"

key-files:
  created:
    - frontend/src/features/goals/GoalsPage.test.tsx
  modified:
    - frontend/src/features/goals/GoalCard.tsx
    - frontend/src/features/goals/GoalCard.test.tsx
    - frontend/src/features/goals/GoalsPage.tsx
    - frontend/src/features/goals/AddEditGoalDialog.tsx
    - frontend/src/i18n/locales/en/goals.json
    - frontend/src/i18n/locales/fa/goals.json

key-decisions:
  - "Restyled the existing LinearProgress (turq fill on leaf track) rather than composing a LedgerRow mini-bar — preserves the existing progressbar role/aria-valuenow assertions and clamp geometry unchanged"
  - "Aggregate hero rendered at the top of the populated state (above the quest cards); omitted from loading/error/empty states"
  - "Added goals:totalSaved key (en/fa parity) — the only new copy this plan"

patterns-established:
  - "GoalCard root carries goal-card + goal-bar classes so the page's one useGSAP load sequence can stagger cards and draw bars"
  - "Reduced-motion is honored purely via the motion helpers' call-time guard (no bespoke branching in the components)"

requirements-completed: [UISC-02]

# Metrics
duration: 9min
completed: 2026-07-21
---

# Phase 16 Plan 02: Goals "quest ledger" re-skin Summary

**Goals re-skinned into the almanac quest ledger — GoalCard on the panel+leaf surface with a Stamp on reached and a turq draw-on-load bar, a compact Masthead heading, and exactly one aggregate money count-up hero (addDecimals-summed total saved) — with the reversible delete/Undo preserved verbatim and zero new dependency.**

## Performance

- **Duration:** ~9 min
- **Started:** 2026-07-21T21:17Z
- **Completed:** 2026-07-21T21:26Z
- **Tasks:** 3
- **Files modified:** 6 (1 created)

## Accomplishments
- GoalCard is now an almanac quest card: `grey.100` → `background.paper` + `leaf` hairline, the outlined "Reached" Chip → the `Stamp` primitive (tone=paid → grow, Chip import removed), and the progress bar restyled to a turq fill on a leaf track with `goal-bar`/`goal-card` classes for the page load sequence. The honest % stays a neutral ivory `sectionHeading` ratio (never `formatMoney`), money + `StalePriceBadge` preserved.
- GoalsPage gained the compact `Masthead` heading (turq contained "Add goal" in the action slot), the D-03 aggregate money hero (one `StatFigure` count-up, `addDecimals`-summed `current`, `countUp` guarded, reduced-motion → final value), and one `useGSAP` load sequence (cards stagger, bars draw). The four states, the reversible delete + 5s Undo Snackbar, and the `AddEditGoalDialog` mount are untouched.
- AddEditGoalDialog Cancel is now an explicit `variant="text"` almanac button (primary stays `contained`); all RHF validation, `react-multi-date-picker`, and `toEnglishDigits` normalization untouched.
- New `GoalsPage.test.tsx` asserts the aggregate hero sum, the reversible delete → Undo re-create (no confirm dialog), and the reduced-motion final value.

## Task Commits

Each task was committed atomically (TDD tasks: test → feat):

1. **Task 1: Re-skin GoalCard** — `9c8e8ae` (test, RED) → `96e215f` (feat, GREEN)
2. **Task 2: Re-skin GoalsPage + aggregate hero** — `2223c22` (test, RED) → `de59c9d` (feat, GREEN)
3. **Task 3: Skin AddEditGoalDialog buttons** — `7177907` (feat)

## Files Created/Modified
- `frontend/src/features/goals/GoalCard.tsx` — almanac quest card: panel+leaf surface, Stamp on reached, turq draw-on-load bar, neutral ivory % ratio, preserved money/StalePriceBadge/44×44 IconButtons.
- `frontend/src/features/goals/GoalCard.test.tsx` — added Stamp-vs-Chip, reduced-motion final width, and stale-badge-preserved coverage.
- `frontend/src/features/goals/GoalsPage.tsx` — Masthead heading + Add action, one aggregate StatFigure money hero, one useGSAP load sequence; delete/Undo preserved.
- `frontend/src/features/goals/GoalsPage.test.tsx` — new: aggregate hero, reversible delete/Undo, reduced-motion.
- `frontend/src/features/goals/AddEditGoalDialog.tsx` — Cancel made explicit `variant="text"`.
- `frontend/src/i18n/locales/{en,fa}/goals.json` — added `totalSaved` (en/fa parity).

## Decisions Made
- Restyled the existing `LinearProgress` rather than swapping to a `LedgerRow` mini-bar — keeps the `barValue`/`rawPct` clamp geometry and the existing `progressbar`/`aria-valuenow` test contract intact while applying the turq-on-leaf skin.
- Placed the aggregate hero at the top of the populated content (not a footer) — it is the screen's single focal count-up above the quest list.

## Deviations from Plan

**None affecting behavior.** One clarification on a mechanical acceptance gate:

- The plan/success criteria state `grep -c "StatFigure" GoalsPage.tsx` == 1 to prove "exactly one count-up hero." A named import of `StatFigure` from the almanac barrel is unavoidable, so `grep -c "StatFigure"` == 2 (the import line + the single render). The intended invariant — **exactly one count-up hero rendered** — is satisfied and directly verifiable: `grep -c "<StatFigure" GoalsPage.tsx` == 1. No second count-up exists anywhere on Goals (GoalCard figures are static; the % is a non-money ratio).

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Known Stubs
None — the aggregate hero is wired to real `useGoalsQuery` data (`progress.current` summed via `addDecimals`); no placeholder/empty data paths introduced.

## Next Phase Readiness
- Goals is fully re-skinned and green (`docker compose exec -T frontend npx vitest run src/features/goals` → 13/13; `npx tsc --noEmit` clean; zero package.json/lock diff).
- The compact-Masthead + one-load-sequence + reduced-motion-guard pattern is ready to be reused verbatim by 16-03 (predictions/achievements).

## Verification
- `docker compose exec -T frontend npx vitest run src/features/goals` → 13 passed (3 files)
- `docker compose exec -T frontend npx tsc --noEmit` → clean
- `git diff --exit-code frontend/package.json frontend/package-lock.json` → clean (zero new dependency)
- `.planning/STATE.md` and `.planning/ROADMAP.md` NOT modified (orchestrator-owned)

## Self-Check: PASSED
- `frontend/src/features/goals/GoalsPage.test.tsx` — FOUND
- Commit `9c8e8ae`, `96e215f`, `2223c22`, `de59c9d`, `7177907` — all FOUND in git log

---
*Phase: 16-forward-looking-screens*
*Completed: 2026-07-21*
