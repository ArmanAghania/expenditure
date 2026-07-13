---
phase: 04-transactions-transfers-income-reporting
plan: 06
subsystem: backend-reporting
tags: [django, drf, aggregation, reporting, decimal, multi-tenancy, tdd]
requires:
  - "04-03: TransactionViewSet + TransactionFilterSet (the summary action reuses filter_queryset verbatim)"
  - "04-04: transfer legs now creatable — the kind filters must provably exclude them"
  - "Phase 3: Account/Category CRUD whose destroy paths gain the 409 guard"
provides:
  - "Account responses carry current_balance = opening_balance + SUM(transactions.amount) on every path (D-02) — annotated list/detail + serializer aggregate fallback for create/update"
  - "GET /api/transactions/summary/ — spend-by-category + income-by-source grouped PER CURRENCY (D-06/D-07), transfer-excluded (D-01), filter-reusing (TXN-05), positive-magnitude decimal-string totals"
  - "apps/core ProtectedErrorDestroyMixin — in-use reference-data DELETE returns 409 {\"detail\": \"in_use\"}, never a ProtectedError 500 (Pitfall 1), on Account/Category/IncomeSource"
affects:
  - "04-07: AccountsPage renders current_balance (optional in 04-05's type, required from 04-07)"
  - "04-08: delete flows branch on the 409 in_use contract"
  - "04-09: summary section renders this exact response shape with the same filter state as the list"
tech-stack:
  added: []
  patterns:
    - "Coalesce(Sum, Value(Decimal('0')), output_field=DecimalField) balance annotation + getattr serializer fallback for non-annotated instances"
    - "Explicit .order_by() AFTER .values().annotate() — Meta.ordering poisons GROUP BY (Pitfall 4); also re-assert ordering on any aggregated list queryset"
    - "_group_by_currency response shaping: per-currency dict is STRUCTURAL — a blended total cannot exist by construction (T-04-19)"
    - "ProtectedErrorDestroyMixin first in MRO before OwnedModelViewSet for all PROTECT-referenced reference data"
key-files:
  created:
    - backend/apps/accounting/tests/test_reports.py
  modified:
    - backend/apps/accounting/viewsets.py
    - backend/apps/accounting/serializers.py
    - backend/apps/core/viewsets.py
    - backend/apps/accounting/tests/test_accounts_api.py
    - backend/apps/accounting/tests/test_categories_api.py
    - backend/apps/accounting/tests/test_income_sources_api.py
decisions:
  - "AccountViewSet.get_queryset re-asserts .order_by('name') after the txn_sum annotation — Django strips Meta.ordering from aggregated querysets (same mechanism as Pitfall 4), which would have made account-list pagination nondeterministic"
  - "TransactionViewSet does NOT get the destroy mixin: nothing PROTECTs transactions; its destroy guard remains the 04-03 transfer-leg 400"
  - "TXN-05/INCOME-02 left Pending in REQUIREMENTS.md: this plan closes their backend half; frontend rendering (04-09) and the phase's live wire proof (04-10) complete them, per this phase's established precedent"
metrics:
  duration: "~13 min"
  completed: "2026-07-13"
  tasks: 3
  tests-added: 18
  tests-total-backend: 133
---

# Phase 4 Plan 06: Reporting Backend — Balances, Summary, 409 Guard Summary

**One-liner:** D-02's query-time `current_balance` annotation (with the create/update fallback path), the `/api/transactions/summary/` per-currency aggregation action reusing the list's exact FilterSet (TXN-05/INCOME-02, Pitfall 4 GROUP BY regression covered), and the shared `ProtectedError`→409 destroy mixin across all three reference-data viewsets — 18 new tests, 133/133 backend suite green.

## What Was Built

### Task 1 — Account current_balance (D-02) (RED `7f936a4`, GREEN `28c8760`)
- `AccountViewSet.get_queryset()`: super() first (scoping preserved), then RESEARCH Pattern 5's annotation verbatim — `txn_sum=Coalesce(Sum("transactions__amount"), Value(Decimal("0")), output_field=DecimalField(max_digits=20, decimal_places=3))` — plus an explicit `.order_by("name")` (see Deviations).
- `AccountSerializer.current_balance` (`SerializerMethodField`): `getattr(obj, "txn_sum", None)` with the aggregate fallback for non-annotated instances — without it, create/update responses would silently report `opening_balance` as the balance. All arithmetic `Decimal + Decimal`; DRF returns the string.
- 5 tests: exact `"84.500"` sum assertion on list AND detail; transfer legs move both accounts' balances (D-02 — out leg `"70.000"`, in leg `"130.000"`); no-transactions equals opening; the create-response test proves the fallback path; the rename-PATCH response still carries the correct balance.

### Task 2 — /api/transactions/summary/ (TXN-05, INCOME-02) (RED `2b95866`, GREEN `e7665e5`)
- `summary` `@action` on `TransactionViewSet`: `qs = self.filter_queryset(self.get_queryset())` — the identical FilterSet as the list, so `?account=` is the per-account report and `?date_from=` etc. all apply (TXN-05 "per account and overall"). Spend: `filter(kind="expense").values("account__currency", "category_id", "category__name").annotate(total=Sum("amount")).order_by("account__currency", "total")`; income mirrors it on `income_source` with `-total`. The explicit `.order_by()` AFTER `.values().annotate()` is the Pitfall 4 fix — `Transaction.Meta.ordering = ["-date", "-id"]` would otherwise leak into GROUP BY and split every category by date.
- Module-level `_group_by_currency(rows, *, id_key, out_id, name_key, negate)`: builds `{currency: [{id, name, total-string}]}` — per-currency grouping is structural (dict keyed by currency), so no blended/converted total can exist anywhere (D-06/D-07, T-04-19). `negate=True` flips signed expense sums to positive magnitudes; zero float math; insertion order preserves the queryset's largest-first sort.
- 9 tests: two-currency never-blended (separate `"IRR"`/`"USD"` keys, exactly two top-level response keys, no grand total); stored `-340.000` reports `"340.000"`; income-by-source per currency; a fresh transfer pair changes NOTHING (before/after deep-equal); the ≥2-dates-same-category single-row GROUP BY regression (`"15000000.000"`); `?account=` drops USD entirely and `?date_from=` excludes older rows; largest-first ordering; bob's rows never in alice's summary (T-04-17); 401 unauthenticated.

### Task 3 — ProtectedError→409 destroy handling (Pitfall 1) (RED `e7b7b14`, GREEN `3a4fd44`)
- `ProtectedErrorDestroyMixin` in `backend/apps/core/viewsets.py` beside `OwnedModelViewSet`: `destroy` delegates to super() and maps `ProtectedError` to 409 `{"detail": "in_use"}` — a generic body, no stack trace, no referencing-row details (T-04-18).
- Mixed into `AccountViewSet`, `CategoryViewSet`, and `IncomeSourceViewSet` (mixin FIRST in the MRO). `TransactionViewSet` deliberately untouched — nothing PROTECTs transactions.
- 4 tests: in-use category/account/income-source DELETE → 409 with row-intact assertions (RED state was the raw `ProtectedError` — the exact production 500 Phase 3's delete flow would have hit); unused-category 204 regression.

## Wire Contract (established for frontend plans 04-07/04-08/04-09)

- Account rows (all paths) gain `"current_balance": "<decimal string>"` (opening_balance + signed transaction sum, transfer legs included).
- `GET /api/transactions/summary/?<same params as the list>` →
  `{"spend_by_category": {CUR: [{"category": id, "name": str, "total": "positive decimal str"}, ...]}, "income_by_source": {CUR: [{"income_source": id, "name": str, "total": ...}]}}` — rows largest-first per currency; currencies with no rows absent; no other keys.
- `DELETE` of an in-use account/category/income source → HTTP 409, body `{"detail": "in_use"}`.

## Verification Results

- `pytest apps/accounting/tests/test_accounts_api.py` — 11/11 (incl. 5 balance + 1 in-use-409)
- `pytest apps/accounting/tests/test_reports.py` — 9/9
- `pytest apps/accounting/tests/test_categories_api.py` — 8/8
- `pytest apps/accounting` — 99/99; full backend suite — 133/133 (1 pre-existing Phase 1 `ExampleOwnedRecord` warning, untouched — out of scope, already in STATE.md deferred items)
- Acceptance greps: `def summary` in accounting/viewsets.py; `.order_by(` immediately terminates both `values().annotate()` chains; `txn_sum` ×5 in serializers.py (getattr fallback present); `class ProtectedErrorDestroyMixin` ×1 in core/viewsets.py; `ProtectedErrorDestroyMixin,` ×3 in accounting/viewsets.py; test_reports.py asserts separate IRR/USD keys with exactly two top-level response keys and contains the multi-date single-row regression
- All five must-have truths hold (balance includes transfer legs; per-currency never blended; transfers absent from both sections; `?account=` per-account report; in-use delete 409s)

## TDD Gate Compliance

- Task 1: RED `7f936a4` (5 failing, `KeyError: 'current_balance'`) → GREEN `28c8760` (10 passing). Gate sequence intact.
- Task 2: RED `2b95866` (8 failing against the missing route) → GREEN `e7665e5` (9 passing). The 401 test passed vacuously in RED (the detail route also 401s unauthenticated) — became a meaningful assertion against the live action in GREEN, matching 04-04's documented precedent.
- Task 3: RED `e7b7b14` (3 failing with raw `ProtectedError`) → GREEN `3a4fd44` (all passing). Gate sequence intact.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Balance annotation silently un-ordered the accounts list**
- **Found during:** Task 1 (GREEN run — new `UnorderedObjectListWarning` on `Account`)
- **Issue:** Django strips `Meta.ordering` from aggregated querysets (the same mechanism behind Pitfall 4), so adding the `Sum` annotation made the account list genuinely unordered — nondeterministic pagination, a regression the plan's verbatim Pattern 5 code didn't account for.
- **Fix:** Explicit `.order_by("name")` after the annotation in `AccountViewSet.get_queryset()` (safe: annotate-without-values groups by PK, so ordering columns can't poison the aggregate). Warning gone, ordering deterministic again.
- **Files modified:** backend/apps/accounting/viewsets.py
- **Commit:** `28c8760`

## Known Stubs

None — all three deliverables are fully wired to real data: the balance annotation reads live ledger rows, the summary aggregates the real filtered queryset, and the 409 guard sits on the live destroy paths.

## Threat Flags

None — all new surface (summary aggregation boundary, destroy-path error mapping, response shaping) was enumerated in the plan's threat model (T-04-17/T-04-18/T-04-19), and each `mitigate` disposition has its dedicated green test (isolation, generic-409, structural per-currency grouping).

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 (RED) | `7f936a4` | test(04-06): add failing current_balance tests (D-02) |
| 1 (GREEN) | `28c8760` | feat(04-06): annotate account current_balance (D-02) |
| 2 (RED) | `2b95866` | test(04-06): add failing summary endpoint tests (TXN-05, INCOME-02) |
| 2 (GREEN) | `e7665e5` | feat(04-06): add /api/transactions/summary/ aggregation (TXN-05, INCOME-02) |
| 3 (RED) | `e7b7b14` | test(04-06): add failing in-use delete 409 tests (Pitfall 1) |
| 3 (GREEN) | `3a4fd44` | feat(04-06): map ProtectedError to 409 in_use on destroy (Pitfall 1) |

## Self-Check: PASSED

All 7 claimed files exist on disk; all 6 task commit hashes present in git history; STATE.md/ROADMAP.md/REQUIREMENTS.md untouched (orchestrator-owned); working tree clean apart from this SUMMARY.
