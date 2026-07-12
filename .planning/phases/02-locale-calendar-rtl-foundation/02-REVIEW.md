---
phase: 02-locale-calendar-rtl-foundation
reviewed: 2026-07-12T00:00:00Z
depth: standard
files_reviewed: 62
files_reviewed_list:
  - backend/api/urls.py
  - backend/apps/core/dates.py
  - backend/apps/core/serializer_fields.py
  - backend/apps/core/tests/test_dates.py
  - backend/apps/users/apps.py
  - backend/apps/users/migrations/0002_usersettings_choices.py
  - backend/apps/users/models.py
  - backend/apps/users/serializers.py
  - backend/apps/users/signals.py
  - backend/apps/users/tests/test_csrf_bridge.py
  - backend/apps/users/tests/test_settings.py
  - backend/apps/users/views.py
  - backend/requirements/base.txt
  - frontend/package.json
  - frontend/src/App.tsx
  - frontend/src/app/App.tsx
  - frontend/src/app/App.test.tsx
  - frontend/src/app/AppBar.tsx
  - frontend/src/app/AppBar.test.tsx
  - frontend/src/app/Router.tsx
  - frontend/src/auth/AuthProvider.tsx
  - frontend/src/auth/authStore.ts
  - frontend/src/auth/ProtectedRoute.tsx
  - frontend/src/auth/ProtectedRoute.test.tsx
  - frontend/src/features/auth-shell/LoginPage.tsx
  - frontend/src/features/auth-shell/LoginPage.test.tsx
  - frontend/src/features/auth-shell/SignupPage.tsx
  - frontend/src/features/auth-shell/SignupPage.test.tsx
  - frontend/src/features/locale/LanguageToggle.tsx
  - frontend/src/features/locale/LanguageToggle.test.tsx
  - frontend/src/features/locale/LocaleProvider.tsx
  - frontend/src/features/locale/LocaleProvider.test.tsx
  - frontend/src/features/locale/LocaleSync.tsx
  - frontend/src/features/locale/LocaleSync.test.tsx
  - frontend/src/features/settings/SettingsPage.tsx
  - frontend/src/features/settings/SettingsPage.test.tsx
  - frontend/src/i18n/index.ts
  - frontend/src/i18n/i18n.test.ts
  - frontend/src/i18n/locales/en/auth.json
  - frontend/src/i18n/locales/en/common.json
  - frontend/src/i18n/locales/en/settings.json
  - frontend/src/i18n/locales/fa/auth.json
  - frontend/src/i18n/locales/fa/common.json
  - frontend/src/i18n/locales/fa/settings.json
  - frontend/src/lib/api/allauthClient.ts
  - frontend/src/lib/api/allauthClient.test.ts
  - frontend/src/lib/api/client.ts
  - frontend/src/lib/api/client.test.ts
  - frontend/src/lib/api/useUserSettings.ts
  - frontend/src/lib/date/dateAdapter.ts
  - frontend/src/lib/date/dateAdapter.test.ts
  - frontend/src/lib/date/persianDigits.ts
  - frontend/src/lib/date/persianDigits.test.ts
  - frontend/src/main.tsx
  - frontend/src/test/setup.ts
  - frontend/src/theme/emotionCache.ts
  - frontend/src/theme/index.ts
  - frontend/vitest.config.ts
  - frontend/vite.config.ts
findings:
  critical: 2
  warning: 3
  info: 0
  total: 5
status: issues_found
---

# Phase 02: Code Review Report

**Reviewed:** 2026-07-12T00:00:00Z
**Depth:** standard
**Files Reviewed:** 62
**Status:** issues_found

## Summary

Reviewed the locale/calendar/RTL foundation phase across backend (Jalali date conversion, `UserSettings` model/serializer/view, CSRF-bridge auth) and frontend (i18n, locale provider/sync, RTL emotion cache, auth/CSRF client, settings page). The CSRF-bridge fix (`allauthClient.ts` / `LoginPage.tsx` direct `fetch` with an explicit `X-CSRFToken` header read fresh via `getCsrfToken()` after Django's post-login token rotation) is implemented correctly and is backed by a genuine `enforce_csrf_checks=True` regression test. The `UserSettings` endpoint is correctly IDOR-safe (never accepts a user ID, always resolves `request.user.settings`), and no access/refresh tokens are ever written to `localStorage` (only the non-sensitive `locale` string is persisted, matching the XSS-mitigation decision from Phase 1).

Two real defects were found that should block sign-off:

1. `JalaliDateField.to_internal_value` (backend) does not catch every exception type that malformed input can raise, so a non-string, non-null payload (e.g. an integer or list) turns into an unhandled 500 instead of the mandated `ValidationError` — this is exactly the failure mode the module's own docstring warns against.
2. `LocaleSync.tsx` (frontend) has an effect-ordering race: on the very first authenticated load where the server's saved locale differs from the client's pre-login guess, the "server→client" and "client→server" effects both fire off the *same* stale render's `locale` closure, causing a spurious PATCH that writes the wrong (pre-sync) locale back to the server before a corrective PATCH re-sends the right one. Under real network conditions the two requests are not guaranteed to resolve in order, so the wrong value can persist.

Three additional Warnings (a dead/no-op conditional in `SignupPage.tsx`, a header-merging footgun in `apiFetch`, and a static a11y label on `LanguageToggle`) should also be fixed.

## Critical Issues

### CR-01: `JalaliDateField`/`jalali_str_to_gregorian` can still 500 on non-string input

**File:** `backend/apps/core/dates.py:24-26` and `backend/apps/core/serializer_fields.py:16-22`

**Issue:** `jalali_str_to_gregorian` calls `value.split("-")` unconditionally. DRF's `Field.run_validation()` intercepts an explicit JSON `null` before `to_internal_value` is ever called (since `allow_null` defaults to `False`, DRF raises its own `ValidationError` for `null` — that specific case is safe). However, DRF does **not** validate the *type* of a present, non-null value before handing it to `to_internal_value`. Any other non-string JSON value — an integer, float, bool, list, or dict — reaches `jalali_str_to_gregorian(data)` directly, and `.split("-")` on any of those raises `AttributeError`, which is not in `JalaliDateField.to_internal_value`'s `except (ValueError, TypeError)` clause. That `AttributeError` propagates out of the serializer and becomes an unhandled 500, precisely the outcome this module's own docstring says callers must prevent ("never let it propagate as a 500").

Reproduction: `JalaliDateField().to_internal_value(20260101)` or `.to_internal_value(["2026", "01", "01"])` both raise `AttributeError`, uncaught.

This field isn't wired into a live endpoint yet in this phase, but it's shipped as reusable infrastructure for later phases (per its own docstring), so the gap will surface as a real production 500 the first time a client sends a malformed (non-string) value for a Jalali-backed field.

**Fix:**
```python
# backend/apps/core/dates.py
def jalali_str_to_gregorian(value: str) -> dt.date:
    if not isinstance(value, str):
        raise TypeError(f"Expected a 'YYYY-MM-DD' string, got {type(value).__name__}")
    year, month, day = (int(p) for p in value.split("-"))
    j = jdatetime.date(year, month, day)
    return j.togregorian()
```
This makes the existing `except (ValueError, TypeError)` in `JalaliDateField.to_internal_value` sufficient without widening the except clause to swallow unrelated `AttributeError`s elsewhere. Add a regression test mirroring `test_esfand_30_rejected_in_non_leap_year` but with a non-string payload (e.g. `field.to_internal_value(20260101)` must raise `serializers.ValidationError`, not `AttributeError`).

### CR-02: `LocaleSync` effect race writes the stale (pre-sync) locale back to the server

**File:** `frontend/src/features/locale/LocaleSync.tsx:23-44`

**Issue:** The two `useEffect`s both depend on `locale` and read `lastServerValue.current` as a shared mutable ref. On the first render where `data` becomes available after authentication (client `locale` is still the pre-login guess, e.g. `"en"`, server's saved value is `"fa"`):

1. Effect 1 runs first (declared first): it sees `lastServerValue.current === null`, sets `lastServerValue.current = "fa"`, and — since `data.locale !== locale` — calls `setLocale("fa")` (a state update that is *not* applied synchronously within this same effect pass).
2. Effect 2 runs immediately after, in the **same** commit, using the **same render's** `locale` closure, which is still `"en"` (React does not re-render mid-effect-flush). Its guard evaluates: `lastServerValue.current ("fa") !== null` → true, `lastServerValue.current ("fa") !== locale ("en")` → true. So it fires, setting `lastServerValue.current = "en"` (overwriting the value Effect 1 just set) and calling `updateSettings.mutate({ locale: "en" })` — sending the *stale, pre-sync* locale back to the server.
3. Only on the *next* render (once `setLocale("fa")` has actually applied) does Effect 2 fire again with the corrected value and PATCH `"fa"`.

The end result is two outbound PATCH requests fired back-to-back (`en` then `fa`) where only one (`fa`) was ever correct. Because these are independent `fetch` calls with no ordering guarantee (retries, connection reuse, backend latency), the `en` write is not guaranteed to resolve before the `fa` write — under adverse timing the server can be left holding the *wrong* locale, silently overwriting the user's real saved preference, and nothing in the current code will notice or self-correct (the "sync from server" effect only runs once per authenticated session, guarded by `lastServerValue.current === null`).

This is a genuine data-integrity bug in the D-03 two-way sync, not just an extra network call — it is deterministically reproducible any time a returning authenticated user's saved server locale differs from whatever locale the browser is showing pre-login (e.g., a different device, or a fresh session where the browser's language-detector guessed differently than the account's saved preference).

**Fix:** Collapse the two effects into one, so the "just synced from server" case can never immediately re-trigger a client→server write within the same effect pass:
```tsx
const syncingFromServer = useRef(false);

useEffect(() => {
  if (status === "authenticated" && data && lastServerValue.current === null) {
    lastServerValue.current = data.locale;
    if (data.locale !== locale) {
      syncingFromServer.current = true;
      setLocale(data.locale);
    }
    return;
  }
  if (status !== "authenticated") {
    lastServerValue.current = null;
    return;
  }
  if (syncingFromServer.current) {
    // This render is the one applying the server value we just set above;
    // don't treat it as a user-initiated change.
    syncingFromServer.current = false;
    lastServerValue.current = locale;
    return;
  }
  if (lastServerValue.current !== null && lastServerValue.current !== locale) {
    lastServerValue.current = locale;
    updateSettings.mutate({ locale });
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [status, data, locale, setLocale]);
```
Add a test asserting the PATCH mock is called with `{ locale: "fa" }` exactly once (not `{ locale: "en" }` then `{ locale: "fa" }`) when the server locale differs from the pre-login client guess.

## Warnings

### WR-01: `SignupPage.tsx` has a dead ternary that never differentiates error copy

**File:** `frontend/src/features/auth-shell/SignupPage.tsx:22`
**Issue:** `setError(result.reason === "network" ? t("common:genericError") : t("common:genericError"))` — both branches resolve to the identical translation key. This makes the conditional meaningless dead code and means a genuine validation rejection (duplicate email, weak password, etc., `reason: "rejected"`) shows the same generic "something went wrong" copy as a network failure, with no user-facing signal about *why* signup failed. No `auth:signupError` (or similar) key exists anywhere in the locale files, confirming this was never wired up.
**Fix:** Add a distinct i18n key for the rejected case and use it:
```tsx
setError(result.reason === "network" ? t("common:genericError") : t("auth:signupError"));
```
with `"signupError": "Couldn't create your account. Please check your details and try again."` added to both `en/auth.json` and `fa/auth.json`.

### WR-02: `apiFetch`'s header merge silently drops non-plain-object headers

**File:** `frontend/src/lib/api/client.ts:16-24`
**Issue:** `withAuth` does `headers: { ...(init.headers ?? {}), "Content-Type": "application/json", ... }`. Object-spreading a `Headers` instance (or an array of `[key, value]` tuples, both valid `RequestInit["headers"]` shapes per the `fetch` spec) does not iterate its entries — it copies zero own-enumerable properties — so any caller that passes `new Headers({...})` would have those headers silently disappear with no error. Currently no caller in this codebase does this, but the function's public type signature (`init: RequestInit`) advertises support for all three header shapes, so this is a latent correctness trap for the next caller.
**Fix:** Normalize with `new Headers(init.headers)` first:
```ts
const withAuth = (token: string | null): RequestInit => {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return { ...init, credentials: "include", headers };
};
```

### WR-03: `LanguageToggle`'s group `aria-label` doesn't describe the control

**File:** `frontend/src/features/locale/LanguageToggle.tsx:15`
**Issue:** `<ToggleButtonGroup ... aria-label={t("common:languageToggle.tooltipToEnglish")}>` always announces "Switch to English" to screen-reader users as the label for the *entire* group, regardless of which language is currently active — including when English is already selected and "Switch to English" is a nonsensical description of the group. This is a static, action-specific string being misused as a generic group label.
**Fix:** Add a neutral group-level label (e.g. `common:languageToggle.groupLabel` = "Language") and use that instead of reusing one of the two per-button tooltip strings.

---

_Reviewed: 2026-07-12T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
