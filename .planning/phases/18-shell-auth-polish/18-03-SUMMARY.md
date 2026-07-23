---
phase: 18-shell-auth-polish
plan: 03
subsystem: frontend-auth-shell
tags: [FIX-01, UISC-04, allauth, login, masthead, i18n]
requires:
  - 18-01 (almanac theme mode — COMPLETE; provides palette.gold consumed by Masthead)
  - 18-02 (allauthClient reason union + auth i18n keys — COMPLETE; consumed verbatim)
provides:
  - "LoginPage FIX-01 three-way reason UI: warning Alert + inline Resend (unverified) / garnet error (invalid-creds) / generic (network)"
  - "Inline Resend affordance that re-calls allauthLogin (auto-resend, no backend change) with success/error Snackbar toast"
  - "Both auth headings (Login + Signup) re-skinned to the almanac Masthead"
affects:
  - "Closes FIX-01 — the single functional change of Phase 18"
  - "Auth screens now render the almanac identity band; both remain in the browser-UAT scope (UIQA-02/UAT-01)"
tech-stack:
  added: []          # zero new npm dependency (hard gate held)
  patterns:
    - "resend = re-call allauthLogin(email,password) — no SUPPORTS_RESEND flag, no /resend endpoint, no backend change"
    - "unverified-email split from invalid-credentials at the LoginResult.reason boundary (18-02)"
    - "Snackbar+Alert resend toast mirrors the SettingsPage success/error idiom"
    - "auth-shell test renders wrapped in ThemeProvider(createAppTheme) so Masthead's palette.gold resolves"
key-files:
  created: []
  modified:
    - frontend/src/features/auth-shell/LoginPage.tsx
    - frontend/src/features/auth-shell/LoginPage.test.tsx
    - frontend/src/features/auth-shell/SignupPage.tsx
    - frontend/src/features/auth-shell/SignupPage.test.tsx
decisions:
  - "Resend re-calls allauthLogin (allauth auto-sends the verification email at login); NO ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND flag, NO dedicated resend endpoint, NO backend change — resolving Open Q1 in favour of the client-only path already shipped by 18-02."
  - "Resend counts as success when the re-login returns ok OR reason==='unverified-email' (the account is still pending, so the resend was accepted); only a hard failure/throw shows the error toast."
  - "Unverified state is a separate boolean from the garnet `error` string, so the warning Alert and the wrong-creds error Alert are mutually exclusive and never both render."
  - "auth-shell test renders now wrap in ThemeProvider(createAppTheme('ltr')) — required because Masthead reads theme.palette.gold, which the bare i18n+router render lacked."
metrics:
  duration: ~12m
  completed: 2026-07-23
  tasks: 2
  files_changed: 4
---

# Phase 18 Plan 03: LoginPage FIX-01 + auth Masthead re-skin Summary

Shipped FIX-01, the single functional change of Phase 18: `LoginPage` now splits the previously-collapsed login failure into three `reason` states — an **unverified email** raises a distinct `warning` Alert (`auth:emailUnverified`) with an **inline Resend** action that re-calls `allauthLogin` (allauth auto-resends at login, no backend touch), toasts the result, and disables itself in flight; **wrong credentials** keep the existing garnet `error` Alert; a **network** failure gets the generic copy. The user always stays on the page. Both auth headings (`LoginPage` + `SignupPage`) are re-skinned from `Typography variant="h4"` to the almanac `Masthead`. Zero new npm dependency, zero backend change.

## What Was Built

### Task 1 — LoginPage FIX-01 reason branch + inline Resend + toast (TDD)
- Replaced the single `error` string with `error` (garnet/generic path) + `unverified: boolean` (warning path) + `resending: boolean` + a `toast: {open, severity}` state.
- `onSubmit` now branches on `!loginResult.ok`: `reason === "unverified-email"` → `setUnverified(true)`; else `setError(reason === "network" ? common:genericError : auth:authError)`. The `{ok:true}` happy path (JWT bridge `POST /api/auth/token/` with the `X-CSRFToken: getCsrfToken()` header → `setAuthenticated` → `navigate("/settings")`) is preserved verbatim.
- Unverified renders `<Alert severity="warning">` with the Resend `Button` in the Alert `action` slot, `disabled={resending}`. `onResend` re-calls `allauthLogin(email, password)`, sets a success toast when the re-login is `ok` or still `unverified-email`, an error toast otherwise, and always clears `resending`.
- Added a `Snackbar` + `Alert` for the resend result (mirrors SettingsPage's Snackbar idiom, `autoHideDuration={4000}`), copy from `auth:resendSuccess` / `auth:resendError`.
- Heading re-skinned to `<Masthead title={t("auth:loginHeading")} />`; CTA stays `variant="contained"` (turq). `dir="ltr"` inputs, `submitting` disable, and the signup `Link` preserved.
- RED committed first (`89dfb0a`, 4 failing new tests), then GREEN (`a848fa7`, all 7 passing). No refactor commit needed.
- Test coverage (5 net-new cases): unverified → warning Alert + Resend + stays; invalid-credentials → garnet error (asserts `MuiAlert-colorError`, not the warning); network → generic; Resend re-calls `allauthLogin` with the same creds + success toast + disabled-in-flight; unverified-then-successful re-login still runs the JWT bridge + navigate.

### Task 2 — SignupPage almanac re-skin (no behavior change)
- Replaced `Typography variant="h4"` heading with `<Masthead title={t("auth:signupHeading")} />`; dropped the now-unused `Typography` import (the footer link's `Typography` wrapper became a `Box`).
- `allauthSignup`, the signup→`/login` navigation, `dir="ltr"` inputs, and all state/behavior untouched. CTA stays `variant="contained"` (turq).

## Verification

| Gate | Result |
|------|--------|
| `vitest run src/features/auth-shell/LoginPage.test.tsx` | 7/7 pass |
| `vitest run src/features/auth-shell/SignupPage.test.tsx` | 3/3 pass |
| `vitest run src/features/auth-shell/` (both) | 10/10 pass |
| `tsc --noEmit` | clean (exit 0) |
| `grep -c 'emailUnverified' LoginPage.tsx` | 1 (≥1) |
| `grep -c 'severity="warning"' LoginPage.tsx` | 1 (≥1) |
| `grep -c 'resendVerification' LoginPage.tsx` | 1 (≥1) |
| `grep -c 'SUPPORTS_RESEND\|email/verify/resend' LoginPage.tsx` | 0 (==0) |
| `grep -c '/api/auth/token/' LoginPage.tsx` | 1 (==1, JWT bridge preserved) |
| `grep -c 'Masthead' SignupPage.tsx` | 2 (≥1) |
| `grep -c 'allauthSignup' SignupPage.tsx` | 2 (≥1, behavior preserved) |
| `git diff --exit-code package.json package-lock.json` | unchanged (zero new dep) |
| backend files across plan commits | 0 |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] auth-shell test renders needed a ThemeProvider for Masthead's `palette.gold`**
- **Found during:** Task 1 GREEN (LoginPage) and Task 2 (SignupPage) — the first test run crashed inside `Masthead` at `theme.palette.gold.main` because the pre-existing renders wrapped only `I18nextProvider` + `MemoryRouter`, with no MUI theme.
- **Issue:** `Masthead` reads `theme.palette.gold.main`; MUI's default theme has no `gold` slot, so every render threw once the heading became a Masthead.
- **Fix:** Wrapped both `renderPage` helpers in `<ThemeProvider theme={createAppTheme("ltr")}>` (the same idiom other almanac-primitive page tests use, e.g. `AchievementsPage.test.tsx`).
- **Files modified:** `frontend/src/features/auth-shell/LoginPage.test.tsx`, `frontend/src/features/auth-shell/SignupPage.test.tsx`
- **Commits:** `a848fa7` (LoginPage), `ca5bc07` (SignupPage).

**2. [Rule 1 - Bug] Corrected the Alert severity class assertion in the tests**
- **Found during:** Task 1 GREEN — the first pass asserted `MuiAlert-standardError` / `MuiAlert-standardWarning`.
- **Issue:** Under the almanac theme the Alert emits split classes `MuiAlert-colorError` / `MuiAlert-colorWarning` + `MuiAlert-standard`, not the combined `standardError`/`standardWarning`, so the assertions failed against a correctly-rendered component.
- **Fix:** Asserted `MuiAlert-colorError` (invalid-creds) and `MuiAlert-colorWarning` (unverified) — the severity-specific class that actually distinguishes the two Alerts.
- **Files modified:** `frontend/src/features/auth-shell/LoginPage.test.tsx`
- **Commit:** `a848fa7`.

### Note on the UI-SPEC's SUPPORTS_RESEND wording
18-UI-SPEC §FIX-01 (drafted before Open Q1 was resolved) mentions enabling `ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND=True` as a backend settings touch. This was **superseded** by 18-02's VERIFIED resolution: resend is a plain re-call of `allauthLogin` with zero backend change, and the acceptance gate (`grep 'SUPPORTS_RESEND\|email/verify/resend' == 0`) enforces the no-flag path. This plan followed 18-02 and the plan's explicit "Do NOT touch the backend or add any settings flag." No deviation of intent — recording it so the SPEC/impl divergence is traceable.

## Security / Threat Model

- **T-18-06 (mail-bombing via Resend) — mitigated:** Resend re-POSTs `allauthLogin` → governed by allauth's login rate limit + email send-cooldown; the Resend button is `disabled={resending}` in flight. No custom endpoint bypasses those limits.
- **T-18-07 (account enumeration via the warning Alert) — accepted (unchanged):** the warning only surfaces after a valid password reaches the `verify_email` pending stage (classified in 18-02); wrong password stays the generic garnet error.
- **T-18-08 (JWT-bridge CSRF) — mitigated:** the `/api/auth/token/` bridge keeps its `X-CSRFToken: getCsrfToken()` header, preserved verbatim (grep-gated `== 1`).

## Threat Flags

None — no new network endpoint, auth path, file access, or schema surface introduced beyond the existing allauth login POST and the preserved JWT bridge.

## Known Stubs

None. FIX-01 wires real behavior end-to-end (three-way reason branch + working Resend re-call + toast); no placeholder/mock data paths introduced.

## Commits

- `89dfb0a` test(18-03): add failing tests for FIX-01 unverified-email warning + inline Resend (RED gate)
- `a848fa7` feat(18-03): FIX-01 three-way login reason branch + inline Resend (GREEN gate)
- `ca5bc07` feat(18-03): re-skin SignupPage heading to almanac Masthead (no behavior change)

## TDD Gate Compliance

Task 1 followed RED (`89dfb0a`, `test(...)`) → GREEN (`a848fa7`, `feat(...)`) in order. At RED, 4 of the 5 new/modified assertions failed as expected; the pre-existing `dir=ltr` and happy-path tests stayed green because Task 1 preserves that behavior verbatim — not a skipped RED. No REFACTOR commit was required. Task 2 is a presentational re-skin (no `tdd` flag); its existing SignupPage tests were kept green.

## Self-Check: PASSED

All 4 modified source files exist on disk; all three task commits (89dfb0a, a848fa7, ca5bc07) are present in git history; both auth-shell test files pass (10/10) and `tsc --noEmit` is clean.
