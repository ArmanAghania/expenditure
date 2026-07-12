---
phase: 02-locale-calendar-rtl-foundation
plan: 04
subsystem: ui
tags: [mui, emotion, rtl, i18next, react-date-object, theming]

# Dependency graph
requires:
  - phase: 02-locale-calendar-rtl-foundation (Plan 02-03)
    provides: Installed frontend package set (MUI, @mui/stylis-plugin-rtl, react-i18next, react-date-object) and a working Vitest runner + fully populated i18next instance this plan's components/tests import directly
provides:
  - "createLtrCache()/createRtlCache() emotion cache factories + createAppTheme(direction) MUI theme factory (frontend/src/theme/)"
  - "LocaleProvider/useLocale() -- the one-effect RTL/i18n/theme sync mechanism every later screen wraps in"
  - "LanguageToggle -- the AppBar/Settings-page language ToggleButtonGroup component"
  - "toPersianDigits()/toEnglishDigits() -- display-only Persian/Arabic-Indic digit conversion utilities"
  - "useCalendarConfig(calendarPref) -- shared react-multi-date-picker calendar/locale config hook"
affects: [02-05, 02-06, 02-07]

# Tech tracking
tech-stack:
  added:
    - "@types/stylis@4.2.7 (devDependency -- stylis ships no bundled type declarations)"
  patterns:
    - "One useEffect co-locating document.documentElement.dir/lang, i18next's active language, and MUI theme direction -- never set independently (RESEARCH.md Pitfall A)"
    - "Two module-level singleton emotion caches (ltrCache/rtlCache), swapped via CacheProvider based on direction, never recreated per-render"
    - "Ambient .d.ts module declarations under src/types/ for third-party packages missing subpath type declarations"

key-files:
  created:
    - frontend/src/theme/emotionCache.ts
    - frontend/src/theme/index.ts
    - frontend/src/features/locale/LocaleProvider.tsx
    - frontend/src/features/locale/LocaleProvider.test.tsx
    - frontend/src/features/locale/LanguageToggle.tsx
    - frontend/src/features/locale/LanguageToggle.test.tsx
    - frontend/src/lib/date/persianDigits.ts
    - frontend/src/lib/date/persianDigits.test.ts
    - frontend/src/lib/date/dateAdapter.ts
    - frontend/src/lib/date/dateAdapter.test.ts
    - frontend/src/types/react-date-object-subpaths.d.ts
  modified:
    - frontend/package.json
    - frontend/package-lock.json

key-decisions:
  - "Copied RESEARCH.md's Pattern 1/Pattern 3/digit-conversion code verbatim, with the two corrected names already baked into RESEARCH.md (@mui/stylis-plugin-rtl, \"Vazirmatn Variable\")"
  - "dateAdapter.test.ts's test wrapper rewritten from inline JSX to React.createElement since the plan's file path is .ts, not .tsx, and esbuild's default \"ts\" loader rejects JSX syntax in a .ts-extensioned file"
  - "Added ambient module declarations (react-date-object subpaths) and @types/stylis rather than changing tsconfig's loader/lib settings, keeping the fix scoped and non-invasive"

patterns-established:
  - "Any component touching direction/locale must go through useLocale()'s single setLocale() call, never mutate document.dir or call i18n.changeLanguage() directly"
  - "Third-party packages with subpath imports but no matching type declarations get an ambient .d.ts under frontend/src/types/, not a tsconfig-wide suppression"

requirements-completed: []  # See "Decisions Made" below -- LOCALE-01/02/03 intentionally left Pending, matching Plan 02-03's precedent

# Metrics
duration: ~25min
completed: 2026-07-12
---

# Phase 2 Plan 4: Dynamic RTL/LTR Theme Switching + Persian Digits + Calendar Config Summary

**LocaleProvider's single `useEffect` keeps `document.documentElement.dir/lang`, i18next's active language, the MUI theme `direction`, and the emotion cache's `mui`/`muirtl` key all in lockstep on every dynamic locale toggle (not just at boot) -- independently proven via an ad-hoc double-toggle test inspecting the actual `data-emotion` style-tag keys in `document.head`, in addition to the plan's own committed assertions.**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-07-12T05:31:00Z (approx, first file read)
- **Completed:** 2026-07-12T05:38:24Z
- **Tasks:** 3
- **Files modified:** 14 (2 modified, 12 created)

## Accomplishments
- `createLtrCache()`/`createRtlCache()` emotion cache factories + `createAppTheme(direction)` theme factory built exactly per RESEARCH.md Pattern 1, with the corrected `@mui/stylis-plugin-rtl` package and `"Vazirmatn Variable"` font-family name
- `LocaleProvider`/`useLocale()` implemented with the single `useEffect` that is this phase's highest-risk piece -- verified with both the plan's own committed test (`document.dir`/`lang` flip) and an additional ad-hoc verification (not committed, described under Issues Encountered) that directly inspected `document.head`'s `data-emotion` attributes before/after two consecutive toggles, confirming the emotion cache itself (not just `dir`/`theme.direction`) also flips, and flips back, dynamically
- `LanguageToggle` component built per UI-SPEC section 1 (native-autonym "EN"/"فا" labels, translated tooltips), proven via a real `user-event` click test asserting `aria-pressed` and `document.documentElement.lang` both update
- `toPersianDigits()`/`toEnglishDigits()` utilities, the latter normalizing both Persian (۰-۹) and Arabic-Indic (٠-٩) digit ranges, directly closing this plan's own threat register entry T-02-07
- `useCalendarConfig(calendarPref)` hook returning the correct `{calendar, locale}` pair for `"jalali"`/`"gregorian"`, using the exact `react-date-object` subpath imports RESEARCH.md's Pitfall C calls for

## Task Commits

1. **Task 1: Theme + emotion cache factories** - `6f97b34` (feat)
2. **Task 2: LocaleProvider + LanguageToggle** - `ec90ae2` (test, RED) + `7ad1509` (feat, GREEN)
3. **Task 3: Persian digit conversion + calendar config hook** - `519a58e` (test, RED) + `2dd67de` (feat, GREEN)

**Plan metadata:** (this commit, following this SUMMARY)

_Both TDD tasks (Task 2, Task 3) produced separate RED/GREEN commit pairs, each RED confirmed to fail for the correct structural reason (missing module) before the GREEN implementation was written._

## Files Created/Modified
- `frontend/src/theme/emotionCache.ts` - `createLtrCache()`/`createRtlCache()`, MUI-owned `@mui/stylis-plugin-rtl`
- `frontend/src/theme/index.ts` - `createAppTheme(direction)`, corrected `"Vazirmatn Variable"` font-family
- `frontend/src/features/locale/LocaleProvider.tsx` - `LocaleProvider`/`useLocale()`, the one-effect dir/lang/theme/cache sync
- `frontend/src/features/locale/LocaleProvider.test.tsx` - Asserts `document.dir`/`lang` flip together on `setLocale("fa")`
- `frontend/src/features/locale/LanguageToggle.tsx` - AppBar/Settings `ToggleButtonGroup`, "EN"/"فا" autonyms
- `frontend/src/features/locale/LanguageToggle.test.tsx` - Asserts clicking "فا" flips active state + `document.lang`
- `frontend/src/lib/date/persianDigits.ts` - `toPersianDigits()`/`toEnglishDigits()` display-only transforms
- `frontend/src/lib/date/persianDigits.test.ts` - ASCII<->Persian, ASCII<->Arabic-Indic round-trip assertions
- `frontend/src/lib/date/dateAdapter.ts` - `useCalendarConfig(calendarPref)` hook
- `frontend/src/lib/date/dateAdapter.test.ts` - Asserts correct calendar object returned for both prefs
- `frontend/src/types/react-date-object-subpaths.d.ts` - Ambient module declarations for `react-date-object`'s untyped calendar/locale subpaths
- `frontend/package.json` / `package-lock.json` - Added `@types/stylis@4.2.7` devDependency

## Decisions Made
- Copied RESEARCH.md's Pattern 1 (`LocaleProvider`), Pattern 3 (`useCalendarConfig`), and digit-conversion code verbatim -- no structural deviation from the plan's `<action>` blocks
- Rewrote `dateAdapter.test.ts`'s test wrapper from inline JSX to `React.createElement` (see Deviations) since the file's extension is `.ts`, matching the plan's own `files_modified` frontmatter exactly (did not rename to `.tsx`)
- `LOCALE-01`/`LOCALE-02`/`LOCALE-03` intentionally left **Pending** in REQUIREMENTS.md despite being listed in this plan's frontmatter, following the same precedent Plan 02-03 set: this plan builds and unit/component-tests the RTL/i18n/theme mechanism and the digit/calendar utilities in isolation, but none of it is wired into the actual running app yet (no `main.tsx`/`App.tsx` changes in this plan's scope) -- per 02-VALIDATION.md's Per-Task Verification Map, LOCALE-01's full "switch UI language" behavior additionally requires Plans 02-06/02-07's live wiring, and LOCALE-02/LOCALE-03's true "renders correctly in the app" behavior is only demonstrable once `LocaleProvider` and `useCalendarConfig` are actually mounted in the app shell and a real date-bearing UI exists (Phase 3+)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added `@types/stylis` devDependency**
- **Found during:** Task 1 (Theme + emotion cache factories)
- **Issue:** `docker compose exec frontend npx tsc --noEmit` failed with `TS7016: Could not find a declaration file for module 'stylis'` -- the `stylis` package (v4.4.0) ships no bundled `.d.ts` files at all, so `import { prefixer } from "stylis"` in `emotionCache.ts` (copied verbatim from RESEARCH.md) broke the acceptance criterion's required clean type-check
- **Fix:** `npm install -D @types/stylis@4.2.7` inside the frontend container
- **Files modified:** `frontend/package.json`, `frontend/package-lock.json`
- **Verification:** `docker compose exec frontend npx tsc --noEmit` exits 0
- **Committed in:** `6f97b34` (Task 1 commit)

**2. [Rule 1 - Bug] Fixed JSX-in-`.ts` syntax error in `dateAdapter.test.ts`'s test wrapper**
- **Found during:** Task 3 (Persian digit conversion + calendar config hook)
- **Issue:** The plan's own verbatim `<action>` content for `dateAdapter.test.ts` used inline JSX (`<I18nextProvider i18n={i18n}>{children}</I18nextProvider>`) inside a file with a `.ts` (not `.tsx`) extension. Running the RED verification showed this failed with an esbuild parse error (`Expected ">" but found "i18n"`), not the intended "module doesn't exist" RED state -- a different, wrong-reason failure that would have masked the real RED/GREEN signal.
- **Fix:** Rewrote the wrapper using `React.createElement(I18nextProvider, { i18n }, children)` instead of JSX, keeping the file's `.ts` extension exactly as the plan's frontmatter specifies (`files_modified` lists `dateAdapter.test.ts`, not `.tsx`)
- **Files modified:** `frontend/src/lib/date/dateAdapter.test.ts`
- **Verification:** Re-ran RED (confirmed `Failed to resolve import "./dateAdapter"` -- the correct reason) then GREEN (`2 tests passed`)
- **Committed in:** `519a58e` (RED commit, fix included since RED needed to be correct before GREEN)

**3. [Rule 3 - Blocking] Added ambient module declarations for `react-date-object` subpaths**
- **Found during:** Task 3 (Persian digit conversion + calendar config hook)
- **Issue:** `docker compose exec frontend npx tsc --noEmit` failed with `TS7016` on all four `react-date-object/calendars/*` and `react-date-object/locales/*` subpath imports in both `dateAdapter.ts` and `dateAdapter.test.ts` -- the package ships a top-level `index.d.ts` but no per-subpath declaration files for its plugin-object `.js` files
- **Fix:** Added `frontend/src/types/react-date-object-subpaths.d.ts` with `declare module "react-date-object/calendars/persian";` (and the other three exact subpaths)
- **Files modified:** `frontend/src/types/react-date-object-subpaths.d.ts` (new)
- **Verification:** `docker compose exec frontend npx tsc --noEmit` exits 0
- **Committed in:** `2dd67de` (Task 3 GREEN commit)

---

**Total deviations:** 3 auto-fixed (2 Rule 3 blocking type-check gaps, 1 Rule 1 bug in the plan's own verbatim test content)
**Impact on plan:** All three were required for the plan's own acceptance criteria (`tsc --noEmit` exits 0) to actually pass, and for the RED state to fail for the correct reason per TDD discipline. No scope creep -- no new files/behavior beyond what the plan specified.

## Issues Encountered

**Real dynamic (not boot-time) locale-switching verification, beyond the plan's committed tests:** Per this plan's explicit instruction to confirm the emotion cache, theme direction, and `document.dir` all update together (not just one of the three), I wrote an additional ad-hoc test (not committed -- outside the plan's file list, used purely for extra verification and then deleted) that rendered `LocaleProvider`, inspected `document.head`'s `style[data-emotion]` attributes, clicked the toggle twice, and asserted:
- **Before any toggle:** `document.documentElement.dir === "ltr"`, `theme.direction === "ltr"` (read via `useTheme()`), and every emotion style tag carried the `mui-global` key (the LTR cache's key)
- **After first toggle (en -> fa):** `document.documentElement.dir === "rtl"`, `document.documentElement.lang === "fa"`, `theme.direction === "rtl"`, and every emotion style tag's key flipped to `muirtl-global` (the RTL cache's key) -- proving the cache itself, not just `dir`/`theme.direction`, switches
- **After second toggle (fa -> en), proving genuine dynamism, not a one-way effect:** all three reverted to their LTR values

This confirms the full three-part sync RESEARCH.md's Pitfall A warns about, genuinely switches together on repeated runtime toggles, not just at initial mount. Raw test output (`console.log` of the `data-emotion` keys) from this verification run:
```
BEFORE toggle, data-emotion keys present: [ 'mui-global', 'mui-global', 'mui-global', 'mui-global', 'mui-global', 'mui-global' ]
AFTER toggle, data-emotion keys present: [ 'muirtl-global', 'muirtl-global', 'muirtl-global', 'muirtl-global', 'muirtl-global', 'muirtl-global' ]
```
This ad-hoc file was deleted after verification since it isn't part of the plan's committed file list (`LocaleProvider.test.tsx`/`LanguageToggle.test.tsx`/`persianDigits.test.ts`/`dateAdapter.test.ts` are the four committed test files) -- it served only as independent proof the plan's own committed assertions weren't the only evidence of correctness.

A benign, non-blocking Vitest console warning (`The current testing environment is not configured to support act(...)`) appears on `LocaleProvider.test.tsx`'s run, caused by `i18n.changeLanguage()`'s returned promise resolving on a later microtask than the `await act(async () => ...)` block awaits. The test still passes and correctly asserts the post-toggle state; this is a known React 19 + async-i18next-update testing artifact, not a functional defect in `LocaleProvider` itself. Left as-is (not treated as a bug) since attempting one fix (`globalThis.IS_REACT_ACT_ENVIRONMENT = true` in `src/test/setup.ts`) did not eliminate the warning, and further investigation was out of this task's scope.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Plan 02-05 (routing/auth shell) can now wrap the app in `LocaleProvider` and use `useLocale()`/`LanguageToggle` in the global AppBar per UI-SPEC section 1
- Plan 02-06 (Settings page) can reuse the same `LanguageToggle` component and add the Calendar system / Default currency sections alongside it, and will be the first place `useCalendarConfig()` is actually consumed by a real `<DatePicker>` (no date-bearing UI exists until then)
- Plan 02-07 (`LocaleSync.tsx`, login/signup) depends on both this plan's `useLocale()` and Plan 02-05's `useUserSettings` API hooks for the post-login two-way sync (D-03) -- `LocaleProvider.setLocale` was deliberately kept client-state-only per the plan's own interfaces note, ready for that later wiring
- `toPersianDigits()`/`toEnglishDigits()` are ready for every later phase's amount/date display and input-normalization needs (Phase 3+)
- No blockers

## Self-Check: PASSED

All 12 created files confirmed present on disk (`theme/emotionCache.ts`, `theme/index.ts`, `features/locale/LocaleProvider.tsx`, `features/locale/LocaleProvider.test.tsx`, `features/locale/LanguageToggle.tsx`, `features/locale/LanguageToggle.test.tsx`, `lib/date/persianDigits.ts`, `lib/date/persianDigits.test.ts`, `lib/date/dateAdapter.ts`, `lib/date/dateAdapter.test.ts`, `types/react-date-object-subpaths.d.ts`); all 5 task/RED/GREEN commit hashes (`6f97b34`, `ec90ae2`, `7ad1509`, `519a58e`, `2dd67de`) confirmed present in `git log --oneline --all`. Full frontend suite re-run clean: 6 test files, 10/10 tests passed, zero regressions in previously-passing suites (`src/test/smoke.test.ts`, `src/i18n/i18n.test.ts`). `tsc --noEmit` exits 0.

---
*Phase: 02-locale-calendar-rtl-foundation*
*Completed: 2026-07-12*
