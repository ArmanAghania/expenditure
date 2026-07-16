---
phase: 06-cheques-recurring-bills-installments
plan: 07
subsystem: frontend-data-layer
tags: [tanstack-query, hooks, typescript, money-as-string, invalidation, tdd, vitest]

# Dependency graph
requires:
  - phase: 06-cheques-recurring-bills-installments
    plan: 04
    provides: "routed /api/cheques/ (+ /cash|/bounce|/cancel @actions → 409), /api/recurring-items/, /api/occurrences/ (+ /pay @action → 409), /api/upcoming/ combined dashboard payload"
  - phase: 04-transactions-transfers
    provides: "useTransactions invalidateLedger discipline, apiFetch + apiMutationError (ApiMutationError) client, useAccountsQuery paginate-through-next precedent"
provides:
  - "useCheques.ts — typed cheque CRUD + cash/bounce/cancel transition hooks; cash invalidates the ledger keys; 409 surfaces as a typed error"
  - "useRecurring.ts — typed recurring-item CRUD + occurrence list + usePayOccurrence; pay invalidates the ledger keys; 409 surfaces as a typed error"
  - "useUpcoming.ts — useUpcomingQuery single read of the combined /api/upcoming/ dashboard payload"
affects: [06-08, 06-09, 06-10, 06-11]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Two invalidation helpers per mutating module: a plain one (['cheques'|'recurring-items'/'occurrences'] + ['upcoming']) and a *-Ledger one that ALSO invalidates ['accounts'] + ['transactions'] — used by exactly the cash/pay mutations that create a ledger Transaction (Pitfall 6/8). Splitting them into named helpers keeps the balance-moving set from silently drifting."
    - "Transition/pay mutations take a {id, payload} argument object (not positional) so the @action URL and the confirmed body stay a single mutateAsync call the confirm dialogs can await"
    - "Every transition/pay non-ok throws apiMutationError (not a bare Error) so a 409 carries {status, body} — the dialogs branch on err.status===409 / err.body.detail==='invalid_transition'"
    - "Money typed string with a 'never parse to Number' comment on every amount field; dates 'YYYY-MM-DD' Gregorian on the wire — mirrors useTransactions verbatim"

key-files:
  created:
    - frontend/src/lib/api/useCheques.ts
    - frontend/src/lib/api/useCheques.test.ts
    - frontend/src/lib/api/useRecurring.ts
    - frontend/src/lib/api/useRecurring.test.ts
    - frontend/src/lib/api/useUpcoming.ts
  modified: []

key-decisions:
  - "Cash and pay mutations invalidate ['accounts'] AND ['transactions'] on top of their own keys — the balance-movement discipline (Pitfall 6/8, D-03) so the UI can never show money the user no longer has after a payment"
  - "status/next_due_date/transaction are typed read-only on the Cheque/RecurringItem/Occurrence types and are absent from every Create/Update payload — transitions go ONLY through the @action endpoints (T-06-20), the client never PATCHes status"
  - "Transition and pay mutations throw apiMutationError (typed {status, body}) rather than a bare Error, so the confirm dialogs can inspect a 409 invalid_transition instead of only showing a generic snackbar"

requirements-completed: []

# Metrics
duration: ~12min
completed: 2026-07-17
---

# Phase 6 Plan 07: Cheque / Recurring / Upcoming Data Layer Summary

**Built the Phase-6 TanStack Query data layer — three typed, money-as-string hook modules (`useCheques` CRUD + cash/bounce/cancel transitions, `useRecurring` recurring-item CRUD + occurrence list + `usePayOccurrence`, and `useUpcoming`'s single read of the combined dashboard) that mirror the `useTransactions` conventions exactly: `apiFetch`-only, Gregorian ISO dates on the wire, amounts kept as strings end-to-end, and the load-bearing balance-invalidation discipline where the cash/pay mutations that create a ledger Transaction ALSO invalidate `["accounts"]` and `["transactions"]` (Pitfall 6/8) while a 409 `invalid_transition` surfaces as a typed `apiMutationError` the confirm dialogs can inspect.**

## Performance

- **Duration:** ~12 min
- **Started:** 2026-07-17
- **Completed:** 2026-07-17
- **Tasks:** 2 (both TDD)
- **Files created:** 5 (3 hook modules + 2 test modules); **modified:** 0

## Accomplishments

- **useCheques.ts (Task 1, TDD):** Typed `ChequeDirection`/`ChequeStatus`/`Cheque` (amount string "never parse to Number", `due_date` "YYYY-MM-DD") + `ChequeCreatePayload`/`ChequeUpdatePayload`/`ConfirmedCashPayload`. `useChequesQuery(filters?)` follows DRF's `next` cursor until exhausted (useAccountsQuery analog) with the filter object in the query key. CRUD mutations invalidate `["cheques"]` + `["upcoming"]`; `useCashCheque` POSTs the confirmed body to `/api/cheques/{id}/cash/` and invalidates `["cheques"]`/`["accounts"]`/`["transactions"]`/`["upcoming"]` via the shared `invalidateCashLedger` helper (Pitfall 6/8 — cashing creates a ledger Transaction that moves balances); `useBounceCheque`/`useCancelCheque` POST to the respective no-body `@action`. Every transition throws `apiMutationError` on a non-ok response so a 409 carries `{status:409, body:{detail:"invalid_transition"}}`. 10 tests green.
- **useRecurring.ts + useUpcoming.ts (Task 2, TDD):** `useRecurring.ts` — typed `RecurringKind`/`RecurringItem` (amount string, `next_due_date`, `installment_count number|null`, `is_active`) + `Occurrence` (period, `expected_amount` string, status, transaction back-link) + `ConfirmedPayPayload` (an expense — no `income_source`). `useRecurringItemsQuery` paginates through `next`; `useOccurrencesQuery(id)` reads `/api/occurrences/?recurring_item=ID`; CRUD invalidates recurring-items/occurrences/upcoming; `usePayOccurrence` POSTs to `/api/occurrences/{id}/pay/` and invalidates recurring-items/occurrences/**accounts/transactions**/upcoming via `invalidatePayLedger`, throwing `apiMutationError` on a 409 double-pay. `useUpcoming.ts` — the `Upcoming` type ({`expected: Record<currency,{incoming,outgoing}>`, `overdue`/`upcoming: UpcomingRow[]`}) with the unified `UpcomingRow` shape (06-04 contract); `useUpcomingQuery()` is a single un-paginated `useQuery` reading `/api/upcoming/`. 9 tests green; `tsc --noEmit` clean.

## Task Commits

1. **Task 1 — useCheques (TDD):** RED `d161a36` (test) → GREEN `3d00396` (feat)
2. **Task 2 — useRecurring + useUpcoming (TDD):** RED `269b60b` (test) → GREEN `a8035df` (feat, also carries the Task-1 tsc fix below)

## Verification

- `npx vitest run useCheques.test.ts useRecurring.test.ts` — **19/19 green** (10 cheque + 9 recurring/upcoming).
- `npx tsc --noEmit` — **clean** (0 errors) after the Rule-1 fix.
- Acceptance greps: `useCheques.ts` `/cash/|/bounce/|/cancel/`=3, `["accounts"]`=2, `["transactions"]`=2, `apiMutationError`=7; `useRecurring.ts` `/pay/`=1, `["accounts"]`=2; `useUpcoming.ts` `/api/upcoming/`=1. All ≥ thresholds.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Unreachable empty-string filter guard tripped tsc (TS2367)**
- **Found during:** Task 2 verification (`tsc --noEmit` after both modules landed).
- **Issue:** `toChequeQueryString` was copied from `useTransactions.toQueryString`, whose guard is `if (value === undefined || value === "")`. But `ChequeFilters` values are the `ChequeDirection | ChequeStatus` enums (never `""`), so `value === ""` has no type overlap — TypeScript rejected it as an unintentional comparison and `tsc` failed.
- **Fix:** Dropped the `|| value === ""` branch (kept the `undefined` skip) in `useCheques.ts`. Behavior unchanged for the enum-typed filters; the 10 cheque tests still pass.
- **Files modified:** frontend/src/lib/api/useCheques.ts
- **Committed in:** `a8035df`

**Total deviations:** 1 bug fix (Rule 1). No scope creep; no architectural changes.

## Threat Model Coverage

- **T-06-20** (client sets status/occurrence-status directly): the hooks never PATCH `status` — `status`/`next_due_date`/`transaction` are read-only on the types and absent from every Create/Update payload; transitions go only through the dedicated `cash`/`bounce`/`cancel`/`pay` `@action` endpoints (server enforces the protected FSM). No client-side status write path exists.
- **T-06-21** (stale balances after a payment): the cash/pay mutations invalidate `["accounts"]` and `["transactions"]` (via `invalidateCashLedger`/`invalidatePayLedger`) so the UI cannot show money the user no longer has (D-03 discipline). Proven by the invalidation assertions in both test modules.

No new threat surface introduced beyond the plan's `<threat_model>` — these are client hooks over the already-owner-scoped, 409-mapped 06-04 endpoints and add no trust boundary.

## Known Stubs

None. The screens that consume these hooks (06-08..06-11) and the mark-cashed/paid confirm dialog land in later Wave plans — a documented phase boundary, not a stub.

## Requirements

**CHEQ-01/CHEQ-03 + RECUR-01/RECUR-02 left Pending** in REQUIREMENTS.md, matching every prior Phase-6 plan's precedent: this plan lands the typed data layer that the screens consume, but the requirements are not marked Complete until the screens wire them (06-08..06-11) and the phase is live-verified end-to-end in 06-12.

## Next Phase Readiness

- 06-08..06-11 can call typed hooks (`useChequesQuery`, `useCashCheque`, `useRecurringItemsQuery`, `useOccurrencesQuery`, `usePayOccurrence`, `useUpcomingQuery`) instead of raw fetch — money stays a string, dates stay Gregorian ISO on the wire.
- The confirm dialogs (06-09/06-10) can `await useCashCheque/usePayOccurrence.mutateAsync({id, payload})` and catch a 409 via `err.status===409 && err.body.detail==="invalid_transition"` — the typed `ApiMutationError` is re-exported from both hook modules.
- Any screen paying/cashing gets automatic balance refresh for free — the ledger keys are already in the mutation invalidation sets.

## Self-Check: PASSED

All 5 created files verified present; all 4 task commits (`d161a36`, `3d00396`, `269b60b`, `a8035df`) verified in git log; 19/19 tests + tsc clean re-confirmed.

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
