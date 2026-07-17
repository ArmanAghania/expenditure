---
phase: 08-asset-foundation-manual-valuation-currency-holdings
plan: 06
subsystem: ui
tags: [react, mui, react-hook-form, i18next, typescript, decimal, bilingual, assets, currency-holdings]

# Dependency graph
requires:
  - phase: 08-02
    provides: "useAssets hooks (useAssetsQuery/useCreateAsset/useUpdateAsset/useDeleteAsset) + the assets i18n namespace (en/fa)"
  - phase: 08-05
    provides: "generic StalePriceBadge ({ lastSuccessfulFetchAt, isStale }) composed into the currency rows"
  - phase: 08-04
    provides: "the /api/assets/ contract: decimal-string value/value_irr/gain/is_stale/last_successful_fetch_at + the manual-create initial_* write keys"
provides:
  - "AssetsPage: the unified kind-badged /assets list (All/Currency/Manual filter, four distinct states, currency-holding rows with a neutral value + StalePriceBadge + cost-gated gain/loss delta + reversible Undo delete + Add CTA)"
  - "AddAssetDialog: the type-adaptive add/edit dialog (kind toggle -> per-kind fields, per-currency dir=ltr digit-normalized validation, Gregorian-ISO as-of date for the manual initial valuation)"
  - "decimalMath: BigInt string-decimal helpers (subtract/divide/percent) so the per-unit rate + gain percentage the API does not serve are derived without any float coercion"
affects: [08-07-ManualAssetAccordion, 08-08-route-wire-e2e]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Money stays a decimal STRING end-to-end: formatMoney for every figure, BigInt-backed decimalMath for the derived rate/percent -- zero Number()/parseFloat (T-08-precision grep gate = 0 in both files)"
    - "Generic kind-by-badge list (renderRow branches on kind, not a per-kind layout) so Phase-9 kinds append to the filter with no re-layout"
    - "Type-adaptive one-dialog create+edit mirroring AddTransactionDialog: local kind state toggles the visible field set, RHF for values, kind toggle disabled in edit"

key-files:
  created:
    - frontend/src/features/assets/AssetsPage.tsx
    - frontend/src/features/assets/AssetsPage.test.tsx
    - frontend/src/features/assets/AddAssetDialog.tsx
    - frontend/src/features/assets/AddAssetDialog.test.tsx
    - frontend/src/features/assets/decimalMath.ts
    - frontend/src/features/assets/decimalMath.test.ts
  modified:
    - frontend/src/lib/api/useAssets.ts
    - frontend/src/lib/api/useAssets.test.ts

key-decisions:
  - "The API serves value_irr but NOT the per-unit FX rate or gain percentage; both are derived on the client with a BigInt string-decimal helper (decimalMath) rather than a Number() coercion -- the value figure and every derived figure stay float-free (D-13/T-08-precision)"
  - "Extended the 08-02 Asset type with value_irr/cost_basis/cost_currency (all served by 08-04) and the create payload with the manual-seed initial_* keys (08-04 SUMMARY contract note) -- the 08-02 payload's value/currency/as_of_date names are read-only computed fields and are silently ignored by the write path"
  - "Two DISTINCT empty states keyed off the filter: filter==='all' + empty => first-run 'No assets yet'; filter!=='all' + empty => 'No assets match this filter' + Clear filter -- never shared copy"
  - "Manual assets render minimally in this plan (kind badge + name + neutral value + StalePriceBadge + edit/delete); the accordion + valuation history + Update-valuation land in 08-07 which mounts them into this same page"
  - "Reused copy keys resolve via the established cross-namespace convention (transactions:editTooltip/deleteTooltip/saveChanges, accounts:cancelButton, cheques:undo) rather than adding new common:* keys"

requirements-completed: []  # ASSET-02/05 stay Pending until the 08-08 live E2E (project precedent)

# Metrics
duration: ~40min
completed: 2026-07-17
---

# Phase 8 Plan 06: AssetsPage + Type-Adaptive AddAssetDialog Summary

**Shipped the `/assets` currency-holding surface: a unified kind-badged `AssetsPage` (All/Currency/Manual filter, four distinct states, currency rows with a neutral value + `StalePriceBadge` + cost-gated gain/loss delta + reversible Undo delete + Add CTA) and a type-adaptive `AddAssetDialog` (kind toggle -> per-kind fields, per-currency dir=ltr digit-normalized validation, Gregorian-ISO as-of date), plus a BigInt `decimalMath` helper that derives the per-unit rate + gain percentage the API does not serve without ever coercing money to a float.**

## Performance
- **Duration:** ~40 min
- **Tasks:** 2
- **Files:** 6 created, 2 modified

## Accomplishments
- **`AssetsPage`** (UI-SPEC §2): one unified, kind-badged list (never tabs) with an All/Currency/Manual `ToggleButtonGroup` filter feeding `useAssetsQuery({ kind })`; built generic (`renderRow` branches on kind + badge, not a per-kind layout) so Phase-9 kinds append to the filter with no re-layout. Four visually-distinct states: loading (`CircularProgress` + `loadingAriaLabel`), error (`Alert severity=error`), TWO distinct empty states (first-run `empty.heading`/`empty.body` + centered Add CTA vs filter-excludes-everything `empty.filtered` + Clear filter — never shared copy), and populated.
- **Currency-holding row** (§2a): neutral outlined "Currency" kind badge + `CurrencyExchange` glyph at the logical start; name; secondary line = `quantityHeld` (formatMoney in the held currency) + the derived rate line (`$1.00 = IRR 900,000`) + optional cost-basis caption; end cluster = the value in `default_currency` (formatMoney, **neutral** `text.primary`, always shown), the `StalePriceBadge` when stale, then the gain/loss delta ONLY when a cost basis exists (`gain != null`) — green `TrendingUp` / red `TrendingDown` / neutral "No change" at break-even, with the amount + percentage — then neutral Edit + Delete icon buttons (44px). No Update-valuation on currency rows.
- **Reversible currency delete** (§5): immediate `useDeleteAsset` + an info Snackbar carrying the deleted holding + an accent "Undo" that re-creates it from the captured quantity/cost via `useCreateAsset`, wrapped in try/catch → generic error. The trash icon is neutral (no Destructive-red anywhere).
- **`AddAssetDialog`** (§3a/§3b): a `ToggleButtonGroup` kind selector (Currency / Real estate / Vehicle / Other, default Currency, **disabled in edit**) whose fields adapt — currency = held-symbol `Select` (currencyOptions minus IRR) + quantity + optional cost basis/cost currency; manual = name + initial valuation (value + currency + `react-multi-date-picker` as-of date + note). Amount inputs are `dir="ltr"`, digit-normalized via `toEnglishDigits`, validated by `amountPatternFor()` per the selected currency; the as-of date wires Gregorian-ISO via `dateObjectToApi()`. A manual create posts the 08-04 write-only `initial_*` seed keys; a manual edit shows identity fields only (value is appended via Update-valuation, D-11). Every mutation invalidates `["assets"]` through the hook `onSuccess`.
- **`decimalMath`**: exact BigInt string-decimal `subtractDecimals`/`divideDecimals`/`percentString` (+ `isZeroDecimal`/`absDecimal`) so the per-unit rate (`value_irr / quantity`) and the gain percentage (`gain / (value_irr − gain)`, currency-consistent in IRR) are derived without a single `Number()`/`parseFloat`.

## Value / color / precision proof
- Value figure is ALWAYS neutral `text.primary`; only the gain/loss delta carries direction color (`error.main` appears exactly once — the loss delta — never on the delete button). Gain/loss renders ONLY when `gain != null`; a no-cost-basis holding shows quantity + value only.
- Money discipline: `grep -Ec 'parseFloat|Number\('` = 0 in BOTH `AssetsPage.tsx` and `AddAssetDialog.tsx`; every figure via `formatMoney` on decimal strings; the derived rate/percent via BigInt string math.
- Two distinct empty states: `empty.filtered` = 1 and `empty.heading` = 1 in the page.

## Task Commits
1. **Task 1: AssetsPage (unified list + currency rows + Undo delete) + decimalMath + Asset-type/payload extensions** — `3a49699` (feat)
2. **Task 2: type-adaptive AddAssetDialog** — `a0bc06e` (feat)

**Plan metadata:** this commit (docs)

## Verification
- `docker compose exec -T frontend npx vitest run src/features/assets/AssetsPage.test.tsx` → 9/9 passed.
- `docker compose exec -T frontend npx vitest run src/features/assets/AddAssetDialog.test.tsx` → 5/5 passed.
- `docker compose exec -T frontend npx vitest run src/features/assets/decimalMath.test.ts` → 8/8 passed.
- `docker compose exec -T frontend npx tsc --noEmit` → clean.
- **Full frontend suite: 55 files / 437 tests passed** (was 52/415 at 08-05; +3 files, +22 tests), no regressions.
- All acceptance greps pass — Task 1: useAssetsQuery=2, StalePriceBadge=3, formatMoney=8 (≥2), parseFloat|Number(=0, empty.filtered=1, empty.heading=1, error.main=1 (loss delta only). Task 2: ToggleButtonGroup=4, amountPatternFor=3, dateObjectToApi=3, toEnglishDigits=4, dir:"ltr"=3, parseFloat|Number(=0, disabled=2.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking type/contract gap] Extended the Asset type + create payload to the real 08-04 contract**
- **Found during:** Task 1 (rendering) + Task 2 (manual create)
- **Issue:** The 08-02 `Asset` type omitted `value_irr`/`cost_basis`/`cost_currency` (all served by the 08-04 serializer and needed for the rate line, cost-basis caption, and gain percentage), and `AssetCreatePayload` carried `value`/`currency`/`as_of_date` — which are 08-04's READ-ONLY computed field names, silently ignored by the write path — instead of the write-only `initial_*` seed keys a manual create actually requires (08-04 SUMMARY contract note).
- **Fix:** Added `value_irr`/`cost_basis`/`cost_currency` to `Asset` and `initial_value`/`initial_currency`/`initial_as_of_date`/`initial_note` to `AssetCreatePayload` (additive, matching the shipped serializer); updated the two 08-02 test fixtures in `useAssets.test.ts` to include the new required fields.
- **Files modified:** frontend/src/lib/api/useAssets.ts, frontend/src/lib/api/useAssets.test.ts
- **Commit:** 3a49699

**2. [Rule 3 - Missing utility] Added a BigInt decimalMath helper for the derived rate + percent**
- **Found during:** Task 1
- **Issue:** The UI-SPEC rate line and gain percentage require division/subtraction the API does not serve as fields; computing them via `Number()` would violate the T-08-precision mitigation (grep gate forbids `Number(`/`parseFloat` in the page).
- **Fix:** Added `decimalMath.ts` (exact BigInt string-decimal subtract/divide/percent, no float) + `decimalMath.test.ts` (8 cases). The rate = `value_irr / quantity`; the percent = `gain / (value_irr − gain)` (both IRR, currency-consistent).
- **Files modified:** frontend/src/features/assets/decimalMath.ts (+ test)
- **Commit:** 3a49699

**3. [Rule 1 - grep hygiene] Reworded a money-discipline comment**
- **Found during:** Task 1 acceptance-grep verification
- **Issue:** The plan's literal `grep -Ec 'parseFloat|Number\(' AssetsPage.tsx` must return 0, but an explanatory comment ("… never Number().") matched `Number(`.
- **Fix:** Reworded to "… never a float coercion" — zero behavior change (same grep-from-prose hygiene class as Phases 3/6/7/08-01/08-03/08-05).
- **Files modified:** frontend/src/features/assets/AssetsPage.tsx
- **Commit:** 3a49699

## Scoping decisions (not deviations)
- Manual-asset rows render minimally here (badge + name + neutral value + StalePriceBadge + edit/delete). The accordion, append-only valuation history, "Update valuation", and the neutral confirm-delete are 08-07 (which mounts them into this same page). The rate line renders `$1.00` (formatMoney gives USD its 2 decimals) — the UI-SPEC's `$1` is illustrative.
- Route/nav wiring for `/assets` is 08-08 (not in this plan's file set).

## Known Stubs
None — the currency surface is fully wired to the 08-02 hooks + 08-04 contract and test-covered. Manual-asset accordion/history is intentionally deferred to 08-07 (documented above), not a stub.

## Threat Flags
None — no new network endpoint, auth path, or trust boundary introduced; all writes flow through the existing owner-scoped /api/assets/ surface (08-04), the client carries only the row's own id (T-08-tenant), and money never touches a float (T-08-precision, grep-gated to 0).

## Self-Check: PASSED
- FOUND: frontend/src/features/assets/AssetsPage.tsx
- FOUND: frontend/src/features/assets/AssetsPage.test.tsx
- FOUND: frontend/src/features/assets/AddAssetDialog.tsx
- FOUND: frontend/src/features/assets/AddAssetDialog.test.tsx
- FOUND: frontend/src/features/assets/decimalMath.ts
- FOUND: frontend/src/features/assets/decimalMath.test.ts
- FOUND commit: 3a49699 (Task 1)
- FOUND commit: a0bc06e (Task 2)

---
*Phase: 08-asset-foundation-manual-valuation-currency-holdings*
*Completed: 2026-07-17*
