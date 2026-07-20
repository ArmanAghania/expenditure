---
phase: 16-forward-looking-screens
plan: 04
subsystem: frontend/achievements
tags: [ui, re-skin, almanac, gamification, motion, money-free]
requires:
  - "16-01 promoted addDecimals + almanac bar helper (available; not needed by this plan)"
  - "components/almanac Masthead primitive"
  - "motion/settle (raw count-up helper)"
provides:
  - "Almanac-language Achievements streak hero, points tally, widget, and page shell"
  - "D-03 streak count-up: the screen's ONE count-up via raw settle on a plain integer"
affects:
  - "AchievementsPage (/achievements)"
  - "AchievementsWidget (mounted on UpcomingDuePage when opt-in is ON)"
tech-stack:
  added: []
  patterns:
    - "Raw settle on a display-only numeric proxy re-typeset via num() (Persian/ASCII), never the money-figure primitive"
    - "Almanac surface: Box with background.paper + 1px leaf.main hairline (replacing grey.100 Paper)"
    - "Masthead editorial heading + page-scope load-sequence host"
key-files:
  created: []
  modified:
    - frontend/src/features/achievements/StreakHero.tsx
    - frontend/src/features/achievements/StreakHero.test.tsx
    - frontend/src/features/achievements/PointsTally.tsx
    - frontend/src/features/achievements/AchievementsWidget.tsx
    - frontend/src/features/achievements/AchievementsPage.tsx
    - frontend/src/features/achievements/AchievementsPage.test.tsx
decisions:
  - "Streak count-up adopts the almanac headline-figure VISUAL language but renders a plain integer via raw settle + num() — never StatFigure, never formatMoney (D-03/D-07)"
  - "Points and widget streak counts use the serif sectionHeading figure (neutral ivory), never the income accent, no count-up (streak owns the one count-up)"
  - "Page load sequence is hosted on the Container scope; child primitives (Masthead draw, StreakHero settle, BadgeGallery stagger) self-run and self-guard reduced-motion"
metrics:
  duration: "~35m"
  completed: "2026-07-21"
  tasks: 3
  files: 6
---

# Phase 16 Plan 04: Achievements Figures Re-skin Summary

Re-skinned the Achievements streak hero, points tally, dashboard widget, and page shell into the almanac language — with the streak day-count as the screen's ONE money-free count-up (raw `settle` on a plain integer, never `StatFigure`/`formatMoney`), the 5-state machine + opt-out precedence + non-punitive paused tone preserved verbatim, and zero new dependencies.

## What was built

- **StreakHero (Task 1, TDD):** surface migrated from `grey.100` `Paper` to `background.paper` + `leaf.main` hairline (`Box`); the count adopts the almanac `headlineFigure` treatment (neutral ivory) and settles via the RAW `settle` helper wired on a display-only numeric proxy re-typeset every frame through `num()` (Persian digits in fa / ASCII in en, `<bdi>`-wrapped). `onComplete` lands exactly on `num(streak.current)`; reduced-motion renders the final integer immediately (settle's own guard). The non-punitive paused flame (`text.disabled`, never red/broken) and the foregrounded longest/total sub-lines are preserved verbatim.
- **PointsTally + AchievementsWidget (Task 2):** both surfaces migrated to `background.paper` + `leaf` hairline; the points integer and the widget's at-a-glance streak count remap to the serif `sectionHeading` figure (neutral, never the income accent, never money); the widget heading becomes a `microLabel` eyebrow. Money-free integer pipeline (`num`/`toPersianDigits`), the first-run empty state, and the mount-site opt-in gating are untouched.
- **AchievementsPage shell (Task 3, TDD):** the plain `h4` heading is replaced with the almanac `Masthead` (gold identity-rule sweep); a page-scope `useGSAP` hosts the one orchestrated load sequence with a call-time reduced-motion guard. The 5-state machine is preserved verbatim and in order: opt-out FIRST (`gamification_enabled === false` → neutral notice + Settings link, gallery never rendered even with data) → loading → error → first-run empty → populated (streak → points → gallery).

## Tests

- `StreakHero.test.tsx` (new, 5 tests): plain ungrouped integer (never money-grouped/currency), raw `settle` invoked on the numeric proxy, reduced-motion → final integer, fa Persian digits, non-punitive paused state.
- `AchievementsPage.test.tsx` (extended): asserts the Masthead gold rule replaces the `h4`, and strengthens the opt-out precedence case to assert the Settings link affordance while the gallery stays hidden with data present.
- Full `src/features/achievements` suite: 25 tests green; `tsc --noEmit` clean; `git diff --exit-code frontend/package.json frontend/package-lock.json` clean.

## Threat model coverage

| Threat ID | Disposition | How covered |
|-----------|-------------|-------------|
| T-16-13 (money/non-money tampering) | mitigated | `! grep -rn formatMoney features/achievements/` clean; streak via raw settle + num(), never StatFigure |
| T-16-14 (opt-out leak) | mitigated | opt-out gate rendered FIRST; test asserts gallery hidden with data present + Settings link shown |
| T-16-15 (tone regression) | mitigated | paused flame `text.disabled` preserved (never red/broken); test asserts neutral copy + longest/total |
| T-16-16 (motion DoS) | mitigated | reduced-motion → final integer tested; exactly one count-up on the screen |
| T-16-17 (dep creep) | mitigated | `git diff --exit-code` on package files clean |

## Deviations from Plan

None — plan executed as written. Note: comment prose in the touched files was worded to avoid the literal tokens `formatMoney`, `StatFigure`, and (in PointsTally) `gold` so the plan's negative `! grep` gates remain literally clean across the whole feature directory.

## Known Stubs

None — every figure is wired from `useAchievementsQuery`; no placeholder/empty-data paths were introduced.

## Commits

- `20b17fa` test(16-04): failing test for StreakHero raw-settle count-up
- `4037352` feat(16-04): re-skin StreakHero with D-03 raw-settle count-up
- `876eef5` feat(16-04): re-skin PointsTally + AchievementsWidget onto almanac surfaces
- `5092a4a` test(16-04): failing test for AchievementsPage Masthead shell
- `b4d842a` feat(16-04): re-skin AchievementsPage shell with Masthead + load-sequence scope

## Self-Check: PASSED

All 6 modified source/test files and the SUMMARY exist on disk; all 6 commits (20b17fa, 4037352, 876eef5, 5092a4a, b4d842a, 6713717) are present in git history. `.planning/STATE.md` and `.planning/ROADMAP.md` were not modified.
