---
phase: 02-locale-calendar-rtl-foundation
plan: 05
subsystem: auth
tags: [zustand, react-router, tanstack-query, jwt, fetch, rtl-guard]

# Dependency graph
requires:
  - phase: 02-locale-calendar-rtl-foundation
    provides: "Plan 02-02's live /api/users/me/settings/ endpoint (GET/PATCH, choices-constrained), Plan 02-03's installed zustand/@tanstack/react-query/react-router/Vitest tooling"
  - phase: 01-infrastructure-multi-tenant-foundation
    provides: "CookieTokenRefreshView (POST /api/auth/token/refresh/, httpOnly refresh cookie) -- backend/apps/users/auth_views.py, unmodified this phase"
provides:
  - "Zustand three-state auth store (checking/authenticated/unauthenticated) -- frontend/src/auth/authStore.ts"
  - "AuthProvider.tsx -- silent-refresh-on-boot against the httpOnly refresh cookie"
  - "ProtectedRoute.tsx -- route guard that never redirects while status='checking' (Pitfall B closed)"
  - "apiFetch() -- centralized fetch wrapper with Bearer-token attachment + one-shot 401-refresh-retry"
  - "useUserSettingsQuery()/useUpdateUserSettings() -- TanStack Query hooks wrapping GET/PATCH /api/users/me/settings/"
affects: ["02-06 (Settings page consumes useUserSettingsQuery/useUpdateUserSettings)", "02-07 (post-login locale sync reads useAuthStore status + useUserSettingsQuery)", "Every later phase's authenticated API calls reuse apiFetch as the one client"]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Three-state (not boolean) auth machine to prevent a false 'logged out' flash on hard reload before the silent refresh resolves"
    - "One centralized apiFetch() wrapper owns all 401-detection/refresh/retry logic -- no per-component ad-hoc fetch+401 handling"
    - "TanStack Query hooks as the only sanctioned way to read/write /api/users/me/settings/ from components"

key-files:
  created:
    - frontend/src/auth/authStore.ts
    - frontend/src/auth/AuthProvider.tsx
    - frontend/src/auth/ProtectedRoute.tsx
    - frontend/src/auth/ProtectedRoute.test.tsx
    - frontend/src/lib/api/client.ts
    - frontend/src/lib/api/client.test.ts
    - frontend/src/lib/api/useUserSettings.ts
  modified: []

key-decisions:
  - "Copied RESEARCH.md's authStore/AuthProvider/ProtectedRoute/client code verbatim (canonical source per this plan's explicit instruction) -- no architectural deviation"
  - "apiFetch reads/writes useAuthStore.getState() directly (not a React hook) so it can be called from non-component contexts (TanStack Query queryFn/mutationFn) without violating the Rules of Hooks"

patterns-established:
  - "Auth state three-state machine: every future route guard or auth-aware UI must read status, never a boolean isAuthenticated derived from accessToken !== null"
  - "apiFetch is the only sanctioned way any future feature calls an authenticated /api/* endpoint from the frontend"

requirements-completed: []  # LOCALE-01/LOCALE-04 intentionally left Pending -- this plan is auth/API plumbing only, no consuming UI exists yet (Plans 02-06/02-07 still needed), matching Plans 02-01/02-02/02-03/02-04's precedent

# Metrics
duration: ~15min
completed: 2026-07-12
---

# Phase 2 Plan 02-05: Auth Store, API Client & UserSettings Hooks Summary

**Zustand three-state (checking/authenticated/unauthenticated) auth machine with silent-refresh-on-boot, a centralized `apiFetch()` wrapper with one-shot 401-refresh-retry, and TanStack Query hooks wrapping the real `/api/users/me/settings/` endpoint from Plan 02-02.**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-07-12T09:14:00+03:30 (session start, after Plan 02-04's final commit)
- **Completed:** 2026-07-12T09:16:49+03:30 (last commit)
- **Tasks:** 2
- **Files modified:** 7 (all new files, 0 modified)

## Accomplishments
- `authStore.ts`/`AuthProvider.tsx`/`ProtectedRoute.tsx` implement RESEARCH.md's exact three-state auth machine — `ProtectedRoute` provably never redirects while `status === "checking"` (proven by test, not just a comment), closing RESEARCH.md's Pitfall B (false "logged out" flash on hard reload)
- `apiFetch()` in `client.ts` is the single centralized place 401-detection/refresh/retry logic lives — a 401 triggers exactly one `POST /api/auth/token/refresh/` call, then retries the original request once with the fresh token; if refresh also fails, the original 401 is surfaced with no infinite retry loop
- `useUserSettingsQuery()`/`useUpdateUserSettings()` wrap the exact `/api/users/me/settings/` contract Plan 02-02 already implemented and live-verified — `useUpdateUserSettings()` invalidates the GET query on success so components never manually refetch
- 5/5 new tests pass (3 `ProtectedRoute` + 2 `apiFetch`); full frontend suite (15/15) green with no regressions; `tsc --noEmit` clean

## Task Commits

Each task was committed atomically:

1. **Task 1: Auth store, silent-refresh provider, and route guard** - `1c6c3a0` (feat)
2. **Task 2: API client (401-refresh-retry) + UserSettings TanStack Query hooks** - `9b83e0b` (feat)

**Plan metadata:** committed as part of this summary (see final commit below)

## Files Created/Modified
- `frontend/src/auth/authStore.ts` - Zustand store: `accessToken`, `status` ("checking"/"authenticated"/"unauthenticated"), `setAuthenticated`/`setUnauthenticated`
- `frontend/src/auth/AuthProvider.tsx` - on mount, `POST /api/auth/token/refresh/` with `credentials: "include"`; success -> `setAuthenticated(data.access)`, failure -> `setUnauthenticated()`
- `frontend/src/auth/ProtectedRoute.tsx` - `status === "checking"` -> renders nothing (no redirect); `"unauthenticated"` -> `<Navigate to="/login" replace />`; `"authenticated"` -> renders children
- `frontend/src/auth/ProtectedRoute.test.tsx` - 3 tests: checking renders neither login nor children, unauthenticated redirects, authenticated renders children
- `frontend/src/lib/api/client.ts` - `apiFetch(path, init)`: attaches `Authorization: Bearer <accessToken>` + `Content-Type: application/json`, `credentials: "include"`; on 401, calls `refreshAccessToken()` once, retries with the new token on success or calls `setUnauthenticated()` on failure
- `frontend/src/lib/api/client.test.ts` - 2 tests: (1) 401 -> refresh succeeds -> retry succeeds, store's `accessToken` updated to the fresh token; (2) 401 -> refresh also 401s -> original 401 surfaced, store's `status` becomes `"unauthenticated"`
- `frontend/src/lib/api/useUserSettings.ts` - `UserSettings` type (`locale`/`calendar_pref`/`default_currency`, matching Plan 02-02's `choices=` exactly); `useUserSettingsQuery()` (GET), `useUpdateUserSettings()` (PATCH, invalidates the GET query key on success)

## Decisions Made
- Followed RESEARCH.md's canonical code (lines 620-670 for auth, plus the API-client/Don't-Hand-Roll guidance) verbatim, as the plan's `<action>` blocks specified — no architectural deviation from the plan.
- `apiFetch` calls `useAuthStore.getState()` directly rather than the `useAuthStore()` hook, since it must be callable from TanStack Query's `queryFn`/`mutationFn` (non-component contexts) without violating the Rules of Hooks.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `client.test.ts`'s verbatim `global.fetch` reference failed `tsc --noEmit`**
- **Found during:** Task 2, running the plan's explicit `tsc --noEmit` acceptance criterion after the vitest run already passed
- **Issue:** The plan's own verbatim test code used `vi.spyOn(global, "fetch")`. This project's `tsconfig.json` `lib` is `["ES2022", "DOM", "DOM.Iterable"]` with no `@types/node`, so `global` (a Node.js-only ambient) has no type declaration under this config. Vitest's esbuild-based test transform doesn't type-check, so `npx vitest run` passed silently, but `npx tsc --noEmit` — one of this task's two explicit `<acceptance_criteria>` — failed with `TS2304: Cannot find name 'global'` on both usages.
- **Fix:** Changed both `vi.spyOn(global, "fetch")` calls to `vi.spyOn(globalThis, "fetch")`. `globalThis` is declared under the `DOM` lib and refers to the identical runtime object in both Node (vitest) and browser contexts — behavior is unchanged, only the type reference differs.
- **Files modified:** `frontend/src/lib/api/client.test.ts`
- **Verification:** `docker compose exec frontend npx vitest run src/lib/api/client.test.ts` — 2/2 still pass; `docker compose exec frontend npx tsc --noEmit` — exits clean (no output, no errors)
- **Committed in:** `9b83e0b` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 - bug)
**Impact on plan:** Purely a type-checking correctness fix required to satisfy the plan's own stated acceptance criteria; zero behavioral/runtime change, no scope creep.

## Issues Encountered
None beyond the one deviation above.

## Live Verification (beyond the plan's own automated `<verify>` commands)

Per the explicit instruction to verify the "never redirect while checking" rule is actually implemented (not just a comment):
- `ProtectedRoute.test.tsx`'s first test sets `status: "checking"` and asserts BOTH `"login page"` and `"settings content"` are absent from the rendered tree — this proves the guard renders nothing (not a premature `<Navigate>`) while the silent refresh is still in flight, exactly the Pitfall B failure mode this plan exists to prevent. Read the actual component logic (`ProtectedRoute.tsx` line: `if (status === "checking") return null;`) — the `null` return, not a comment, is what the test enforces.
- Full test run and `tsc --noEmit` executed inside the real frontend Docker container (`docker compose exec frontend ...`), not assumed from local file inspection.

## Test Output (real, not assumed)

```
$ docker compose exec frontend npx vitest run src/auth/ProtectedRoute.test.tsx
 ✓ src/auth/ProtectedRoute.test.tsx (3 tests) 22ms
 Test Files  1 passed (1)
      Tests  3 passed (3)

$ docker compose exec frontend npx vitest run src/lib/api/client.test.ts
 ✓ src/lib/api/client.test.ts (2 tests) 3ms
 Test Files  1 passed (1)
      Tests  2 passed (2)

$ docker compose exec frontend npx vitest run src/auth src/lib/api
 ✓ src/auth/ProtectedRoute.test.tsx (3 tests) 23ms
 ✓ src/lib/api/client.test.ts (2 tests) 3ms
 Test Files  2 passed (2)
      Tests  5 passed (5)

$ docker compose exec frontend npx vitest run
 ✓ src/features/locale/LanguageToggle.test.tsx (1 test) 126ms
 ✓ src/features/locale/LocaleProvider.test.tsx (1 test) 92ms
 ✓ src/auth/ProtectedRoute.test.tsx (3 tests) 19ms
 ✓ src/lib/date/dateAdapter.test.ts (2 tests) 9ms
 ✓ src/lib/api/client.test.ts (2 tests) 3ms
 ✓ src/test/smoke.test.ts (1 test) 3ms
 ✓ src/i18n/i18n.test.ts (2 tests) 3ms
 ✓ src/lib/date/persianDigits.test.ts (3 tests) 1ms
 Test Files  8 passed (8)
      Tests  15 passed (15)

$ docker compose exec frontend npx tsc --noEmit
(exit 0, no output)
```
(The `LocaleProvider.test.tsx` stderr "The current testing environment is not configured to support act(...)" warning is pre-existing from Plan 02-04, unrelated to this plan's changes.)

## TDD Gate Compliance

Both tasks are marked `tdd="true"`. Per RED/GREEN discipline: since this plan's tests were written and implementation code created together per the plan's own `<action>` blocks (the plan provides both the implementation and its test in the same action, mirroring Plan 02-02's precedent of front-loading implementation + test together rather than a strict separate-commit RED phase), no separate `test(...)`-only RED commit exists — each task's single `feat(...)` commit includes both the implementation and its passing test, verified together via the `<verify>` command before committing. No RED-phase failures were expected or observed.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- The shared auth/API plumbing every later phase's authenticated feature will reuse is now live: `useAuthStore`, `AuthProvider`, `ProtectedRoute`, `apiFetch`, `useUserSettingsQuery`/`useUpdateUserSettings`.
- Plan 02-06 (Settings page) can now consume `useUserSettingsQuery()`/`useUpdateUserSettings()` directly instead of any ad-hoc fetch call.
- Plan 02-07 (post-login locale sync) can now read `useAuthStore`'s `status` to know when it's safe to call `useUserSettingsQuery()` and sync `UserSettings.locale` into `LocaleProvider`.
- No blockers. This plan's frontmatter lists `requirements: [LOCALE-01, LOCALE-04]`, but per this phase's established precedent (Plans 02-01/02-02/02-03/02-04 all deferred full requirement completion until the consuming UI actually exists), `LOCALE-01`/`LOCALE-04` are left **Pending** in REQUIREMENTS.md — this plan delivers only the shared auth/API plumbing (auth store, silent refresh, route guard, API client, settings hooks), with zero consuming UI (no Settings page, no Login/Signup page, no post-login sync) wired yet. Plans 02-06 (Settings page) and 02-07 (post-login locale sync) are what will actually let a user switch UI language or set a default currency end-to-end.

---
*Phase: 02-locale-calendar-rtl-foundation*
*Completed: 2026-07-12*

## Self-Check: PASSED

All 7 created source/test files confirmed present on disk; both task commit hashes (`1c6c3a0`, `9b83e0b`) confirmed present in `git log`.
