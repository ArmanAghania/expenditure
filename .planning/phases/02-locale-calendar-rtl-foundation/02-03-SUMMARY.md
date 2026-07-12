---
phase: 02-locale-calendar-rtl-foundation
plan: 03
subsystem: testing
tags: [mui, i18next, react-i18next, react-router, vitest, react-multi-date-picker, tanstack-query, react-hook-form, zod, zustand, fontsource]

# Dependency graph
requires:
  - phase: 02-locale-calendar-rtl-foundation (Plans 02-01, 02-02)
    provides: Backend Jalali/Gregorian conversion utility and UserSettings API endpoint (/api/users/me/settings/) that later frontend plans will call
provides:
  - Full frontend dependency set installed and pinned (MUI 9.2.0, @mui/stylis-plugin-rtl 9.1.1, react-i18next/i18next, react-multi-date-picker + react-date-object, @tanstack/react-query, react-hook-form + zod + @hookform/resolvers, react-router 8.2.0, @fontsource-variable/vazirmatn, zustand)
  - Working Vitest test runner (jsdom environment, jest-dom matchers, matchMedia polyfill)
  - Fully populated i18next instance with three namespaces (common/settings/auth) x two locales (en/fa), matching 02-UI-SPEC.md's Copywriting Contract verbatim
affects: [02-04, 02-05, 02-06, 02-07]

# Tech tracking
tech-stack:
  added:
    - "@mui/material@9.2.0, @mui/icons-material@9.2.0"
    - "@emotion/react@11.14.0, @emotion/styled@11.14.1, @emotion/cache@11.14.0"
    - "stylis@4.4.0, @mui/stylis-plugin-rtl@9.1.1 (NOT community stylis-plugin-rtl)"
    - "react-i18next@17.0.9, i18next@26.3.6, i18next-browser-languagedetector@8.2.1"
    - "react-multi-date-picker@4.5.2, react-date-object@2.1.9"
    - "@tanstack/react-query@5.101.2"
    - "react-hook-form@7.81.0, zod@4.4.3, @hookform/resolvers@5.4.0"
    - "react-router@8.2.0 (NO react-router-dom -- removed in v8)"
    - "@fontsource-variable/vazirmatn@5.2.8"
    - "zustand@5.0.14 (resolved current, pinned after install)"
    - "vitest@4.1.10, @testing-library/react@16.3.2, @testing-library/jest-dom@6.9.1, @testing-library/user-event@14.6.1, jsdom@29.1.1, @vitest/ui@4.1.10"
  patterns:
    - "TDD RED/GREEN commit pairs for both Vitest config and i18n content (test fails for the right structural reason before implementation exists, passes after)"
    - "i18next namespace-per-domain convention: common/settings/auth, each with its own en/fa JSON file, imported explicitly into resources.{lng}.{ns} in src/i18n/index.ts"
    - "D-02 locale-detection precedence: i18next-browser-languagedetector configured with detection.order = [localStorage, navigator] (explicit prior choice wins over browser default, no querystring/cookie detection)"

key-files:
  created:
    - frontend/vitest.config.ts
    - frontend/src/test/setup.ts
    - frontend/src/test/smoke.test.ts
    - frontend/src/i18n/index.ts
    - frontend/src/i18n/i18n.test.ts
    - frontend/src/i18n/locales/en/common.json
    - frontend/src/i18n/locales/en/settings.json
    - frontend/src/i18n/locales/en/auth.json
    - frontend/src/i18n/locales/fa/common.json
    - frontend/src/i18n/locales/fa/settings.json
    - frontend/src/i18n/locales/fa/auth.json
  modified:
    - frontend/package.json
    - frontend/package-lock.json

key-decisions:
  - "Followed RESEARCH.md's two corrections to STACK.md/UI-SPEC exactly: @mui/stylis-plugin-rtl (not community stylis-plugin-rtl), and react-router 8.2.0 with no react-router-dom import anywhere"
  - "zustand pinned to whatever version npm actually resolved (5.0.14) after install, per plan instruction to not pre-pin an unresearched version"
  - "Locale JSON content copied verbatim from 02-UI-SPEC.md's Copywriting Contract table -- no paraphrasing"

patterns-established:
  - "Frontend TDD discipline: for config/infra tasks, prove RED (test fails for the expected structural reason -- e.g. `document is not defined` without jsdom, `Failed to resolve import` before a module exists) before writing the implementation that makes it GREEN"
  - "i18n resources are namespaced JSON files under src/i18n/locales/{lng}/{ns}.json, aggregated in src/i18n/index.ts -- every later phase's translatable UI strings should follow this same three-namespace (or additional per-feature namespace) pattern"

requirements-completed: []  # LOCALE-01 listed in this plan's frontmatter, but per 02-VALIDATION.md's Per-Task Verification Map, LOCALE-01's actual "switch UI language" behavior is verified by Plans 02-04/02-06/02-07 (LanguageToggle component + live wiring), not this plan -- left Pending in REQUIREMENTS.md, see "Decisions Made" below

# Metrics
duration: ~25min
completed: 2026-07-12
---

# Phase 2 Plan 3: Frontend Tooling Foundation (MUI/i18n/Router/Test-runner install) Summary

**Installed the full frontend package set (MUI 9.2, @mui/stylis-plugin-rtl, react-i18next, react-multi-date-picker, react-router 8.2 with no react-router-dom, TanStack Query, React Hook Form/Zod, Vazirmatn font) and stood up Vitest + a fully bilingual (en/fa x common/settings/auth) i18next instance from a previously two-file placeholder frontend.**

## Performance

- **Duration:** ~25 min
- **Completed:** 2026-07-12T05:28:46Z
- **Tasks:** 3
- **Files modified:** 13 (2 modified, 11 created)

## Accomplishments
- Every package RESEARCH.md's Installation block specifies is installed at the exact pinned version, confirmed live via `docker compose exec frontend npm ls` (not just written into package.json by hand) -- `react-router-dom` confirmed absent from both `package.json` and `package-lock.json`
- Frontend image rebuilt (`docker compose build frontend`, using the existing `npm ci` Dockerfile step) so a fresh `docker compose up` also has these dependencies baked in, not just the running container's mounted `node_modules`
- Vitest configured (jsdom environment, jest-dom matchers, MUI's `matchMedia` polyfill) and proven working with a real RED->GREEN cycle, not just written and assumed to work
- All six locale JSON files (en/fa x common/settings/auth) populated verbatim from 02-UI-SPEC.md's Copywriting Contract table; i18next resolves every string correctly in both languages across all three namespaces, verified by a real Vitest test (also RED->GREEN)

## Task Commits

1. **Task 1: Install all frontend packages for this phase** - `d16b56a` (feat)
2. **Task 2: Configure Vitest test runner** - `266a70b` (test, RED) + `b3457b3` (feat, GREEN)
3. **Task 3: i18next setup with full locale content** - `991d481` (test, RED) + `fef5abd` (feat, GREEN)

_TDD tasks produced separate RED/GREEN commits per the plan's `tdd="true"` tasks._

## Files Created/Modified
- `frontend/package.json` - Added 19 production deps + 6 dev/test deps at exact pinned versions, `"test": "vitest run"` script
- `frontend/package-lock.json` - Regenerated via `npm install` inside the container, then re-verified via `npm ci` during image rebuild
- `frontend/vitest.config.ts` - jsdom environment, `./src/test/setup.ts` setup file, `globals: true`
- `frontend/src/test/setup.ts` - jest-dom matchers + `matchMedia` polyfill for MUI's `useMediaQuery` under jsdom
- `frontend/src/test/smoke.test.ts` - Trivial runner-proof test (RED without config, GREEN with it)
- `frontend/src/i18n/index.ts` - `i18next.init()` wiring `LanguageDetector` + `initReactI18next`, three namespaces, D-02 detection precedence (`localStorage` before `navigator`)
- `frontend/src/i18n/i18n.test.ts` - Asserts `i18n.t()` resolves correct strings in both `en` and `fa` across `common`/`settings`/`auth`
- `frontend/src/i18n/locales/{en,fa}/{common,settings,auth}.json` - Six locale files, content copied verbatim from UI-SPEC's Copywriting Contract

## Decisions Made
- `@mui/stylis-plugin-rtl@9.1.1` used instead of the community `stylis-plugin-rtl` package, exactly per RESEARCH.md's correction to the original STACK.md recommendation
- `react-router@8.2.0` installed with zero `react-router-dom` references anywhere in `package.json`/lockfile, confirmed by direct `grep`
- `zustand` installed unpinned first (per plan instruction, since RESEARCH.md didn't pin an exact version), then pinned to the resolved `5.0.14` in `package.json` so the lockfile and manifest stay in agreement
- `LOCALE-01` intentionally left **Pending** in REQUIREMENTS.md despite being listed in this plan's frontmatter: 02-VALIDATION.md's Per-Task Verification Map attributes LOCALE-01's actual verification to Plans 02-04 (LanguageToggle component)/02-06/02-07 (live wiring), not this plan — this plan only supplies the translated-string content and npm tooling those later plans depend on, not a working language switch

## Deviations from Plan

None - plan executed exactly as written. Both `tdd="true"` tasks (Task 2, Task 3) followed the full RED (test fails for the expected structural reason) -> GREEN (implementation makes it pass) cycle, which the plan's own `<action>` blocks implicitly called for via the `tdd="true"` attribute even though the plan text itself didn't spell out a manual RED-verification step -- this is standard TDD execution protocol, not a deviation.

## Issues Encountered

None. `npm install` and `docker compose build frontend` (`npm ci`) both succeeded on the first attempt with the exact pinned versions from RESEARCH.md; no version-resolution conflicts.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Plan 02-04 (MUI theme/RTL/emotion-cache setup, per RESEARCH.md Pattern 1) can now build directly on the installed `@mui/material`/`@emotion/*`/`@mui/stylis-plugin-rtl` packages and the working Vitest runner for its own component tests.
- Plans 02-05 through 02-07 (routing/auth shell, date adapter, settings page, login/signup) all have their required npm dependencies (`react-router`, `react-multi-date-picker`, `@tanstack/react-query`, `react-hook-form`/`zod`) already installed and version-confirmed.
- The i18next instance is ready to be wrapped in an `I18nextProvider` (or imported for its side-effect `.init()`) by `frontend/src/main.tsx`/`App.tsx` in a later plan -- this plan intentionally did not touch `main.tsx`/`App.tsx` since wiring the provider into the app shell is 02-04/02-05's scope (theme + router), not this plan's.
- No blockers.

## Self-Check: PASSED

All 11 created files confirmed present on disk; all 5 task/RED/GREEN commit hashes confirmed present in `git log --oneline --all`.

---
*Phase: 02-locale-calendar-rtl-foundation*
*Completed: 2026-07-12*
