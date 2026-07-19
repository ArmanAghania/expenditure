---
phase: 12-gamification
plan: 07
subsystem: ui
tags: [react, tanstack-query, i18n, i18next, typescript, gamification]

# Dependency graph
requires:
  - phase: 11-predictions
    provides: useSpendForecast query-hook idiom + predictions i18n namespace registration pattern (mirrored here)
provides:
  - useAchievementsQuery TanStack read hook typing the /api/gamification/achievements/ contract (streak/points/badges)
  - Achievements + AchievementBadge TypeScript types (points/streak as plain ints, never money)
  - bilingual achievements i18n namespace (en + fa, 48 leaf keys, ZWNJ preserved) registered in i18n/index.ts
  - gamification_enabled field on the UserSettings type (the GAME-04 opt-out contract)
affects: [12-08 achievements-page, 12-09 dashboard-widget-nav-toast, 12-10 settings-toggle]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Read hook mirrors useSpendForecast throw-on-!ok idiom (apiFetch + typed queryFn, queryKey [\"achievements\"])"
    - "Points/streak counts typed as plain numbers — deliberately NOT money, never formatMoney"
    - "New i18n namespace registered in five spots (en import, fa import, en resources, fa resources, ns array)"

key-files:
  created:
    - frontend/src/lib/api/useAchievements.ts
    - frontend/src/i18n/locales/en/achievements.json
    - frontend/src/i18n/locales/fa/achievements.json
  modified:
    - frontend/src/lib/api/useUserSettings.ts
    - frontend/src/i18n/index.ts

key-decisions:
  - "Typed AchievementBadge with tier + points (per orchestrator wire contract) beyond the plan's minimal snippet — mockable contract the surface plans consume"
  - "Persian plural keys duplicate _one/_other with identical single-form values (existing house convention, e.g. assets.json) so i18next count resolution works in fa"

patterns-established:
  - "Gamification read contract: useAchievementsQuery keyed [\"achievements\"], shared apiFetch bearer, no new auth surface"
  - "achievements namespace copy is sourced verbatim from 12-UI-SPEC Copywriting Contract with ZWNJ preserved"

requirements-completed: [GAME-01, GAME-02, GAME-03, GAME-04]

# Metrics
duration: ~12min
completed: 2026-07-19
---

# Phase 12 Plan 07: Gamification Frontend Foundation Summary

**useAchievementsQuery TanStack read hook typing the achievements contract, a bilingual `achievements` i18n namespace (48 keys, en/fa parity, ZWNJ preserved), and a `gamification_enabled` UserSettings field — the shared contracts the 12-08/09/10 surface plans build on, with zero new dependency.**

## Performance

- **Duration:** ~12 min
- **Tasks:** 2
- **Files modified:** 5 (3 created, 2 modified)

## Accomplishments
- `useAchievementsQuery` hook mirroring the `useSpendForecast` throw-on-!ok idiom, fetching `GET /api/gamification/achievements/` and typing the `{streak, points, badges}` payload. Points and streak counts are typed as plain integers — explicitly not money, never routed through `formatMoney`.
- `Achievements` + `AchievementBadge` types exported for the surface plans to consume (a mockable contract; the backend lands in Wave 4).
- Bilingual `achievements` i18n namespace: `en/achievements.json` and `fa/achievements.json`, every key drawn verbatim from the 12-UI-SPEC Copywriting Contract. English uses i18next `_one`/`_other` plural forms; Persian preserves ZWNJ (U+200C, 25 occurrences). Full 48-leaf-key en/fa parity verified.
- Namespace registered in `i18n/index.ts` across all five spots (en import, fa import, en resources, fa resources, ns array).
- `gamification_enabled: boolean` added to the `UserSettings` type so 12-09/12-10 can read/write the opt-out via the existing `Partial<UserSettings>` mutation.

## Task Commits

Each task was committed atomically:

1. **Task 1: useAchievements hook + UserSettings type extension** - `d7d5f8a` (feat)
2. **Task 2: achievements i18n namespace (en + fa) + registration** - `e5537ef` (feat)

## Files Created/Modified
- `frontend/src/lib/api/useAchievements.ts` (created) - `useAchievementsQuery` + `Achievements`/`AchievementBadge` types
- `frontend/src/lib/api/useUserSettings.ts` (modified) - added `gamification_enabled: boolean` to `UserSettings`
- `frontend/src/i18n/locales/en/achievements.json` (created) - English namespace copy (48 keys, `_one`/`_other` plurals)
- `frontend/src/i18n/locales/fa/achievements.json` (created) - Persian namespace copy, ZWNJ preserved
- `frontend/src/i18n/index.ts` (modified) - registered `achievements` namespace in all five spots

## Decisions Made
- **AchievementBadge typed with `tier` + `points`** beyond the plan's minimal `{slug, family, earned, earned_at}` snippet, matching the orchestrator's wire contract (`{slug, family, tier, earned, earned_at|null, points, ...}`). This is the stable, mockable contract the surfaces render against.
- **Persian plural keys duplicate `_one`/`_other`** with identical single-form values, following the existing house convention (`assets.json`, `notifications.json`) so i18next `{{count}}` resolution succeeds in the `fa` locale while the displayed text stays single-form.

## Deviations from Plan
None - plan executed exactly as written. (The `tier`/`points` badge fields are an alignment with the orchestrator-provided wire contract, not a deviation from intent — the plan's snippet was explicitly illustrative.)

## Issues Encountered
None.

## Verification
- `docker compose exec -T frontend npx tsc --noEmit` — clean (after both tasks).
- i18n check: all 14 required top-level keys present in en + fa; 48 leaf keys with full en/fa parity; ZWNJ present in fa (25 occurrences).
- Zero `formatMoney(` calls in the feature (only doc comments referencing the deliberate ban).
- No unit tests added — consistent with the mirrored `useSpendForecast.ts`/`useUserSettings.ts` (no dedicated hook tests); these foundation contracts are verified by `tsc` + the JSON parity check.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Shared contracts ready for parallel consumption by 12-08 (achievements page), 12-09 (dashboard widget / nav badge / toast), and 12-10 (settings toggle).
- Backend endpoint `GET /api/gamification/achievements/` is still to be built in Wave 4 (12-05); until then the typed `Achievements` shape is the mockable contract.

---
*Phase: 12-gamification*
*Completed: 2026-07-19*

## Self-Check: PASSED

All created files exist on disk; both task commits (d7d5f8a, e5537ef) present in git log; `gamification_enabled` present in UserSettings type.
