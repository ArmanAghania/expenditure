---
phase: 03-accounts-categories
reviewed: 2026-07-13T00:00:00Z
depth: standard
files_reviewed: 31
files_reviewed_list:
  - backend/api/urls.py
  - backend/apps/accounting/admin.py
  - backend/apps/accounting/migrations/0001_initial.py
  - backend/apps/accounting/models.py
  - backend/apps/accounting/serializers.py
  - backend/apps/accounting/tests/test_account_isolation.py
  - backend/apps/accounting/tests/test_accounts_api.py
  - backend/apps/accounting/tests/test_categories_api.py
  - backend/apps/accounting/tests/test_category_isolation.py
  - backend/apps/accounting/viewsets.py
  - backend/config/settings/base.py
  - frontend/src/app/AppBar.test.tsx
  - frontend/src/app/AppBar.tsx
  - frontend/src/app/Router.tsx
  - frontend/src/features/accounts/AccountsPage.test.tsx
  - frontend/src/features/accounts/AccountsPage.tsx
  - frontend/src/features/categories/CategoriesPage.test.tsx
  - frontend/src/features/categories/CategoriesPage.tsx
  - frontend/src/features/settings/SettingsPage.tsx
  - frontend/src/i18n/index.ts
  - frontend/src/i18n/locales/en/accounts.json
  - frontend/src/i18n/locales/en/categories.json
  - frontend/src/i18n/locales/en/common.json
  - frontend/src/i18n/locales/fa/accounts.json
  - frontend/src/i18n/locales/fa/categories.json
  - frontend/src/i18n/locales/fa/common.json
  - frontend/src/lib/api/useAccounts.test.ts
  - frontend/src/lib/api/useAccounts.ts
  - frontend/src/lib/api/useCategories.test.ts
  - frontend/src/lib/api/useCategories.ts
  - frontend/src/lib/currency/currencyOptions.ts
  - frontend/src/lib/money/formatMoney.test.ts
  - frontend/src/lib/money/formatMoney.ts
findings:
  critical: 1
  warning: 4
  info: 4
  total: 9
status: issues_found
---

# Phase 3: Code Review Report

**Reviewed:** 2026-07-13T00:00:00Z
**Depth:** standard
**Files Reviewed:** 31
**Status:** issues_found

## Summary

Phase 3's backend layer (Account/Category models, serializers, viewsets, admin, migration) is clean and follows the established `OwnedModel`/`OwnedModelViewSet`/`OwnedModelAdmin` conventions correctly — money is `DecimalField` throughout, owner scoping is structurally enforced, and the isolation test suites correctly assert 404-not-403 behavior. The `opening_balance` immutability pattern (D-01) is implemented with an explicit defense-in-depth serializer override, which is good practice.

The frontend layer has one real, reachable correctness bug: the Opening Balance input's validation does not enforce per-currency decimal-place limits as the phase's own `03-UI-SPEC.md` and `formatMoney.ts`'s own code comments require, and `formatMoney()` truncates (rather than rounds) excess fractional digits on display — the combination means a user can enter and save an amount whose displayed balance silently differs from the stored value. There are also several missing-error-handling and loading/error-state gaps in the two new pages, and a small inconsistency between how `Account.opening_balance` and `Category.category_type` immutability are enforced server-side.

## Critical Issues

### CR-01: Opening Balance accepts more decimal precision than the currency displays, and `formatMoney` silently truncates instead of rounding — displayed balance can differ from the stored balance

**File:** `frontend/src/features/accounts/AccountsPage.tsx:35, 67, 225-240`
**File:** `frontend/src/lib/money/formatMoney.ts:10-15, 81-82`

**Issue:** `03-UI-SPEC.md` (line 146) explicitly requires the Opening Balance field to be "validated against the currency's decimal-place limit from the table above", and `formatMoney.ts`'s own comment on `CURRENCY_DECIMAL_PLACES` says it is "Exported so the Accounts dialog (Plan 03-04) can reuse the same precision table for input validation instead of hardcoding a second copy." Neither happened: `AccountsPage.tsx` validates the field with a single generic `AMOUNT_PATTERN = /^-?\d+(\.\d+)?$/` (line 35) that does not depend on the selected currency at all, and never imports `CURRENCY_DECIMAL_PLACES`.

Because the backend `Account.opening_balance` field is a single generic `DecimalField(decimal_places=3)` shared across all 4 currencies (not per-currency), the backend will happily accept e.g. an IRR (0 decimal places) account with `opening_balance: "50.999"` — DRF's decimal validation only rejects >3 decimal places, not "more than this currency's normal precision."

Once stored, `formatMoney()` renders it by slicing (not rounding) the fractional part to the currency's `CURRENCY_DECIMAL_PLACES` count:
```ts
const fracPart =
  decimalPlaces > 0 ? rawFracPart.padEnd(decimalPlaces, "0").slice(0, decimalPlaces) : "";
```
For IRR (`decimalPlaces = 0`), `fracPart` becomes `""` unconditionally — the entire fractional part is dropped. Confirmed by direct simulation:
- `formatMoney("50.999", "IRR", "en")` → intPart `"50"`, no rounding up to `"51"` — the stored `0.999` vanishes from what the user sees.
- `formatMoney("100.567", "USD", "en")` → `"100.56"` instead of the correctly-rounded `"100.57"`.

This is reachable end-to-end: pick currency IRR in the Add Account dialog, type `50.999` as Opening balance — `AMOUNT_PATTERN.test("50.999")` passes, the Add button enables, the POST succeeds (3 decimal places ≤ the field's max), and the account list will forever display `IRR 50` for an account whose true stored balance is `50.999`. In a personal-finance app this is exactly the class of bug the project's "money must use DecimalField everywhere, never float" convention exists to prevent — the storage is correct, but the number shown to the user is not.

**Fix:**
```ts
// AccountsPage.tsx
import { CURRENCY_DECIMAL_PLACES } from "../../lib/money/formatMoney";

const amountPatternFor = (currency: Account["currency"]) => {
  const places = CURRENCY_DECIMAL_PLACES[currency];
  return places > 0
    ? new RegExp(`^-?\\d+(\\.\\d{1,${places}})?$`)
    : /^-?\d+$/;
};

const canSubmitCreate =
  watchedName.trim().length > 0 &&
  !!watchedCurrency &&
  amountPatternFor(watchedCurrency).test(watchedBalance.trim());
```
And show the existing (currently unused) `accounts:validationInvalidAmount` key as `helperText` when the pattern fails, the same way `errors.name` is surfaced today.

```ts
// formatMoney.ts — round instead of truncate
const fracDigits = rawFracPart.padEnd(decimalPlaces + 1, "0"); // one extra guard digit
// round rawFracPart to decimalPlaces using string/BigInt arithmetic, never Number(),
// e.g. via a small fixed-point rounding helper — never silently .slice() away real value.
```

## Warnings

### WR-01: `useAccountsQuery`/`useCategoriesQuery` silently drop every row past the first page (50 items)

**File:** `frontend/src/lib/api/useAccounts.ts:28-38`
**File:** `frontend/src/lib/api/useCategories.ts:35-45`

**Issue:** `REST_FRAMEWORK["PAGE_SIZE"] = 50` with `PageNumberPagination` (backend/config/settings/base.py:180-181) is applied globally, so `/api/accounts/` and `/api/categories/` both paginate. Both hooks do `return data.results;` and never look at `data.next`. Any user who accumulates more than 50 accounts, or more than 50 expense/income categories, will have the extra rows silently vanish from the page with no error, no "there are more" indicator, and no way to reach them — including newly-created ones once the count crosses the boundary (a create beyond page 1 wouldn't even show up after the list re-fetches, since it would land on page 2).

**Fix:** Either raise `PAGE_SIZE` to something clearly above any realistic personal-finance count and document the assumption, or fetch all pages (loop on `next`) in the query function, e.g.:
```ts
queryFn: async (): Promise<Account[]> => {
  const all: Account[] = [];
  let url: string | null = ACCOUNTS_PATH;
  while (url) {
    const res = await apiFetch(url);
    if (!res.ok) throw new Error("Failed to load accounts");
    const data = await res.json();
    all.push(...data.results);
    url = data.next;
  }
  return all;
},
```

### WR-02: `CategorySerializer` does not protect `category_type` immutability the way `AccountSerializer` protects `opening_balance`

**File:** `backend/apps/accounting/serializers.py:21-25`

**Issue:** `AccountSerializer.update()` explicitly pops `opening_balance` "as defense-in-depth against any client that resends the unchanged value" even though the frontend also disables the field. `CategorySerializer` has no analogous protection: the frontend's edit form only ever sends `{id, name}`, but nothing stops a direct `PATCH /api/categories/{id}/` with `{"category_type": "income"}` from flipping an existing expense category into an income category (or vice versa) — silently reclassifying every future item ever assigned to it once Phase 4 introduces transactions referencing categories by id. This is an inconsistency in how the same "defense-in-depth against a field that shouldn't change post-creation" principle is applied across the two models added in this same phase.

**Fix:**
```python
class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "category_type", "owner", "created_at", "updated_at"]
        read_only_fields = ["owner", "created_at", "updated_at"]

    def update(self, instance, validated_data):
        validated_data.pop("category_type", None)
        return super().update(instance, validated_data)
```
(If changing type post-creation is actually intended to be allowed, that should be a documented decision rather than an accidental gap — currently neither `03-CONTEXT.md` nor `03-UI-SPEC.md` states either way.)

### WR-03: `AccountsPage.handleUndo` has no error handling — an unarchive failure during Undo is an unhandled rejection with no user feedback

**File:** `frontend/src/features/accounts/AccountsPage.tsx:119-125`

**Issue:**
```ts
const handleUndo = async () => {
  const accountId = snackbar.accountId;
  setSnackbar((s) => ({ ...s, open: false }));
  if (accountId != null) {
    await unarchiveAccount.mutateAsync(accountId);
  }
};
```
Every other mutation call site in this file (`onSubmit`, `handleArchive`, `handleUnarchive`) wraps the `mutateAsync` call in `try/catch` and shows a `saveError`/error Snackbar on failure. `handleUndo` does not: if the network request fails, the promise rejects with nothing to catch it (an unhandled promise rejection), the account silently stays archived, and the user is given zero indication that "Undo" didn't work.

**Fix:**
```ts
const handleUndo = async () => {
  const accountId = snackbar.accountId;
  setSnackbar((s) => ({ ...s, open: false }));
  if (accountId == null) return;
  try {
    await unarchiveAccount.mutateAsync(accountId);
  } catch {
    setSnackbar({ open: true, kind: "saveError" });
  }
};
```

### WR-04: Loading and error states are conflated with "empty" in both AccountsPage and CategoriesPage

**File:** `frontend/src/features/accounts/AccountsPage.tsx:40, 281`
**File:** `frontend/src/features/categories/CategoriesPage.tsx:41-42`

**Issue:** `const { data: accounts = [] } = useAccountsQuery();` (and the equivalent for categories) discards `isLoading`/`isError`/`isPending` entirely. While the initial fetch is in flight, `accounts` is `[]`, so `AccountsPage` renders the "No accounts yet" empty state with an "Add account" CTA — even for a user who actually has accounts — until the request resolves. If the request fails outright (network error, 500, expired session before token refresh completes, etc.), the page permanently shows the same "No accounts yet" empty state, never surfacing that anything went wrong. The same applies to both category columns in `CategoriesPage`.

**Fix:** Destructure `isLoading`/`isError` and render distinct states:
```tsx
const { data: accounts = [], isLoading, isError } = useAccountsQuery();
if (isLoading) return <LoadingState />;
if (isError) return <ErrorState />;
if (accounts.length === 0) return <EmptyState />;
```

## Info

### IN-01: `accounts:validationInvalidAmount` is defined in both locale files but never referenced

**File:** `frontend/src/i18n/locales/en/accounts.json:27`
**File:** `frontend/src/i18n/locales/fa/accounts.json:27`

**Issue:** `03-UI-SPEC.md`'s copywriting contract (line 225) and Plan 03-02 both call for a "Validation — invalid amount" message, and the key exists in both locales, but `AccountsPage.tsx` never calls `t("accounts:validationInvalidAmount")` anywhere — the Add button is just silently disabled when the amount is malformed, with no explanation shown to the user (see also CR-01/WR's related amount-validation fix).

**Fix:** Wire the existing key up as `helperText` on the Opening Balance field once the per-currency pattern from CR-01 is in place, mirroring how `errors.name` already surfaces `validationNameRequired`.

### IN-02: Backend test compares a `Decimal` field to `pytest.approx(float)`

**File:** `backend/apps/accounting/tests/test_accounts_api.py:61`

**Issue:** `assert account.opening_balance == pytest.approx(100.0)` compares the stored `Decimal` against a Python float via approximate equality. It happens to pass here, but it's a float-based assertion over the one field in this codebase whose entire reason for being a `DecimalField` is to never touch a float (per `CLAUDE.md`'s explicit "money... never float" rule). A future refactor that introduces genuine rounding/precision differences could be masked by the tolerance in `approx`.

**Fix:** `assert account.opening_balance == Decimal("100.000")` — exact, and consistent with the project's own money-handling stance.

### IN-03: No uniqueness constraint on `Category.name` per owner/`category_type`

**File:** `backend/apps/accounting/models.py:37-51`

**Issue:** Nothing prevents a user from creating two categories named "Groceries" with `category_type="expense"` for the same owner. Not called out as a requirement in `03-CONTEXT.md`/`REQUIREMENTS.md`, so this may be intentional, but it's worth confirming — duplicate-named categories in the same list are a likely source of user confusion once transaction categorization (Phase 4+) is built on top of these ids.

**Fix (if desired):** `unique_together = [("owner", "name", "category_type")]` at the model level plus a corresponding serializer-level friendly validation error.

### IN-04: `useCategoriesQuery` builds the query string via raw interpolation rather than `URLSearchParams`

**File:** `frontend/src/lib/api/useCategories.ts:39`

**Issue:** `` `${CATEGORIES_PATH}?category_type=${categoryType}` `` is safe today only because `categoryType`'s type is the literal union `"expense" | "income"` — there is no actual injection risk currently reachable. It's still an inconsistent pattern relative to typical query-building conventions and would become fragile if this function's signature is ever loosened to accept a plain `string`.

**Fix:**
```ts
const url = `${CATEGORIES_PATH}?${new URLSearchParams({ category_type: categoryType })}`;
```

---

_Reviewed: 2026-07-13T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
