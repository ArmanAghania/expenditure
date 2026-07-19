---
phase: 12-gamification
plan: 09
subsystem: ui
tags: [react, mui, i18n, gamification, localStorage, tanstack-query, snackbar, opt-out]

# Dependency graph
requires:
  - phase: 12-07
    provides: useAchievementsQuery + useUserSettingsQuery (gamification_enabled) hooks, achievements i18n namespace, StreakHero/BadgeCard family-glyph conventions
  - phase: 12-08
    provides: AchievementsPage (5-state shell incl. opted-out notice) mounted at /achievements
provides:
  - Compact Dashboard AchievementsWidget (streak + latest badge + link), opt-out gated, own first-run empty state
  - useEarnToast hook — client-side localStorage last-seen compare → success Snackbar, no server push
  - AppBar Achievements nav item (after Spend forecast), gated on gamification_enabled
  - /achievements ProtectedRoute (not opt-out-gated; opted-out notice on direct URL)
affects: [gamification verification, future dashboard surfaces]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "First conditionally-rendered AppBar nav item (gated on useUserSettingsQuery().data?.gamification_enabled === true)"
    - "Client-side earn feedback via localStorage last-seen marker (no NotificationEvent, no server 'seen' field)"

key-files:
  created:
    - frontend/src/features/achievements/AchievementsWidget.tsx
    - frontend/src/features/achievements/useEarnToast.ts
    - frontend/src/features/achievements/AchievementsWidget.test.tsx
    - frontend/src/features/achievements/useEarnToast.test.ts
  modified:
    - frontend/src/app/AppBar.tsx
    - frontend/src/app/AppBar.test.tsx
    - frontend/src/app/Router.tsx
    - frontend/src/features/dashboard/UpcomingDuePage.tsx

key-decisions:
  - "Gated widget + nav item on strict `gamification_enabled === true` (matches must_haves 'ONLY when true'; hides during load/undefined and when opted out)"
  - "Earn-toast marker advances past the newest earned_at (not just 'now') so already-seen badges never re-fire even across re-queries"

patterns-established:
  - "Opt-out gating at the mount site (AppBar/UpcomingDuePage), widget owns only its first-run empty state"
  - "Earn toast is self-suppressing when opted out AND its Snackbar render is gated — defence in depth"

requirements-completed: [GAME-01, GAME-03, GAME-04]

# Metrics
duration: ~20min
completed: 2026-07-19
---

# Phase 12 Plan 09: Achievements App-Shell Wiring Summary

**Mounted the two remaining gamification surfaces — a compact Dashboard streak/latest-badge widget and a client-side localStorage earn toast — plus the AppBar nav item and the /achievements route, all opt-out gated (D-04/D-05/D-06) with zero new dependency and no NotificationEvent.**

## Performance

- **Duration:** ~20 min
- **Completed:** 2026-07-19
- **Tasks:** 2
- **Files modified:** 8 (4 created, 4 modified)

## Accomplishments
- **AchievementsWidget** — compact `Paper` (grey.100) on the Dashboard landing: at-a-glance current streak (compact Heading role, neutral, `<bdi>` Persian digits) + LocalFireDepartment flame (Positive active / muted paused, D-03 non-punitive), latest-earned badge line (family glyph + Body name), own first-run empty state, and a "Go to Achievements" link. No money formatter (streak is a plain integer, D-07).
- **useEarnToast** — pure client-side localStorage (`achievements:lastSeen`) compare: fires a `severity="success"` Snackbar for a badge newer than the marker, advances the marker so seen badges never re-fire, suppressed entirely when opted out. NO NotificationEvent, no server call, no `apps/notifications` touch (D-06).
- **AppBar nav item** — Achievements `MenuItem` (EmojiEvents glyph, verified in-container) immediately after Spend forecast, the first conditionally-rendered nav item (gated on `gamification_enabled === true`).
- **/achievements route** — `ProtectedRoute`-gated like /goals; NOT opt-out-gated (direct URL shows the 12-08 opted-out notice).
- **Dashboard mount** — widget + earn-toast Snackbar mounted in UpcomingDuePage, both gated on the opt-out.

## Task Commits

1. **Task 1: AchievementsWidget + useEarnToast (+ tests)** — `b109315` (feat) — 7 tests
2. **Task 2: Wire nav item, route, and Dashboard mount** — `05ed492` (feat) — AppBar nav-order contract test updated + hidden-when-off test

## Files Created/Modified
- `frontend/src/features/achievements/AchievementsWidget.tsx` — compact Dashboard widget
- `frontend/src/features/achievements/useEarnToast.ts` — localStorage last-seen → Snackbar hook
- `frontend/src/features/achievements/AchievementsWidget.test.tsx` — streak/latest-badge, first-run empty, paused-neutral (3 tests)
- `frontend/src/features/achievements/useEarnToast.test.ts` — fires for new badge, suppressed when opted out, no re-fire for seen, marker advance (4 tests)
- `frontend/src/app/AppBar.tsx` — Achievements nav item, gated
- `frontend/src/app/AppBar.test.tsx` — nav-order contract updated (Achievements after Spend forecast) + hidden-when-off test
- `frontend/src/app/Router.tsx` — /achievements ProtectedRoute
- `frontend/src/features/dashboard/UpcomingDuePage.tsx` — widget + earn-toast mount, gated

## Decisions Made
- **Strict `=== true` gating** for the widget and nav item (over the plan's alternative "treat undefined as shown"): matches the must_haves "ONLY when gamification_enabled is true" and cleanly hides during settings load and when opted out. The AppBar nav-order test was made async-robust (`findByText`) since the item now appears only after the settings query resolves.
- **Marker advances to the newest earned_at** (not literally "now"): equally guarantees seen badges never re-fire and keeps the compare deterministic in tests.

## Deviations from Plan
None - plan executed exactly as written. (The gating tie-break and the marker-advance choice are within the plan's stated latitude, not deviations.)

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All four Phase 12 gamification UI surfaces (page, widget, nav item, earn toast) + the Settings opt-out are now wired and opt-out gated. Backend `apps/gamification` (wave 4) populates the read endpoints these surfaces consume.
- Verified: `tsc --noEmit` clean; 12 achievements tests + 7 AppBar tests + 8 dashboard tests green; `formatMoney` count == 0 in the feature; no NotificationEvent/notifications import; EmojiEvents/LocalFireDepartment icon exports confirmed in-container.

## Self-Check: PASSED

- Created files exist: AchievementsWidget.tsx, useEarnToast.ts (+ 2 tests) — verified.
- Task commits present: `b109315`, `05ed492` — verified in git log.
- `.planning/STATE.md` and `.planning/ROADMAP.md` NOT modified (orchestrator-owned).

---
*Phase: 12-gamification*
*Completed: 2026-07-19*
