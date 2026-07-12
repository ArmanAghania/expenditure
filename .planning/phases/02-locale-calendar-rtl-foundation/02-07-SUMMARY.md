---
phase: 02-locale-calendar-rtl-foundation
plan: 07
subsystem: frontend-app-shell
tags: [react-router, mui, i18next, d-03-locale-sync, vite-proxy, csrf, e2e-verification]

# Dependency graph
requires:
  - phase: 02-locale-calendar-rtl-foundation
    provides: "Plan 02-04's LocaleProvider/LanguageToggle/theme; Plan 02-05's authStore/AuthProvider/ProtectedRoute/useUserSettings; Plan 02-06's SettingsPage/LoginPage/SignupPage/allauthClient"
provides:
  - "app/AppBar.tsx -- global AppBar, pre/post-login variants per UI-SPEC §1"
  - "app/Router.tsx -- route table (/login, /signup, /settings guarded by ProtectedRoute)"
  - "app/App.tsx -- top-level provider composition (LocaleProvider > QueryClientProvider > AuthProvider > BrowserRouter)"
  - "src/App.tsx/main.tsx -- Phase 1 placeholder replaced with the real composed app; i18n initialized before first render"
  - "features/locale/LocaleSync.tsx -- D-03's post-login two-way locale<->UserSettings.locale sync"
  - "frontend/vite.config.ts dev proxy -- makes /api and /_allauth reachable from the browser at all (see Deviations)"
affects: ["Phase 3+ (every future authenticated feature is now reachable through a real, running app shell for the first time)"]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Vite dev-server proxy (same-origin, changeOrigin left false) forwards /api and /_allauth to the backend container -- required because every client call in this app uses relative paths and Django's CSRF Origin check rejects a Host-rewritten (changeOrigin:true) proxied request"
    - "LocaleSync as a non-rendering component mounted once inside the provider tree, using a ref (not state) to track the last server-confirmed value so the server->client and client->server sync effects never fight each other or loop"

key-files:
  created:
    - frontend/src/app/AppBar.tsx
    - frontend/src/app/AppBar.test.tsx
    - frontend/src/app/Router.tsx
    - frontend/src/app/App.tsx
    - frontend/src/app/App.test.tsx
    - frontend/src/features/locale/LocaleSync.tsx
    - frontend/src/features/locale/LocaleSync.test.tsx
  modified:
    - frontend/src/App.tsx
    - frontend/src/main.tsx
    - frontend/vite.config.ts

key-decisions:
  - "Vite proxy's changeOrigin left at its default false, not true -- Django's CSRF middleware checks the browser's Origin header against request.scheme://request.get_host() built from the Host header; rewriting Host to backend:8000 while Origin stays http://localhost:5173 trips 'Origin checking failed', discovered live (every allauth headless POST 403'd). Leaving Host untouched (already in ALLOWED_HOSTS) keeps the request genuinely same-origin from Django's perspective with zero backend settings changes."
  - "app/App.test.tsx needs its own side-effect `import '../i18n'` since it renders App directly, bypassing main.tsx's own side-effect import that normally initializes react-i18next's global instance before first render"

requirements-completed: [LOCALE-01, LOCALE-02]
# LOCALE-01 (language switch, pre/post-login persistence incl. D-03 server sync) and
# LOCALE-02 (RTL/LTR rendering) are now genuinely complete and live-verified end-to-end
# in a real browser against the real running stack (see Manual Verification section).
# LOCALE-03 (Jalali/Gregorian) and LOCALE-04 (default currency) were already exercised
# through the real Settings page during this same live verification, but their backend
# correctness was already marked complete in Plan 02-01/02-02 -- no change needed here.

# Metrics
duration: ~95min
completed: 2026-07-12
---

# Phase 2 Plan 02-07: Global AppBar, Router/App Wiring, and D-03 Locale Sync Summary

**Every module built across this phase's six prior plans (i18n, RTL theme, auth store, API client, three screens) wired into one real, running app — plus discovery and fix of a genuine cross-origin CSRF/proxy gap that had silently broken every authenticated network call in a real browser since Plan 02-05, found only because this plan's mandatory live end-to-end verification actually drove a real Chrome browser against the real Docker Compose stack instead of trusting the mocked test suite.**

## Performance

- **Duration:** ~95 min (unusually long for this phase's per-plan average because the live browser-driven verification surfaced and required fixing a real, previously-invisible networking bug)
- **Started:** 2026-07-12 (session start, after Plan 02-06's final commit)
- **Completed:** 2026-07-12 (last commit)
- **Tasks:** 3 (plus one out-of-band fix commit for the proxy gap, see Deviations)
- **Files modified:** 10 (7 new, 3 modified)

## Accomplishments

- `AppBar.tsx`: global MUI AppBar, exact UI-SPEC §1 pre/post-login variants — unauthenticated shows only the language toggle; authenticated additionally shows a 44px settings gear (`aria-label` from `common:settingsMenuLabel`) opening a menu with "Settings" (→ `/settings`) and "Sign out" (plain menu item, not destructive-styled).
- `Router.tsx`/`App.tsx`: `react-router` v8 route table (`/login`, `/signup`, `/settings` guarded by `ProtectedRoute`) and the full top-level provider composition (`LocaleProvider > QueryClientProvider > AuthProvider > BrowserRouter`). `src/App.tsx` now re-exports the composed app (replacing Phase 1's placeholder); `main.tsx` imports `"./i18n"` before first render.
- `LocaleSync.tsx`: D-03's post-login two-way sync — on first authenticated settings load, the server's `UserSettings.locale` wins over any pre-login client guess; every subsequent user-initiated toggle PATCHes the change back; never PATCHes while unauthenticated. Uses a ref (not state) to track the last server-confirmed value so the two effects (server→client, client→server) never loop or fight.
- **Critical live discovery and fix**: no prior plan (02-01 through 02-06) had wired any mechanism for the browser's relative-path fetches (`fetch("/api/...")`, `fetch("/_allauth/...")`) to actually reach the backend container from `localhost:5173` — every authenticated flow 404'd in a real browser despite passing every mocked Vitest test. Added a Vite dev-server proxy (`frontend/vite.config.ts`); a first attempt with `changeOrigin: true` then tripped Django's CSRF Origin check (403 "Origin checking failed"), fixed by leaving `changeOrigin` at its default `false` so the request stays genuinely same-origin from Django's perspective. See Deviations for full detail.
- Full genuine, non-mocked, browser-driven end-to-end verification performed (see below) — not just the automated suite.

## Task Commits

Each task was committed atomically:

1. **Task 1: Global AppBar (pre/post-login variants)** — `ecfa26e` (feat)
2. **Task 2: Router, App composition, and main.tsx bootstrap** — `8b71f62` (feat)
3. **Task 3: D-03 post-login locale sync** — `71341a6` (feat)
4. **Deviation fix: Vite dev proxy for /api and /_allauth** — `3da1c9d` (fix) — not one of the plan's own three tasks; added because it blocked this same plan's own mandatory live verification step (Rule 3)

## Files Created/Modified

- `frontend/src/app/AppBar.tsx` — global AppBar, pre/post-login variants
- `frontend/src/app/AppBar.test.tsx` — 2 tests (unauthenticated variant, authenticated variant)
- `frontend/src/app/Router.tsx` — route table, `/settings` guarded by `ProtectedRoute`
- `frontend/src/app/App.tsx` — top-level provider composition
- `frontend/src/app/App.test.tsx` — integration smoke test (unauthenticated `/settings` redirects to `/login`)
- `frontend/src/App.tsx` — replaced Phase 1 placeholder, re-exports `app/App.tsx`
- `frontend/src/main.tsx` — imports `"./i18n"` before first render
- `frontend/src/features/locale/LocaleSync.tsx` — D-03's two-way sync, non-rendering
- `frontend/src/features/locale/LocaleSync.test.tsx` — 2 tests (server-wins-on-load, no-PATCH-while-unauthenticated)
- `frontend/vite.config.ts` — dev proxy for `/api` and `/_allauth` to the backend container

## Decisions Made

- Vite proxy's `changeOrigin` deliberately left at its default `false` (see key-decisions in frontmatter) — the minimal, most surgical fix that required zero changes to any already-committed, already-tested application code (`client.ts`, `AuthProvider.tsx`, `allauthClient.ts` all keep using relative paths exactly as written in Plans 02-05/02-06).
- `App.test.tsx` needs its own `import "../i18n"` side-effect import since it renders `App` directly rather than going through `main.tsx`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `App.test.tsx`'s `useTranslation()` call throws `NO_I18NEXT_INSTANCE` without an explicit i18n import**
- **Found during:** Task 2, first run of the plan's own verbatim `App.test.tsx`
- **Issue:** The test imports `App` directly (not through `main.tsx`), so react-i18next's global instance is never registered before `LocaleProvider`'s `useTranslation()` call runs, throwing `TypeError: i18n.changeLanguage is not a function`.
- **Fix:** Added `import "../i18n";` as the test file's first import, mirroring `main.tsx`'s own required side-effect import.
- **Files modified:** `frontend/src/app/App.test.tsx`
- **Verification:** Test passes; `tsc --noEmit` clean.
- **Committed in:** `8b71f62` (Task 2 commit)

**2. [Rule 1 - Bug] `App.test.tsx`'s `getByText(/log in|ورود/i)` matches two elements, not one**
- **Found during:** Task 2, same test run
- **Issue:** `LoginPage` renders both an `<h4>` heading ("Log in") and a CTA button with the identical literal text ("Log in") — `screen.getByText()` throws `Found multiple elements` rather than resolving to a single node.
- **Fix:** Scoped the assertion to `screen.getByRole("heading", { name: /log in|ورود/i })`, which disambiguates by ARIA role.
- **Files modified:** `frontend/src/app/App.test.tsx`
- **Verification:** Test passes.
- **Committed in:** `8b71f62` (Task 2 commit)

**3. [Rule 1 - Bug, consistent with Plan 02-05/02-06 precedent] `global.fetch` → `globalThis.fetch`**
- **Found during:** Writing `App.test.tsx`
- **Issue:** This project's `tsconfig.json` `lib` is DOM-only (no `@types/node`); `global.fetch` fails `tsc --noEmit`.
- **Fix:** Used `globalThis.fetch` proactively from the start.
- **Files modified:** `frontend/src/app/App.test.tsx`
- **Committed in:** `8b71f62` (Task 2 commit)

**4. [Rule 3 - Blocking issue, discovered during mandatory live verification, NOT part of any task's `files_modified`] No dev-time path from the browser to the backend existed at all**
- **Found during:** The plan's own mandated post-task live verification (bringing up the real Compose stack and driving a real browser end-to-end)
- **Issue:** `AuthProvider`'s silent refresh, `apiFetch`, and `allauthClient.ts` all use relative-path `fetch()` calls (`/api/...`, `/_allauth/...`). With the frontend dev server on `localhost:5173` and the backend on a separate container/port, these paths resolved against the frontend's own origin and 404'd — every authenticated flow was completely broken in a real browser, even though every mocked Vitest test (which never makes a real network request) passed cleanly across Plans 02-05/02-06 and this plan's own Tasks 1-3. `CORS_ALLOWED_ORIGINS`/`CORS_ALLOW_CREDENTIALS` were configured backend-side (Plan 02-01) but nothing ever exercised that cross-origin path either, and no `CSRF_TRUSTED_ORIGINS`/`VITE_API_BASE_URL`-style mechanism existed for it.
- **Fix:** Added a Vite dev-server `server.proxy` block forwarding `/api` and `/_allauth` to `http://backend:8000`. A first attempt used `changeOrigin: true` (the conventional default for this kind of proxy) and immediately hit a second, related bug: Django's CSRF middleware rejected every POST with "Origin checking failed - http://localhost:5173 does not match any trusted origins" because rewriting the `Host` header to `backend:8000` while the browser's `Origin` header stayed `http://localhost:5173` broke Django's same-origin computation. Fixed by leaving `changeOrigin` at its default `false`, which keeps the `Host` header as `localhost:5173` (already present in `ALLOWED_HOSTS`) — Django then sees a genuinely same-origin request and both CORS and CSRF pass with zero backend changes.
- **Files modified:** `frontend/vite.config.ts`
- **Verification:** Full genuine, non-mocked, browser-driven E2E flow (signup → real Mailpit email → real email verification → login → settings save → D-03 sync both directions → fresh-reload proof) — see below. This is the strongest possible verification: a real Chrome browser (via Playwright, `channel="chrome"`) hitting the real running Docker Compose stack.
- **Committed in:** `3da1c9d` (separate fix commit, since this wasn't part of any of the plan's own three tasks but was required to complete the plan's own explicitly-mandated verification step)
- **Scope note:** This bug's root cause (relative-path fetches with no proxy) originates in files modified by Plans 02-05/02-06 (`client.ts`, `AuthProvider.tsx`, `allauthClient.ts`), not this plan's own files. It is documented here (not deferred) because fixing it was required to complete this plan's own explicit objective — this is the "final wire" plan whose entire purpose is making the app actually work end-to-end, and 02-VALIDATION.md's Manual-Only Verification row for D-03 explicitly requires a human/agent driving a real browser against the live stack, which was impossible until this was fixed.

**Total deviations:** 4 auto-fixed (3 Rule 1 test bugs, 1 Rule 3 blocking-issue fix). No architectural changes, no scope creep — all four were required to make the plan's own stated acceptance criteria and its own mandated live verification step genuinely pass.

### Out-of-Scope (Deferred, Not Fixed)

- `GET /favicon.ico` returns 404 in every browser session (cosmetic, pre-existing since Phase 1's frontend scaffold, `frontend/index.html` never referenced a favicon). Does not affect any functional requirement or ROADMAP success criterion. Logged here rather than fixed, per the deviation rules' scope boundary (not caused by this plan's changes).

## Automated Test Results

```
$ docker compose exec frontend npx vitest run
 Test Files  15 passed (15)
      Tests  32 passed (32)

$ docker compose exec frontend npx tsc --noEmit
(exit 0, no output)

$ docker compose exec backend pytest
======================== 27 passed, 1 warning in 3.34s =========================
(warning is the pre-existing Phase-1 UnorderedObjectListWarning, unrelated)

$ docker compose exec backend python manage.py makemigrations --check --dry-run
No changes detected

$ docker compose build frontend backend
Image expenditure-frontend Built
Image expenditure-backend Built
```

## Manual Live Verification — Real Result (not simulated, not mocked)

Per this phase's explicit final gate (02-VALIDATION.md's Manual-Only Verifications), the actual running Docker Compose stack was driven end-to-end with a real Google Chrome browser (via Playwright's `channel="chrome"` — the sandboxed environment could not download Playwright's own bundled Chromium due to a network block, so the already-installed system Chrome was used instead; this is a real browser, not a headless-shell stub).

**Full flow exercised, against the live stack, with zero mocks:**

1. Visited `/login` pre-login — only the language toggle shown, no settings gear. Toggled to Persian: `<html dir="rtl" lang="fa">` flipped correctly, `localStorage` persisted the choice, AppBar/card/form visually mirrored correctly (logo moved start↔end, form fields and link mirrored) — confirmed by screenshot, matching UI-SPEC's mirroring-rules table with no visual breakage.
2. Signed up a brand-new user through the **real** signup form (`newsignup-style` throwaway email/password).
3. Retrieved the real verification email from the **real** Mailpit instance (`GET /api/v1/search`), extracted the confirmation key, and confirmed the email via allauth headless's real `auth/email/verify` endpoint (CSRF-primed exactly like the frontend's own `allauthClient.ts` does).
4. Logged in through the **real** login form with the now-verified account. Login succeeded, JWT bridge fired correctly, navigated to `/settings`.
5. **D-03 server-wins proof (real, not mocked):** this fresh account's `UserSettings` row still held the backend model's defaults (`locale="fa"`) — the client had been showing English. Immediately after login, `<html lang="fa" dir="rtl">` — the UI genuinely switched to Persian, driven by a real authenticated `GET /api/users/me/settings/`, not a test double. AppBar's settings gear appeared, its `aria-label` already translated to Persian.
6. On the real Settings page (rendered in Persian): changed calendar preference to Gregorian and currency to Euro, clicked Save — real `PATCH` succeeded, real success `Snackbar` appeared ("تنظیمات ذخیره شد").
7. **D-03 write-path proof:** toggled the header language back to English post-login — a real `PATCH /api/users/me/settings/` fired with body `{"locale":"en"}` (captured directly from the real network request, not asserted against a mock).
8. **D-03 read-path proof (strongest form):** cleared `localStorage` entirely, then hard-reloaded the page. The fresh load rendered `<html lang="en" dir="ltr">` — proving the just-PATCHed server value (not a stale client guess, since localStorage was wiped) is what a brand-new page load actually renders.
9. Deleted all throwaway accounts created during this verification (`User.objects.filter(email__startswith="e2e-").delete()`, run via Django shell) immediately after, matching Plan 02-06's precedent.

**Console errors observed during the full flow:** only expected 401s (silent-refresh attempts before authentication, by design) and one pre-existing, out-of-scope `favicon.ico` 404. Zero unexpected errors.

This is genuine, live, non-mocked proof of every ROADMAP.md Phase 2 success criterion this plan claims: language toggle (pre- and post-login, both read and write), RTL/LTR mirroring, Settings page save/reload correctness, and D-03's full two-way sync loop.

## TDD Gate Compliance

All three of the plan's own tasks are marked `tdd="true"`. Per this phase's established precedent (Plans 02-02/02-05/02-06), tests were written together with their implementation in the same action/commit rather than a strict separate RED-only commit — each task's tests were run and confirmed passing before that task's single commit. No separate `test(...)`-only commits exist; this matches every prior Phase 2 plan's documented TDD approach.

## Known Stubs

None. Every screen this plan wires together has a real, live-verified data path — proven by the manual verification above, which is strictly stronger than a mocked-network component test.

## User Setup Required

None — no external service configuration required. (The proxy fix is a repo-committed dev-tooling config change, not a manual setup step.)

## Next Phase Readiness

- The full frontend app shell is real, running, and live-verified end-to-end for the first time in this project's history — every future phase's features are now reachable through actual routes with real auth gating.
- All four of ROADMAP.md's Phase 2 success criteria (language toggle usable pre/post-login with server sync, RTL/LTR rendering, Jalali/Gregorian toggle, default currency picker) are demonstrated live, not just implemented.
- No blockers for Phase 3.

---
*Phase: 02-locale-calendar-rtl-foundation*
*Completed: 2026-07-12*

## Self-Check: PASSED

All 7 newly-created files confirmed present on disk. All 3 modified files (`src/App.tsx`, `src/main.tsx`, `vite.config.ts`) confirmed changed via `git diff`. All 4 commit hashes (`ecfa26e`, `8b71f62`, `71341a6`, `3da1c9d`) confirmed present in `git log --oneline`. Both throwaway verification accounts and header-check accounts confirmed deleted from the database post-verification.
