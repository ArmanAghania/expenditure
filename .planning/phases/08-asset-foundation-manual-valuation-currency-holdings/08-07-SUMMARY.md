---
phase: 08-asset-foundation-manual-valuation-currency-holdings
plan: 07
subsystem: ui
tags: [react, mui, accordion, react-hook-form, react-multi-date-picker, i18n, assets, valuation, decimal-string]

# Dependency graph
requires:
  - phase: 08-02
    provides: useUpdateValuation (nested /valuations/ POST) + useDeleteAsset + Asset/ValuationSnapshot types + assets i18n namespace
  - phase: 08-05
    provides: StalePriceBadge + staleRelativeTime relative-time bucketer
  - phase: 08-06
    provides: AssetsPage unified kind-badged list (currency rows) + AddAssetDialog + decimalMath
  - phase: 08-04
    provides: valuation-history API (append-only ValuationSnapshot list) + is_stale + value in default_currency
provides:
  - ManualAssetAccordion — a Phase-6-style accordion for manual assets (summary + append-only read-only newest-first valuation history + Update-valuation/Edit/Delete)
  - UpdateValuationDialog — the append-only dated-snapshot dialog (never overwrites a prior snapshot, D-11)
  - DeleteAssetConfirm — the neutral-confirm manual-asset delete gate (no reversal, no Destructive-red)
  - AssetsPage now renders BOTH currency rows (08-06) and manual accordions in the one unified list
affects: [08-08, phase-09-asset-live-pricing, phase-10-net-worth]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Manual asset = master→dated-detail Accordion (mirrors Phase-6 RecurringAccordion): collapsed summary + expanded append-only READ-ONLY newest-first history with a Current chip"
    - "Append-only valuation edit: the Update-valuation dialog only calls the /valuations/ append (useUpdateValuation), never useUpdateAsset — priors stay immutable (D-11 audit trail)"
    - "Neutral confirm-delete: default/primary confirm + a Keep dismiss (NOT Destructive-red) for a history-bearing delete that destroys no external object (Notes #4)"

key-files:
  created:
    - frontend/src/features/assets/ManualAssetAccordion.tsx
    - frontend/src/features/assets/ManualAssetAccordion.test.tsx
    - frontend/src/features/assets/UpdateValuationDialog.tsx
    - frontend/src/features/assets/UpdateValuationDialog.test.tsx
    - frontend/src/features/assets/DeleteAssetConfirm.tsx
    - frontend/src/features/assets/DeleteAssetConfirm.test.tsx
  modified:
    - frontend/src/features/assets/AssetsPage.tsx

key-decisions:
  - "Update-valuation delegates success/error to the page via onUpdated/onError callbacks (mirrors AddAssetDialog's onSaved/onError) rather than owning its own Snackbar — reuses the page's unified Snackbar + Undo-less feedback path"
  - "ManualAssetAccordion sorts snapshots newest-first client-side defensively (Rule 2) rather than trusting only the API's -as_of_date ordering, so the Current chip is always on the true latest"

patterns-established:
  - "Manual-asset accordion pattern reusable for Phase-9 kinds that carry a dated history"

requirements-completed: [ASSET-05, ASSET-06]

# Metrics
duration: 45min
completed: 2026-07-17
---

# Phase 8 Plan 07: Manual-Asset Accordion, Update-Valuation & Neutral Confirm-Delete Summary

**Manual assets now render as a Phase-6-style Accordion revealing an append-only, read-only, newest-first valuation history (Current chip) + optional stale badge; Update-valuation APPENDS a dated snapshot (never overwrites) and manual delete is a neutral no-reversal confirm gate — the one unified AssetsPage list renders both currency rows and manual accordions.**

## Performance

- **Duration:** ~45 min
- **Tasks:** 2 (both `type=auto`)
- **Files modified:** 7 (6 created, 1 modified)

## Accomplishments
- `ManualAssetAccordion` (UI-SPEC §2b): summary = neutral kind badge/glyph + name + "Updated {relative}" + end cluster (current value in `default_currency`, NEUTRAL; `StalePriceBadge` only when `is_stale`; outlined-accent "Update valuation"; neutral Edit/Delete). Details = the append-only, READ-ONLY, newest-first valuation history (one row per snapshot: `formatMoney(value, snapshotCurrency)` + as-of date in `calendar_pref` + optional note) with a neutral "Current" chip on the latest; empty line when no snapshots. Money is a decimal STRING throughout (no `Number`/`parseFloat`).
- `UpdateValuationDialog` (§3c/D-11): APPENDS a new dated snapshot via `useUpdateValuation` (POST `/api/assets/{id}/valuations/`) — never edits a prior one; unsigned `dir="ltr"` digit-normalized value validated by `amountPatternFor()` per currency + a currency Select defaulting to the prior valuation currency + a `react-multi-date-picker` as-of date wired Gregorian-ISO via `dateObjectToApi()` + note; invalidates `["assets"]` on success.
- `DeleteAssetConfirm` (§5/Notes #4): a NEUTRAL confirm gate — default/primary confirm ("Delete") + a "Keep" dismiss, no reversal affordance, no Destructive-red; confirm calls `useDeleteAsset` → host shows the plain no-reversal "Asset deleted" Snackbar.
- `AssetsPage`: `renderRow` branches `kind === "manual"` → `ManualAssetAccordion` (wiring the Update-valuation + neutral confirm-delete dialogs); currency rows unchanged from 08-06. The one unified list now renders both row types.

## Task Commits

1. **Task 2: UpdateValuationDialog + DeleteAssetConfirm** — `f6d63b9` (feat) — landed FIRST (Task 1's AssetsPage imports these dialogs; see Deviations)
2. **Task 1: ManualAssetAccordion + AssetsPage mount** — `190f426` (feat)

**Plan metadata:** _this commit_ (docs)

## Files Created/Modified
- `frontend/src/features/assets/ManualAssetAccordion.tsx` — manual-asset accordion (summary + append-only read-only newest-first history + actions)
- `frontend/src/features/assets/ManualAssetAccordion.test.tsx` — 6 tests
- `frontend/src/features/assets/UpdateValuationDialog.tsx` — append-only dated-snapshot dialog
- `frontend/src/features/assets/UpdateValuationDialog.test.tsx` — 3 tests
- `frontend/src/features/assets/DeleteAssetConfirm.tsx` — neutral confirm-delete gate
- `frontend/src/features/assets/DeleteAssetConfirm.test.tsx` — 4 tests
- `frontend/src/features/assets/AssetsPage.tsx` — mounts the accordion + the two manual-asset dialogs

## Decisions Made
- **Callback-based dialog feedback:** `UpdateValuationDialog` takes `onUpdated`/`onError` callbacks (the page owns the Snackbar) rather than the plan's literal `{ open, onClose, asset }` prop list — matches the repo's `AddAssetDialog`/`MarkCashedPaidDialog` precedent and the page's unified Snackbar. The must-have (success/error feedback + `["assets"]` invalidation) is fully satisfied. Minor, consistent-with-repo.
- **Defensive newest-first sort:** the accordion sorts `asset.valuations` newest-first client-side (Rule 2 correctness safeguard) even though the API already serves `-as_of_date`, so the "Current" chip lands on the true latest regardless of transport ordering.

## Deviations from Plan

### Ordering (build/commit sequence)

**1. [Rule 3 - Blocking/ordering] Committed Task 2 (dialogs) before Task 1 (accordion + page mount)**
- **Found during:** Task 1 (AssetsPage mount)
- **Issue:** Task 1's `AssetsPage` imports `UpdateValuationDialog` + `DeleteAssetConfirm` (the Task 2 components), so a Task-1-first commit would not be independently coherent / tsc-clean (same dependency-direction case as 07-06).
- **Fix:** Built + committed the Task 2 dialogs first (`f6d63b9`), then Task 1's accordion + page mount (`190f426`). Both commits are logically self-contained.
- **Verification:** `tsc --noEmit` clean; the three new suites green; full suite green.
- **Committed in:** `f6d63b9`, `190f426`

### Grep-from-prose hygiene

**2. [Rule 1 - Comment] Reworded a `DeleteAssetConfirm.tsx` comment so the neutral-color gate counts only real style code**
- **Found during:** Task 2 acceptance greps
- **Issue:** A clarifying comment contained the literal token the plan's `grep -c 'color="error"' == 0` gate matches, over-counting to 1 (same benign grep-from-prose class as Phases 3/6/7/08-01/08-03/08-05/08-06).
- **Fix:** Reworded the comment to "the default button color, never the Destructive error color" — zero behavior change; the gate now returns 0.
- **Verification:** `grep -c 'color="error"' DeleteAssetConfirm.tsx` = 0; the confirm button remains `variant="contained"` default/primary.
- **Committed in:** `f6d63b9`

---

**Total deviations:** 2 (1 build/commit ordering, 1 comment hygiene)
**Impact on plan:** No scope change. All must-have truths delivered exactly; the callback-shape and defensive-sort decisions are correctness/consistency refinements within the plan's intent.

## Issues Encountered
- Two initial test failures, both test-harness-only (fixed before the Task 1 commit): (1) the empty-history assertion queried the `AccordionDetails` while it was still `unmountOnExit`-collapsed — the test now expands first; (2) `getByRole("button", { name: /update valuation/i })` matched BOTH the inner action button and the `AccordionSummary` root button (whose a11y name concatenates the nested labels) — switched to an exact `/^update valuation$/i` match. No component changes were needed.

## Acceptance Gates
- **All acceptance greps pass:** Task 1 (`AccordionDetails`≥1, `history.current`≥1, `formatMoney`≥2, `parseFloat|Number(`=0, `ManualAssetAccordion` in AssetsPage≥1, `StalePriceBadge`≥1); Task 2 (`useUpdateValuation`≥1, `dateObjectToApi`≥1, `amountPatternFor`≥1, `parseFloat|Number(`=0, `Keep`≥1, `undo`=0, `color="error"`=0).
- **Tests:** the three new suites green (13 tests: accordion 6, UpdateValuation 3, DeleteAssetConfirm 4); full frontend suite **58 files / 450 tests passed** (was 55/437 at 08-06; +3 files, +13); `tsc --noEmit` clean.

## Threat Model Compliance
- **T-08-immutable (Tampering):** `UpdateValuationDialog` only calls the append (`useUpdateValuation` → `/valuations/` POST); history rows are read-only in the UI (no per-snapshot edit/delete) — priors immutable (D-11). Test asserts the payload carries no snapshot `id`.
- **T-08-tenant (Info Disclosure/Elevation):** dialogs carry the row's own owner-scoped `asset.id`; the server (08-04) 404s cross-owner ids on both the valuations @action and delete.
- **T-08-uxcolor (UX correctness):** neutral/primary confirm button (grep gate `color="error"`=0); confirm gate present because the append-only history can't be faithfully restored (no reversal, unlike the reversible currency delete).

## Next Phase Readiness
- The manual-asset surface is feature-complete. **08-08** (Wave 5) wires the `/assets` route + nav item, runs the full-suite gate, and does the live real-Chrome E2E, then flips ASSET-02/05/06 to Complete in REQUIREMENTS.md (project precedent: phase-level ASSET reqs flip only after the 08-08 live pass — so ASSET-05/06 stay Pending here despite this plan delivering them).

## Self-Check: PASSED

- Files created verified present: `ManualAssetAccordion.tsx`(+test), `UpdateValuationDialog.tsx`(+test), `DeleteAssetConfirm.tsx`(+test); `AssetsPage.tsx` modified.
- Commits verified in git log: `f6d63b9` (Task 2), `190f426` (Task 1).

---
*Phase: 08-asset-foundation-manual-valuation-currency-holdings*
*Completed: 2026-07-17*
