---
phase: 04-transactions-transfers-income-reporting
plan: 01
subsystem: backend-ledger-foundation
tags: [django, drf, models, migrations, income-sources, transactions, multi-tenancy]
requires:
  - "Phase 3: Account/Category models and OwnedModel/OwnedModelViewSet/OwnedModelAdmin chain"
provides:
  - "Transaction model (signed amounts, kind discriminator, transfer_group UUID, DB CheckConstraints)"
  - "IncomeSource model with archive pattern"
  - "Live /api/income-sources/ CRUD endpoint (INCOME-01)"
  - "Admin registrations with first real owner_scoped_fk_fields consumer"
affects:
  - "04-02..04-06: Transaction API, transfers, filters, reports all build on these tables"
  - "04-05/04-08: frontend income-source and transaction UI consume these endpoints"
tech-stack:
  added: []
  patterns:
    - "CheckConstraint(condition=...) at the DB layer for D-01 invariants (Django 5.2 kwarg, not check=)"
    - "owner_scoped_fk_fields on OwnedModelAdmin — first real consumer of the Phase 1 mechanism"
key-files:
  created:
    - backend/apps/accounting/migrations/0002_incomesource_transaction.py
    - backend/apps/accounting/tests/test_income_sources_api.py
  modified:
    - backend/apps/accounting/models.py
    - backend/apps/accounting/admin.py
    - backend/apps/accounting/serializers.py
    - backend/apps/accounting/viewsets.py
    - backend/api/urls.py
decisions:
  - "Transaction stores SIGNED amounts (expense/transfer-out negative, income/transfer-in positive) per D-01 — balance is one SUM, no CASE logic"
  - "transfer_group is a UUID field on Transaction (no envelope table) — RESEARCH.md's recommended simpler shape satisfying D-01"
  - "D-01 invariants enforced at the DB layer: transfer_group_iff_transfer + amount_nonzero CheckConstraints"
metrics:
  duration: "~5 min"
  completed: "2026-07-13"
  tasks: 3
  tests-added: 8
  tests-total-backend: 63
---

# Phase 4 Plan 01: Ledger Data Foundation + IncomeSource CRUD Summary

**One-liner:** Signed-amount `Transaction` + archivable `IncomeSource` tables with DB-level D-01 CheckConstraints, plus the complete `/api/income-sources/` CRUD endpoint (INCOME-01) as a zero-override Category clone — 8 new tests, 63/63 backend suite green.

## What Was Built

### Task 1 — Models, migration, admin (`4a0de65`)
- `TRANSACTION_KIND_CHOICES` (expense/income/transfer) module-level next to `CATEGORY_TYPE_CHOICES`.
- `IncomeSource(OwnedModel)`: name-only, `is_archived`, `ordering=["name"]` — D-03 (own model, independent of Category) + D-05 (archive, never delete) cited in the docstring.
- `Transaction(OwnedModel)`: `kind`, PROTECT FKs to Account/Category/IncomeSource (category/income_source nullable), signed `DecimalField(20,3)` amount, indexed Gregorian `DateField`, `note`, `transfer_group` UUID (indexed, null unless transfer), `ordering=["-date","-id"]`, `owner+date`/`owner+kind` composite indexes, and two `CheckConstraint(condition=...)` constraints: `transfer_group_iff_transfer` and `amount_nonzero`.
- Migration generated inside the running stack as exactly `0002_incomesource_transaction.py` (matched the plan's expected filename — no rename needed), applied cleanly; `makemigrations --check --dry-run` exits 0.
- `IncomeSourceAdmin` + `TransactionAdmin` registered on `admin_site`; `TransactionAdmin` declares `owner_scoped_fk_fields = ("account", "category", "income_source")` — the first real consumer of `OwnedModelAdmin`'s cross-owner FK guard (T-04-03).

### Task 2 — Serializer, viewset, route (`0c98168`)
- `IncomeSourceSerializer`: fields exactly `["id", "name", "is_archived", "owner", "created_at", "updated_at"]` with `owner/created_at/updated_at` read-only (T-04-02 mass-assignment defense). No `update()` override needed.
- `IncomeSourceViewSet(OwnedModelViewSet)`: zero overrides of `get_queryset`/`perform_create` (grep confirms zero `def get_queryset` in the file).
- `router.register("income-sources", ...)` — `reverse('income-source-list')` resolves to `/api/income-sources/`.

### Task 3 — TDD tests (`b602035`)
`backend/apps/accounting/tests/test_income_sources_api.py`, covering all 8 planned behaviors in both house styles:
- Fixture-based CRUD class (`api_client`/`alice`/`bob`): create (201, `is_archived=False`, `owner=alice.id`), list-only-own, rename, archive→unarchive round-trip (D-05 reversibility), owner-field read-only (POST with `owner: bob.id` → 201 but owner == alice), unauthenticated → 401.
- Class + `setup_method` isolation class (per-file unique emails `alice-incsrc@`/`bob-incsrc@`): cross-owner retrieve → 404, cross-owner PATCH and DELETE → 404 both (with data-intact assertions).

## Verification Results

- `pytest apps/accounting/tests/test_income_sources_api.py` — 8/8 passed
- `pytest apps/accounting` — 29/29 passed (21 pre-existing + 8 new, zero regressions)
- Full backend suite — 63/63 passed (the 1 warning is Phase 1's already-deferred `ExampleOwnedRecord` `UnorderedObjectListWarning`, untouched by this plan)
- `makemigrations --check --dry-run` — no pending changes anywhere
- All must-have truths hold: tables migrated with owner scoping; income-source CRUD + archive live; cross-owner access 404s (not 403); D-01 invariants enforced by DB CheckConstraints

## TDD Gate Compliance

Task 3 carries `tdd="true"`, but this plan's own ordering places the implementation (Tasks 1–2) before the test task, and the plan's action explicitly instructs: "Write tests FIRST, confirm the meaningful ones pass against Task 2's implementation (they should — zero-override clone)." All 8 tests passed on first run against the already-shipped implementation, so there is a single `test(...)` commit (`b602035`) and no separate RED/GREEN pair — no implementation change was needed, hence no `feat` gate commit exists for this task. The feature-bearing `feat` commits are Tasks 1–2 (`4a0de65`, `0c98168`), which precede the test commit in history.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None — the endpoint is fully wired to real data; the `Transaction` model intentionally ships without its API in this plan (plans 04-02+ per the phase's wave structure, documented in the plan objective).

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 | `4a0de65` | feat(04-01): add IncomeSource and Transaction models with DB invariants |
| 2 | `0c98168` | feat(04-01): expose IncomeSource CRUD at /api/income-sources/ |
| 3 | `b602035` | test(04-01): prove INCOME-01 CRUD, archive round-trip, and isolation |

## Self-Check: PASSED

All 7 claimed files exist on disk; all 3 task commit hashes present in git history.
