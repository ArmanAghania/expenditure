---
phase: 04-transactions-transfers-income-reporting
plan: 03
subsystem: backend-transaction-api
tags: [django, drf, django-filter, transactions, serializers, filtering, multi-tenancy, security]
requires:
  - "04-01: Transaction/IncomeSource models with D-01 CheckConstraints"
  - "Phase 1/3: OwnedModel/OwnedQuerySet.for_user()/OwnedModelViewSet chain"
provides:
  - "Live /api/transactions/ CRUD endpoint (TXN-01/TXN-02) with signed-amount storage and D-04 validation"
  - "OwnedPrimaryKeyRelatedField in apps/core — reusable owner-scoped FK serializer field (Pitfall 2 closed)"
  - "TransactionFilterSet with date/account/category/income_source/kind/abs-amount filters (TXN-06)"
  - "Transfer-leg mutation guard (400 use_transfer_endpoint) on the generic endpoint (Pitfall 3)"
  - "transfer_peer_account_name scalar-subquery annotation for transfer list rendering"
affects:
  - "04-04: /api/transfers/ reuses OwnedPrimaryKeyRelatedField and relies on the leg guard"
  - "04-06 (or summary plan): summary endpoint reuses filter_queryset/TransactionFilterSet verbatim"
  - "04-07/04-08: frontend transaction list/dialog consume this wire contract"
tech-stack:
  added: []
  patterns:
    - "OwnedPrimaryKeyRelatedField for every FK on an owned-model serializer — cross-owner IDs 400 as 'does not exist'"
    - "Signed storage / positive wire input: serializer applies sign from kind in validate(), responses return signed strings"
    - "Abs-magnitude amount filters via Q-expressions (no Abs() annotation, no alias collisions)"
    - "The ONE sanctioned get_queryset override on an OwnedModelViewSet: super() first, annotation only"
key-files:
  created:
    - backend/apps/accounting/filters.py
    - backend/apps/accounting/tests/test_transactions_api.py
    - backend/apps/accounting/tests/test_transaction_isolation.py
    - backend/apps/accounting/tests/test_filters.py
  modified:
    - backend/apps/core/serializer_fields.py
    - backend/apps/accounting/serializers.py
    - backend/apps/accounting/viewsets.py
    - backend/api/urls.py
decisions:
  - "kind is immutable on update via pop-silently in update() (AccountSerializer.opening_balance precedent); serializer validate() therefore always uses instance.kind on updates"
  - "Transfer-leg guard lives in BOTH layers: serializer validate() rejects effective kind='transfer' (covers PATCH) and perform_update/perform_destroy raise {'detail': 'use_transfer_endpoint'} (only guard on DELETE)"
  - "Archived-entity check uses getattr(obj, 'is_archived', False) so it activates automatically if Category ever gains the archive pattern"
metrics:
  duration: "~7 min"
  completed: "2026-07-13"
  tasks: 3
  tests-added: 35
  tests-total-backend: 98
---

# Phase 4 Plan 03: Transaction CRUD API + Filters Summary

**One-liner:** Live `/api/transactions/` with owner-scoped FK fields (Pitfall 2), D-04 both-required income validation, positive-wire/signed-storage amounts, a two-layer transfer-leg mutation guard, and abs-magnitude TXN-06 filtering — 35 new tests, 98/98 backend suite green.

## What Was Built

### Task 1 — OwnedPrimaryKeyRelatedField + serializer + viewset + route (RED `25aa9ba`, GREEN `f419614`)
- `OwnedPrimaryKeyRelatedField` appended to `backend/apps/core/serializer_fields.py` (JalaliDateField untouched): scopes the FK validation queryset through `for_user(request.user)`, so a cross-owner ID 400s as "object does not exist" — indistinguishable from a nonexistent ID, matching the 404-not-403 convention.
- `TransactionSerializer`: all three FKs (`account`/`category`/`income_source`) use the scoped field; cross-field `validate()` enforces kind="transfer" rejection (`use_transfer_endpoint`), expense→expense-category + no income_source, income→income-category + income_source both required (D-04), wire amount > 0 then re-signed from kind (expense negated, income kept positive — D-01/Pitfall 5), and archived account/income-source rejection on create only (D-05/A3). `owner`/`transfer_group`/`transfer_peer_account_name`/timestamps read-only; `kind` popped silently in `update()`.
- `TransactionViewSet(OwnedModelViewSet)`: `get_queryset()` calls super() first then annotates `transfer_peer_account_name` via a scalar `Subquery` (peer leg's account name, NULL for non-transfers, no N+1); `perform_update`/`perform_destroy` reject `kind == "transfer"` rows with 400 `{"detail": "use_transfer_endpoint"}` (Pitfall 3 — the destroy hook is the only guard on DELETE, which has no serializer).
- Routed at `/api/transactions/` (`basename="transaction"`); 15 API tests green including sign recomputation on PATCH, both-leg mutation rejection with money-conservation assertion, mass-assignment defenses, and `-date,-id` ordering.

### Task 2 — Transaction isolation tests (`a7242d6`)
`test_transaction_isolation.py` (`TestTransactionIsolation`, `setup_method`, per-file emails `alice-txn-iso@`/`bob-txn-iso@`): 404-not-403 for cross-owner retrieve/PATCH/DELETE with data-intact assertions; the load-bearing FK write-path additions — cross-owner account/category/income_source on POST → 400, cross-owner account on PATCH of alice's own row → 400 with FK unchanged; ORM `for_user(alice)` excludes bob's rows and `for_user(None)` is empty. 9/9 passed on first run against Task 1's implementation (single test commit — see TDD Gate Compliance).

### Task 3 — TransactionFilterSet (RED `b117a8f`, GREEN `cd9df2f`)
- `backend/apps/accounting/filters.py`: RESEARCH Pattern 4 verbatim — `date_from`/`date_to` (gte/lte on `date`), `account`/`category`/`income_source` NumberFilters on `_id` columns, `kind` ChoiceFilter, and `amount_min`/`amount_max` via abs-magnitude Q-expressions (`abs(amount) >= v ⇔ amount >= v OR amount <= -v`); NumberFilter parses through `forms.DecimalField` so values are Decimal, never float.
- `TransactionViewSet` gains `filter_backends = [DjangoFilterBackend]` + `filterset_class = TransactionFilterSet`.
- 11 filter tests including the Pitfall 5 proof (`amount_min=200` matches the stored `-250.000` and `-400.000` rows) and the Pitfall 6 proof: `?date_from=not-a-date` → **400** via DjangoFilterBackend's default `raise_exception` — django-filter's documented behavior held, no assertion adjustment was needed; garbage dates never silently return a 200.

## Wire Contract (established for frontend plans)

- POST `/api/transactions/` body: `{kind, account, category, income_source?, amount: "positive decimal string", date: "YYYY-MM-DD", note?}`
- Response row: `{id, kind, account, category, income_source, amount: "signed 3-place string", date, note, transfer_group, transfer_peer_account_name, owner, created_at, updated_at}`
- List: DRF PageNumberPagination `{count, next, previous, results}`; ordering `-date, -id`
- Filters: `?date_from=&date_to=&account=&category=&income_source=&kind=&amount_min=&amount_max=` (amount bounds are sign-insensitive magnitudes)

## Verification Results

- `pytest apps/accounting/tests/test_transactions_api.py` — 15/15
- `pytest apps/accounting/tests/test_transaction_isolation.py` — 9/9
- `pytest apps/accounting/tests/test_filters.py` — 11/11
- `pytest apps/accounting` — 64/64; full backend suite — 98/98 (1 pre-existing Phase 1 `ExampleOwnedRecord` warning, untouched)
- Acceptance greps: 1× `class OwnedPrimaryKeyRelatedField` in serializer_fields.py; 3× `OwnedPrimaryKeyRelatedField(` in serializers.py; `use_transfer_endpoint` in viewsets.py (2 hits); tests assert `"-100.500"` and `"use_transfer_endpoint"` literally; filters.py contains both Q-expression methods; viewsets.py contains `filterset_class = TransactionFilterSet`
- All five must-have truths hold (signed expense storage, D-04 income validation, cross-owner FK 400s, four filter dimensions, transfer-leg 400 guard)

## TDD Gate Compliance

- Task 1: RED `25aa9ba` (16 failing) → GREEN `f419614` (15 passing; one test removed in RED-phase adjustment, see Deviations). Gate sequence intact.
- Task 3: RED `b117a8f` (11 failing) → GREEN `cd9df2f` (11 passing). Gate sequence intact.
- Task 2: test-only task against Task 1's already-shipped implementation (same shape as 04-01's Task 3 precedent) — all 9 passed on first run, so a single `test(...)` commit exists with no `feat` pair; the feature commit it exercises is `f419614`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Plan bug] Dropped the archived-category rejection test — `Category` has no `is_archived` field**
- **Found during:** Task 1 (RED run — `Category.objects.create(..., is_archived=True)` is invalid)
- **Issue:** The plan's behavior spec ("same for archived category") and action step 2.e assume `Category.is_archived`, but Phase 3 deliberately gave categories hard-delete, not the archive pattern; no Phase 4 plan adds the field (verified by grep across models and all phase plans).
- **Fix:** Removed the unimplementable test (left an explanatory comment in its place); the serializer's archived check uses `getattr(obj, "is_archived", False)` for all three FKs, so archived-category rejection activates automatically if a later phase adds the field. Archived account and archived income-source rejection are fully tested.
- **Files modified:** backend/apps/accounting/tests/test_transactions_api.py, backend/apps/accounting/serializers.py
- **Commit:** `25aa9ba` (test adjustment) / `f419614` (getattr guard)

## Known Stubs

None — the endpoint is fully wired to real data. `transfer_peer_account_name` is intentionally `None` for every current row (no transfer rows can be created yet; `/api/transfers/` is plan 04-04's deliverable per the phase wave structure) and is populated by the annotation as soon as transfer pairs exist.

## Threat Flags

None — all new surface (endpoint, FK attachment, filter params, leg guard) was already enumerated in the plan's threat model (T-04-06 through T-04-10), and each `mitigate` disposition has its dedicated test.

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 (RED) | `25aa9ba` | test(04-03): add failing tests for transaction CRUD API |
| 1 (GREEN) | `f419614` | feat(04-03): implement transaction CRUD API with owner-scoped FKs |
| 2 | `a7242d6` | test(04-03): prove transaction isolation including the FK write path |
| 3 (RED) | `b117a8f` | test(04-03): add failing tests for transaction filters (TXN-06) |
| 3 (GREEN) | `cd9df2f` | feat(04-03): wire TransactionFilterSet onto the transactions endpoint |

## Self-Check: PASSED

All 8 claimed files exist on disk; all 5 task commit hashes present in git history; working tree clean apart from this SUMMARY.
