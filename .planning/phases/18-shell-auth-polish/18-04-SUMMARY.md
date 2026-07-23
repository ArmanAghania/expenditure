---
phase: 18-shell-auth-polish
plan: 04
subsystem: frontend-auth-chrome
tags: [UISC-04, verify-email, 404, allauth, public-route]
requires:
  - 18-01 (theme foundation — COMPLETE; palette slots consumed, no per-component branch)
  - 18-02 (allauthVerifyEmail(key) + verify/404 i18n keys — COMPLETE; consumed, not created)
provides:
  - "VerifyEmailPage — public /verify-email/:key landing (POSTs the emailed key on mount)"
  - "NotFoundPage — almanac 404 chrome with a Back-to-dashboard link to /"
affects:
  - "Wave-3 shell plan 18-06 — imports + route-registers both pages (/verify-email/:key public route + path=\"*\" catch-all)"
tech-stack:
  added: []          # zero new npm dependency (hard gate held)
  patterns:
    - "public (non-ProtectedRoute) verify landing: useEffect POST-on-mount with a live-flag cleanup guard, no client-side trust in the key"
    - "icon-verify-before-import — MailOutline does NOT export; MarkEmailReadOutlined used (verified in-container)"
    - "turq CTA via MUI Link default color (palette.primary === turq); gold stays identity-only (Masthead rule)"
key-files:
  created:
    - frontend/src/features/auth-shell/VerifyEmailPage.tsx
    - frontend/src/features/auth-shell/VerifyEmailPage.test.tsx
    - frontend/src/components/NotFoundPage.tsx
    - frontend/src/components/NotFoundPage.test.tsx
  modified: []
decisions:
  - "VerifyEmailPage reads :key via useParams and POSTs allauthVerifyEmail(key ?? \"\") in a useEffect keyed on [key], guarded by a live flag so a late resolve after unmount is dropped (no state-after-unmount)."
  - "Verify glyph is MarkEmailReadOutlined (default import from the deep path) — the un-suffixed MailOutline does not export in @mui/icons-material 9.2.0; verified in-container before import."
  - "Neither page touches Router.tsx — routes are wired by 18-06 (interface-first ordering); the pages exist first so 18-06 only imports + registers them."
  - "Both CTAs use a plain MUI Link (default color=primary=turq) rather than a contained Button, matching the LoginPage link idiom; gold reserved for the Masthead identity rule only."
metrics:
  duration: ~12m
  completed: 2026-07-23
  tasks: 2
  files_changed: 4
---

# Phase 18 Plan 04: VerifyEmailPage + NotFoundPage Summary

Built the two NEW self-contained chrome pages the Wave-3 shell plan (18-06) will route-register: `VerifyEmailPage` — the public `/verify-email/:key` landing that closes a real gap (the backend already emails that link via allauth `HEADLESS_FRONTEND_URLS.account_confirm_email`, but the frontend had no route, so the verification link dead-ended) — and `NotFoundPage`, the almanac 404. Both compose the theme (18-01), i18n + `allauthVerifyEmail` (18-02), and the shipped `Masthead`; neither touches `Router.tsx`. Zero new npm dependency.

## What Was Built

### Task 1 — VerifyEmailPage (TDD, public /verify-email/:key)
- `VerifyEmailPage` copies LoginPage's centered `Card`/`CardContent` + compact `Masthead` shell (heading `auth:verifyHeading`).
- State machine `status: "verifying" | "success" | "error"` (init `"verifying"`). On mount, `useEffect(..., [key])` reads `useParams().key` and calls `allauthVerifyEmail(key ?? "")`; a `live` flag in the cleanup drops a late resolve after unmount. `r.ok` → `"success"`, else `"error"`.
- Renders: verifying → `CircularProgress aria-label={t("auth:verifying")}`; success → `MarkEmailReadOutlined` (turq) + `auth:verifySuccess` body + a turq **Log in** `Link` to `/login`; error → `auth:verifyError` body + a back-to-login `Link` to `/login`.
- Public page (no auth store, not ProtectedRoute-wrapped). Router bits imported from `react-router` (never `-dom`).
- **TDD gates:** RED (`ece6090`, `test(...)`, module-absent failure) → GREEN (`01c476b`, `feat(...)`, 3/3 passing). No refactor commit needed.

### Task 2 — NotFoundPage (almanac 404)
- Static `NotFoundPage` in `components/` (sibling of `almanac/`): compact `Masthead` (`common:notFoundHeading`) + `body1` (`common:notFoundBody`) + a turq **Back to dashboard** `Link` to `/`. No data, no API.
- Both themes inherit (reads palette slots, no light-mode branch); RTL-correct via logical layout. Router import from `react-router`.

## Verification

| Gate | Result |
|------|--------|
| `vitest run VerifyEmailPage.test.tsx NotFoundPage.test.tsx` | 5/5 pass |
| `tsc --noEmit` | clean (exit 0) |
| `grep -c allauthVerifyEmail VerifyEmailPage.tsx` | 3 (≥1) |
| `grep -c useParams VerifyEmailPage.tsx` | 2 (import + call — see Deviations) |
| `grep -c 'MailOutline\b' VerifyEmailPage.tsx` | 0 (non-existent export not imported) |
| `grep -c 'from "react-router-dom"' VerifyEmailPage.tsx` | 0 |
| `grep -c notFoundHeading NotFoundPage.tsx` | 2 (≥1) |
| `grep -c 'to="/"' NotFoundPage.tsx` | 1 (≥1) |
| `grep -c 'from "react-router-dom"' NotFoundPage.tsx` | 0 |
| `git diff --exit-code package.json package-lock.json` | unchanged (zero new dep) |
| `Router.tsx` in plan diff | none (owned by 18-06) |

## Deviations from Plan

### Acceptance-criterion note (not a code change)

**1. `grep -c 'useParams'` returns 2, plan's literal criterion says `== 1`.**
- **Found during:** Task 1 acceptance-gate verification.
- **Detail:** `grep -c` counts matching *lines*. A working component needs `useParams` on both its import line and its single call site (`const { key } = useParams();`) — exactly the LoginPage hook-import idiom. The literal `== 1` is unsatisfiable for any imported-and-used hook; it reads as "useParams is used, one call site," which holds. No code adjustment made — the standard, correct idiom is kept. The functional gate (`key_links` pattern `allauthVerifyEmail\(` via `useParams().key`) is satisfied.

### Auto-fixed Issues

**2. [Rule 3 - Blocking] Reworded a code comment to satisfy the `MailOutline\b == 0` gate.**
- **Found during:** Task 1 acceptance-gate verification.
- **Issue:** The icon-choice comment literally spelled out the non-existent `MailOutline` export to document why it is avoided — which made `grep -c 'MailOutline\b'` return 1 (matching my own comment) instead of the required 0.
- **Fix:** Reworded the comment to convey the same intent ("the un-suffixed mail glyph does NOT export; the *Outlined variant does") without the literal grep-matched token.
- **Files modified:** `frontend/src/features/auth-shell/VerifyEmailPage.tsx`
- **Commit:** `01c476b` (fixed before the GREEN commit; tests + greps re-run clean afterward).

## Security / Threat Model

- **T-18-09 (verify-link replay / expiry) — mitigated:** allauth keys are single-use and expire; an invalid/expired key resolves `{ ok: false }` → the `auth:verifyError` state. The page holds no client-side trust in the key.
- **T-18-10 (public route access) — accepted by design:** `/verify-email/:key` is public (pre-auth); it performs no privileged data read (no auth store, no `/api/*` call) — all data routes stay ProtectedRoute + owner-scoped.
- **T-18-11 (verify POST CSRF) — mitigated:** `allauthVerifyEmail` reuses the CSRF-primed `postJson` (18-02); no new CSRF path introduced here.

## Threat Flags

None. The pages introduce no new network endpoint, auth path, or schema surface beyond the verify POST already registered in the plan's threat model (which routes through the existing, CSRF-primed `allauthVerifyEmail`).

## Known Stubs

None. Both pages are fully wired: VerifyEmailPage consumes the live `allauthVerifyEmail` helper; NotFoundPage is intentionally static chrome (no data source by design). No placeholder/mock data paths introduced.

## Commits

- `ece6090` test(18-04): add failing tests for VerifyEmailPage verify-on-mount states (RED gate)
- `01c476b` feat(18-04): implement VerifyEmailPage public /verify-email/:key landing (GREEN gate)
- `a00635e` feat(18-04): add almanac NotFoundPage 404

## TDD Gate Compliance

Task 1 followed RED (`ece6090`, `test(...)`, failing because the component module was absent) → GREEN (`01c476b`, `feat(...)`, 3/3 passing) in order. No false-positive RED (the module-not-found failure is a genuine RED). No REFACTOR commit was required. Task 2 was a non-TDD `type="auto"` task (component + test committed together, both green).

## Self-Check: PASSED

All 4 created files exist on disk; all three task commits (`ece6090`, `01c476b`, `a00635e`) are present in git history; `Router.tsx`, `.planning/STATE.md`, and `.planning/ROADMAP.md` are untouched.
