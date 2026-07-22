---
phase: 17-ledger-screens
plan: 05
subsystem: frontend / assets ledger screen (UISC-03 re-skin)
tags: [ui, re-skin, ledger, assets, gold-assay, stale-price, destructive-delete, count-up, UISC-03, D-01, D-03, D-04, D-05]
requires:
  - features/frontpage/LedgerBand.tsx (gold-assay precedent — untouched)
  - features/predictions/PredictedVsActualCard.tsx (dense screen-local table grammar)
  - components/almanac/StatFigure.tsx (count-up money hero)
  - components/almanac/Masthead.tsx (compact heading)
  - components/almanac/DestructiveConfirmDialog.tsx (garnet confirm)
  - features/assets/StalePriceBadge.tsx (reused verbatim)
  - features/assets/plainDecimal.ts (quantity localizer)
  - lib/money/decimalMath.ts (addDecimals — blend-safe fold)
provides:
  - "Assets renders as an almanac dense ledger table (kind·name·symbol·quantity·value) with a gold border-top total row"
  - "Gold-assay on gold-KIND value figures only; blend-safe total-value count-up hero; manual delete on garnet DestructiveConfirmDialog"
affects:
  - "Completes 6 of 7 Wave-2 ledger screens (only 17-06 SIMPLE screens remain in the phase)"
tech-stack:
  added: []            # zero new npm dependency
  patterns:
    - "screen-local dense table reusing LedgerBand/PredictedVsActualCard grammar (microLabel headers + .figure mono cells + leaf hairlines + gold border-top total)"
    - "gold-assay via an emphasis variable (asset.kind === \"gold\" ? \"gold\" : \"neutral\"), applied inline for deterministic tint assertion"
    - "blend-safe addDecimals fold (asset.value already in default_currency); single null contribution → \"\" → em-dash (never a false 0)"
    - "delete-guard migration: keep mutation wiring, delegate shell+copy to the shared garnet DestructiveConfirmDialog"
key-files:
  created: []
  modified:
    - frontend/src/features/assets/AssetsPage.tsx
    - frontend/src/features/assets/DeleteAssetConfirm.tsx
    - frontend/src/features/assets/AssetsPage.test.tsx
    - frontend/src/features/assets/DeleteAssetConfirm.test.tsx
decisions:
  - "Reused the existing secondaryLine helper verbatim for the quantity column — preserves the plainDecimal quantity + unit token, the currency quantityHeld/derived-rate, the cost-basis caption, and the singular/plural selector with zero test churn"
  - "Applied the gold-assay tint via an inline style (not sx) so the count-up/stagger emotion classes cannot mask it and the tint is deterministically assertable in jsdom"
  - "ManualAssetAccordion required NO edit — it already used theme-inherited surfaces (Paper variant=outlined + text.secondary), no grey.* to swap; kept it untouched to avoid risking its 6 existing tests"
  - "AddAssetDialog / UpdateValuationDialog left untouched (skin-only, theme-inherited; grep confirmed no hardcoded grey.*)"
  - "Kept DeleteAssetConfirm.tsx as a thin wrapper around DestructiveConfirmDialog (vs inlining into AssetsPage) — preserves its 4 existing tests and the clean mutation-wiring boundary"
metrics:
  duration: ~45m
  completed: 2026-07-22
  tasks: 3
  files: 4
---

# Phase 17 Plan 05: Assets ledger re-skin Summary

Re-skinned the **Assets** screen (UISC-03, D-01 DENSE screen-local table) with its three load-bearing forks — **gold-assay** (D-04, `emphasis="gold"` on the value figure of `kind==="gold"` rows only), a **blend-safe total-value count-up hero** + gold border-top total row (D-05, `asset.value` already in `default_currency`), and the **manual hard-delete migrated onto the garnet `DestructiveConfirmDialog`** (D-03) — while carrying `StalePriceBadge`, quantity-via-`plainDecimal`, the colored gain/loss delta, the manual-asset accordion, and the reversible currency-delete + Undo verbatim. Zero new dependency, no data-layer change.

## What shipped

**Task 1 — dense table + gold-assay + preserved behavior (`1c7a773`)**
- Replaced the `List` of `Paper bgcolor:"grey.100"` rows with a **screen-local dense table** reusing the `PredictedVsActualCard`/`LedgerBand` grammar: a `microLabel` header row (`assets:col.{kind,name,symbol,quantity,value}`, value logical-end) on a `leaf` `borderBottom`, and body rows `className="ledger-row"` on `leaf` hairlines.
- **Gold-assay (D-04):** the value `.figure` is gold-tinted (`theme.palette.gold.main`) ONLY when `asset.kind === "gold"`; currency/crypto/tse/manual rows stay neutral ivory (the exact `LedgerRow.tsx:115` tint), applied via inline `style` for deterministic assertion.
- **Quantity is NOT money:** reused the existing `secondaryLine` helper (`plainDecimal` + `row.grams`/`row.coins`/`row.coinAmount`/`row.shares` unit tokens for gold/crypto/tse; the currency `quantityHeld` + derived rate; the cost caption; the singular/plural selector).
- Preserved verbatim: `StalePriceBadge` beside the value (never blanked), `renderGainLoss` (grow-up / garnet-down / muted break-even, value stays neutral), the kind `Chip`+glyph (lighter marker — never a Stamp), the two distinct empty states, and the manual `ManualAssetAccordion` (accordion-in-table, Q4).
- Compact `Masthead` heading (SP-1) with the turq **Add asset** CTA; the one orchestrated load sequence — `Masthead` gold-rule sweep → rows `stagger` (SP-2). Surface swap `grey.100` → `panel`+`leaf`.

**Task 2 — blend-safe total-value hero + gold total row + tests (`e437d13`)**
- Added a `StatFigure` **total-value hero** (neutral ivory) between the `Masthead` and the ledger: sums `asset.value` via `addDecimals` (blend-safe — `asset.value` is already `default_currency`, **no per-currency guard**). A single `null` contribution → `total === ""` → the neutral em-dash via `formatMoney` (never a false 0); `countUp` gated on `total !== "" && !reducedMotion`.
- Added the **gold `border-top` total row** at the foot of the ledger showing the same total via `formatMoney`.
- Expressed the row gold-assay as an `emphasis` variable (`asset.kind === "gold" ? "gold" : "neutral"`).
- **4 new tests:** hero renders the `addDecimals` sum via `formatMoney`; a `null` value → em-dash (no false 0); reduced-motion → final figure present; gold row value is gold-tinted (`rgb(227, 192, 106)`) while a non-gold row's value differs. Updated 3 existing value assertions from `getByText` → `getAllByText(...).length > 0` (the value now also appears in the total row + hero).

**Task 3 — manual delete → garnet DestructiveConfirmDialog (`eb385a7`)**
- Migrated `DeleteAssetConfirm` onto the shared **garnet `DestructiveConfirmDialog`** (D-03): kept the mutation wiring (`useDeleteAsset` + `busy` + `onDeleted`/`onError`), delegated the shell + copy to the primitive (reusing `assets:delete.{confirmTitle,confirmBody,dismiss}`). The confirm is now `color="error"` (garnet).
- The **currency-holding delete stays reversible + Undo** (`handleDelete`/`handleUndoDelete` untouched) — NOT routed through the confirm dialog.
- Flipped the `DeleteAssetConfirm` neutral-confirm test to assert the garnet (`error`) confirm; added an `AssetsPage` test asserting the manual hard-delete opens the garnet dialog, confirms the delete (`h.deleteAsset(12)`), shows the plain "Asset deleted" Snackbar, and offers **no Undo**.

## Verification

- `docker compose exec -T frontend npx vitest run src/features/assets` → **66 passed** (8 files; +6 net new assertions across AssetsPage + DeleteAssetConfirm).
- `docker compose exec -T frontend npx tsc --noEmit` → exit 0.
- Grep gates all green: `kind === "gold"` gold-assay gated on kind; `emphasis` present; `plainDecimal` on quantity (never `formatMoney`); `StalePriceBadge` reused; `addDecimals` blend-safe total; `StatFigure`/`hero.totalValue` present; `DestructiveConfirmDialog` in the assets dir (manual delete); `handleUndoDelete`/undo preserved (currency reversible delete); no `Stamp`; no `grey.100/200/400` in AssetsPage/ManualAssetAccordion/DeleteAssetConfirm/AddAssetDialog/UpdateValuationDialog.
- `git diff --exit-code frontend/package.json frontend/package-lock.json` → unchanged (zero new dependency).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 — Bug] `DeleteAssetConfirm.test.tsx` neutral-confirm assertion contradicted the D-03 migration**
- **Found during:** Task 3.
- **Issue:** The pre-existing test `"uses a NEUTRAL confirm button (never Destructive-red / error color)"` asserted `confirm.className` does NOT match `/error/i` — which the D-03 garnet migration intentionally inverts.
- **Fix:** Renamed and flipped the assertion to require the garnet (`error`) confirm; updated the file header comment to describe the garnet gate.
- **Files modified:** `frontend/src/features/assets/DeleteAssetConfirm.test.tsx`
- **Commit:** `eb385a7`

**2. [Rule 3 — Blocking] Total row + hero collide with single-asset `getByText` value assertions**
- **Found during:** Task 2.
- **Issue:** The value figure now renders in the row, the gold total row, AND the count-up hero, so three existing `getByText("IRR …")` assertions would throw "multiple elements".
- **Fix:** Relaxed the three assertions to `getAllByText(...).length > 0` (they assert the value renders, not a count) and scoped the new hero assertions via a `data-testid="assets-total-hero"`.
- **Files modified:** `frontend/src/features/assets/AssetsPage.test.tsx`
- **Commit:** `e437d13`

**3. [Scope] `ManualAssetAccordion.tsx` needed no edit**
- The plan listed it in Task 1 for a surface-token swap, but a grep confirmed it already uses theme-inherited surfaces (`Paper variant="outlined"` + `text.secondary`) with no `grey.*`. Left untouched to preserve its 6 existing tests. Its append-only history, value (neutral `formatMoney`), and `StalePriceBadge` all carry verbatim as required.

## Known Stubs

None. Every table cell is wired to real `useAssetsQuery` data; the hero + total row fold real `asset.value` strings; the delete migration keeps the live `useDeleteAsset` mutation. No placeholder data, no unwired props.

## Threat Flags

None. No new network endpoint, auth path, file access, or schema change (frontend-only re-skin). The threat register mitigations are satisfied:
- T-17-05-01 (value + total hero): `formatMoney`/`addDecimals` only; null → em-dash (no false 0); blend-safe — asserted by tests.
- T-17-05-02 (quantity): `plainDecimal` only (crypto 8dp preserved); grep-gated no `formatMoney` on the gold/crypto/tse quantity.
- T-17-05-03 (stale prices): `StalePriceBadge` reused verbatim; stale/last-known value shown, never blanked.
- T-17-05-04 (manual delete): garnet `DestructiveConfirmDialog` gate; currency delete stays reversible.
- T-17-05-05 (gold-assay): `emphasis="gold"` gated on `kind==="gold"` only (grep-gated + unit test); gold never on non-gold figures/hero.
- T-17-05-06 (motion a11y): `prefersReducedMotion()` → final figure; test asserts the static figure.
- T-17-05-07 (supply chain): `package.json`/`package-lock.json` unchanged.

## Self-Check: PASSED

- FOUND: frontend/src/features/assets/AssetsPage.tsx (modified)
- FOUND: frontend/src/features/assets/DeleteAssetConfirm.tsx (modified — now wraps DestructiveConfirmDialog)
- FOUND: frontend/src/features/assets/AssetsPage.test.tsx (modified — 19 cases, 5 new)
- FOUND: frontend/src/features/assets/DeleteAssetConfirm.test.tsx (modified — garnet assertion)
- FOUND: commit 1c7a773 (Task 1), e437d13 (Task 2), eb385a7 (Task 3)
- VERIFIED: 66 assets tests pass; tsc clean; all grep gates green; package.json unchanged
