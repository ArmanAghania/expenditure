---
phase: 06-cheques-recurring-bills-installments
plan: 09
subsystem: frontend-cheques-screen
tags: [react, mui, tabs, react-hook-form, vitest, cheques, fsm-transition, d-04, d-09]

# Dependency graph
requires:
  - phase: 06-cheques-recurring-bills-installments
    plan: 08
    provides: "MarkCashedPaidDialog (shared D-02/D-12 confirm dialog) mounted via source={type:'cheque',cheque} for the Cash quick action"
  - phase: 06-cheques-recurring-bills-installments
    plan: 07
    provides: "useCheques typed hooks — useChequesQuery(filters)/useCreateCheque/useUpdateCheque/useDeleteCheque + useBounceCheque/useCancelCheque; Cheque/ChequeDirection/ChequeStatus types; ApiMutationError 409 surface"
  - phase: 06-cheques-recurring-bills-installments
    plan: 06
    provides: "cheques i18n namespace (statuses, transitions, confirm, empty states, invalidTransition) + dashboard toPayee/fromPayer keys"
  - phase: 04-transactions-transfers
    provides: "AddTransactionDialog conventions (RHF dirty-gating, amountPatternFor unsigned, toEnglishDigits, dateObjectToApi/apiToDateObject, useCalendarConfig); AccountsPage feature-screen skeleton (Snackbar state machine, delete+Undo, distinct states)"
provides:
  - "ChequesPage — the /cheques management screen (Issued/Received Tabs + in-tab status filter + color-coded 4-state rows + pending-only Cash/Bounce/Cancel + delete+Undo + four distinct states); route/nav wiring lands in 06-12"
  - "AddChequeDialog — add/edit cheque dialog (direction toggle locked in edit, all §3b fields, no FSM-state field)"
  - "ChequeTransitionDialog — the neutral-button bounce/cancel terminal-transition confirm with 409 refetch handling"
affects: [06-12]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Tabs-split feature screen (repo's first Tabs use): the direction (Issued/Received) is the tab, the FSM state is an in-tab Select filter, and the query is scoped by direction ONLY so the page can distinguish a direction-empty list from a filtered-empty list (two distinct empty states, UI-SPEC §3d)"
    - "Pending-only transition actions: Cash/Bounce/Cancel render only for status==='pending' (the FSM is terminal); Cash opens the shared MarkCashedPaidDialog, Bounce/Cancel open the neutral confirm dialog — no transition ever PATCHes status directly"
    - "Delete-with-Undo carries the ORIGINAL cheque object in the Snackbar state so Undo re-creates it verbatim via useCreateCheque (deletion is genuinely re-creatable, unlike a terminal transition which has no Undo)"

key-files:
  created:
    - frontend/src/features/cheques/AddChequeDialog.tsx
    - frontend/src/features/cheques/ChequeTransitionDialogs.tsx
    - frontend/src/features/cheques/ChequesPage.tsx
    - frontend/src/features/cheques/ChequesPage.test.tsx
  modified: []

key-decisions:
  - "The status filter is applied CLIENT-SIDE (query scoped by direction only) precisely so 'No issued/received cheques yet' (direction-empty) and 'No cheques match this status' + Clear filter (filtered-empty) are two structurally-distinct empty states, per UI-SPEC §3d 'never share copy'"
  - "Bounce/Cancel confirm buttons are variant='contained' (primary/neutral), never the destructive error color — a terminal FSM transition destroys no data (UI-SPEC Notes #5 + the color contract); grep-verified color=\"error\" appears ONLY on the Bounced status chip, never on a button"
  - "AddChequeDialog holds NO FSM-state field at all (grep 'status' = 0) — the lifecycle is server-controlled via the transition @actions only (T-06-25); direction is disabled in edit because it drives the cash->expense/income wiring"
  - "The Cash quick action MOUNTS the shared 06-08 MarkCashedPaidDialog with source={type:'cheque',cheque} rather than reimplementing the confirm flow; onError('invalidTransition') triggers refetch() + the refresh copy (T-06-26)"

requirements-completed: []

# Metrics
duration: ~20min
completed: 2026-07-17
---

# Phase 6 Plan 09: Cheques Management Screen Summary

**Built the `/cheques` management screen (UI-SPEC §3): a repo-first `Tabs` split of Issued/Received with an in-tab status `Select` filter, color-coded 4-state status chips (Pending neutral / Cashed success-outlined / Bounced error-outlined / Cancelled de-emphasized), the add/edit `AddChequeDialog` (direction toggle locked in edit, all §3b fields, zero FSM-state control), the neutral-button `ChequeTransitionDialog` bounce/cancel terminal confirms with 409-refetch handling, delete-with-Undo, and the pending-only "Cash" quick action that MOUNTS the shared 06-08 `MarkCashedPaidDialog` via `source={type:'cheque',cheque}`. All four distinct states — including two structurally-distinct empty states (direction-empty vs filtered-empty). 7/7 vitest green, tsc clean.**

## Performance

- **Duration:** ~20 min
- **Completed:** 2026-07-17
- **Tasks:** 2
- **Files created:** 4 (3 components + 1 test); **modified:** 0

## Accomplishments

- **AddChequeDialog.tsx + ChequeTransitionDialogs.tsx (Task 1):**
  - `AddChequeDialog` mirrors `AddTransactionDialog` verbatim — RHF + dirty-gating, currency-aware unsigned amount (`dir="ltr"`, `toEnglishDigits`, `amountPatternFor(currency,"unsigned")`, `<bdi>` currency adornment), calendar-boundary date picker (`useCalendarConfig` → `dateObjectToApi`/`apiToDateObject`), and a `ToggleButtonGroup` for **Direction** (Issued/Received) `disabled={isEditMode}`. Fields per §3b: counterparty (label flips Payee/Payer by direction), amount, currency `Select` (`CURRENCY_OPTIONS`), due date (default today), linked account (**required for Issued, optional for Received**), cheque number (`dir="ltr"`), bank name, note (max 500). **No FSM-state field** — targets `useCreateCheque`/`useUpdateCheque`; `onSaved`/`onError` bubble to the page Snackbar.
  - `ChequeTransitionDialog` is a single parameterized (`kind: "bounce" | "cancel"`) confirmation `Dialog` — the §3c copy, a **neutral** confirm button (never destructive-red), calling `useBounceCheque`/`useCancelCheque`; on success `onDone(kind)`, on a 409/`invalid_transition` `onInvalidTransition()` (page refetches), else `onError()`. Cancel's dismiss reads "Keep cheque" to defuse the "Cancel cancels the cancel" ambiguity. No Undo (terminal edge).
- **ChequesPage.tsx + ChequesPage.test.tsx (Task 2):**
  - `Container maxWidth="md"`, heading + accent "Add cheque" CTA (space-between), a `Tabs` bar (Issued/Received), and an in-tab status `Select` (All/Pending/Cashed/Bounced/Cancelled). Query scoped by direction via `useChequesQuery({direction})`, status filtered client-side.
  - Row: status chip at logical start, counterparty "To {{payee}}"/"From {{payer}}", secondary line (due date in `calendar_pref` · `formatMoney` amount, neutral · cheque number · bank when present), plus the persistent Attention follow-up caption on a bounced cheque. Transition actions render **only for `status==='pending'`**: "Cash" (outlined accent → `MarkCashedPaidDialog`), "Bounce"/"Cancel" (neutral text → confirm dialog); always-present Edit + Delete icons.
  - Delete → immediate delete + Snackbar "Cheque deleted" + accent Undo (re-creates from the captured original). Cash/transition success → success Snackbar; a 409 shows the invalidTransition refresh copy + `refetch()`.
  - Four distinct states: loading `CircularProgress`, error `Alert`, **two** empty states (direction-empty "No issued/received cheques yet." vs filtered-empty "No cheques match this status." + "Clear filter"), populated rows.
  - 7 vitest tests (hooks + child dialogs mocked): both tabs render; a pending cheque shows Cash/Bounce/Cancel while a cashed one shows none (Cashed chip instead); Cash opens `MarkCashedPaidDialog` with a `{type:'cheque'}` source; Bounce opens the neutral confirm with `data-kind="bounce"`; delete calls the hook + surfaces Undo; and the direction-empty vs filtered-empty copies render distinctly (driving the real `Select` state).

## Task Commits

1. **Task 1 — AddChequeDialog + ChequeTransitionDialogs:** `3782210` (feat)
2. **Task 2 — ChequesPage + test:** `cb10d63` (feat)

## Verification

- `npm run test -- ChequesPage` — **7/7 green**.
- `npx tsc --noEmit` — **clean** (0 errors).
- Task 1 greps: `ToggleButtonGroup`=4 (≥1 ✓); `disabled={isEditMode`=3 (≥1 ✓); `status` in AddChequeDialog=**0** (✓ no FSM-state field, T-06-25); `color="error"` in ChequeTransitionDialogs=**0** (✓ neutral buttons); `useBounceCheque|useCancelCheque`=3 (≥2 ✓).
- Task 2 greps: `Tabs|Tab `=6 (≥1 ✓); `MarkCashedPaidDialog`=3 (≥1 ✓); `formatMoney`=2 (≥1 ✓); `color="success"`=1 (cashed chip ✓) AND `color="error"`=1 (bounced chip ✓, never a button).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `transactions:currencyLabel` i18n key does not exist**
- **Found during:** Task 1 (writing AddChequeDialog's currency label).
- **Issue:** The plan/analog implied a `transactions:currencyLabel` key, but the transactions namespace has no bare "Currency" label (only `sameCurrencyHelper`/`noSameCurrencyAccountHelper`).
- **Fix:** Used the existing `accounts:currencyFieldLabel` ("Currency", both locales) — the same reused label AccountsPage renders. No new key added (matching 06-06's "only reuse, don't duplicate" contract).
- **Files modified:** frontend/src/features/cheques/AddChequeDialog.tsx
- **Committed in:** `3782210`

**2. [Rule 3 - Blocking] Comment tripped the `color="error"` = 0 acceptance grep + wrong icon import path**
- **Found during:** Task 1/2 verification (acceptance greps + tsc).
- **Issue:** (a) A ChequeTransitionDialogs comment literally spelled `color="error"` while explaining the button is NOT that color, so the "zero" acceptance grep returned 1 (same class as 06-08's deviation). (b) `@mui/icons-material/DeleteOutline` is not a valid module path — the repo uses `DeleteOutlined`.
- **Fix:** Reworded the comment to "the destructive error color" (no literal attribute) so the grep is genuinely 0 and the neutral-button guarantee still reads clearly; switched the delete icon to `DeleteOutlinedIcon` (the path `TransactionsPage` uses).
- **Files modified:** frontend/src/features/cheques/ChequeTransitionDialogs.tsx, frontend/src/features/cheques/ChequesPage.tsx
- **Committed in:** `3782210` (comment) / `cb10d63` (icon)

**3. [Rule 3 - Blocking] `accounts:deleteTooltip` does not exist**
- **Found during:** Task 2 (row Edit/Delete tooltips).
- **Issue:** AccountsPage has `editTooltip` but no `deleteTooltip` (it uses archive, not delete). The reused "Edit / Delete" tooltip pair lives in the transactions namespace.
- **Fix:** Used `transactions:editTooltip`/`transactions:deleteTooltip` (both "Edit"/"Delete", reused per the UI-SPEC Copywriting Contract).
- **Files modified:** frontend/src/features/cheques/ChequesPage.tsx
- **Committed in:** `cb10d63`

**Total deviations:** 3 blocking-fix reconciliations (all i18n-key / import-path corrections against the real codebase). No scope creep; no architectural changes; no new i18n keys introduced.

## Threat Model Coverage

- **T-06-25** (UI exposing an FSM-state edit control): `AddChequeDialog` has **no state field at all** (`grep 'status' = 0`); the lifecycle changes only via the transition `@actions` (server-enforced FSM). The dialog never PATCHes status.
- **T-06-26** (acting on a concurrently-changed cheque): every transition/cash path surfaces a 409/`invalid_transition` as the "This cheque's status has already changed. Refreshing…" Snackbar and calls `refetch()`, so a stale row corrects itself — via the shared `MarkCashedPaidDialog`'s `onError('invalidTransition')` and `ChequeTransitionDialog`'s `onInvalidTransition`.

No new threat surface beyond the plan's `<threat_model>` — this is a client screen over the already-owner-scoped, 409-mapped 06-04/06-07 endpoints and adds no trust boundary.

## Known Stubs

None. The screen is fully wired to live hooks and the shared confirm dialog. Route + nav wiring is a documented phase boundary (06-12), not a stub.

## Requirements

**CHEQ-01/CHEQ-02/CHEQ-03 left Pending** in REQUIREMENTS.md, matching every prior Phase-6 plan's precedent: this plan lands the Cheques UI, but the requirements are marked Complete only once the screen is routed/nav-wired and the phase is live-verified end-to-end in 06-12.

## Next Phase Readiness

- 06-12 can mount `<ChequesPage />` at the `ProtectedRoute`-gated `/cheques` and add the "Cheques" nav item (`common:chequesMenuItem` already exists from 06-06). No props required.
- The screen already consumes the shared `MarkCashedPaidDialog` and the typed transition hooks; the balance-invalidation discipline (accounts/transactions keys) rides along from 06-07 automatically on a successful cash.

## Self-Check: PASSED

- All 4 created files verified present on disk (`AddChequeDialog.tsx`, `ChequeTransitionDialogs.tsx`, `ChequesPage.tsx`, `ChequesPage.test.tsx`).
- Task commits `3782210` (Task 1) and `cb10d63` (Task 2) verified in git history.
- 7/7 vitest + tsc clean re-confirmed; all acceptance greps meet their thresholds.

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
