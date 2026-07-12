---
phase: 03-accounts-categories
fixed_at: 2026-07-12T23:22:57Z
review_path: .planning/phases/03-accounts-categories/03-REVIEW.md
iteration: 1
findings_in_scope: 5
fixed: 5
skipped: 0
status: all_fixed
---

# Phase 3: Code Review Fix Report

**Fixed at:** 2026-07-12T23:22:57Z
**Source review:** .planning/phases/03-accounts-categories/03-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 5 (1 Critical, 4 Warning — 4 Info findings out of scope per instructions, not attempted)
- Fixed: 5
- Skipped: 0

## Fixed Issues

### CR-01: Opening Balance accepts more decimal precision than the currency displays, and `formatMoney` silently truncates instead of rounding

**Files modified:** `frontend/src/lib/money/formatMoney.ts`, `frontend/src/lib/money/formatMoney.test.ts`, `frontend/src/features/accounts/AccountsPage.tsx`, `frontend/src/features/accounts/AccountsPage.test.tsx`
**Commit:** a875b34
**Applied fix:** Added a `roundUnsignedDecimal()` helper to `formatMoney.ts` that rounds (round-half-up) excess fractional digits using string/BigInt arithmetic only — never `Number()`/`parseFloat()` — including correct carry-over into the integer part (e.g. `"9.995"` → `"10.00"`, `"50.999"` IRR → `"51"`). Replaced the old slice-based truncation. In `AccountsPage.tsx`, replaced the single generic `AMOUNT_PATTERN` with a per-currency `amountPatternFor()` that reuses `CURRENCY_DECIMAL_PLACES` from `formatMoney.ts` (per 03-UI-SPEC.md's requirement), and wired the previously-unused `accounts:validationInvalidAmount` copy as `helperText`/`error` on the Opening Balance field when the pattern fails. Added rounding test cases to `formatMoney.test.ts` (IRR/USD/XAU carry-over and non-carry cases) and validation test cases to `AccountsPage.test.tsx` (rejects IRR with decimals, accepts/rejects USD at the 2-place boundary). Verified against the backend accounting test suite (21 passed) and full frontend suite (see below).

### WR-01: `useAccountsQuery`/`useCategoriesQuery` silently drop every row past the first page (50 items)

**Files modified:** `frontend/src/lib/api/useAccounts.ts`, `frontend/src/lib/api/useAccounts.test.ts`, `frontend/src/lib/api/useCategories.ts`, `frontend/src/lib/api/useCategories.test.ts`
**Commit:** 9a4df4f
**Applied fix:** Both `queryFn`s now loop on `data.next` until it is `null`, accumulating `results` across all pages, instead of returning only the first page. Added a pagination-following test to each hook's test file, asserting both `fetch` calls occur and the returned list concatenates rows from both pages.

### WR-02: `CategorySerializer` does not protect `category_type` immutability the way `AccountSerializer` protects `opening_balance`

**Files modified:** `backend/apps/accounting/serializers.py`, `backend/apps/accounting/tests/test_categories_api.py`
**Commit:** da0d824
**Applied fix:** Added an `update()` override to `CategorySerializer` that pops `category_type` from `validated_data` before calling `super().update()`, mirroring `AccountSerializer.update()`'s `opening_balance` defense-in-depth. Added `test_category_type_immutable_on_edit`, mirroring the existing `test_opening_balance_immutable_on_edit` pattern. Full `apps/accounting` backend suite run via `docker compose run --rm -v <worktree>/backend:/app backend pytest apps/accounting -q`: 21 passed.

### WR-03: `AccountsPage.handleUndo` has no error handling

**Files modified:** `frontend/src/features/accounts/AccountsPage.tsx`, `frontend/src/features/accounts/AccountsPage.test.tsx`
**Commit:** 284d41e
**Applied fix:** Wrapped the `unarchiveAccount.mutateAsync` call inside `handleUndo` in a `try/catch`, showing the same `saveError` Snackbar the sibling handlers (`onSubmit`/`handleArchive`/`handleUnarchive`) already use on failure, instead of leaving an unhandled promise rejection. Added a test that forces the PATCH triggered by Undo to fail and asserts the "Couldn't save this account" Snackbar appears.

### WR-04: Loading and error states are conflated with "empty" in both AccountsPage and CategoriesPage

**Files modified:** `frontend/src/features/accounts/AccountsPage.tsx`, `frontend/src/features/accounts/AccountsPage.test.tsx`, `frontend/src/features/categories/CategoriesPage.tsx`, `frontend/src/features/categories/CategoriesPage.test.tsx`, `frontend/src/i18n/locales/en/accounts.json`, `frontend/src/i18n/locales/fa/accounts.json`, `frontend/src/i18n/locales/en/categories.json`, `frontend/src/i18n/locales/fa/categories.json`
**Commit:** c8755f9
**Applied fix:** Both pages now destructure `isLoading`/`isError` from their query hook(s) (`CategoriesPage` combines both the expense and income queries) and render a distinct `CircularProgress` spinner or a `common:genericError` Alert before falling through to the real empty/populated-list render, instead of defaulting `data` to `[]` and always showing the "no accounts/categories yet" empty state regardless of fetch status. Added a new `loadingLabel` copy key (both locales, both `accounts.json`/`categories.json` namespaces) for the spinner's `aria-label`, reusing the existing `common:genericError` string for the error Alert per the Copywriting Contract's "Generic/network error" fallback convention. Added loading-state and error-state tests to both pages' test suites.

## Skipped Issues

None — all 5 in-scope findings (CR-01, WR-01, WR-02, WR-03, WR-04) were fixed. The 4 Info findings (IN-01 through IN-04) were explicitly out of scope per the fix instructions and were not attempted (IN-01 is effectively addressed as a side effect of the CR-01 fix, since `accounts:validationInvalidAmount` is now wired up).

## Verification Notes

- Frontend: `npx tsc --noEmit` clean after every commit; `npx vitest run` for each touched test file passed in full (formatMoney: 17/17, useAccounts: 8/8, useCategories: 7/7, AccountsPage: 13/13, CategoriesPage: 12/12). A full-suite run surfaced 2 pre-existing failures in `LocaleSync.test.tsx`/`LanguageToggle.test.tsx`/`LocaleProvider.test.tsx` (a `localStorage` Node-environment issue unrelated to this phase); confirmed via `git stash` that these failures exist identically on the pre-fix commit, so they are not a regression introduced by these fixes.
- Backend: `docker compose run --rm -v <worktree>/backend:/app backend pytest apps/accounting -q` — 21 passed (includes the new `test_category_type_immutable_on_edit`).
- No logic-only findings requiring flagged human review — all 5 fixes are either mechanical (pagination loop, immutability pop, try/catch) or covered by new deterministic test assertions (rounding arithmetic, per-currency regex).

---

_Fixed: 2026-07-12T23:22:57Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
