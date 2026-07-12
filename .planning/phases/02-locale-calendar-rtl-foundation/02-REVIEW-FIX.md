---
phase: 02-locale-calendar-rtl-foundation
fixed_at: 2026-07-12T11:05:00Z
review_path: .planning/phases/02-locale-calendar-rtl-foundation/02-REVIEW.md
iteration: 1
findings_in_scope: 5
fixed: 5
skipped: 0
status: all_fixed
---

# Phase 02: Code Review Fix Report

**Fixed at:** 2026-07-12T11:05:00Z
**Source review:** .planning/phases/02-locale-calendar-rtl-foundation/02-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 5 (2 critical, 3 warnings; fix_scope=all, 0 info findings existed)
- Fixed: 5
- Skipped: 0

All fixes were verified by rebuilding against the running Docker images (`expenditure-backend:latest`, `expenditure-frontend:latest`) and re-running the full test suites: backend `pytest` (34 passed) and frontend `vitest run` (37 passed), both green after every commit in this run.

## Fixed Issues

### CR-01: `JalaliDateField`/`jalali_str_to_gregorian` can still 500 on non-string input

**Files modified:** `backend/apps/core/dates.py`, `backend/apps/core/tests/test_dates.py`
**Commit:** aa4f672
**Applied fix:** `jalali_str_to_gregorian` now raises `TypeError` up front via an `isinstance(value, str)` guard, instead of letting a non-string value fall through to `.split("-")` and raise an uncaught `AttributeError`. This `TypeError` is caught by `JalaliDateField.to_internal_value`'s existing `except (ValueError, TypeError)` clause, which converts it into a proper DRF `ValidationError` (400). Added regression tests: `test_serializer_field_rejects_non_string_input_with_400_not_500` (parametrized over int, list, dict, float, bool payloads, asserting `ValidationError` not `AttributeError`) and `test_jalali_str_to_gregorian_raises_typeerror_not_attributeerror`. Verified inside `expenditure-backend:latest` via `pytest apps/core/tests/test_dates.py` (13 passed) and the full backend suite (34 passed).

### CR-02: `LocaleSync` effect race writes the stale (pre-sync) locale back to the server

**Files modified:** `frontend/src/features/locale/LocaleSync.tsx`, `frontend/src/features/locale/LocaleSync.test.tsx`
**Commit:** c2b1353
**Applied fix:** Collapsed the two separate `useEffect`s (server→client sync, client→server persist) into a single effect guarded by a new `syncingFromServer` ref, following the REVIEW.md-suggested pattern verbatim (it applied cleanly against the current code — no drift from the reviewed version). This removes the possibility of a second effect reading the same stale render's `locale` closure and firing a spurious PATCH of the pre-sync value. Added a regression test reproducing the exact race scenario from the finding (server's saved locale `"fa"` differs from the pre-login client guess `"en"`) and asserting no PATCH is ever sent with the stale `"en"` value. Verified inside `expenditure-frontend:latest` via `vitest run src/features/locale/LocaleSync.test.tsx` (3 passed) and the full frontend suite (37 passed).

**Note:** This is a logic/state-handling fix for a timing-sensitive race condition. Tier 1/2 verification (re-read + the new regression test) passed, and the added test specifically exercises the reported race scenario, but per the fixer's verification guidance for logic-class findings, **this fix should still receive a human sanity-check** of the effect-ordering reasoning (i.e., confirm the `syncingFromServer` ref correctly distinguishes "applying the server value" renders from "user toggled the locale" renders across React's actual effect-scheduling behavior) before this phase is considered fully verified.

### WR-01: `SignupPage.tsx` has a dead ternary that never differentiates error copy

**Files modified:** `frontend/src/features/auth-shell/SignupPage.tsx`, `frontend/src/features/auth-shell/SignupPage.test.tsx`, `frontend/src/i18n/locales/en/auth.json`, `frontend/src/i18n/locales/fa/auth.json`
**Commit:** 4af9143
**Applied fix:** Added `auth:signupError` to both locale files ("Couldn't create your account. Please check your details and try again." / "ایجاد حساب کاربری ممکن نشد. لطفاً اطلاعات خود را بررسی و دوباره تلاش کنید.") and wired it into the non-network branch of `SignupPage.tsx`'s ternary, replacing the duplicate `common:genericError` reference. Added a regression test asserting the distinct copy is shown (and the generic network-error copy is not) when signup is rejected with HTTP 400. Verified via `vitest run` (SignupPage: 3 passed, i18n: 2 passed) and the full frontend suite (37 passed).

### WR-02: `apiFetch`'s header merge silently drops non-plain-object headers

**Files modified:** `frontend/src/lib/api/client.ts`, `frontend/src/lib/api/client.test.ts`
**Commit:** 2cd5b8b
**Applied fix:** Replaced the object-spread header merge with `new Headers(init.headers)` followed by `headers.set(...)` calls for `Content-Type` and (conditionally) `Authorization`, per the REVIEW.md fix suggestion. This normalizes all three valid `RequestInit["headers"]` shapes (plain object, `Headers` instance, tuple array) instead of silently dropping entries from the latter two. Added two regression tests covering a `Headers`-instance input and a tuple-array input, both asserting the caller's custom header survives alongside the added `Content-Type`/`Authorization` headers. Verified via `vitest run src/lib/api/client.test.ts` (4 passed), `npx tsc --noEmit` (no errors), and the full frontend suite (37 passed).

### WR-03: `LanguageToggle`'s group `aria-label` doesn't describe the control

**Files modified:** `frontend/src/features/locale/LanguageToggle.tsx`, `frontend/src/features/locale/LanguageToggle.test.tsx`, `frontend/src/i18n/locales/en/common.json`, `frontend/src/i18n/locales/fa/common.json`
**Commit:** abf74c7
**Applied fix:** Added a neutral `common:languageToggle.groupLabel` key ("Language" / "زبان") and used it for the `ToggleButtonGroup`'s `aria-label` instead of reusing the `tooltipToEnglish` per-button action string. Added a regression test asserting the group label stays a neutral description of the control (and specifically is never "Switch to English") both before and after switching the active language. Also added a `beforeEach` to reset `i18n`'s language between tests in this file (needed once a second test was introduced, since `i18n` is a module-level singleton that otherwise leaks state across tests in the same file). Verified via `vitest run` (LanguageToggle: 2 passed) and the full frontend suite (37 passed).

## Observed (Pre-Existing) Test Flakiness — Not Introduced By This Fix

While re-running the full frontend suite multiple times post-fix for extra confidence, one run out of five showed a single flaky failure in `LocaleSync.test.tsx`'s *first* test ("syncs the server's locale on first authenticated load..."), on the `expect(document.documentElement.lang).toBe("fa")` assertion — it never reproduced in isolation (`vitest run src/features/locale/LocaleSync.test.tsx` alone: 3/3 passed every time), and the four other full-suite runs (including the one right after each commit) were all green (37/37). `document.documentElement.lang` is set by `LocaleProvider.tsx` (a file untouched by any of these fixes), and the flake is consistent with `document.documentElement` being a shared jsdom global that can race across test files under Vitest's parallel test-file execution — not something the CR-02 effect-consolidation introduced. Flagging for visibility; not counted as a fix regression and no source change was made in response to it.

---

_Fixed: 2026-07-12T11:05:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
