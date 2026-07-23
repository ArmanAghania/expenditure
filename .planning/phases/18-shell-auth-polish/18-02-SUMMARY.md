---
phase: 18-shell-auth-polish
plan: 02
subsystem: frontend-auth-i18n
tags: [FIX-01, UISC-04, allauth, i18n, csrf]
requires:
  - 18-01 (theme foundation — COMPLETE; file-disjoint, built independently)
provides:
  - "LoginResult 'unverified-email' reason (three-way login classification)"
  - "allauthVerifyEmail(key) CSRF-primed verify-landing helper"
  - "shell i18n keys: nav aria + 404 (common), FIX-01 + verify copy (auth), en/fa"
affects:
  - Wave-2 LoginPage FIX-01 inline alert + resend affordance (consumes reason + auth keys)
  - Wave-2 /verify-email/:key route (consumes allauthVerifyEmail + verify keys)
  - Wave-2 nav rail / 404 chrome (consumes common keys)
tech-stack:
  added: []          # zero new npm dependency (hard gate held)
  patterns:
    - "envelope-tolerant flows parse (data.data.flows vs data.flows) with Array.isArray guard"
    - "verify_email flow-id-specific match (never flows.length > 0 — Pitfall 1)"
    - "resend = re-call allauthLogin (no backend change, no non-existent supports-resend flag, no resend endpoint)"
key-files:
  created: []
  modified:
    - frontend/src/lib/api/allauthClient.ts
    - frontend/src/lib/api/allauthClient.test.ts
    - frontend/src/i18n/locales/en/common.json
    - frontend/src/i18n/locales/fa/common.json
    - frontend/src/i18n/locales/en/auth.json
    - frontend/src/i18n/locales/fa/auth.json
decisions:
  - "Unverified-email detected by matching a flow with id==='verify_email' specifically, envelope-tolerant across data.flows / data.data.flows — never flows.length>0 (the unauthenticated envelope always also carries login/signup flows)."
  - "Resend implemented as a re-call of allauthLogin (allauth auto-sends at login); NO backend change, NO ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND flag, NO /auth/email/verify/resend endpoint."
  - "allauthVerifyEmail reuses the existing postJson → ensureCsrfCookie + X-CSRFToken path — no second CSRF path (mitigates T-18-04)."
metrics:
  duration: ~15m
  completed: 2026-07-23
  tasks: 2
  files_changed: 6
---

# Phase 18 Plan 02: allauth FIX-01 client + shell i18n Summary

Extended the django-allauth headless client so a login failing because the email is unverified is distinguished from wrong credentials (FIX-01), added the `allauthVerifyEmail(key)` verify-landing helper the Wave-2 `/verify-email/:key` route will consume, and front-loaded all non-settings shell i18n keys (nav aria + 404 in `common`, FIX-01 + verify copy in `auth`, en/fa) so Wave-2 screen plans only consume keys — zero backend change, zero new npm dependency.

## What Was Built

### Task 1 — FIX-01 reason branch + allauthVerifyEmail (TDD)
- `LoginResult` extended to `{ ok: true } | { ok: false; reason: "unverified-email" | "invalid-credentials" | "network" }`.
- `allauthLogin` now, after the existing `{ok:true}` success path, parses an **envelope-tolerant** flows array (`data.data.flows` → `data.flows` → `[]`, each `Array.isArray`-guarded) and returns `reason:"unverified-email"` only when a flow with `id === "verify_email"` is present; otherwise `reason:"invalid-credentials"`. The `catch` → `network` path is unchanged.
- `allauthVerifyEmail(key)` added, mirroring `allauthSignup`'s try/catch shape: POSTs `/auth/email/verify` with `{ key }` through the existing CSRF-primed `postJson`, returning `{ ok: res.ok }`, `{ ok: false }` on throw.
- RED committed first (`00de2a2`, 5 failing tests), then GREEN (`131d7c2`, all 12 passing). No refactor commit needed.
- Test coverage (6 net-new cases): success, nested-envelope unverified, login/signup-only flows staying invalid-credentials (Pitfall 1), top-level un-nested `flows` unverified, login network throw, and `allauthVerifyEmail` POST-shape / non-ok / throw.

### Task 2 — Shell i18n keys (en/fa)
- `common.json` (+6, both locales): `primaryNavLabel`, `openNavDrawer`, `closeNavDrawer`, `notFoundHeading`, `notFoundBody`, `backToDashboard`.
- `auth.json` (+8, both locales): `emailUnverified`, `resendVerification`, `resendSuccess`, `resendError`, `verifyHeading`, `verifying`, `verifySuccess`, `verifyError`.
- ZWNJ (U+200C) preserved exactly in the Persian strings that need it (`notFoundBody` → جابه‌جا, `verifySuccess` → می‌توانید). en/fa key parity holds for both namespaces.

## Verification

| Gate | Result |
|------|--------|
| `vitest run src/lib/api/allauthClient.test.ts` | 12/12 pass |
| `tsc --noEmit` | clean (exit 0) |
| `grep -c 'unverified-email' allauthClient.ts` | 2 (≥2) |
| `grep -c 'verify_email' allauthClient.ts` | 4 (≥1) |
| `grep -c 'postJson("/auth/email/verify"' allauthClient.ts` | 1 (==1) |
| `grep -c 'SUPPORTS_RESEND\|email/verify/resend' allauthClient.ts` | 0 (==0) |
| common en new-key count | 6 (==6) |
| auth en new-key count | 8 (==8) |
| en/fa parity (common + auth) | "parity ok" |
| `git diff --exit-code package.json package-lock.json` | unchanged (zero new dep) |
| backend files in plan diff | none |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Reworded a code comment to satisfy the SUPPORTS_RESEND==0 grep gate**
- **Found during:** Task 1 acceptance-gate verification.
- **Issue:** The initial explanatory comment literally spelled out `ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND` and `/auth/email/verify/resend` to document that neither is used — which made the `grep -c 'SUPPORTS_RESEND\|email/verify/resend'` gate (and threat T-18-05, which requires ==0) return 2 instead of 0.
- **Fix:** Reworded the comment to convey the same intent ("no non-existent supports-resend allauth setting flag; no separate code-only resend endpoint") without the literal grep-matched tokens.
- **Files modified:** `frontend/src/lib/api/allauthClient.ts`
- **Commit:** `131d7c2` (fixed before the GREEN commit was made; tests re-run green afterward).

## Security / Threat Model

- **T-18-04 (CSRF on verify POST) — mitigated:** `allauthVerifyEmail` reuses `postJson` → `ensureCsrfCookie` + `X-CSRFToken`; no second CSRF path.
- **T-18-05 (spoof via non-existent resend flag / code-only endpoint) — mitigated:** grep-gated to 0; resend routes back through `allauthLogin`, preserving allauth's send-cooldown + login rate limit.
- **T-18-03 (account enumeration) — accepted (unchanged):** the unverified signal only surfaces after a valid password reaches the `verify_email` pending stage; wrong password stays generic `invalid-credentials`.

## Known Stubs

None. This plan delivers pure client logic + i18n data that Wave-2 screens will consume; no placeholder data paths introduced.

## Commits

- `00de2a2` test(18-02): add failing tests for FIX-01 unverified-email branch + allauthVerifyEmail (RED gate)
- `131d7c2` feat(18-02): distinguish unverified-email login + add allauthVerifyEmail (FIX-01) (GREEN gate)
- `aa32197` feat(18-02): add shell i18n keys — nav aria + 404 (common) and FIX-01 + verify (auth), en/fa

## TDD Gate Compliance

Task 1 followed RED (`00de2a2`, `test(...)`) → GREEN (`131d7c2`, `feat(...)`) in order; a passing-test-before-implementation false start did not occur (the login/signup-only-flows case passed at RED because it correctly defaults to the pre-existing `invalid-credentials` path, which is expected — not a skipped RED). No REFACTOR commit was required.

## Self-Check: PASSED

All 6 modified source files and the SUMMARY exist on disk; all three task commits (00de2a2, 131d7c2, aa32197) are present in git history.
