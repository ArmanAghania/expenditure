---
phase: 04-transactions-transfers-income-reporting
verified: 2026-07-14T13:30:00Z
status: passed
score: 5/5 success criteria verified (7/7 requirement IDs accounted for)
overrides_applied: 0
re_verification:
  previous_status: none
  note: "Initial verification; runs after code-review-fix commit b10fc0a (FilterBar WR-01 amount-gating)."
known_non_blocking:
  - "IN-01 formatMoney negative-zero for round-to-zero magnitudes (backend/frontend money display) — deliberately logged-not-fixed."
  - "IN-02 services.py StopIteration guard on a corrupt same-sign transfer pair (not reachable via sanctioned paths) — deliberately logged-not-fixed."
---

# Phase 4: Transactions, Transfers, Income & Reporting Verification Report

**Phase Goal:** Users can record their day-to-day financial activity — expenses, income (including named income sources), and transfers — and see it summarized.
**Verified:** 2026-07-14T13:30:00Z
**Status:** passed
**Re-verification:** No — initial verification (runs after review-fix commit b10fc0a)

## Goal Achievement

### Observable Truths (ROADMAP Success Criteria — the contract)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User can record an expense against an account and category | ✓ VERIFIED | `TransactionSerializer.validate` requires an expense-type `category`, rejects mismatches (serializers.py:146-154); positive wire amount stored NEGATIVE (`attrs["amount"] = -amount` for expense, line 171). Live E2E step 4: `-IRR 250,000` row + Checking balance 1,000,000→750,000. |
| 2 | User can define an income source and log income linked to an account | ✓ VERIFIED | `IncomeSource` model + `IncomeSourceViewSet(OwnedModelViewSet)` + `/api/income-sources/` route; income requires BOTH income `category` AND `income_source` (serializers.py:155-163, D-04). Live E2E step 3 (create→rename→archive→unarchive) + step 5 (`+IRR 900,000`, Acme Corp under IRR group). IncomeSourcesPage archive-only UI (no delete). |
| 3 | User can transfer between two own accounts, not counted as income/expense | ✓ VERIFIED | `create_transfer` @transaction.atomic writes signed pair sharing `transfer_group` (services.py:28-51); summary filters `kind="expense"/"income"` so transfers structurally excluded (viewsets.py:138,144). Same-currency + from≠to enforced (serializers.py:227-234). Live E2E step 6: 2 legs, neither in summary, opposite balance movement. |
| 4 | User can view spend-by-category reports, per account and overall | ✓ VERIFIED | `summary` @action groups per currency via `_group_by_currency` keyed on `account__currency` — blended total impossible by construction (viewsets.py:26-44,124-166); reuses `filter_queryset` so `?account=` yields per-account report; `.order_by()` after `.values().annotate()` closes Pitfall 4. Live E2E step 7: independent IRR + USD groups, no "Total" row. |
| 5 | User can search/filter by date range, account, category, and amount | ✓ VERIFIED | `TransactionFilterSet`: date_from/date_to/account/category/income_source/kind/amount_min/amount_max; amount on absolute magnitude (filters.py:30-36). FilterBar commits Gregorian ISO dates via `dateObjectToApi`; amount bounds gated on validity (WR-01). Live E2E step 8: all four filter behaviors + distinct filtered-empty copy. |

**Score:** 5/5 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `backend/apps/accounting/models.py` | Transaction + IncomeSource, CheckConstraints | ✓ VERIFIED | `transfer_group_iff_transfer` + `amount_nonzero` constraints; all 3 FKs `on_delete=PROTECT`; signed-amount ledger. |
| `backend/apps/accounting/services.py` | Atomic transfer create/update/delete | ✓ VERIFIED | All three @transaction.atomic; both-legs-or-neither; `.for_user()` scoping → DoesNotExist → 404. |
| `backend/apps/accounting/serializers.py` | Owned-FK, signed storage, transfer guard | ✓ VERIFIED | `OwnedPrimaryKeyRelatedField` on account/category/income_source; kind-specific validation; kind='transfer' rejected. |
| `backend/apps/accounting/viewsets.py` | summary @action, balance annotation, 409 mixin | ✓ VERIFIED | Per-currency summary; `txn_sum` annotation with aggregate fallback; `ProtectedErrorDestroyMixin`; transfer-leg mutation guard on update+destroy. |
| `backend/apps/accounting/filters.py` | TransactionFilterSet (TXN-06) | ✓ VERIFIED | All filter params present; abs-magnitude amount filtering. |
| `backend/apps/core/serializer_fields.py` | OwnedPrimaryKeyRelatedField | ✓ VERIFIED | Queryset scoped via `.for_user(user)`; cross-owner ID → 400 as nonexistent. |
| `frontend/src/features/transactions/FilterBar.tsx` | Filter bar with validity-gated amounts | ✓ VERIFIED | Local input state; only `AMOUNT_BOUND_PATTERN`-valid values commit; invalid drops key + inline error (b10fc0a). |
| `frontend/src/features/transactions/SummarySection.tsx` | Per-currency panels, no blended total | ✓ VERIFIED | Iterates currencies, formatMoney per row; parseFloat only for proportion-bar geometry (sanctioned). |
| `frontend/src/features/transactions/TransactionsPage.tsx` | D-09 combined surface | ✓ VERIFIED | Single filter state feeds list + summary; routed + nav-reachable. |
| `frontend/src/features/income-sources/IncomeSourcesPage.tsx` | INCOME-01 archive-only screen | ✓ VERIFIED | Routed, archive/unarchive, no delete path. |
| `frontend/src/app/Router.tsx` + `AppBar.tsx` | Routes + menu wiring | ✓ VERIFIED | `/transactions` + `/income-sources` ProtectedRoute-gated; menu order Transactions→Accounts→Categories→Income sources→Settings→divider→Sign out (UI-SPEC §1). |

### Key Link Verification

| From | To | Via | Status |
|------|----|----|--------|
| TransactionSerializer | OwnedPrimaryKeyRelatedField | account/category/income_source scoped fields | ✓ WIRED |
| TransactionViewSet.summary | TransactionFilterSet | `filter_queryset(get_queryset())` — same as list | ✓ WIRED |
| AccountSerializer.current_balance | AccountViewSet annotation | `getattr(obj, 'txn_sum')` + aggregate fallback | ✓ WIRED |
| TransferViewSet | services.py | create/partial_update/destroy delegate | ✓ WIRED |
| FilterBar date pickers | apiDate.ts | `dateObjectToApi` before filter state | ✓ WIRED |
| TransactionsPage | useTransactionsInfiniteQuery + Summary | single filters object to both (D-09) | ✓ WIRED |
| AppBar menu items | routes | `navigate("/transactions")` / `/income-sources` | ✓ WIRED |

### Behavioral Spot-Checks (live test suites, post-review-fix)

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Backend domain + isolation + reports + transfers | `docker compose exec -T backend pytest -q` | 133 passed, 1 warning (pre-existing ExampleOwnedRecord) | ✓ PASS |
| Frontend unit/integration (incl. FilterBar WR-01) | `docker compose exec -T frontend npm test -- --run` | 203 passed (28 files); FilterBar 6/6 | ✓ PASS |
| Frontend typecheck | `docker compose exec -T frontend npx tsc --noEmit` | exit 0, clean | ✓ PASS |

Note: frontend count is 203 (not 201 as in 04-10-SUMMARY) because review-fix b10fc0a added 2 FilterBar WR-01 tests — consistent with 04-REVIEW-FIX.md.

### FilterBar WR-01 Fix — Independent Re-Verification

The review-fix (b10fc0a) post-dates the live E2E pass. Re-verified by direct code read + test run (a new browser pass is not required for this input-gating change):

- **Code (FilterBar.tsx:138-153):** `handleAmountChange` writes raw text to local `amountInputs` state; only commits to shared filter state when `trimmed !== "" && AMOUNT_BOUND_PATTERN.test(trimmed)`, otherwise `delete next[key]`. Invalid text can never become an `amount_min`/`amount_max` query param. Resync effect (117-136) adopts external bound changes without clobbering mid-typing text; Clear button resets local text explicitly.
- **Four covered behaviors present as passing tests** (FilterBar.test.tsx, all 6/6 green):
  1. Invalid input (`"abc"`, `".5"`) never appears in any emitted filter object (line 250).
  2. Inline error helper still shows for invalid text (lines 259, 267).
  3. Previously-committed `"900"` removed when text turns invalid (`"900."`), re-commits when valid (`"900.5"`) (line 273).
  4. Valid input still commits + digit-normalization (line 215) and re-commit assertions.

### Requirements Coverage

| Requirement | Source Plan(s) | Status | Evidence |
|-------------|----------------|--------|----------|
| TXN-01 (record expense) | 04-01, 03, 07, 10 | ✓ SATISFIED | SC1; signed negative storage; REQUIREMENTS.md Complete (Plan 04-10) |
| TXN-02 (record income) | 04-01, 03, 07, 10 | ✓ SATISFIED | SC2; income category+source required |
| TXN-03 (transfer) | 04-04, 07, 10 | ✓ SATISFIED | SC3; atomic pair, same-currency, excluded from aggregates |
| TXN-05 (spend-by-category reports) | 04-06, 09, 10 | ✓ SATISFIED | SC4; per-currency summary, per-account + overall |
| TXN-06 (search/filter) | 04-02, 03, 05, 09, 10 | ✓ SATISFIED | SC5; FilterSet + FilterBar all four dimensions |
| INCOME-01 (define income sources) | 04-01, 05, 08, 10 | ✓ SATISFIED | SC2; IncomeSource CRUD + archive |
| INCOME-02 (log income from source) | 04-06, 07, 09, 10 | ✓ SATISFIED | SC2; income-by-source per-currency reporting |

All 7 declared requirement IDs accounted for. No orphaned requirements: REQUIREMENTS.md maps exactly these 7 to Phase 4, all marked Complete (Plan 04-10). (TXN-04/categories was Phase 3.)

### Domain Guarantee Trace (load-bearing invariants, direct code read)

| Guarantee | Status | Evidence |
|-----------|--------|----------|
| Transfer atomicity (both legs or neither) | ✓ HOLDS | services.py all @transaction.atomic; forced mid-pair rollback tested (test_transfers.py:83 per review). |
| Per-currency, never blended summary | ✓ HOLDS | `_group_by_currency` dict keyed by currency — blended total impossible by construction; SummarySection renders per-currency only. |
| Transfer exclusion from aggregates | ✓ HOLDS | summary filters kind="expense"/"income"; live E2E: no "Transfer"/amount in either panel. |
| Owned-FK scoping on all 3 Transaction FKs | ✓ HOLDS | account/category/income_source all `OwnedPrimaryKeyRelatedField`; transfer accounts too. Cross-owner → 400-as-nonexistent. |
| Transfer-leg mutation guard | ✓ HOLDS | perform_update/perform_destroy + serializer.validate reject kind="transfer" (defense-in-depth). |
| PROTECT FKs → 409 not 500 | ✓ HOLDS | `ProtectedErrorDestroyMixin`; live E2E step 11 observed ProtectedError at DB layer. |

### Anti-Patterns Found

None blocking. Two known INFO items deliberately logged-not-fixed (per 04-REVIEW / 04-REVIEW-FIX), non-blocking:
- **IN-01** `formatMoney.ts`: negative-zero display for tiny magnitudes rounding to zero (e.g. `-IRR 0`). Cosmetic.
- **IN-02** `services.py:72-73`: unguarded `StopIteration` → 500 on a corrupt same-sign transfer pair, only reachable via out-of-band writes (CheckConstraints prevent it through sanctioned paths). Not reachable through reviewed code.

### Human Verification Required

None outstanding. The full Phase 4 user loop was already driven live by a real Chrome browser against the running Docker stack (04-10-SUMMARY, 11/11 steps passing on observed real values): expense with balance movement, sourced income, same-currency transfer with leg exclusion + opposite balance movement, per-currency never-blended reports, all four filter behaviors, delete→Undo→balance-restore, and fa/RTL/Persian-digit/Jalali spot-check. The only change post-dating that pass (FilterBar WR-01 gating) is a pure input-gating fix independently re-verified above via code + tests. The standing RTL full-visual convention from Phases 2/3 was exercised (screenshot captured) and is not a Phase-4-specific blocker.

### Gaps Summary

No gaps. All 5 ROADMAP success criteria are satisfied by substantive, wired, data-flowing implementation; all 7 requirement IDs are accounted for and marked Complete; both full test suites and the typecheck are green after the review-fix commit; and the load-bearing domain invariants (transfer atomicity, per-currency non-blending, transfer exclusion, owned-FK scoping) hold under direct code trace and live E2E observation.

---

_Verified: 2026-07-14T13:30:00Z_
_Verifier: Claude (gsd-verifier)_
