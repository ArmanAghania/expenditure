---
phase: 18-shell-auth-polish
plan: 01
subsystem: ui
tags: [mui, theme, palette, prefers-color-scheme, localStorage, i18n, react-context]

# Dependency graph
requires:
  - phase: 13-design-system-foundation
    provides: createAppTheme factory + tokens.ts (dark almanac palette, type scale, component overrides)
provides:
  - "createAppTheme(direction, mode) — one factory, two palette-mode token groups (dark almanac + light 'ivory paper')"
  - "darkTokens + lightTokens groups in tokens.ts (D-03 light deltas, AA-verified)"
  - "FOUC-safe ThemeModeProvider/useThemeMode (localStorage + prefers-color-scheme, union-validated, dark identity default)"
  - "ThemeModeToggle (Light/Dark/System) ready for the Settings screen"
  - "LocaleProvider wired to resolvedMode under a single ThemeProvider"
  - "settings:theme* i18n keys (en/fa parity)"
affects: [nav-rail, auth-screens, settings, 404, UIQA-01 visual audit]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Palette-mode branch inside ONE theme factory (no parallel theme tree — D-03 anti-pattern avoided)"
    - "FOUC-safe mode read in useState initializer (never useEffect)"
    - "Guard-hook that degrades to a safe default instead of throwing, so a downstream provider stays standalone-testable"

key-files:
  created:
    - frontend/src/features/theme/ThemeModeProvider.tsx
    - frontend/src/features/theme/ThemeModeProvider.test.tsx
    - frontend/src/features/theme/ThemeModeToggle.tsx
  modified:
    - frontend/src/theme/tokens.ts
    - frontend/src/theme/index.ts
    - frontend/src/theme/theme.test.ts
    - frontend/src/features/locale/LocaleProvider.tsx
    - frontend/src/app/App.tsx
    - frontend/src/i18n/locales/en/settings.json
    - frontend/src/i18n/locales/fa/settings.json

key-decisions:
  - "Light mode is a second palette.mode inside createAppTheme, not a parallel ThemeProvider tree (D-03)."
  - "System resolves toward the DARK identity default: key off prefers-color-scheme: light, so an unset/no-preference OS → dark; light ONLY when the OS explicitly prefers light."
  - "useThemeMode degrades to the dark default when no provider is mounted (instead of throwing), so ~50 existing LocaleProvider unit tests render unchanged."

patterns-established:
  - "Palette-mode token groups (darkTokens/lightTokens) sharing identical slot keys; factory branches on mode alone."
  - "FOUC-safe theme-mode state machine mirroring LocaleProvider's context idiom."

requirements-completed: [UISC-04]

# Metrics
duration: ~45min
completed: 2026-07-23
---

# Phase 18 Plan 01: Light 'ivory paper' theme variant + FOUC-safe mode state machine Summary

**A second `palette.mode` ('ivory paper' light) shipped from the ONE existing `createAppTheme` factory, driven by a FOUC-safe, union-validated `ThemeModeProvider` (localStorage + `prefers-color-scheme`, dark identity default) with a Settings-ready Light/Dark/System toggle.**

## Performance

- **Duration:** ~45 min (spanned one mid-run API reconnection; no task rework)
- **Completed:** 2026-07-23
- **Tasks:** 3
- **Files created:** 3
- **Files modified:** 7

## Accomplishments
- `createAppTheme(direction, mode = "dark")` now branches every palette slot on `mode`; typography/shape/component overrides re-skin for free (they read palette slots, value-agnostic). Dark stays the identity default — no existing call site changes.
- `darkTokens` (assembled from the existing dark exports — no new dark hex) + `lightTokens` (the AA-verified D-03 ivory-paper deltas from 18-UI-SPEC §Color) added to `tokens.ts`; all original named exports preserved (charts still import them).
- FOUC-safe `ThemeModeProvider`/`useThemeMode`: synchronous localStorage read in the `useState` initializer, `theme-mode` validated against the `light|dark|system` union (T-18-01 tampering mitigation), a live `matchMedia` listener for the "system" choice, and the DARK identity default (light only on explicit `prefers-color-scheme: light`).
- `ThemeModeToggle` (Light/Dark/System) twinning `LanguageToggle`, including the load-bearing `v && setMode(v)` null-deselect guard.
- `LocaleProvider` renders `createAppTheme(direction, resolvedMode)` under a single `ThemeProvider`; `App` mounts `ThemeModeProvider` as the outermost provider.
- `settings:theme*` i18n keys added to en + fa (parity holds).

## Task Commits

Each task was committed atomically:

1. **Task 1: Light token group + createAppTheme(direction, mode)** - `ce0c584` (feat)
2. **Task 2: ThemeModeProvider + useThemeMode (FOUC-safe) + ThemeModeToggle, wired into LocaleProvider + App** - `9d6e4c5` (feat, TDD — test written and confirmed RED before implementation, then GREEN in one atomic commit)
3. **Task 3: settings:theme* i18n keys (en/fa, ZWNJ-preserved)** - `6887de3` (feat)

_Task 2 followed the RED→GREEN TDD cycle (test authored, run to confirm failure via import error, then implementation), committed atomically per the runtime constraint (one commit per task on the main tree)._

## Files Created/Modified
- `frontend/src/theme/tokens.ts` - Added `darkTokens` + `lightTokens` groups; kept all existing named exports.
- `frontend/src/theme/index.ts` - `createAppTheme(direction, mode = "dark")`; palette slots read from the selected token group; `palette.mode` = `mode`.
- `frontend/src/theme/theme.test.ts` - Added light-variant + dark-default assertions.
- `frontend/src/features/theme/ThemeModeProvider.tsx` - FOUC-safe mode state machine + `useThemeMode`.
- `frontend/src/features/theme/ThemeModeProvider.test.tsx` - 6 behavior tests (default, tamper-validation, system→light, dark identity default, persist, synchronous no-flip).
- `frontend/src/features/theme/ThemeModeToggle.tsx` - Light/Dark/System `ToggleButtonGroup` (LightMode/DarkMode/SettingsBrightness icons — exports verified in-container).
- `frontend/src/features/locale/LocaleProvider.tsx` - Reads `useThemeMode().resolvedMode`; `createAppTheme(direction, resolvedMode)` in `useMemo`.
- `frontend/src/app/App.tsx` - `ThemeModeProvider` wraps `LocaleProvider` (outermost).
- `frontend/src/i18n/locales/{en,fa}/settings.json` - `themeHeading/themeLight/themeDark/themeSystem`.

## Decisions Made
- One factory, two token groups (not a parallel theme tree) — the explicit D-03 anti-pattern to avoid.
- Key off `prefers-color-scheme: light` (not `dark`) so an unset OS resolves `system` → dark. This corrects an inconsistency in RESEARCH §Pattern 3's pseudo-code, whose prose ("dark if OS is dark or unset") contradicted its own `prefers-color-scheme: dark` snippet (which would resolve unset → light). The plan's Task 2 instruction already mandated the `light` query; followed it.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `useThemeMode` degrades to a dark default instead of throwing**
- **Found during:** Task 2 (LocaleProvider wiring)
- **Issue:** Wiring `LocaleProvider` to call `useThemeMode()` broke ~50 existing unit tests that render `LocaleProvider` standalone (no shared render helper exists — each test inlines its own `<LocaleProvider>`). A guard hook that throws when no `ThemeModeProvider` is mounted turned every one of those into a hard failure.
- **Fix:** Made `useThemeMode` return a stable default context (`mode: "system"`, `resolvedMode: "dark"`, no-op `setMode`) when no provider is present, instead of throwing. The plan's literal LocaleProvider wiring (`const { resolvedMode } = useThemeMode();`) is unchanged. All standalone tests now render under the unchanged dark almanac theme — identical to prior behavior (`createAppTheme`'s default was already dark). The real app always mounts `ThemeModeProvider` outermost, so the live context wins there.
- **Files modified:** frontend/src/features/theme/ThemeModeProvider.tsx
- **Verification:** Full suite green (99 files / 711 tests); the previously-failing `GoalCard.test.tsx` (7 tests) passes; `tsc --noEmit` clean.
- **Committed in:** `9d6e4c5` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** Prevents a 50-file regression while keeping the plan's LocaleProvider wiring and all must_haves intact. The only semantic change is that a missing provider degrades gracefully (dark) rather than throwing — no scope creep, no new surface.

## Issues Encountered
- The run hit a mid-stream API connection error during Task 2 (Task 1 already committed; Task 2 files uncommitted in the working tree). On resume, the uncommitted Task 2 work was re-verified against the plan, tests + tsc were re-run, and the full suite confirmed green before committing. No rework was needed.

## Threat Flags
None — the only trust boundary (localStorage `theme-mode`) is union-validated per T-18-01 and only selects a palette (never interpolated into markup). No new security-relevant surface introduced.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Both themes are now selectable from one factory; every downstream Phase-18 surface (nav rail, auth screens, Settings, 404) will compose under both.
- `ThemeModeToggle` is ready to drop into the Settings screen (plan 18-02+) as an immediate-apply control (must stay outside the Settings RHF dirty/Save gate — RESEARCH anti-pattern).
- UIQA-01's visual audit now has a real light variant to check (LTR + RTL + reduced-motion + WCAG-AA).

## Gates
- `docker compose exec -T frontend npx vitest run` — 99 files / 711 tests green.
- `docker compose exec -T frontend npx tsc --noEmit` — clean.
- `docker compose exec -T frontend npx vite build` — built in 4.56s (exit 0).
- `git diff --exit-code frontend/package.json frontend/package-lock.json` — clean (zero new dependency).

## Self-Check
- Created files: all 3 present.
- Modified files: all 7 present.
- Commits `ce0c584`, `9d6e4c5`, `6887de3` present in git log.

## Self-Check: PASSED

---
*Phase: 18-shell-auth-polish*
*Completed: 2026-07-23*
