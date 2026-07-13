---
phase: 04-transactions-transfers-income-reporting
plan: 04
subsystem: backend-transfers
tags: [django, drf, transfers, atomicity, services, multi-tenancy, security, tdd]
requires:
  - "04-01: Transaction model with transfer_group UUID + D-01 CheckConstraints"
  - "04-03: OwnedPrimaryKeyRelatedField, TransactionSerializer (leg responses), transfer-leg guard on the generic endpoint"
provides:
  - "apps/accounting/services.py — the repo's first services module: create_transfer/update_transfer/delete_transfer, each @transaction.atomic"
  - "Live /api/transfers/ pair endpoints (TXN-03): POST create, PATCH/DELETE by transfer_group, 404-not-403 for unowned groups"
  - "TransferSerializer with contracted 400 codes: same_account, currency_mismatch (same-currency-only this phase per UI-SPEC §2e)"
  - "Proven D-01 atomicity: forced mid-pair failure persists ZERO rows (load-bearing test green)"
affects:
  - "04-05: frontend useTransfers hooks consume this exact wire contract"
  - "04-06: transfer legs excluded from report aggregation via kind filter (rows now creatable)"
  - "Phase 10: cross-currency transfers relax the currency_mismatch rule with exchange-rate infrastructure"
tech-stack:
  added: []
  patterns:
    - "services.py for multi-row atomic mutations — viewsets never touch Transaction.objects for transfers; ARCHITECTURE.md's 'create a transfer is one function' mandate"
    - "Plain (non-model) Serializer for intents that aren't models; validated_data splats directly into the service's keyword-only signature"
    - "Pair addressed only by transfer_group; select_for_update on the owner-scoped pair for update; != 2 legs is DoesNotExist"
    - "Malformed detail pk (non-UUID) maps to 404, indistinguishable from nonexistent"
key-files:
  created:
    - backend/apps/accounting/services.py
    - backend/apps/accounting/tests/test_transfers.py
  modified:
    - backend/apps/accounting/serializers.py
    - backend/apps/accounting/viewsets.py
    - backend/api/urls.py
decisions:
  - "Archived-account rejection applies on CREATE only; pair-PATCH passes context is_update=True so editing a transfer whose account was archived later stays submittable (UI-SPEC §2e edit behavior)"
  - "partial_update requires the FULL body (documented in docstring): both legs are rewritten from complete new state — a partial pair rewrite has no coherent meaning"
  - "Body validation runs before the group lookup (plan-specified order), so an unowned group with an invalid body returns 400 not 404 — leaks nothing about the group's existence"
metrics:
  duration: "~5 min"
  completed: "2026-07-13"
  tasks: 2
  tests-added: 17
  tests-total-backend: 115
---

# Phase 4 Plan 04: Atomic Transfer Pairs + /api/transfers/ Summary

**One-liner:** D-01's paired-transaction transfers are live — atomic create/update/delete service functions (forced mid-pair failure provably persists zero rows), a plain TransferSerializer with the contracted `same_account`/`currency_mismatch` 400 codes, and pair-level `/api/transfers/` endpoints addressed by `transfer_group` — 17 new tests, 115/115 backend suite green.

## What Was Built

### Task 1 — Transfer service functions with atomicity proof (RED `0ef6ed4`, GREEN `70d344d`)
- `backend/apps/accounting/services.py` (the repo's first services module): `create_transfer` copied verbatim from RESEARCH Pattern 3 — out leg `-amount` on `from_account`, in leg `+amount` on `to_account`, both `kind="transfer"` sharing one `uuid.uuid4()` group, inside one `@transaction.atomic` block.
- `update_transfer`: `select_for_update()` on `Transaction.objects.for_user(owner).filter(transfer_group=...)`; `!= 2` legs raises `Transaction.DoesNotExist`; out-leg identified by `amount < 0`; both legs rewritten in place (same PKs, same group) from the complete new values.
- `delete_transfer`: owner-scoped pair delete; `count() != 2` raises `DoesNotExist`.
- **The load-bearing test:** `test_create_transfer_is_atomic` wraps `Transaction.objects.create` so the SECOND leg write raises — asserts the exception propagates, both create calls were attempted, and `Transaction.objects.count() == 0` afterward. D-01's guarantee is proven, not assumed.
- 6 service tests green, including bob-cannot-touch-alice's-group owner scoping.

### Task 2 — TransferSerializer + /api/transfers/ endpoints (RED `ffe8545`, GREEN `f3a60c6`)
- `TransferSerializer` (plain `Serializer`, not ModelSerializer): both account fields are `OwnedPrimaryKeyRelatedField` (cross-owner id 400s as "does not exist" — T-04-12), `amount` DecimalField with `min_value=Decimal("0.001")` (no float contamination), `validate()` raises field-keyed `{"to_account": ["same_account"]}` for from==to and `{"to_account": ["currency_mismatch"]}` for cross-currency (T-04-14, UI-SPEC §2e's same-currency-only rule), archived accounts rejected on create only.
- `TransferViewSet(viewsets.ViewSet)` — deliberately not `OwnedModelViewSet` (no backing model): `create` → 201 `{"transfer_group": "<uuid>", "legs": [TransactionSerializer × 2]}`; `partial_update(pk=transfer_group)` validates the full body then delegates to `services.update_transfer`; `destroy` → 204. `Transaction.DoesNotExist` and malformed (non-UUID) pks both map to `NotFound` (404-not-403, T-04-13). Zero direct `Transaction.objects` queries in the class body — all data access via services.
- Routed at `/api/transfers/` (`basename="transfer"`); 11 API tests green covering the full rejection matrix (cross-currency, same account, cross-owner both sides, non-positive amount, archived account), pair PATCH/DELETE with ORM verification, unowned-group 404 with data-intact assertion, malformed-group 404, and 401.

## Wire Contract (established for 04-05 frontend hooks)

- POST `/api/transfers/` body: `{from_account, to_account, amount: "positive decimal string", date: "YYYY-MM-DD", note?}` → 201 `{"transfer_group": "<uuid>", "legs": [row, row]}` (rows are the full TransactionSerializer shape; out leg first, amounts `"-N.NNN"`/`"N.NNN"`)
- PATCH `/api/transfers/{transfer_group}/` — FULL body (same fields as POST), rewrites the pair → 200, same response shape
- DELETE `/api/transfers/{transfer_group}/` → 204
- Unowned/nonexistent/malformed group → 404. Validation → 400 field-keyed: `to_account: "currency_mismatch" | "same_account"`

## Verification Results

- `pytest apps/accounting/tests/test_transfers.py` — 17/17 (6 service + 11 API)
- `pytest apps/accounting` — 81/81; full backend suite — 115/115 (1 pre-existing Phase 1 `ExampleOwnedRecord` warning, untouched)
- Acceptance greps: `@transaction.atomic` ×3 in services.py; `for_user(` ×3 and `filter(owner=` ×0 in services.py; `currency_mismatch`/`same_account` literal in serializers.py (3 hits); 0 `Transaction.objects` occurrences in the TransferViewSet class body; atomicity test asserts `Transaction.objects.count() == 0` after forced mid-pair failure
- All five must-have truths hold (atomic pair with zero-row rollback proof; signed same-magnitude legs with shared group; cross-currency 400; pair-level PATCH/DELETE with unowned-group 404; same-account and cross-owner rejection)

## TDD Gate Compliance

- Task 1: RED `0ef6ed4` (collection ImportError — services module absent) → GREEN `70d344d` (6 passing). Gate sequence intact.
- Task 2: RED `ffe8545` (9 API tests failing against the missing route) → GREEN `f3a60c6` (17 passing). Gate sequence intact. Note: the two 404-expecting tests passed vacuously in RED (no route also 404s); they became meaningful assertions once the route existed and are exercised against live service lookups in GREEN.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Test bug] Unowned-group PATCH test used an invalid body, masking the 404 under a 400**
- **Found during:** Task 2 (GREEN run)
- **Issue:** The RED test gave bob a body with the same account on both sides (`bob_irr → bob_irr`); the plan's specified order (validate body, then group lookup) meant `same_account` 400 fired before the service's owner-scoped 404 could.
- **Fix:** Gave bob a second IRR account so his body is fully valid — the 404 now provably comes from the owner-scoped group lookup, which is what the test exists to prove.
- **Files modified:** backend/apps/accounting/tests/test_transfers.py
- **Commit:** `f3a60c6`

**2. [Rule 1 - Acceptance-grep collision] Reworded services.py module docstring**
- **Found during:** Task 1 (acceptance check)
- **Issue:** The module docstring's prose mentioned `@transaction.atomic` and `filter(owner=` literally, making the plan's grep-count criteria (exactly 3 / exactly 0) count documentation instead of code.
- **Fix:** Reworded the prose ("runs inside one database transaction", "never a raw owner filter") so the greps measure code only. No behavior change.
- **Files modified:** backend/apps/accounting/services.py
- **Commit:** `70d344d`

### Beyond-spec additions (in-scope, from the plan's own action text)

- `test_archived_account_rejected_on_create` and `test_malformed_group_404` — both behaviors are mandated by the plan's action steps (archived-account A3 mirror; non-UUID pk → 404) but were absent from its behavior list; tests added so neither rule is unproven.

## Known Stubs

None — the endpoints are fully wired to the atomic service layer and real data. The 04-03 `transfer_peer_account_name` annotation now populates on the generic list for the transfer rows this plan makes creatable.

## Threat Flags

None — all new surface (`/api/transfers/` boundary, pair mutations, account FK attachment) was enumerated in the plan's threat model (T-04-11 through T-04-14), and each `mitigate` disposition has its dedicated green test (forced-rollback, cross-owner FK 400, unowned-group 404, currency_mismatch 400).

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 (RED) | `0ef6ed4` | test(04-04): add failing transfer service tests |
| 1 (GREEN) | `70d344d` | feat(04-04): implement atomic transfer pair service |
| 2 (RED) | `ffe8545` | test(04-04): add failing /api/transfers/ API tests |
| 2 (GREEN) | `f3a60c6` | feat(04-04): wire /api/transfers/ pair endpoints (TXN-03) |

## Self-Check: PASSED

All 6 claimed files exist on disk; all 4 task commit hashes present in git history; STATE.md/ROADMAP.md untouched (orchestrator-owned); working tree clean apart from this SUMMARY.
