---
phase: 04-transactions-transfers-income-reporting
plan: 07
subsystem: frontend-transactions-ui
tags: [react, mui, react-hook-form, react-multi-date-picker, jalali, dialog, tdd]
requires:
  - "04-02: apiDate.ts (dateObjectToApi / apiToDateObject) + transactions i18n namespace"
  - "04-05: useTransactions mutation hooks (create/update transaction + transfer), Account.current_balance?: string"
  - "04-06: backend delivers current_balance on every Account path (D-02)"
  - "Phase 3: formatMoney/CURRENCY_DECIMAL_PLACES, AccountsPage dialog conventions, toEnglishDigits"
provides:
  - "AddTransactionDialog.tsx — D-08's single type-adaptive create/edit dialog (Expense/Income/Transfer toggle, exact UI-SPEC §2e field matrix), ready for TransactionsPage (04-09) to mount"
  - "amountPatternFor(currency, sign) hoisted into lib/money/formatMoney.ts — signed (AccountsPage-identical) and unsigned (transaction wire) variants, contract for 04-09's FilterBar"
  - "Accounts screen now renders current_balance (live D-02 ledger balance) via formatMoney; Account.current_balance tightened to required"
  - "ApiMutationError shape on transfer mutation failures (status + parsed body) for field-level 400 mapping"
affects:
  - "04-09: TransactionsPage mounts AddTransactionDialog via its props contract; FilterBar imports amountPatternFor"
  - "04-08: delete/undo flows share the same mutation hooks whose transfer errors now carry status/body"
tech-stack:
  added: []
  patterns:
    - "First real react-multi-date-picker consumer: DatePicker inside RHF Controller, calendar/locale from useCalendarConfig(calendar_pref from the user-settings query), submit via dateObjectToApi, prefill via apiToDateObject (Pattern 6 / Pitfall 6)"
    - "wireAmountToInput: signed wire magnitude -> unsigned input string with trailing fractional zeros trimmed (string ops only, no numeric coercion)"
    - "Structural prevention over validation: To-account picker filtered to same-currency active siblings minus the From account; backend 400 codes still mapped to field-level copy as defense-in-depth"
key-files:
  created:
    - frontend/src/features/transactions/AddTransactionDialog.tsx
    - frontend/src/features/transactions/AddTransactionDialog.test.tsx
  modified:
    - frontend/src/lib/money/formatMoney.ts
    - frontend/src/lib/money/formatMoney.test.ts
    - frontend/src/features/accounts/AccountsPage.tsx
    - frontend/src/features/accounts/AccountsPage.test.tsx
    - frontend/src/lib/api/useAccounts.ts
    - frontend/src/lib/api/useTransactions.ts
    - frontend/src/lib/api/useTransactions.test.ts
decisions:
  - "Edit-mode amount prefill trims trailing fractional zeros from the signed wire value ('-5000.000' -> '5000') so the prefill itself satisfies the per-currency unsigned pattern (IRR allows 0 places) -- otherwise every untouched IRR edit would be invalid"
  - "Archived '(Archived)'-labeled edit-mode options implemented for accounts and income sources only: Category has no is_archived field in the current model (UI-SPEC §4 note), so the category picker lists all categories of the active type"
  - "Edit-mode primary button gated on !isDirty AND required-field validity (spec says dirty-gated; validity added so a dirtied-but-emptied form can't submit)"
  - "Transfer mutation errors enriched with status + parsed body (ApiMutationError) so the dialog's same_account/currency_mismatch mapping actually fires in production, not just against mocked rejections"
metrics:
  duration: "~14 min"
  completed: "2026-07-13"
  tasks: 2
  tests-added: 29
  tests-total-frontend: 162
---

# Phase 4 Plan 07: Add/Edit Transaction Dialog + Live Balances Summary

**One-liner:** D-08's single type-adaptive Add/Edit Transaction dialog — Expense/Income/Transfer toggle, exact §2e field matrix, the repo's first real react-multi-date-picker wired through dateObjectToApi (Jalali-picked date provably submits as Gregorian ISO), unsigned per-currency amount validation, structural same-currency To-account filtering, and pair-level transfer editing — plus `amountPatternFor` hoisted to the money lib and the Accounts screen switched to live D-02 `current_balance`; 13 new dialog tests, 162/162 frontend suite green.

## What Was Built

### Task 1 — amountPatternFor hoist + current_balance on the Accounts screen (`46894d6`)
- `amountPatternFor(currency, sign = "signed")` exported from `lib/money/formatMoney.ts`: "signed" is behavior-identical to AccountsPage's former inline version (including the zero-places `^-?\d+$` branch); "unsigned" drops the sign for transaction amounts (wire is positive + `kind`, Pitfall 5). 15 new table-driven tests.
- `AccountsPage.tsx`: inline helper deleted, lib import added, row balance render switched from `opening_balance` to `current_balance` — the Accounts screen now reflects the live ledger (D-02). No other behavior changed.
- `AccountsPage.test.tsx`: every fixture supplies `current_balance`; the balance-render test uses a fixture where `current_balance` ("1250.00") ≠ `opening_balance` ("1000.00") and asserts `$1,250.00` renders while `$1,000.00` appears nowhere. The stateful POST mock derives a created account's `current_balance` from its `opening_balance` (fresh account, no transactions).
- `useAccounts.ts`: `current_balance?: string` tightened to required `current_balance: string` (04-05's deliberate deferral, closed in the planned order: fixtures first, then the type).

### Task 2 — AddTransactionDialog (TDD: RED `f648ace`, GREEN `7e985ca`)
- **Toggle + field matrix:** exclusive `ToggleButtonGroup` (DOM order Expense/Income/Transfer, default Expense, disabled in edit mode). Expense: account + expense-category + amount + date + note. Income: + income source, income-category (D-04: BOTH category and source required before submit enables). Transfer: from/to accounts, no category/source. Switching preserves amount/date/note and resets the type-scoped category.
- **Date (Pattern 6, first real picker consumer):** `DatePicker` inside an RHF `Controller`, `calendar`/`locale` from `useCalendarConfig(calendar_pref)` (settings query, locale-derived fallback pre-load), default today. Submit converts via `dateObjectToApi`; edit prefills via `apiToDateObject`. The submit test uses the live-verified pair Jalali 1404-01-01 ↔ Gregorian 2025-03-21 against a REAL DateObject (only the popup UI is test-doubled), proving the conversion actually runs (T-04-21).
- **Amount:** unsigned, `dir="ltr"` + `inputMode="decimal"`, `toEnglishDigits` on every change (T-04-20), validated with `amountPatternFor(currency, "unsigned")` + string-level zero rejection (`amountMustBePositive`), currency-code end-adornment (`<bdi>`-wrapped) following the selected/From account.
- **Same-currency transfer UX (§2e):** To options = active accounts with the From account's currency, minus the From account (IRR/IRR/USD fixture test: From=A offers exactly [B]); persistent `sameCurrencyHelper`; disabled + `noSameCurrencyAccountHelper` when no sibling exists; changing From clears To. Backend `same_account`/`currency_mismatch` 400s map to field-level copy via the enriched error body.
- **Edit modes:** expense/income rows PATCH by id with the toggle locked; transfer pairs (via `transferLegs`) derive From from the negative leg and To from the positive leg by amount sign (not array order) and save the full body through `useUpdateTransfer` with the pair's `transfer_group`. Save is dirty-gated. Amount prefills as the unsigned, zero-trimmed magnitude.
- **Archived entities (D-05):** hidden from create-mode pickers; a referenced-but-archived account/source in edit mode stays selectable labeled `Name (Archived)` (reusing `accounts:archivedChip`).
- **Feedback contract:** success → `onSaved("transactionSaved"|"transferSaved")` + `onClose`; failure → `onError(...)` — the page owns the Snackbar (04-09).

## Verification Results

- `vitest run src/features/accounts src/lib/money` — 45/45; `vitest run src/features/transactions/AddTransactionDialog.test.tsx` — 13/13
- Full frontend suite — 162/162 (24 files); `tsc --noEmit` clean throughout (including between Task 1's fixture update and type tightening)
- Acceptance greps: no `const amountPatternFor` in AccountsPage.tsx (import-only, ×2 usages); `current_balance` in the row render; `current_balance: string` (required) in useAccounts.ts; `dateObjectToApi` ×3 and `ToggleButtonGroup` ×3 in the dialog; `new Date(` ×0; no `parseFloat`/`Number(` on any value in the dialog (the sole prior grep hit was a doc comment, reworded); dialog 562 lines (min 200 met)
- All six must-have truths hold: type-adaptive matrix (tested per type), same-currency To filtering (fixture-exact), Gregorian-only submitted date (known-pair proof), unsigned/LTR/normalized/per-currency amount, D-04 dual income requirement, Accounts screen rendering current_balance via formatMoney

## TDD Gate Compliance

Task 2: RED `f648ace` (suite fails — unresolved `./AddTransactionDialog` import, the expected reason) → GREEN `7e985ca` (13/13 passing on the first run). Gate sequence intact. Task 1 was a non-TDD refactor/wire task per the plan.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] Transfer mutation errors carried no status/body, so the plan's 400→field-error mapping could never fire in production**
- **Found during:** Task 2 (GREEN — the dialog's catch block reads `err.body` to map `same_account`/`currency_mismatch`, but 04-05's hooks throw bare `new Error(...)`, discarding the response)
- **Fix:** `useCreateTransfer`/`useUpdateTransfer` now throw an `ApiMutationError` (Error + `status` + parsed `body`, exported type). New hook test asserts the rejected error matches `{ status: 400, body: { detail: "same_account" } }`.
- **Files modified:** frontend/src/lib/api/useTransactions.ts, frontend/src/lib/api/useTransactions.test.ts
- **Commit:** `7e985ca`

**2. [Rule 1 - Bug] Edit-mode amount prefill would fail its own per-currency validation**
- **Found during:** Task 2 (RED design — wire amounts arrive at full storage precision, e.g. IRR `"-5000.000"`, but IRR's unsigned pattern allows 0 decimal places, so a raw magnitude prefill would invalidate every untouched IRR edit)
- **Fix:** `wireAmountToInput()` strips the sign and trims trailing fractional zeros (`"-5000.000"` → `"5000"`, `"2500.000"` → `"2500"`) — string operations only, no numeric coercion. Asserted by both edit-mode tests.
- **Files modified:** frontend/src/features/transactions/AddTransactionDialog.tsx
- **Commit:** `7e985ca`

### Scope notes (not deviations)

- The behavior spec's "archived account/category/source" edit-mode rule is implemented for accounts and income sources; `Category` has no `is_archived` field in the current model (UI-SPEC §4 states this explicitly), so there is no archived-category case to handle.
- The dialog is deliberately unmounted — plan 04-09 (TransactionsPage) mounts it via the props contract, per this plan's stated output.

## Known Stubs

None — the dialog is fully wired to the live 04-05 mutation hooks, the 04-02 date boundary, and the real i18n namespace; no placeholder data or copy exists. (It has no consumer yet by design — 04-09 mounts it.)

## Threat Flags

None — all surface touched maps to the plan's threat model: T-04-20 (unsigned pattern + digit normalization, test-asserted), T-04-21 (single dateObjectToApi submit boundary, known-pair test), T-04-22 (client validation is UX-only; serializers enforce — accepted per plan). The `ApiMutationError` body exposure is client-side display of same-origin API responses the user already receives, not a new trust boundary.

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 | `46894d6` | feat(04-07): hoist amountPatternFor to money lib, show live balances (D-02) |
| 2 (RED) | `f648ace` | test(04-07): failing AddTransactionDialog behavior tests |
| 2 (GREEN) | `7e985ca` | feat(04-07): implement D-08 type-adaptive transaction dialog |

## Self-Check: PASSED

- FOUND: frontend/src/features/transactions/AddTransactionDialog.tsx
- FOUND: frontend/src/features/transactions/AddTransactionDialog.test.tsx
- FOUND: frontend/src/lib/money/formatMoney.ts (amountPatternFor exported)
- FOUND commit: 46894d6
- FOUND commit: f648ace
- FOUND commit: 7e985ca
- STATE.md/ROADMAP.md untouched (orchestrator-owned); working tree clean apart from this SUMMARY

---
*Phase: 04-transactions-transfers-income-reporting*
*Completed: 2026-07-13*
