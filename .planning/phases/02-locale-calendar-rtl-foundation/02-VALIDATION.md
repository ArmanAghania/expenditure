---
phase: 2
slug: locale-calendar-rtl-foundation
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-12
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework (backend)** | pytest-django (already configured — `backend/pyproject.toml`, `backend/conftest.py`) |
| **Framework (frontend)** | Vitest 4.1.10 + React Testing Library 16.3.2 (none installed yet — Wave 0) |
| **Config file** | Backend: `backend/pyproject.toml`. Frontend: needs `frontend/vitest.config.ts` (or a `test` block in `vite.config.ts`) + `frontend/src/test/setup.ts` |
| **Quick run command (backend)** | `docker compose exec backend pytest apps/core/tests/test_dates.py apps/users/tests/test_settings.py -x` |
| **Quick run command (frontend)** | `docker compose exec frontend npx vitest run <file>` |
| **Full suite command (backend)** | `docker compose exec backend pytest` |
| **Full suite command (frontend)** | `docker compose exec frontend npx vitest run` |

---

## Sampling Rate

- **After every task commit:** backend — `pytest apps/core/tests/test_dates.py apps/users/tests/test_settings.py`; frontend — `npx vitest run <touched-file>.test.tsx`
- **After every plan wave:** full suites (`pytest`, `npx vitest run`) both green
- **Before `/gsd-verify-work`:** Full suites green + a manual live check (per UI-SPEC's checker sign-off convention): toggle language/calendar/currency in a real browser against the live Compose stack, confirm no console errors and correct RTL mirroring per UI-SPEC's mirroring-rules table.
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------------|-----------|-------------------|-------------|--------|
| 02-04-T2 | 02-04 | 2 | LOCALE-01 | Language toggle switches translated strings | component | `npx vitest run src/features/locale/LanguageToggle.test.tsx` | ✅ (planned) | ⬜ pending |
| 02-02-T2 / 02-06-T3 / 02-07-T3 | 02-02, 02-06, 02-07 | 1, 3, 4 | LOCALE-01 | Locale persists pre-login (localStorage), syncs post-login (`UserSettings.locale`) via real login submission (02-06-T3) and D-03's two-way sync (02-07-T3) | integration (backend: PATCH settings; frontend: mock API, assert `i18n.changeLanguage`/`setLocale` called with server value) | `pytest apps/users/tests/test_settings.py::test_patch_locale` / `npx vitest run src/features/auth-shell src/features/locale/LocaleSync.test.tsx` | ✅ (planned) | ⬜ pending |
| 02-04-T2 | 02-04 | 2 | LOCALE-02 | UI renders RTL in fa, LTR in en | component | `npx vitest run src/features/locale/LocaleProvider.test.tsx` | ✅ (planned) | ⬜ pending |
| 02-01-T2 / 02-04-T3 | 02-01, 02-04 | 1, 2 | LOCALE-03 | Dates display Jalali in fa (default), Gregorian in en; manual toggle works | backend unit (round-trip/leap-year) + component | `pytest apps/core/tests/test_dates.py` / `npx vitest run src/lib/date/dateAdapter.test.ts` | ✅ (planned) | ⬜ pending |
| 02-02-T2 / 02-06-T1 | 02-02, 02-06 | 1, 3 | LOCALE-04 | Default currency set (curated list), rejects invalid codes | backend integration + component | `pytest apps/users/tests/test_settings.py::test_patch_default_currency` / `npx vitest run src/features/settings/SettingsPage.test.tsx` | ✅ (planned) | ⬜ pending |
| 02-06-T3 | 02-06 | 3 | LOCALE-01, LOCALE-02 | Login/Signup forms submit real credentials to allauth headless + the SimpleJWT bridge; auth-failure and generic-failure copy render correctly, never leaking raw backend error detail (closes the Blocker-1 gap: prior plan revision left these forms non-functional). Additionally: the post-login `/api/auth/token/` bridge call attaches a matching `X-CSRFToken` header and genuinely survives Django's CSRF enforcement (`SessionAuthentication.enforce_csrf`) — closes a second gap found in plan-checker review, where the frontend used `apiFetch` (no CSRF header) for that call and every real login would 403; regressed against with a backend test using `Client(enforce_csrf_checks=True)` since DRF's `APIClient` (used by every other backend auth test) bypasses this check by default and gave a false green | component (mocks only the network boundary) + backend integration (real CSRF enforcement, not DRF `APIClient`'s bypassed default) | `npx vitest run src/lib/api/allauthClient.test.ts src/features/auth-shell` / `pytest apps/users/tests/test_csrf_bridge.py -x` | ✅ (planned) | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky. Task IDs/plan/wave now reflect the 7 real plans (02-01 through 02-07) after the 02-06 revision that added Task 3 (real Login/Signup submission wiring), and after the subsequent 02-06-T3 revision that fixed a CSRF-bypass bug in the JWT-bridge call and added `test_csrf_bridge.py`.*

---

## Wave 0 Requirements

- [ ] `frontend/vitest.config.ts` (or `vite.config.ts` `test` block) — Vitest not configured at all today
- [ ] `frontend/src/test/setup.ts` — jest-dom matchers, any global test mocks (e.g. `matchMedia` polyfill MUI sometimes needs under jsdom)
- [ ] `frontend/package.json` `"test"` script (`vitest run`)
- [ ] `backend/apps/users/tests/test_settings.py` — new file for the `/api/users/me/settings/` endpoint (GET/PATCH, choices validation, auth-required 401 case)
- [ ] `backend/apps/core/tests/test_dates.py` — new file for Jalali/Gregorian round-trip + leap-year/Nowruz-boundary tests
- [ ] Install: `npm install -D vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom`

All five of the above are now covered by real plan tasks: Vitest config/setup/test-script by Plan 02-03 Tasks 1-2; `test_settings.py` by Plan 02-02 Task 2; `test_dates.py` by Plan 02-01 Task 2. `wave_0_complete` remains `false` above because these are execution-time artifacts (the files don't exist on disk until `/gsd-execute-phase` runs the plans) — this checkbox flips once execution actually produces them, not at planning time.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|--------------------|
| Visual RTL mirroring correctness (icon direction, logical CSS, no visual breakage) | LOCALE-02 | Automated tests can assert `dir` attribute and DOM structure, but true visual mirroring correctness needs a human look against UI-SPEC's mirroring-rules table | Toggle language in a real browser; confirm directional icons flip, non-directional icons don't, no layout breakage |
| End-to-end login -> post-login locale sync (D-03) | LOCALE-01 | Automated tests mock the network boundary; confirming the *real* backend + a real saved `locale="fa"` account produces the correct live UI switch requires a human driving an actual browser against the live Compose stack | Create (or use a fixture) a verified account with `UserSettings.locale="fa"`; visit `/login`, sign in through the real form built in Plan 02-06 Task 3; confirm the UI switches to Persian automatically without a manual toggle, per 02-07's `LocaleSync` |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-07-12 (post-revision: Per-Task Verification Map filled in with real plan/wave IDs across all 7 plans; Blocker-1 gap — non-functional Login/Signup forms — closed by Plan 02-06 Task 3 and reflected as its own verification row above; subsequently, a CSRF-bypass bug in that same task's JWT-bridge call was found in plan-checker review and fixed — `test_csrf_bridge.py` added and reflected in the 02-06-T3 row's Automated Command column)
