---
phase: 04-transactions-transfers-income-reporting
reviewed: 2026-07-14T00:00:00Z
depth: standard
files_reviewed: 55
files_reviewed_list:
  - backend/api/urls.py
  - backend/apps/accounting/admin.py
  - backend/apps/accounting/filters.py
  - backend/apps/accounting/migrations/0002_incomesource_transaction.py
  - backend/apps/accounting/models.py
  - backend/apps/accounting/serializers.py
  - backend/apps/accounting/services.py
  - backend/apps/accounting/tests/test_accounts_api.py
  - backend/apps/accounting/tests/test_categories_api.py
  - backend/apps/accounting/tests/test_filters.py
  - backend/apps/accounting/tests/test_income_sources_api.py
  - backend/apps/accounting/tests/test_reports.py
  - backend/apps/accounting/tests/test_transaction_isolation.py
  - backend/apps/accounting/tests/test_transactions_api.py
  - backend/apps/accounting/tests/test_transfers.py
  - backend/apps/accounting/viewsets.py
  - backend/apps/core/serializer_fields.py
  - backend/apps/core/viewsets.py
  - frontend/src/app/AppBar.test.tsx
  - frontend/src/app/AppBar.tsx
  - frontend/src/app/Router.tsx
  - frontend/src/features/accounts/AccountsPage.test.tsx
  - frontend/src/features/accounts/AccountsPage.tsx
  - frontend/src/features/categories/CategoriesPage.test.tsx
  - frontend/src/features/categories/CategoriesPage.tsx
  - frontend/src/features/income-sources/IncomeSourcesPage.test.tsx
  - frontend/src/features/income-sources/IncomeSourcesPage.tsx
  - frontend/src/features/transactions/AddTransactionDialog.test.tsx
  - frontend/src/features/transactions/AddTransactionDialog.tsx
  - frontend/src/features/transactions/FilterBar.test.tsx
  - frontend/src/features/transactions/FilterBar.tsx
  - frontend/src/features/transactions/SummarySection.test.tsx
  - frontend/src/features/transactions/SummarySection.tsx
  - frontend/src/features/transactions/TransactionsPage.test.tsx
  - frontend/src/features/transactions/TransactionsPage.tsx
  - frontend/src/i18n/i18n.test.ts
  - frontend/src/i18n/index.ts
  - frontend/src/i18n/locales/en/categories.json
  - frontend/src/i18n/locales/en/common.json
  - frontend/src/i18n/locales/en/transactions.json
  - frontend/src/i18n/locales/fa/categories.json
  - frontend/src/i18n/locales/fa/common.json
  - frontend/src/i18n/locales/fa/transactions.json
  - frontend/src/lib/api/client.ts
  - frontend/src/lib/api/useAccounts.ts
  - frontend/src/lib/api/useCategories.test.ts
  - frontend/src/lib/api/useCategories.ts
  - frontend/src/lib/api/useIncomeSources.test.ts
  - frontend/src/lib/api/useIncomeSources.ts
  - frontend/src/lib/api/useTransactions.test.ts
  - frontend/src/lib/api/useTransactions.ts
  - frontend/src/lib/date/apiDate.test.ts
  - frontend/src/lib/date/apiDate.ts
  - frontend/src/lib/money/formatMoney.test.ts
  - frontend/src/lib/money/formatMoney.ts
findings:
  critical: 0
  warning: 1
  info: 2
  total: 3
status: issues_found
---

# Phase 4: Code Review Report

**Reviewed:** 2026-07-14T00:00:00Z
**Depth:** standard
**Files Reviewed:** 55
**Status:** issues_found

## Summary

Phase 4 (Transactions, Transfers, Income & Reporting) is a high-quality,
heavily-documented implementation. The domain-critical paths this review
targeted all hold up under tracing:

- **Money conservation:** Transfer create/update/delete all run inside a single
  `@transaction.atomic` in `services.py`; both legs or neither. `update_transfer`
  locks the pair with `select_for_update()` and rewrites both legs; the generic
  `/api/transactions/` endpoint rejects `kind="transfer"` on both the serializer
  (`validate`) and the viewset (`perform_update`/`perform_destroy`) layers. The
  forced mid-pair-failure rollback is directly tested (test_transfers.py:83).
- **Aggregation correctness:** `/summary/` groups per currency structurally (dict
  keyed by `account__currency`), never blends, excludes transfers via the
  `kind="expense"/"income"` filters, and re-asserts `.order_by()` after
  `.values().annotate()` to keep `Meta.ordering` out of GROUP BY (Pitfall 4).
  The GROUP-BY regression, transfer exclusion, per-currency separation, and
  filter parity are all tested (test_reports.py).
- **Ownership/isolation:** Every FK write path uses `OwnedPrimaryKeyRelatedField`;
  transfer group lookups go through `.for_user(owner)` → `DoesNotExist` → 404;
  cross-owner and malformed-group cases are tested and return 400/404 not 500.
- **Decimal handling:** Signed storage with sign derived from `kind`; the
  frontend never coerces money to `Number` outside the sanctioned SummarySection
  proportion-bar geometry.

No blockers found. One robustness defect (invalid amount-filter input reaching
the API) and two minor items are documented below.

## Warnings

### WR-01: Invalid amount-filter input is committed to filter state and sent to the API, forcing a 400 error screen

**File:** `frontend/src/features/transactions/FilterBar.tsx:91-104`
**Issue:** `handleAmountChange` writes any non-empty normalized value straight
into filter state (`next[key] = normalized`) regardless of validity. The
`amountFieldError` check (line 103-104) only drives the inline red helper text;
it does not gate whether the value is committed. Because that same `filters`
object feeds `useTransactionsInfiniteQuery` and `useTransactionsSummaryQuery`
directly, an invalid value (e.g. `"abc"`, `"12."`, or `".5"` typed into the
Min/Max amount box — `inputMode="decimal"` is only a hint, not enforcement)
becomes an `amount_min`/`amount_max` query param. `filters.py`'s `NumberFilter`
parses through `forms.DecimalField`, and per the module's own docstring an
unparseable value is "a 400 via DjangoFilterBackend, never a silent unfiltered
result." The result: both the transaction list and the summary panels drop into
their generic error state ("Something went wrong / Failed to load") while the
user is mid-typing a filter. Contrast `AddTransactionDialog`, which correctly
gates submission on `isAmountValid` — FilterBar has no equivalent guard.
**Fix:** Only commit the value when it passes `AMOUNT_BOUND_PATTERN` (keep the
prior valid value, or drop the key, while the field is invalid). For example:
```ts
const handleAmountChange =
  (key: "amount_min" | "amount_max") => (event: { target: { value: string } }) => {
    const normalized = toEnglishDigits(event.target.value);
    const next = { ...filters };
    const trimmed = normalized.trim();
    if (trimmed === "") {
      delete next[key];
    } else if (AMOUNT_BOUND_PATTERN.test(trimmed)) {
      next[key] = trimmed; // only a wire-valid decimal magnitude reaches the API
    } else {
      return; // hold the last committed filter state; inline error still shows
    }
    onChange(next);
  };
```
(The visible-but-uncommitted text would need to be tracked in local input state,
mirroring the dialog's watch/validate split, so the error helper still renders.)

## Info

### IN-01: formatMoney can render a negative-zero for tiny magnitudes that round to zero

**File:** `frontend/src/lib/money/formatMoney.ts:125-152`
**Issue:** The sign is captured before rounding the magnitude, then re-prefixed
unconditionally. A value like `"-0.001"` for IRR (0 decimal places) rounds the
magnitude to `"0"` but keeps `sign = "-"`, producing `"-IRR 0"` (or `"−۰ ریال"`
in Persian, `"-$0.00"` for a `"-0.004"` USD value). Current-balance sums are
3-place decimals so sub-unit negatives are reachable at display time. A negative
sign on a zero display is misleading.
**Fix:** After rounding, suppress the sign when the rounded magnitude is all
zeros, e.g. treat `intPart === "0" && /^0*$/.test(fracPart)` as unsigned before
composing `numeralCore`.

### IN-02: update_transfer raises an unhandled StopIteration (500) on a corrupt same-sign pair

**File:** `backend/apps/accounting/services.py:72-73`
**Issue:** `out_leg`/`in_leg` are selected via `next(leg for leg in legs if
leg.amount < 0/ > 0)`. The `CheckConstraint`s enforce `amount != 0` and
transfer-group presence but do NOT enforce that a pair carries opposite signs.
If a group ever reached a two-legs-same-sign state (only via out-of-band writes,
not the sanctioned service paths), `next(...)` raises `StopIteration`, which
surfaces as an unhandled 500 rather than a clean 404/409. Not reachable through
the reviewed code paths, so severity is low.
**Fix:** Guard the selection, e.g. raise `Transaction.DoesNotExist` (→ 404) if
either `next()` finds no matching leg, so a corrupt group degrades gracefully:
```python
out_leg = next((leg for leg in legs if leg.amount < 0), None)
in_leg = next((leg for leg in legs if leg.amount > 0), None)
if out_leg is None or in_leg is None:
    raise Transaction.DoesNotExist(f"Transfer pair {transfer_group} is malformed.")
```

---

_Reviewed: 2026-07-14T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
