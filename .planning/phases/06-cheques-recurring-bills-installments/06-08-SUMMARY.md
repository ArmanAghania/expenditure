---
phase: 06-cheques-recurring-bills-installments
plan: 08
subsystem: frontend-shared-dialog
tags: [react, react-hook-form, mui, dialog, tdd, vitest, d-02, d-12, income-source, fsm-transition]

# Dependency graph
requires:
  - phase: 06-cheques-recurring-bills-installments
    plan: 07
    provides: "useCashCheque({id,payload}) / usePayOccurrence({id,payload}) transition hooks; ConfirmedCashPayload/ConfirmedPayPayload types; ApiMutationError ({status,body}) on 409"
  - phase: 06-cheques-recurring-bills-installments
    plan: 06
    provides: "cheques:confirm.* dialog i18n keys (titleCashed/titlePayment/createIncomeSource/primaryPayment/primaryDeposit/…) + reused transactions:* field labels"
  - phase: 04-transactions-transfers
    provides: "AddTransactionDialog conventions (RHF, amountPatternFor unsigned, toEnglishDigits, dateObjectToApi/apiToDateObject, useCalendarConfig); useIncomeSources query + create path"
provides:
  - "MarkCashedPaidDialog — the shared D-02/D-12 confirm dialog consumed by the Cheques screen, Recurring screen, and Dashboard (06-09/10/11); records a cashed cheque or paid occurrence via the atomic transition endpoint"
  - "MarkCashedPaidSource discriminated union ({type:'cheque',cheque} | {type:'occurrence',occurrence,item}) — the stable component API the three Wave-6 screens pass"
affects: [06-09, 06-10, 06-11]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Confirm-dialog-over-transition-endpoint: a DISTINCT component from AddTransactionDialog that reuses its field idioms but POSTs the confirmed payload to the cash/pay @action (never the transactions collection) so the backend creates+links+transitions in one atomic call (D-01/T-06-22)"
    - "Source-discriminated prefill: a {type} union drives currency, category polarity (received cheque = income, else expense), and which fields prefill vs. stay user-picked — one dialog, three field matrices"
    - "Inline income-source create via a Select sentinel MenuItem (CREATE_INCOME_SOURCE): on select, create the payer then merge it into a local createdSources list so it is selectable+displayed immediately, before the invalidated query refetches"

key-files:
  created:
    - frontend/src/features/shared/MarkCashedPaidDialog.tsx
    - frontend/src/features/shared/MarkCashedPaidDialog.test.tsx
  modified: []

key-decisions:
  - "The dialog POSTs to the transition endpoint only (useCashCheque→/cheques/{id}/cash/, usePayOccurrence→/occurrences/{id}/pay/) — grep-verified zero references to the transactions collection endpoint, closing the two-request race (T-06-22, D-01 atomicity)"
  - "Received cheque = income: category picker switches to income categories AND a required income_source is collected, prefilled by case-insensitive payer-name match, with an inline Create '{{payer}}' affordance reusing the owned income-source create path (D-12, T-06-23)"
  - "A 409 (or body.detail==='invalid_transition') calls onError('invalidTransition') and closes so the caller re-syncs the list with the 'status has already changed. Refreshing…' copy (T-06-24); any other error calls onError('recordError') and keeps the dialog open for a retry"
  - "Occurrence account is NOT prefilled — the RecurringItem type (06-07) carries no linked account, so the user picks it; amount/category/date still prefill from the occurrence+item. Documented rather than inventing a field the data layer doesn't provide"

requirements-completed: []

# Metrics
duration: ~14min
completed: 2026-07-17
---

# Phase 6 Plan 08: Shared Mark-Cashed / Mark-Paid Confirmation Dialog Summary

**Built `MarkCashedPaidDialog` — the phase's core cross-feature interaction (UI-SPEC §5): a single shared, prefilled-yet-editable confirm dialog that turns a tracked cheque or occurrence into a real ledger Transaction by POSTing the user-confirmed payload to the atomic transition endpoint (`useCashCheque` → `/cheques/{id}/cash/`, `usePayOccurrence` → `/occurrences/{id}/pay/`) and NEVER to the transactions collection (D-01/D-02). It reuses AddTransactionDialog's RHF + currency-aware unsigned-amount + calendar-boundary date-picker idioms, collects a required inline-creatable income source for received cheques (D-12), and surfaces a 409 `invalid_transition` with the refetch copy (D-01/D-12). TDD, 10/10 vitest green, tsc clean.**

## Performance

- **Duration:** ~14 min
- **Completed:** 2026-07-17
- **Tasks:** 1 (TDD)
- **Files created:** 2 (component + test); **modified:** 0

## Accomplishments

- **MarkCashedPaidDialog.tsx (Task 1, TDD):** A distinct-from-AddTransactionDialog confirm dialog driven by a `MarkCashedPaidSource` discriminated union. Derives currency, direction, and category polarity from the source:
  - **Issued cheque → expense:** title "Record cashed cheque", prefills amount (unsigned/trimmed) + linked account + due date, requires a user-picked expense category, primary "Record payment".
  - **Received cheque → income (D-12):** switches to income categories, shows a **required** income-source Select prefilled to the payer-name match, else an inline "Create '{{payer}}'" MenuItem that creates the source and selects it immediately; primary "Record deposit".
  - **Occurrence → expense:** title "Record payment", prefills the item's category + the occurrence's expected amount + due date; primary "Record payment".
  - **Submit** posts `{id, payload}` to `useCashCheque`/`usePayOccurrence` (the transition endpoint), calls `onRecorded(sourceType)` + `onClose` on success; on a 409/`invalid_transition` calls `onError("invalidTransition")` + closes for a refetch, otherwise `onError("recordError")` and stays open.
  - Primary button disabled until every required field is valid (account + category + valid positive amount + date, plus income source for received cheques).
- **MarkCashedPaidDialog.test.tsx:** 10 tests covering the six required behaviors — issued/received cheque + occurrence prefill & titles, income-source required+prefilled+inline-create, the exact cash/pay payload asserted (and the other hook proven un-called), 409 → `invalidTransition`, non-409 → `recordError`, and required-field gating. The transaction hooks are deliberately NOT mocked; instead the tests assert only the cash/pay hooks are invoked, proving the transactions collection is never touched.

## Task Commits

1. **Task 1 — MarkCashedPaidDialog (TDD):** RED `4cca153` (test) → GREEN `a2d7508` (feat)

## Verification

- `npx vitest run MarkCashedPaidDialog.test.tsx` — **10/10 green**.
- `npx tsc --noEmit` — **clean** (0 errors).
- Acceptance greps on `MarkCashedPaidDialog.tsx`: `useCashCheque|usePayOccurrence` = 6 (≥2 ✓); `/api/transactions/` = **0** (✓ D-02 atomicity); `income_source|incomeSource|income source` = 16 (≥1 ✓ D-12); `409|invalidTransition|invalid_transition` = 5 (≥1 ✓).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Test asserted a non-unique "Record payment" text**
- **Found during:** Task 1 GREEN (first test run: 9/10, occurrence-title assertion failed).
- **Issue:** In the occurrence case both the DialogTitle and the primary button read "Record payment", so `getByText(/record payment/i)` matched two elements and threw.
- **Fix:** Targeted the title via `getByRole("heading", { name: /record payment/i })`. Test-precision only; component unchanged.
- **Files modified:** frontend/src/features/shared/MarkCashedPaidDialog.test.tsx
- **Committed in:** `a2d7508`

**2. [Rule 3 - Blocking] Component comment tripped the `/api/transactions/` = 0 acceptance grep + an unused test import failed tsc**
- **Found during:** Task 1 verification (tsc + acceptance greps).
- **Issue:** (a) A doc comment literally spelled the transactions collection path, so the "zero references" acceptance grep returned 1; (b) an unused `fireEvent` import made `tsc --noEmit` fail (TS6133).
- **Fix:** Reworded the comment to "the transactions collection endpoint" (no literal path) so the grep is genuinely 0 and the D-02 guarantee still reads clearly; removed the unused import.
- **Files modified:** frontend/src/features/shared/MarkCashedPaidDialog.tsx, MarkCashedPaidDialog.test.tsx
- **Committed in:** `a2d7508`

**Total deviations:** 2 (1 test-precision bug, 1 blocking verify fix). No scope creep; no architectural changes.

### Deliberate scope note (not a deviation)

- **Occurrence account is not prefilled.** The UI-SPEC §5 field matrix lists "prefill item's linked_account" for occurrences, but the `RecurringItem` type shipped by 06-07 carries no linked-account field. Rather than invent a data field, the account stays user-picked for occurrences (amount/category/date still prefill). If a future plan adds `linked_account` to `RecurringItem`, prefilling here is a one-line change.

## Threat Model Coverage

- **T-06-22** (client composing the ledger Transaction itself — two-request race): the dialog POSTs the confirmed payload ONLY to the atomic cash/pay `@action` — grep-verified zero references to the transactions collection endpoint; the backend creates+links+transitions in one call (D-01).
- **T-06-23** (received-cheque income with a null income_source corrupting reports): `income_source` is required client-side for received cheques (primary button gated on it), prefilled by payer-name match, and the inline-create reuses the owned income-source path — no near-duplicate auto-spawn, no null income source can be submitted.
- **T-06-24** (acting on an already-transitioned item): a 409/`invalid_transition` surfaces the "status has already changed. Refreshing…" copy (`onError("invalidTransition")`) and closes so the caller re-syncs the list; the ledger keys are invalidated by the hook's own `onSuccess` on the happy path (06-07).

No new threat surface beyond the plan's `<threat_model>` — this is a client dialog over the already-owner-scoped, 409-mapped 06-04/06-07 endpoints and adds no trust boundary.

## Known Stubs

None. The dialog is fully wired to live hooks; the screens that mount it (06-09/10/11) land in Wave 6 — a documented phase boundary, not a stub.

## Requirements

**CHEQ-03 and RECUR-02 left Pending** in REQUIREMENTS.md, matching every prior Phase-6 plan's precedent: this plan lands the shared confirm dialog the screens consume, but the requirements are marked Complete only once the screens mount it (06-09/10/11) and the phase is live-verified end-to-end in 06-12.

## Next Phase Readiness

- 06-09 (Cheques), 06-10 (Recurring), and 06-11 (Dashboard) can mount `<MarkCashedPaidDialog>` with a `source` of `{type:'cheque',cheque}` or `{type:'occurrence',occurrence,item}` and wire `onRecorded` (toast + the hook already refetches the ledger) + `onError` (map `invalidTransition`→refresh copy, `recordError`→generic snackbar).
- The component API is stable and prop-clean: no screen-specific coupling, currency/category polarity derive from the source itself.

## Self-Check: PASSED

- Both created files verified present on disk (`MarkCashedPaidDialog.tsx`, `MarkCashedPaidDialog.test.tsx`).
- Task commits `4cca153` (test/RED) and `a2d7508` (feat/GREEN) verified in git history.
- 10/10 vitest + tsc clean re-confirmed; all four acceptance greps meet their thresholds.

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
