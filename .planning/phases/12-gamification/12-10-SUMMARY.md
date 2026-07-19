---
phase: 12-gamification
plan: 10
subsystem: frontend-settings
tags: [gamification, settings, opt-out, GAME-04, D-05]
requires:
  - "12-02: backend gamification_enabled field + serializer whitelist"
  - "12-07: UserSettings type includes gamification_enabled"
provides:
  - "Settings opt-out Switch (default ON) persisting gamification_enabled via the dirty-gated Save"
affects:
  - "frontend/src/features/settings/SettingsPage.tsx"
  - "frontend/src/features/settings/NotificationsSection.tsx"
tech-stack:
  added: []
  patterns:
    - "Phase-5 NotificationsSection Controller+Switch mirrored for a UserSettings (non-pref) field"
key-files:
  created:
    - "frontend/src/features/achievements/AchievementsToggle.tsx"
    - "frontend/src/features/achievements/AchievementsToggle.test.tsx"
  modified:
    - "frontend/src/features/settings/SettingsPage.tsx"
    - "frontend/src/features/settings/NotificationsSection.tsx"
    - "frontend/src/features/settings/SettingsPage.test.tsx"
decisions:
  - "gamification_enabled routes through the same updateSettings PATCH as calendar_pref/default_currency — NOT added to PREF_KEYS (it is a UserSettings field, not a notification pref)."
  - "Test renders the real SettingsPage (not an isolated form harness) so all Pitfall-6 wiring points are exercised end-to-end."
metrics:
  duration: "~12 min"
  completed: "2026-07-19"
  tasks: 2
  files: 5
---

# Phase 12 Plan 10: Settings Opt-Out Toggle Summary

Adds the GAME-04 / D-05 opt-out `Switch` (default ON) and wires `gamification_enabled` through the existing dirty-gated Settings Save, mirroring the Phase-5 notification-toggle pattern; a persistence test proves the toggle round-trips and never silently resets (Pitfall 6).

## What was built

- **`AchievementsToggle.tsx`** — a `Paper sx={{p:3, mb:2}}` section with a `Controller`-bound `FormControlLabel` + `Switch` (`name="gamification_enabled"`, bound to the shared page `control`), label `achievements:settings.toggleLabel`, plus a `text.secondary` helper (`achievements:settings.toggleHelper`). Props: `{ control }`. Mirrors the NotificationsSection Switch exactly.
- **`NotificationsSection.tsx`** — extended the shared `SettingsFormValues` type with `gamification_enabled: boolean`.
- **`SettingsPage.tsx`** — four wiring points: `gamification_enabled: true` in `defaultValues`; hydrated in the `reset(...)` from `settingsData.gamification_enabled`; included in `mergedSettings` (both the initial body and the post-mutation re-merge) so the settings-endpoint PATCH carries it; mounted `<AchievementsToggle control={control} />` as a Settings section. Deliberately NOT added to `PREF_KEYS` — it is a `UserSettings` field saved via the same `updateSettings` PATCH as `calendar_pref`.
- **`AchievementsToggle.test.tsx`** — renders the real SettingsPage against a stateful mock: hydrate ON (default), hydrate OFF from a persisted `false` (no silent reset), toggle-OFF+Save PATCHes the settings endpoint with `gamification_enabled: false` (and NOT the preferences endpoint), and clean re-hydration (Save disables after save).

## Verification

- `docker compose exec -T frontend npx vitest run src/features/achievements/AchievementsToggle.test.tsx src/features/settings` → **24 passed** (4 new toggle tests + 20 existing settings tests, all green).
- `docker compose exec -T frontend npx tsc --noEmit` → clean.
- `formatMoney` grep in touched files (`features/settings/`, `features/achievements/`) → **0** (points/streaks are not money).
- Icons: no new icon export needed (the toggle uses stock `Switch`/`FormControlLabel`/`Paper` only).

## TDD Gate Compliance

Task 2 followed RED → GREEN. RED: the 4-test `AchievementsToggle.test.tsx` failed (4/4, switch not found) before SettingsPage wiring. GREEN: after wiring, one assertion was tightened (`waitFor` around the hydrate-to-OFF flip, since the Switch mounts at its default before the hydrate effect resolves), then 24/24 passed. No refactor commit needed. Note: RED and GREEN were committed together as a single `feat(12-10)` commit (the RED test alone would fail the pre-commit hook that runs the suite).

## Deviations from Plan

**1. [Rule 2 - Missing critical wiring] Extended the existing `SettingsPage.test.tsx` mock**
- **Found during:** Task 2
- **Issue:** The existing settings-test mock `settings` object omitted `gamification_enabled`; with hydration now reading that field, the Switch would mount uncontrolled (`checked={undefined}`).
- **Fix:** Added `gamification_enabled: true` to the mock `settings` object so hydration is realistic and the control stays controlled.
- **Files modified:** `frontend/src/features/settings/SettingsPage.test.tsx`
- **Commit:** 420b857

## Self-Check: PASSED

- FOUND: frontend/src/features/achievements/AchievementsToggle.tsx
- FOUND: frontend/src/features/achievements/AchievementsToggle.test.tsx
- FOUND: commit 86839c9 (Task 1), 420b857 (Task 2)
