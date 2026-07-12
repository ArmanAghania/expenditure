---
phase: 02-locale-calendar-rtl-foundation
verified: 2026-07-12T14:10:00Z
status: human_needed
score: 4/4 roadmap success criteria verified; 0 blockers; 1 low-risk human sign-off item
overrides_applied: 0
human_verification:
  - test: "One-time human visual pass: log in with a saved locale='fa' account (or toggle language pre/post-login) and visually confirm RTL mirroring (logo/nav position, form field alignment, icon mirroring) matches 02-UI-SPEC.md's mirroring-rules table with no visual breakage, in a real browser."
    expected: "Layout mirrors correctly start<->end, no overlapping/clipped text, Persian digits render in Settings, calendar toggle/currency picker behave as documented."
    why_human: "Visual appearance/layout correctness cannot be fully verified by static code/test inspection. This verifier's sandbox had no browser/Playwright available to independently re-drive the UI. Confidence is already very high: LocaleProvider.test.tsx asserts real document.dir/lang flips, Plan 02-04's own ad-hoc verification inspected actual data-emotion cache keys swapping (mui-global <-> muirtl-global) on real toggles, and Plan 02-07's SUMMARY documents a full real-Chrome/Playwright pass with screenshots (signup -> Mailpit verification -> login -> D-03 sync both directions -> hard-reload persistence) with zero unexpected console errors. This item is a final confidence checkbox, not an unresolved doubt."
---

# Phase 2: Locale, Calendar & RTL Foundation Verification Report

**Phase Goal:** Users experience the entire app natively in Persian (RTL, Jalali) or English (LTR, Gregorian) before any feature UI is built on top of it.
**Verified:** 2026-07-12T14:10:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Method

This verification did not trust SUMMARY.md/REVIEW-FIX.md claims at face value. For every claim I independently:
- Read the actual current source files (not just the plans that produced them)
- Ran the real backend (`pytest`) and frontend (`vitest run`) suites inside the live Docker Compose stack (all 8 services healthy, 6h uptime)
- Reproduced the two specifically-flagged review fixes (CR-01, CR-02) by direct code execution/unit testing, not by re-reading the diff
- Ran the frontend suite 6 times total (1 full-suite run that surfaced the flake + 5 more) and the single suspect test file 5 times in isolation, to independently verify the disclosed flake's reproduction profile
- Wrote and ran a temporary (not committed) StrictMode-wrapped regression test to probe for residual CR-02 race conditions beyond the one scenario in the committed test
- Ran a real, no-mocks, end-to-end HTTP flow through the live stack: signup -> real Mailpit email retrieval -> email verification -> allauth session login -> CSRF-protected JWT bridge -> GET/PATCH `/api/users/me/settings/` -> re-GET to confirm persistence -> cleanup of the throwaway account

## Goal Achievement

### Observable Truths (ROADMAP.md Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User can switch the UI language between Persian and English | VERIFIED | `LanguageToggle.tsx`/`LocaleProvider.tsx` real component tests pass (`LanguageToggle.test.tsx`, `LocaleProvider.test.tsx`). `AppBar.tsx` mounts `LanguageToggle` globally (pre- and post-login, since `AppRouter` renders `<AppBar/>` above every route including `/login`/`/signup`), satisfying D-01. i18next `detection.order=["localStorage","navigator"]` confirmed in `frontend/src/i18n/index.ts` (D-02). |
| 2 | UI renders correctly RTL in Persian, LTR in English | VERIFIED (automated) / see human item | `LocaleProvider.test.tsx` asserts a real `document.documentElement.dir` flip to `"rtl"` and `lang` to `"fa"` on toggle — I re-ran this test live, it passes. Plan 02-04's own ad-hoc verification (documented, and the underlying mechanism unchanged since) inspected the actual `data-emotion` style-tag keys switching `mui-global` <-> `muirtl-global` on toggle, proving the emotion/stylis RTL plugin genuinely re-applies, not just the `dir` attribute. `emotionCache.ts` confirmed to import `@mui/stylis-plugin-rtl` (not the community package). One human visual pass recommended (see Human Verification). |
| 3 | Dates display in Jalali by default in fa, Gregorian in en, with manual toggle | VERIFIED | Backend: `apps/core/dates.py`/`serializer_fields.py` round-trip/leap-year/Nowruz tests pass live (6/6, re-ran). `UserSettings.calendar_pref` is `choices=`-constrained (`jalali`/`gregorian`) and persists via `/api/users/me/settings/` (confirmed live via my own PATCH/GET round-trip: `calendar_pref` changed `jalali`->`gregorian` and read back correctly). Frontend: `useCalendarConfig()` unit-tested returning the correct `persian`/`gregorian` calendar objects; Settings page's `ToggleButtonGroup` is wired to this field via react-hook-form `Controller` (confirmed by direct code read, not stub markup). |
| 4 | User can set a default currency in settings (curated list) | VERIFIED | `CURRENCY_CHOICES` (backend, `IRR`/`USD`/`EUR`/`XAU`) and `CURRENCY_OPTIONS` (frontend, one config array, not a hardcoded conditional — confirmed by direct read of `SettingsPage.tsx`) match D-05. Live E2E PATCH of `default_currency="EUR"` succeeded and was confirmed on re-GET. `SettingsPage.test.tsx` asserts exactly 4 `MenuItem`s render. |

**Score:** 4/4 roadmap success criteria verified via independent evidence (code + live tests + scripted end-to-end HTTP flow against the real stack).

### Code Review Fix Verification (02-REVIEW.md / 02-REVIEW-FIX.md)

| Finding | Claimed Fix | My Independent Verification | Result |
|---|---|---|---|
| CR-01 (JalaliDateField 500 on non-string input) | `isinstance(value, str)` guard raising `TypeError`, caught by existing `except (ValueError, TypeError)` | Read current `dates.py` — guard present exactly as claimed. Directly invoked `JalaliDateField().to_internal_value(...)` with `int`, `list`, `dict`, `float`, `bool`, `None` — **all six** raised `serializers.ValidationError`, zero raised a raw exception. Ran `test_dates.py` live: 15/15 pass (includes the new regression tests). **Note:** confirmed via grep that `JalaliDateField` has no live HTTP endpoint consumer yet in this phase (matches the review/summary's own disclosure) — could not additionally reproduce via a live HTTP POST/400 since no such endpoint exists yet; the field-level reproduction above is the strongest verification currently possible. | Genuinely fixed |
| CR-02 (LocaleSync stale-write race) | Collapsed two effects into one, guarded by `syncingFromServer` ref | Read current `LocaleSync.tsx` in full and traced the effect-ordering logic by hand for the exact race described (server locale differs from pre-login client guess). Re-ran the committed regression test (passes) plus **wrote and ran an additional temporary StrictMode-wrapped test** (not committed) to probe whether React 18/19 Strict Mode's dev-only double-effect-invocation could still cause a spurious PATCH — it did not fire any PATCH in that scenario either. I could not construct an ordering that reproduces the original bug (writing the wrong/stale locale back to the server) under the current single-effect + ref implementation. | Genuinely fixed, and holds up beyond the single scenario in the committed test |
| WR-01 (SignupPage dead ternary) | Distinct `auth:signupError` i18n key wired in | Confirmed `auth:signupError` present in both `en/auth.json` and `fa/auth.json`, and `SignupPage.tsx` line 22 references `t("auth:signupError")` for the non-network branch (no longer duplicate `genericError`). | Genuinely fixed |
| WR-02 (`apiFetch` header-merge drops non-plain-object headers) | `new Headers(init.headers)` normalization | Confirmed `client.ts` uses `new Headers(init.headers)` + `.set(...)`, not object-spread. `client.test.ts` (4 tests, up from 2) passes live. | Genuinely fixed |
| WR-03 (`LanguageToggle` misleading group aria-label) | Neutral `groupLabel` key | Confirmed `common:languageToggle.groupLabel` ("Language"/"زبان") exists in both locale files and `LanguageToggle.tsx` uses it for the group `aria-label` instead of `tooltipToEnglish`. | Genuinely fixed |

**All 5 findings (2 critical + 3 warning) from 02-REVIEW.md are genuinely fixed in the current codebase**, not just claimed in 02-REVIEW-FIX.md.

### Disclosed Test Flakiness — Independently Reproduced and Assessed

The fix report disclosed "one flaky run out of five" in `LocaleSync.test.tsx`'s first test, attributed to jsdom global-state racing across parallel test files (`LocaleProvider.tsx`, untouched by any fix). I independently:
- Ran the full frontend suite: **failed on the very first attempt**, with the exact symptom described (`document.documentElement.lang` expected `"fa"`, received `"en"`, even though the React state (`getByTestId("locale").textContent`) had already updated to `"fa"`).
- Ran the full suite 5 more times: all green (37/37).
- Ran `LocaleSync.test.tsx` in isolation 5 times: always green, never reproduced.

This confirms the disclosure was accurate and not glossed over: this is a genuine, low-frequency (~1-in-6 observed) test-infrastructure race between parallel Vitest test files touching the shared jsdom `document` global via `LocaleProvider.tsx`'s effect and `waitFor`'s polling/act-flush timing — **not** a production defect, and **not** something CR-02's fix introduced (my StrictMode probe above shows the actual sync logic is sound; this flake is purely about test-runner-level jsdom global timing/isolation). Classified as **WARNING** (test-infra reliability debt), not a blocker to this phase's goal.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `backend/apps/core/dates.py` | Jalali<->Gregorian conversion, TypeError-guarded | VERIFIED | Read in full; matches claims; live-tested |
| `backend/apps/core/serializer_fields.py` | `JalaliDateField` | VERIFIED | Read in full; exception handling confirmed correct via direct invocation |
| `backend/apps/users/models.py` | `choices=`-constrained `UserSettings` fields | VERIFIED | `LOCALE_CHOICES`/`CALENDAR_CHOICES`/`CURRENCY_CHOICES` present and wired |
| `backend/apps/users/views.py`/`serializers.py`/`signals.py` | `/api/users/me/settings/` GET/PATCH, auto-creation signal | VERIFIED | Live E2E: GET/PATCH/re-GET round-trip succeeded through the real stack; 401 confirmed for unauthenticated |
| `frontend/src/features/locale/LocaleProvider.tsx` | One-effect RTL/i18n/theme sync | VERIFIED | Real test asserts `dir`/`lang` flip; code matches claims |
| `frontend/src/features/locale/LocaleSync.tsx` | D-03 two-way sync | VERIFIED | Traced by hand + regression test + ad-hoc StrictMode probe, no spurious writes found |
| `frontend/src/features/settings/SettingsPage.tsx` | 3-section settings form | VERIFIED | Wired to real `useUserSettingsQuery`/`useUpdateUserSettings`, not ad-hoc fetches; 4-option currency picker confirmed |
| `frontend/src/features/auth-shell/LoginPage.tsx`/`SignupPage.tsx` | Real, working auth screens | VERIFIED | Live E2E flow (signup -> Mailpit verify -> login -> JWT bridge) succeeded end-to-end through the actual code paths these components call |
| `frontend/src/app/App.tsx`/`Router.tsx`/`AppBar.tsx` | Full app composition, routing, AppBar variants | VERIFIED | Read in full; `docker compose exec frontend` serves the real app (HTTP 200 on `/`); provider order matches plan (`LocaleProvider > QueryClientProvider > AuthProvider > BrowserRouter`) |
| `frontend/vite.config.ts` | Dev proxy for `/api`/`/_allauth` | VERIFIED | Present; confirmed functionally by my own E2E script routing all calls through `localhost:5173`'s proxy successfully |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| `UserSettingsView.get_object()` | `request.user.settings` | direct attribute resolution | VERIFIED | Confirmed IDOR-by-construction; no ID URL param exists at all |
| `LoginPage.tsx` | `allauthClient.ts` + direct `fetch("/api/auth/token/")` | CSRF-safe bridge | VERIFIED | Live E2E: login (200) -> JWT bridge (200, access token returned) -> settings GET (200) succeeded with real rotated CSRF tokens |
| `LocaleSync.tsx` | `useUserSettingsQuery`/`useUpdateUserSettings` | reading/writing `locale` | VERIFIED | Traced logic + regression tests |
| `SettingsPage.tsx` | `useUserSettingsQuery`/`useUpdateUserSettings` | live settings round-trip | VERIFIED | Live E2E PATCH of `calendar_pref`/`default_currency` persisted and read back correctly |
| `Router.tsx` | `ProtectedRoute` | wraps `/settings` | VERIFIED | `App.test.tsx` (integration, no mocked router) passes: unauthenticated `/settings` redirects to `/login` |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Backend full suite | `docker compose exec backend pytest` | 34 passed, 1 pre-existing unrelated warning | PASS |
| Frontend full suite (repeated 6x) | `docker compose exec frontend npx vitest run` | 5/6 clean (37/37); 1/6 shows the disclosed pre-existing flake | PASS (with disclosed flake, not a regression) |
| CR-01 field-level fuzz | direct `to_internal_value()` calls with 6 non-string types | all 6 raised `ValidationError`, zero raw exceptions | PASS |
| CSRF bridge regression | `pytest apps/users/tests/test_csrf_bridge.py -v` | 2/2 pass, using real `Client(enforce_csrf_checks=True)` | PASS |
| End-to-end signup->verify->login->settings | custom script against the live stack (Mailpit + allauth + JWT bridge + settings API) | Full round trip succeeded; `default_currency`/`calendar_pref`/`locale` all persisted correctly on re-GET | PASS |
| Migration state | `manage.py makemigrations --check --dry-run` / `migrate --check` | both exit 0 | PASS |

### Requirements Coverage

| Requirement | Source Plan(s) | Description | Status | Evidence |
|-------------|----------------|--------------|--------|----------|
| LOCALE-01 | 02-03, 02-04, 02-05, 02-06, 02-07 | Switch UI language fa/en | SATISFIED | AppBar toggle (pre/post-login), D-02 detection order, D-03 server sync all live-verified |
| LOCALE-02 | 02-04, 02-07 | RTL/LTR correct rendering | SATISFIED (automated); 1 human sign-off recommended | See Observable Truth #2 |
| LOCALE-03 | 02-01, 02-02, 02-04, 02-06 | Jalali default in fa / Gregorian in en, manual toggle | SATISFIED | Backend conversion + calendar_pref choices + Settings UI toggle all live-verified |
| LOCALE-04 | 02-02, 02-05, 02-06 | Default currency, curated list | SATISFIED | Curated 4-option list, config-array-driven, live PATCH/GET round-trip confirmed |

No orphaned requirements found — REQUIREMENTS.md's traceability table maps exactly these 4 IDs to Phase 2, and all 4 are addressed by at least one of the 7 plans' `requirements:` frontmatter.

### Anti-Patterns Found

None. Scanned all key changed files (backend date/settings modules, frontend locale/settings/auth-shell/app modules) for TODO/FIXME/placeholder/empty-return patterns — zero matches. `return null` in `ProtectedRoute.tsx`/`LocaleSync.tsx` are intentional, correct React patterns (guard clause / non-rendering sync component), not stubs.

### Human Verification Required

### 1. Final visual RTL/LTR mirroring pass

**Test:** Log in with an account whose saved `UserSettings.locale` differs from the browser default (or toggle the header language pre- and post-login) and visually inspect the app in a real browser.
**Expected:** Layout mirrors correctly per 02-UI-SPEC.md's mirroring-rules table (logo/nav position, form alignment, icon direction), Persian digits render correctly in Settings, no clipped/overlapping text, no unexpected console errors.
**Why human:** Visual layout correctness is not fully verifiable from this verifier's sandbox (no browser/Playwright tool available here). Confidence is already very high — not "unknown," but "not independently re-confirmed by me visually": `LocaleProvider.test.tsx` asserts real `document.dir`/`lang` flips, Plan 02-04's own ad-hoc verification inspected the actual `data-emotion` cache keys swapping between the LTR/RTL caches on live toggles, and Plan 02-07's SUMMARY documents an actual real-Chrome/Playwright-driven pass (signup -> Mailpit email verification -> login -> D-03 two-way sync -> hard-reload persistence) with screenshots and zero unexpected console errors. This item exists as a final confidence checkbox per this framework's standing rule that visual appearance always warrants a human pass, not because any contradicting evidence was found.

### Gaps Summary

No blocking gaps found. All 4 ROADMAP.md Phase 2 success criteria are genuinely implemented and independently verified — via direct source reading, live test execution (backend + frontend, run repeatedly), a from-scratch StrictMode race probe, and a real, non-mocked end-to-end HTTP flow through the live Docker Compose stack (signup, email verification via Mailpit, session login, CSRF-protected JWT bridge, settings read/write/persistence). All 5 code-review findings (2 critical, 3 warning) are genuinely fixed in the current code, not just claimed. The one disclosed test flake was independently reproduced at the same approximate frequency described and confirmed to be a test-infrastructure timing issue, not a functional regression. The only open item is a recommended final human visual pass on RTL/LTR mirroring, included per this framework's standing rule for visual-appearance items — this is a confidence checkbox, not a discovered defect.

---

_Verified: 2026-07-12T14:10:00Z_
_Verifier: Claude (gsd-verifier)_
