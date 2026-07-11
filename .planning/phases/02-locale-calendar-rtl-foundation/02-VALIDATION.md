---
phase: 2
slug: locale-calendar-rtl-foundation
status: draft
nyquist_compliant: false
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
| TBD | TBD | TBD | LOCALE-01 | Language toggle switches translated strings | component | `npx vitest run src/features/locale/LanguageToggle.test.tsx` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | LOCALE-01 | Locale persists pre-login (localStorage), syncs post-login (`UserSettings.locale`) | integration (backend + frontend) | `pytest apps/users/tests/test_settings.py::test_patch_locale` / `npx vitest run src/features/settings/SettingsPage.test.tsx` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | LOCALE-02 | UI renders RTL in fa, LTR in en | component | `npx vitest run src/features/locale/LocaleProvider.test.tsx` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | LOCALE-03 | Dates display Jalali in fa (default), Gregorian in en; manual toggle works | backend unit (round-trip/leap-year) + component | `pytest apps/core/tests/test_dates.py` / `npx vitest run src/lib/date/dateAdapter.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | LOCALE-04 | Default currency set (curated list), rejects invalid codes | backend integration + component | `pytest apps/users/tests/test_settings.py::test_patch_default_currency` / `npx vitest run src/features/settings/SettingsPage.test.tsx` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky. Task IDs/plan/wave to be filled in by the planner once PLAN.md files exist.*

---

## Wave 0 Requirements

- [ ] `frontend/vitest.config.ts` (or `vite.config.ts` `test` block) — Vitest not configured at all today
- [ ] `frontend/src/test/setup.ts` — jest-dom matchers, any global test mocks (e.g. `matchMedia` polyfill MUI sometimes needs under jsdom)
- [ ] `frontend/package.json` `"test"` script (`vitest run`)
- [ ] `backend/apps/users/tests/test_settings.py` — new file for the `/api/users/me/settings/` endpoint (GET/PATCH, choices validation, auth-required 401 case)
- [ ] `backend/apps/core/tests/test_dates.py` — new file for Jalali/Gregorian round-trip + leap-year/Nowruz-boundary tests
- [ ] Install: `npm install -D vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|--------------------|
| Visual RTL mirroring correctness (icon direction, logical CSS, no visual breakage) | LOCALE-02 | Automated tests can assert `dir` attribute and DOM structure, but true visual mirroring correctness needs a human look against UI-SPEC's mirroring-rules table | Toggle language in a real browser; confirm directional icons flip, non-directional icons don't, no layout breakage |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
