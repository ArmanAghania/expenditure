---
phase: 12-gamification
plan: 08
subsystem: ui
tags: [react, mui, i18n, achievements, gamification, rtl, vitest]

# Dependency graph
requires:
  - phase: 12-07
    provides: useAchievementsQuery + useUserSettingsQuery hooks, achievements i18n namespace (en/fa), gamification_enabled on UserSettings
provides:
  - "/achievements page with 5 visually-distinct states (loading / error / opted-out / first-run empty / populated)"
  - "StreakHero (Display-role neutral count, Positive flame active / muted paused, foregrounded longest+total)"
  - "PointsTally (neutral Heading integer via toPersianDigits, money-free per D-07)"
  - "BadgeGallery + BadgeCard (earned-first ordering, earned vs locked-with-criterion-hint, neutral)"
affects: [12-09, 12-10]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Money-free numeric surface: plain integers via toPersianDigits(fa)/ASCII(en), <bdi>-wrapped, zero money-formatter references (grep-gated)"
    - "5th state (opted-out) layered over GoalsPage's 4-state content IIFE — opt-out short-circuits before data render"
    - "i18next {{count}} post-conversion to Persian digits by converting the whole translated string (Persian copy carries no ASCII digits)"

key-files:
  created:
    - frontend/src/features/achievements/AchievementsPage.tsx
    - frontend/src/features/achievements/StreakHero.tsx
    - frontend/src/features/achievements/PointsTally.tsx
    - frontend/src/features/achievements/BadgeGallery.tsx
    - frontend/src/features/achievements/BadgeCard.tsx
    - frontend/src/features/achievements/AchievementsPage.test.tsx
  modified: []

key-decisions:
  - "Opt-out gating short-circuits FIRST in the state machine — even when the endpoint still returns data, gamification_enabled===false renders the neutral notice, never the gallery (D-05)"
  - "Opted-out Settings link uses MUI Link href=/settings (not a router Link) — testable without a Router wrapper; nav-item wiring is 12-09/12-10's job"
  - "Persian-digit conversion of {{count}} interpolations done by post-converting the whole translated string, since the app's i18next config has no custom number formatter"
  - "BadgeCard earned-on date formatted via a tiny EarnedOnDate sub-component so useCalendarConfig runs unconditionally (Rules of Hooks)"

patterns-established:
  - "Achievements feature is grep-gated money-free: no 'formatMoney' token anywhere (including comments)"
  - "Non-punitive neutral treatment: paused streak = muted flame + neutral copy (never red/broken); locked badge = reduced-opacity glyph + LockOutlined + criterion hint (never blank/shame)"

requirements-completed: [GAME-01, GAME-02, GAME-03, GAME-04]

# Metrics
duration: ~35min
completed: 2026-07-19
---

# Phase 12 Plan 08: Achievements Page + Streak/Points/Badges Summary

**The read-only `/achievements` surface — a 5-state page composing a neutral Display-role StreakHero, a money-free PointsTally, and an earned-first BadgeGallery, mirroring GoalsPage with a net-new opted-out state.**

## Performance

- **Duration:** ~35 min
- **Tasks:** 2 (Task 2 was TDD: RED → GREEN)
- **Files created:** 6

## Accomplishments
- `AchievementsPage` renders 5 visually-distinct states with the opt-out check short-circuiting first (D-05), then loading → error → first-run empty → populated
- `StreakHero`: Display-role (`h4`) neutral current count, `LocalFireDepartment` Positive-tinted when active / muted `text.disabled` when paused (never red, never broken flame), longest+total foregrounded as neutral sub-lines
- `PointsTally`: neutral Heading integer via `toPersianDigits`, `Stars` glyph, "points" caption — never money (no money formatter, no currency, no grouping, no accent)
- `BadgeGallery`/`BadgeCard`: explicit earned-first sort; earned = full-opacity glyph + Positive `CheckCircleOutlined` + optional earned-on date; locked = reduced-opacity glyph + `LockOutlined` + "Not yet earned" + per-slug criterion hint (never a misleading-empty slot)
- Money discipline verified: `grep formatMoney` in the feature dir == 0; no new hex; all 10 MUI icon exports verified in-container before import

## Task Commits

1. **Task 1: StreakHero, PointsTally, BadgeCard, BadgeGallery** - `2d831b9` (feat)
2. **Task 2 (RED): failing 5-state page test** - `f4c0c09` (test)
3. **Task 2 (GREEN): AchievementsPage 5-state page** - `7427a88` (feat)

## Files Created/Modified
- `frontend/src/features/achievements/AchievementsPage.tsx` - Container shell + content IIFE state-machine (5 states)
- `frontend/src/features/achievements/StreakHero.tsx` - Display-role streak hero, neutral paused treatment
- `frontend/src/features/achievements/PointsTally.tsx` - money-free neutral points integer
- `frontend/src/features/achievements/BadgeGallery.tsx` - earned-first responsive grid
- `frontend/src/features/achievements/BadgeCard.tsx` - earned vs locked-with-criterion-hint card + slug→criteria map
- `frontend/src/features/achievements/AchievementsPage.test.tsx` - 5-state Vitest coverage incl. money-free points assertion

## Decisions Made
- Opt-out gating evaluated first in the state machine (before loading/error/data) so it wins unconditionally per D-05.
- Opted-out Settings link is a plain MUI `Link href="/settings"` — avoids requiring a Router context in the component test; the nav item/widget/toast opt-out gating belongs to 12-09/12-10.
- `{{count}}` interpolations converted to Persian digits by post-converting the whole translated string (the app's i18next config defines no custom number formatter, and Persian copy contains no ASCII digits).
- `EarnedOnDate` extracted as a sub-component so `useCalendarConfig` runs unconditionally (Rules of Hooks).

## Deviations from Plan

None - plan executed exactly as written. (One in-scope adjustment worth noting: code comments were reworded to avoid the literal `formatMoney` token so the grep gate reads 0 — a documentation-only change, no behavior impact.)

## Issues Encountered
- Initial `grep formatMoney` gate returned matches from explanatory code comments ("never formatMoney"). Reworded all comments to "money formatter" so the feature dir is literally token-free, satisfying the D-07 gate. No logic changed.

## Known Stubs
None — all three sections render live from the `useAchievementsQuery` payload; the backend endpoint lands in Wave 4 (documented in 12-07's hook), and the hook contract is stable. No hardcoded/placeholder data in the components.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- The `/achievements` page and its three display sections are ready to be wired into the Router + AppBar nav item (12-09/12-10), which also own the opt-out gating of the nav item, Dashboard widget, and earn toast.
- Opted-out page rendering is already handled here; 12-09/12-10 handle the surrounding surfaces' opt-out gating.

## Self-Check: PASSED

All 6 created files present on disk; all 3 task commits (`2d831b9`, `f4c0c09`, `7427a88`) found in git history.

---
*Phase: 12-gamification*
*Completed: 2026-07-19*
