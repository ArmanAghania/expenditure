---
phase: 18-shell-auth-polish
plan: 05
subsystem: ui
tags: [settings, theme-toggle, rhf, almanac-reskin, mui, i18n]

# Dependency graph
requires:
  - phase: 18-shell-auth-polish
    plan: 01
    provides: "ThemeModeToggle + useThemeMode/ThemeModeProvider + settings:theme* i18n keys"
provides:
  - "Settings 'Theme' section — Light/Dark/System ThemeModeToggle, immediate-apply, OUTSIDE the RHF form (never trips isDirty/Save)"
  - "Settings surface re-skinned to the almanac (Masthead page heading + subtitle1 section sub-headings), behavior unchanged"
affects: [UIQA-01 visual audit]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Immediate-apply client-state toggle placed OUTSIDE the RHF form (twins LanguageToggle) so it cannot dirty the Save gate (Pitfall 7 / D-03)"
    - "Page heading composed from the almanac Masthead primitive; MUI h6 section labels remapped to subtitle1"

key-files:
  created: []
  modified:
    - frontend/src/features/settings/SettingsPage.tsx
    - frontend/src/features/settings/SettingsPage.test.tsx

key-decisions:
  - "Theme section is client-only state (localStorage via useThemeMode); no server theme_pref field this phase (D-03 deferral upheld) — nothing added to defaultValues/reset/dirtyFields, no Controller wrap."
  - "Page heading wrapped in a Box{mb:3} around Masthead (Masthead has no gutterBottom) to preserve the prior heading→section spacing."

requirements-completed: [UISC-04]

# Metrics
duration: ~15min
completed: 2026-07-23
tasks: 1
files-created: 0
files-modified: 2
---

# Phase 18 Plan 05: Settings Theme section + almanac re-skin Summary

**The D-03 "Theme" section (Light/Dark/System `ThemeModeToggle`, immediate-apply) shipped into Settings directly under Language & Region — deliberately OUTSIDE the RHF form so it never trips the dirty/Save gate — alongside a pure almanac re-skin (Masthead page heading, `subtitle1` section sub-headings) that leaves the RHF form, per-endpoint PATCH split, and Snackbar behaviorally unchanged.**

## Performance

- **Duration:** ~15 min
- **Completed:** 2026-07-23
- **Tasks:** 1
- **Files created:** 0
- **Files modified:** 2

## Accomplishments
- Added a new `<Paper sx={{ p: 3, mb: 2 }}>` **Theme** section (`settings:themeHeading` + `<ThemeModeToggle />`) directly under the Language & Region block, mirroring the `LanguageToggle` placement idiom. It is rendered OUTSIDE the `useForm` tree — not in `defaultValues`, `reset`, `dirtyFields`, and not wrapped in a `Controller` — so a theme change applies immediately (via `useThemeMode`) and never enables Save (Pitfall 7 / D-03).
- Re-skinned the page heading `Typography variant="h4"` → the compact almanac `Masthead` (serif `sectionHeading` + gold rule sweep), wrapped in a `Box{mb:3}` to keep the prior heading→section gap.
- Remapped the three in-file section sub-headings (Language & Region, Calendar, Currency) `variant="h6"` → `variant="subtitle1"` per the UI-SPEC type-mapping. The new Theme sub-heading uses `subtitle1` too.
- `NotificationsSection` / `AchievementsToggle` inherit the theme automatically — untouched (out of this plan's file scope).
- Extended `SettingsPage.test.tsx`: (a) the Theme section renders (a `group` named "Theme" + Light/Dark/System buttons); (b) toggling the theme (Light then Dark) keeps the Save button disabled — proving the toggle does NOT dirty the RHF form. The render tree now wraps `SettingsPage` in `ThemeModeProvider` (outermost) so `useThemeMode` resolves live.

## Task Commits

1. **Task 1: Theme Paper section + almanac reskin (outside RHF)** — `734c267` (feat)

## Files Created/Modified
- `frontend/src/features/settings/SettingsPage.tsx` — imported `ThemeModeToggle` + `Masthead`; added the Theme `Paper` section outside RHF; page heading → `Masthead`; `h6` → `subtitle1` on section labels. RHF form / PATCH-split (`settingsDirty`/`prefsDirty`) / Save gating / `Snackbar` all unchanged.
- `frontend/src/features/settings/SettingsPage.test.tsx` — wrapped render in `ThemeModeProvider`; added the Theme-renders and does-not-dirty-form assertions (9 tests total, all green).

## Decisions Made
- Kept theme state client-only (localStorage via `useThemeMode`); no `UserSettings.theme_pref` server field this phase — the D-03 cross-device-sync deferral (UI-SPEC §Theme Mode / Open Q2) is upheld. The Theme section therefore carries nothing into the settings PATCH payload (mitigates T-18-12).
- `Masthead` has no `gutterBottom`, so the page heading is wrapped in `Box{ mb: 3 }` to preserve the previous heading→first-section spacing rather than inventing new margins.

## Deviations from Plan

None — plan executed exactly as written. (One cosmetic self-adjustment: the inline explanatory comment was reworded to avoid the literal token "Controller" so the plan's `grep -c 'Controller'` acceptance check reads exactly 3 — the import line + the two real calendar/currency `<Controller>` usages — with no false positive from prose. No code/behavior impact.)

## Threat Flags
None. The Theme section is local client state outside the RHF form; it introduces no new trust boundary and cannot corrupt or silently persist a settings PATCH field (T-18-12 mitigated by construction; T-18-13 accepted — the owner-scoped PATCH endpoints and dirty-gating are untouched).

## Known Stubs
None.

## User Setup Required
None.

## Gates
- `docker compose exec -T frontend npx vitest run src/features/settings/SettingsPage.test.tsx` — 9 tests green.
- `docker compose exec -T frontend npx tsc --noEmit` — clean (no output).
- `git diff --exit-code frontend/package.json frontend/package-lock.json` — clean (zero new dependency).
- `grep -c 'ThemeModeToggle'` = 2, `grep -c 'themeHeading'` = 1, `grep -c 'Controller'` = 3 (unchanged real usages) in `SettingsPage.tsx`.

## Self-Check
- Modified files: `frontend/src/features/settings/SettingsPage.tsx`, `frontend/src/features/settings/SettingsPage.test.tsx` — both present.
- Commit `734c267` present in git log.

## Self-Check: PASSED

---
*Phase: 18-shell-auth-polish*
*Completed: 2026-07-23*
