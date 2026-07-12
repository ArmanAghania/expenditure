---
phase: 03-accounts-categories
plan: 04
subsystem: ui
tags: [react, mui, react-hook-form, tanstack-query, vitest]

# Dependency graph
requires:
  - phase: 03-accounts-categories
    provides: "useAccounts.ts TanStack Query hooks over /api/accounts/ (Plan 03-03), formatMoney/CURRENCY_DECIMAL_PLACES (Plan 03-02)"
provides:
  - "AccountsPage.tsx -- the full create/view/edit/archive/unarchive Accounts screen (ACCT-01/02/03), not yet routed"
  - "frontend/src/lib/currency/currencyOptions.ts -- single-source CURRENCY_OPTIONS array, reused by SettingsPage.tsx and AccountsPage.tsx"
affects: [03-05-categories-page, 03-06-router-wiring]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Dialog-scoped useForm reset-on-open pattern: one useForm instance, reset() called with either empty defaults (create) or the selected row's current values (edit) at the moment the dialog opens, gating the primary button on isDirty (edit) vs. required-field presence (create)"
    - "Snackbar action must live on the Alert child, not the Snackbar itself, when Snackbar is given a custom Alert child (MUI only renders Snackbar's own `action` prop through its default SnackbarContent renderer, which is bypassed once `children` is supplied)"

key-files:
  created:
    - frontend/src/lib/currency/currencyOptions.ts
    - frontend/src/features/accounts/AccountsPage.tsx
    - frontend/src/features/accounts/AccountsPage.test.tsx
  modified:
    - frontend/src/features/settings/SettingsPage.tsx

key-decisions:
  - "CURRENCY_OPTIONS hoisted to frontend/src/lib/currency/currencyOptions.ts with labelKeys still pointing at settings:currency* i18n keys (not duplicated into the accounts namespace) -- single source of truth for both the option array and its translated labels, per D-02"
  - "Archive/Unarchive/Undo have zero confirmation dialogs (per D-04/UI-SPEC T-03-11) -- archive shows a Snackbar with an inline Undo action button that calls useUnarchiveAccount().mutateAsync(id) directly; a direct Unarchive row action shows a distinct 'Account restored' Snackbar with no Undo"
  - "Opening balance field is rendered `disabled` in edit mode (client-side defense-in-depth per threat T-03-10), paired with helper text explaining why -- the actual tamper-resistance is Plan 03-01's server-side strip of opening_balance from PATCH payloads"

requirements-completed: [ACCT-01, ACCT-02, ACCT-03]

# Metrics
duration: 8min
completed: 2026-07-13
---

# Phase 3 Plan 04: AccountsPage — List, Add/Edit Dialog, Archive/Unarchive Summary

**The first real CRUD screen in the app: `AccountsPage.tsx` (create/view/edit/archive/unarchive accounts, empty state, Show-archived toggle) built on Plan 03-03's `useAccounts` hooks and Plan 03-02's `formatMoney`, plus a shared `CURRENCY_OPTIONS` module eliminating the duplication `03-PATTERNS.md` flagged.**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-07-13T00:29:00+03:30 (approx)
- **Completed:** 2026-07-13T00:36:13+03:30
- **Tasks:** 2
- **Files modified:** 4 (3 created, 1 modified)

## Accomplishments
- `frontend/src/lib/currency/currencyOptions.ts`: single-source `CURRENCY_OPTIONS` array, now imported by both `SettingsPage.tsx` and `AccountsPage.tsx` — no second copy of the 4-option currency list anywhere in the codebase.
- `AccountsPage.tsx`: empty state with centered CTA; active-account list sorted alphabetically with currency `Chip` + `formatMoney()`-formatted balance; "Show archived accounts" `Switch` revealing archived rows at 0.6 opacity with an "Archived" `Chip` below a `Divider`; Add/Edit Account `Dialog` (Opening balance disabled + helper text on edit, create gated on name+currency+valid-amount, edit gated on `isDirty`); Archive action (no confirmation, Snackbar with inline Undo); direct Unarchive action (distinct "Account restored" Snackbar, no Undo); Opening Balance input normalized via `toEnglishDigits()` on every keystroke.
- 8/8 new `AccountsPage.test.tsx` cases pass; 68/68 full frontend suite green (no regressions); `tsc --noEmit` clean.

## Task Commits

Each task committed atomically; Task 2 followed the RED → GREEN TDD gate sequence:

1. **Task 1: Extract shared `CURRENCY_OPTIONS` module** - `e33ef15` (refactor)
2. **Task 2 (RED): failing `AccountsPage.test.tsx`** - `b3348fa` (test)
   **Task 2 (GREEN): `AccountsPage.tsx` implementation** - `303b060` (feat)

**Plan metadata:** (this commit, docs: complete plan)

_No REFACTOR commit was needed — the first working GREEN implementation already satisfied every acceptance criterion cleanly._

## Files Created/Modified
- `frontend/src/lib/currency/currencyOptions.ts` - single-source `CURRENCY_OPTIONS` array (code + settings:currency* labelKey pairs)
- `frontend/src/features/settings/SettingsPage.tsx` - now imports `CURRENCY_OPTIONS` instead of declaring it locally; no other behavior change
- `frontend/src/features/accounts/AccountsPage.tsx` - the full Accounts list/dialog/archive screen
- `frontend/src/features/accounts/AccountsPage.test.tsx` - 8 tests covering empty state, sorted list + formatting, archived toggle, create flow, edit flow (read-only opening balance + dirty gate), archive+Undo, direct unarchive, Persian-digit normalization

## Decisions Made
- Followed the plan's `<action>` verbatim for Task 1 (hoist `CURRENCY_OPTIONS`, keep `labelKey`s pointing at `settings:currency*`).
- For Task 2, used a single `useForm<AccountFormValues>` instance for both create and edit, calling `reset()` with the appropriate defaults at dialog-open time rather than mounting/unmounting two separate forms — matches `SettingsPage.tsx`'s established dirty-gate pattern most directly.
- Modeled Snackbar feedback as one `{ open, kind, accountId? }` state object (`kind: "saved" | "saveError" | "archived" | "restored"`) rather than four separate booleans, keeping the single `<Snackbar>`/`<Alert>` pair from `SettingsPage.tsx`'s pattern intact while supporting the Undo action's need to know which account ID to unarchive.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Snackbar's inline Undo action never rendered**
- **Found during:** Task 2, GREEN implementation — the "archives an account... shows an Undo action" test failed with the Undo button not found in the DOM.
- **Issue:** MUI's `Snackbar` only renders its own `action` prop through the default `SnackbarContent` renderer; once a custom `children` element (the `Alert`) is supplied, `Snackbar`'s `action` prop is silently ignored.
- **Fix:** Moved the conditional Undo `Button` from `Snackbar`'s `action` prop to `Alert`'s own `action` prop (which `Alert` does support and render inline).
- **Files modified:** `frontend/src/features/accounts/AccountsPage.tsx`
- **Verification:** "archives an account immediately... shows an Undo action that unarchives it" test now passes; full 8/8 suite green.
- **Committed in:** `303b060` (Task 2 GREEN commit)

**2. [Rule 1 - Bug] Test queries didn't match MUI's actual rendered markup**
- **Found during:** Task 2, GREEN implementation — 3 tests initially failed against a correct implementation.
- **Issue:** MUI `Switch`'s underlying `<input>` renders `role="switch"`, not the generic `role="checkbox"` the test initially assumed; and `TextField`'s `required` prop appends a visible (non-`aria-hidden`-excluded from label text) `" *"` suffix to the associated `<label>`, so an exact-anchored regex (`/^name$/i`) never matched the real accessible name (`"Name *"`).
- **Fix:** Updated `AccountsPage.test.tsx` to query the Show-archived control via `getByRole("switch", ...)` and the Name field via an un-anchored `/^name/i` regex — no implementation change needed, since the component's actual accessibility markup was already correct.
- **Files modified:** `frontend/src/features/accounts/AccountsPage.test.tsx`
- **Verification:** all 8 tests pass; behavior itself (switch toggles archived visibility, name field accepts input) was never wrong, only the test's query selectors.
- **Committed in:** `303b060` (Task 2 GREEN commit)

---

**Total deviations:** 2 auto-fixed (1 Rule 1 bug in the component, 1 Rule 1 test-query correction)
**Impact on plan:** No impact on functionality or scope — both fixes were necessary to make the plan's own specified behavior (Undo action, Show-archived toggle, Name field) actually pass against the real MUI-rendered DOM, not deviations from the plan's intent.

## Issues Encountered
None beyond the two auto-fixes above.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- `AccountsPage.tsx` is fully built and tested but **not yet routed** — Plan 03-06 is responsible for wiring `/accounts` into `Router.tsx` and the AppBar hamburger menu (per this plan's own objective statement and `03-PATTERNS.md`'s file classification).
- `CURRENCY_OPTIONS` now has exactly one declaration in the codebase (`frontend/src/lib/currency/currencyOptions.ts`), ready for Plan 03-05's `CategoriesPage.tsx` to reuse if it needs a currency picker (it does not, per `03-UI-SPEC.md` — categories have no currency field).
- No blockers for Wave 3's sibling plan (03-05, `CategoriesPage.tsx`) or Wave 4's final wire plan (03-06).

---
*Phase: 03-accounts-categories*
*Completed: 2026-07-13*

## Self-Check: PASSED

All 3 created files (`currencyOptions.ts`, `AccountsPage.tsx`, `AccountsPage.test.tsx`) plus the modified `SettingsPage.tsx` verified present on disk with expected content; all 3 task commit hashes (`e33ef15`, `b3348fa`, `303b060`) verified present in git history via `git log --oneline --all`.
