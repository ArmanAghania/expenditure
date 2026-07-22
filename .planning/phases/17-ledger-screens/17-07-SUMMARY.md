---
phase: 17-ledger-screens
plan: 07
subsystem: frontend / categories screen re-skin
tags: [ui, re-skin, ledger, figure-absent, DestructiveConfirmDialog, UISC-03, D-01, D-03]
requires:
  - components/almanac/LedgerTable.tsx (Wave-1 figure-optional extension, 17-01)
  - components/almanac/DestructiveConfirmDialog.tsx (Phase 14, garnet confirm)
  - components/almanac/Masthead.tsx
provides:
  - "Categories screen as a two-column band of figure-absent extended LedgerTables"
  - "Categories hard-delete routed through the shared garnet DestructiveConfirmDialog with the 409 in-use branch preserved"
affects:
  - "17-08 (income sources) is the structural twin re-skin — same figure-absent LedgerTable path"
tech-stack:
  added: []            # zero new npm dependency
  patterns:
    - "figure-absent LedgerEntry rows (figure/currency OMITTED → no money cell; never \"\")"
    - "bespoke delete Dialog → shared DestructiveConfirmDialog (shell-only migration, caller keeps its catch/branch logic)"
    - "column scoping in tests via data-testid + .ledger-row (replacing MuiPaper/listitem coupling)"
key-files:
  created: []
  modified:
    - frontend/src/features/categories/CategoriesPage.tsx
    - frontend/src/features/categories/CategoriesPage.test.tsx
decisions:
  - "Omitted the per-row type-tag meta (explicitly OPTIONAL in the plan): the two-column expense/income band already encodes the category type, so a per-row type chip would be pure redundancy — and no per-value i18n label exists (i18n edits were out of scope)"
  - "Kept the top-level isLoading/isError guards; LedgerTable's own loading/empty states drive per-column empty copy"
  - "Retargeted the accidental-Enter safety test: DestructiveConfirmDialog focuses the dialog shell (not the garnet Delete, not Cancel), so the guarantee 'a stray Enter never deletes' is asserted against the new shell"
metrics:
  duration: ~15m
  completed: 2026-07-22
  tasks: 2
  files: 2
---

# Phase 17 Plan 07: Categories screen re-skin Summary

Re-skinned the **Categories** screen (UISC-03, SIMPLE) into the almanac language: a two-column expense/income band, each an **extended `LedgerTable` of figure-absent name-only rows** (no money cell), with a `Masthead` heading and per-row Edit + garnet Delete actions. The bespoke delete `Dialog` migrated onto the shared garnet **`DestructiveConfirmDialog`** while the **409 in-use branch is preserved verbatim**. Zero new dependency, no data-layer change.

## What shipped

**Task 1 — two-column figure-absent extended LedgerTable + Masthead (`f324f13`)**
- Replaced the MUI `List`/`ListItem`/`Paper` row rendering with the Wave-1 extended `LedgerTable`. Each row is a `LedgerEntry` whose `figure`/`currency` are **OMITTED** (capability #1, D-01) → the primitive renders **no money cell** (never `formatMoney("")`, never an em-dash). Rows carry only a `label` (name) + a logical-end `actions` slot (Edit + Delete `IconButton`s, 44×44 preserved).
- The row **Delete `IconButton` stays `color="error"`** (garnet — the one garnet row action).
- Page heading → `Masthead`; the two column panels swapped bare `Paper`/grey surfaces → `background.paper` + a `leaf` hairline border (SP-6). Per-column Add CTA and the skin-only inline add/edit `Dialog` (SP-5) preserved.
- Table stagger is inherited from the primitive (reduced-motion → final state). **No count-up.**
- Migrated the test column-scoping from `.closest("[class*=MuiPaper]")` + `getAllByRole("listitem")` (both gone with the table conversion) to a per-column `data-testid` + `.ledger-row` node queries.

**Task 2 — delete → DestructiveConfirmDialog, 409 branch preserved (`ca2b06f`)**
- Replaced the bespoke delete `<Dialog>` shell with `<DestructiveConfirmDialog … busy={deleteCategory.isPending} />`, reusing the existing `deleteDialogTitle/deleteDialogBody/deleteConfirmButton/cancelButton` copy (garnet confirm, D-03/SP-4).
- **`handleConfirmDelete` is byte-unchanged**: its `status === 409 ? "deleteInUse" : "deleteError"` catch branch and the `deleteInUseError` snackbar copy are preserved verbatim (Pitfall 4). Only the confirm shell changed.
- Retargeted the accidental-Enter safety test at the new shell (the garnet Delete is never the default/autofocused action, so a stray Enter is a no-op — nothing deleted). The existing 409-in-use and generic-delete-error tests stayed green.

## Verification

- `docker compose exec -T frontend npx vitest run src/features/categories` → **13 passed**.
- `docker compose exec -T frontend npx tsc --noEmit` → exit 0.
- Grep gates: `LedgerTable` present; category rows carry **no `figure:`**; `color="error"` garnet delete present; **no `Stamp`**; **no `grey.*`/`bgcolor:"grey"` surfaces**; `DestructiveConfirmDialog` present; `409` in-use branch + `deleteInUseError` present.
- `git diff --exit-code frontend/package.json frontend/package-lock.json` → unchanged (zero new dependency).

## Deviations from Plan

**1. [Design discretion] Omitted the optional per-row type-tag `meta`.**
- **Found during:** Task 1.
- **Rationale:** The plan lists the type-tag meta as **optional**; the two-column expense/income band already encodes each row's category type, so a per-row type chip is redundant. No per-value ("Expense"/"Income") i18n label exists and i18n edits were explicitly out of scope. Rows are name-only + actions, which satisfies the figure-absent truth and all acceptance gates.
- **Impact:** None on gates (no acceptance criterion checks for meta); cleaner, less redundant UI.

**2. [Rule 3 - blocking] Updated `CategoriesPage.test.tsx` in Task 1 (plan scoped the test file to Task 2).**
- **Found during:** Task 1.
- **Issue:** Converting `List`/`ListItem`/`Paper` → `LedgerTable` removes the `listitem` roles and `MuiPaper` panels the two column-scoping tests depended on, so the Task-1 verify gate (`vitest run src/features/categories`) could not pass without touching the test file.
- **Fix:** Migrated those two tests to `data-testid` column scoping + `.ledger-row` node queries (behavioural assertions unchanged); the delete/409 test updates stayed in Task 2.
- **Commit:** f324f13.

## Known Stubs

None. Every category row is wired to live `useCategoriesQuery` data; delete flows through the real `useDeleteCategory` mutation; no placeholder/mock data.

## Threat Flags

None. No new network endpoint, auth path, file access, or schema change. The register's mitigations are satisfied: the 409 in-use branch is preserved and asserted (T-17-07-01); the garnet DestructiveConfirmDialog confirmation gate is in place, shell-only migration (T-17-07-02); the figure-absent LedgerTable consumes the additive Wave-1 prop with LedgerBand/LedgerTable.test untouched (T-17-07-03); no `Stamp` (T-17-07-04); table stagger reduced-motion → final state (T-17-07-05); package.json unchanged (T-17-07-06).

## Self-Check: PASSED

- FOUND: frontend/src/features/categories/CategoriesPage.tsx (modified)
- FOUND: frontend/src/features/categories/CategoriesPage.test.tsx (modified)
- FOUND: commit f324f13 (Task 1)
- FOUND: commit ca2b06f (Task 2)
