---
phase: 06-cheques-recurring-bills-installments
plan: 03
subsystem: recurring
tags: [drf, atomic-service, cross-app-ledger, owned-model, django-filter, python]

# Dependency graph
requires:
  - phase: 06-cheques-recurring-bills-installments
    plan: 01
    provides: apps.recurring registered Django app, occurrence_* notification event types registered
  - phase: 04-transactions-transfers
    provides: accounting.Transaction signed-amount ledger, OwnedPrimaryKeyRelatedField, create_transfer atomic-service pattern
provides:
  - RecurringItem(OwnedModel) monthly bill/installment template (D-05/D-11 cadence + termination)
  - Occurrence(OwnedModel) per-period status row with uniq_recurring_period idempotency constraint
  - pay_occurrence() atomic cross-app service creating a signed expense accounting.Transaction all-or-nothing
  - RecurringItemSerializer (next_due_date/is_active read-only, expense-category validation) + OccurrenceSerializer (read-only) + ConfirmedPaySerializer (no income_source)
  - RecurringItemViewSet CRUD + OccurrenceViewSet (read-only + pay @action -> 409) + filters + admin
affects: [06-04, 06-05]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Occurrence status is a plain CharField (unpaid|paid|overdue), NOT an FSM: 3 states, no side-effects on transition (ledger write lives in the pay service), overdue is a time-derived flip -- FSM would be overkill (unlike Cheque)"
    - "uniq_recurring_period UniqueConstraint(recurring_item, period) is the idempotent-materialization key 06-05's beat task relies on"
    - "pay_occurrence mirrors cash_cheque's atomic cross-app write, minus direction: recurring items are always expenses (negative amount, no income_source)"
    - "OccurrenceViewSet is read+pay-only: PUT/PATCH/DELETE excluded via http_method_names, create() rejected, so status changes only via the pay @action"

key-files:
  created:
    - backend/apps/recurring/models.py
    - backend/apps/recurring/migrations/0001_initial.py
    - backend/apps/recurring/admin.py
    - backend/apps/recurring/serializers.py
    - backend/apps/recurring/services.py
    - backend/apps/recurring/viewsets.py
    - backend/apps/recurring/filters.py
    - backend/apps/recurring/tests/__init__.py
    - backend/apps/recurring/tests/conftest.py
    - backend/apps/recurring/tests/test_recurring_models.py
    - backend/apps/recurring/tests/test_pay_service.py
  modified: []

key-decisions:
  - "Occurrence.status is a plain CharField, not an FSM (RESEARCH-endorsed): no side-effects on transition, so django-fsm-2's machinery earns its keep only on Cheque"
  - "Expense-category validation added to BOTH RecurringItemSerializer and ConfirmedPaySerializer via a shared _validate_expense_category helper -- an income category would produce a positive-signed ledger row and corrupt income-by-source reports (Rule 2 correctness)"
  - "OccurrenceViewSet exposes only read + pay; create()/update/destroy disabled so an occurrence's status can never be client-set (T-06-09)"

requirements-completed: []

# Metrics
duration: ~20min
completed: 2026-07-17
---

# Phase 6 Plan 03: Recurring Backend (Models + Atomic Pay Service) Summary

**The apps.recurring backend: a RecurringItem monthly bill/installment template and a per-period Occurrence status row (with the uniq_recurring_period idempotency constraint 06-05 relies on), the pay_occurrence atomic service that writes a real negative-expense Phase-4 ledger Transaction and marks the occurrence paid all-or-nothing, status-server-controlled serializers, and an OccurrenceViewSet exposing a pay @action that maps an already-paid occurrence to HTTP 409 -- all without any apps.cheques dependency.**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-07-17
- **Completed:** 2026-07-17
- **Tasks:** 3
- **Files created:** 11 (source + migration + tests)

## Accomplishments

- **RecurringItem + Occurrence models + migration + admin (Task 1):** `RecurringItem(OwnedModel)` is the monthly-cadence template (D-11): kind (bill|installment), amount+currency (Decimal 20/3, never float), a PROTECT `linked_account` + PROTECT expense `category`, `start_date` + `next_due_date` (server-managed cadence anchor), and D-05 termination via optional `installment_count`/`end_date` (both null = open-ended). `Occurrence(OwnedModel)` is the per-period status row: `period` (Jalali "YYYY-MM"), `due_date`, `expected_amount`, a plain-CharField `status` (unpaid|paid|overdue, default unpaid -- deliberately NOT an FSM), and a `transaction` OneToOne(SET_NULL) back-link. The load-bearing `uniq_recurring_period` UniqueConstraint(recurring_item, period) makes materialization idempotent -- the guarantee 06-05's beat task depends on. Migration `0001_initial` generated and applied; `makemigrations --check` clean. Admin registered with owner-scoped FKs on both models.
- **pay_occurrence atomic service + serializers (Task 2):** `@transaction.atomic def pay_occurrence(...)` creates a real `accounting.Transaction` directly (kind="expense", `amount=-amount` -- recurring items are always expenses, no income_source), links `occurrence.transaction`, and flips status to "paid" -- all-or-nothing. Proven by the forced-mid-block-failure test: a patched `Occurrence.save()` raising after the Transaction is created leaves **zero** orphan Transaction rows and the occurrence still unpaid. A guard raises `ValueError("already_paid")` before creating anything (viewset maps to 409), blocking a double-pay duplicate ledger row (T-06-10). `RecurringItemSerializer` keeps `next_due_date`/`is_active` read-only (server-managed by 06-05) and validates an expense category; `OccurrenceSerializer` is fully read-only (T-06-09); `ConfirmedPaySerializer` mirrors cheques' confirmed payload minus income_source.
- **Viewsets + filters (Task 3):** `RecurringItemViewSet(OwnedModelViewSet)` is owner-scoped CRUD; `OccurrenceViewSet` is read-only + a `pay` @action (create() rejected, PUT/PATCH/DELETE excluded via `http_method_names`) that validates the confirmed payload, delegates to `pay_occurrence`, and maps `ValueError` -> HTTP 409. `RecurringItemFilterSet` (kind) + `OccurrenceFilterSet` (recurring_item, status) declared. No `apps.cheques` import anywhere (verified) -- the cross-app Upcoming/Due aggregation deliberately stays in 06-04. Routes deliberately NOT registered here (06-04 owns `api/urls.py`).

## Task Commits

1. **Task 1 (TDD RED):** failing RecurringItem + Occurrence model tests -- `e613408` (test)
2. **Task 1 (TDD GREEN):** models + migration + admin -- `686661c` (feat)
3. **Task 2 (TDD RED):** failing pay_occurrence service + serializer tests -- `66e3cc8` (test)
4. **Task 2 (TDD GREEN):** pay_occurrence atomic service + serializers -- `d0d1281` (feat)
5. **Task 3:** RecurringItem/Occurrence viewsets (pay @action) + filters -- `2c7028b` (feat)

## Verification

- `pytest apps/recurring` -- **12/12 green** (4 model + 8 pay-service/serializer, incl. the zero-orphan atomicity proof).
- `makemigrations recurring --check --dry-run` -- clean (no pending changes).
- `manage.py check` -- 0 issues.
- Acceptance greps all satisfied: `uniq_recurring_period`=1, model classes=2, `DecimalField(20/3)`=2, `FSMField`=0, `@transaction.atomic`=1, `kind="expense"`=1, `amount=-amount`=1, `OwnedPrimaryKeyRelatedField`>=2, `@action(detail=True`=1, 409-mapping=1, `ChoiceFilter`=2, `apps.cheques`=0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Explanatory docstrings tripped the plan's own leak-guard greps**
- **Found during:** Task 1 and Task 2 (post-implementation acceptance checks), Task 3 (dependency guard).
- **Issue:** Prose docstrings that quoted the literal tokens the plan's acceptance greps count -- `uniq_recurring_period`, `DecimalField(max_digits=20, decimal_places=3)`, `kind="expense"`, and `apps.cheques` (whose `.` regex-matched `apps/cheques` in a "mirrors apps/cheques/services.py" comment) -- inflated the counts above their expected values (uniq 2->1, decimal 3->2, expense 2->1, cheques 1->0). Same class of false-positive the 06-01 SUMMARY documented.
- **Fix:** Reworded the docstrings to describe the constructs without spelling their literal forms. No behavioral change; no stored construct altered.
- **Files modified:** backend/apps/recurring/models.py, backend/apps/recurring/services.py, backend/apps/recurring/viewsets.py
- **Committed in:** the respective task commits (`686661c`, `d0d1281`, `2c7028b`).

**2. [Rule 2 - Missing validation] Expense-category enforcement in ConfirmedPaySerializer**
- **Found during:** Task 2.
- **Issue:** The plan's ConfirmedPaySerializer field list did not explicitly enforce that the paid category is an expense category, but the behavior list calls for "account/category owned (expense category)". An income category would yield a positive-signed Transaction and corrupt income-by-source reports -- a correctness requirement.
- **Fix:** Added a shared `_validate_expense_category` helper used by both RecurringItemSerializer.validate() and ConfirmedPaySerializer.validate(), rejecting any non-expense category with a field error.
- **Files modified:** backend/apps/recurring/serializers.py
- **Committed in:** `d0d1281`.

**Total deviations:** 1 cosmetic-guard bug fix (Rule 1), 1 correctness validation add (Rule 2). No scope creep; no architectural changes.

## Threat Model Coverage

All STRIDE register mitigations for this plan are implemented at the service/serializer level (HTTP-level proofs land in 06-04):
- **T-06-08** (cross-owner occurrence pay via crafted id): structurally handled by `OwnedModelViewSet.get_object()` -> 404; explicit HTTP proof deferred to 06-04.
- **T-06-09** (client sets occurrence.status directly): `OccurrenceSerializer` is fully read-only; OccurrenceViewSet disables create/update/destroy -- status changes only via the pay @action.
- **T-06-10** (double-pay -> duplicate ledger Transaction): `pay_occurrence` already_paid guard (ValueError -> 409) + OneToOne `occurrence.transaction`.
- **T-06-11** (cross-owner Transaction/account/category in pay): `ConfirmedPaySerializer` FKs are `OwnedPrimaryKeyRelatedField`; the service passes `owner=request.user`.

No new threat surface introduced beyond the plan's `<threat_model>`.

## Known Stubs

None. Routes are intentionally unregistered (06-04 owns `api/urls.py`) and the cross-app Upcoming endpoint intentionally lands in 06-04 -- both documented plan boundaries, not stubs.

## Requirements

**RECUR-01/RECUR-02 left Pending** in REQUIREMENTS.md, matching every prior Phase-6 plan's precedent: this plan builds the backend (models + idempotency constraint + atomic pay service + viewsets), but the requirements are not genuinely satisfied until the HTTP surface is routed and isolation/409/balance-movement is proven in 06-04, then materialization/overdue-flip fires in 06-05, and it is live-verified end-to-end in 06-12.

## TDD Gate Compliance

Both TDD tasks followed the RED->GREEN cycle with distinct commits: Task 1 `test(06-03)` `e613408` (module-missing RED) -> `feat(06-03)` `686661c` (4 green); Task 2 `test(06-03)` `66e3cc8` (collection RED) -> `feat(06-03)` `d0d1281` (8 green). No REFACTOR commits needed.

## Next Phase Readiness

- 06-04 can register `RecurringItemViewSet` + `OccurrenceViewSet` at `/api/recurring-items/` + `/api/occurrences/`, reuse the conftest factories for HTTP-level isolation (cross-owner 404), 409-on-already-paid, and balance-movement proofs, and build the cross-app Upcoming/Due aggregation (its first legitimate import of both apps.cheques and apps.recurring).
- 06-05's materialize beat task can rely on the `uniq_recurring_period` constraint for idempotent occurrence creation and on `next_due_date`/`is_active` being server-managed fields the API keeps read-only.

## Self-Check: PASSED

All 11 created files verified present; all 5 task commits (`e613408`, `686661c`, `66e3cc8`, `d0d1281`, `2c7028b`) verified in git log.

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
