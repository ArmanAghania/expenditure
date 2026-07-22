---
phase: 17-ledger-screens
plan: 08
subsystem: frontend / income-sources screen re-skin
tags: [ui, re-skin, ledger, figure-absent, archive-only, no-delete, UISC-03, D-01, D-05]
requires:
  - components/almanac/LedgerTable.tsx (Wave-1 figure-optional extension, 17-01)
  - components/almanac/Masthead.tsx (shipped primitive)
  - lib/api/useIncomeSources.ts (v1.0 hook — reused verbatim, no data-layer change)
provides:
  - "Income sources screen: single-column figure-absent extended LedgerTable, archive-only"
affects:
  - "Phase 18 (shell/polish) inherits the re-skinned Income sources screen"
tech-stack:
  added: []            # zero new npm dependency
  patterns:
    - "figure-absent extended LedgerTable consumer (name-only rows, no money cell)"
    - "per-row sx archived dimming + archived-chip meta (mirrors AccountsPage twin)"
    - "archive-only removal path — no hard delete introduced (Pitfall 5, test-locked)"
key-files:
  created: []
  modified:
    - frontend/src/features/income-sources/IncomeSourcesPage.tsx
    - frontend/src/features/income-sources/IncomeSourcesPage.test.tsx
decisions:
  - "Reused the transactions/accounts i18n namespaces verbatim — no new i18n key needed (all keys shipped in 17-01)"
  - "No prefersReducedMotion import in the page — this screen has no count-up; reduced-motion final-state is inherited from the LedgerTable stagger guard"
  - "Passed loading/loadingLabel/emptyHeading/emptyBody to the active table per plan snippet, even though the early returns handle loading/empty — harmless and matches the plan"
metrics:
  duration: ~12m
  completed: 2026-07-22
  tasks: 2
  files: 2
---

# Phase 17 Plan 08: Income sources re-skin Summary

Re-skinned the **Income sources** screen (UISC-03, D-01 SIMPLE) into the almanac language: a compact `Masthead` plus a single-column **figure-absent** extended `LedgerTable` of name-only rows with an `archived`-chip meta and Edit/Archive actions. Archive/unarchive (reversible, v1.0 D-05) stays the ONLY removal path — **no delete affordance or mutation was introduced**, and the test-locked no-delete assertion stays green (Pitfall 5). No count-up (pure table).

## What shipped

**Task 1 — IncomeSourcesPage → Masthead + figure-absent extended LedgerTable (`ad6bf7e`)**
- Replaced the `h4` + `Button` heading `Box` with `<Masthead title action={<Button…/>} />` (SP-1).
- Replaced the `List` of `Paper` rows with the extended `LedgerTable` via a `buildRows` helper: each row is a `LedgerEntry` with `label: source.name` and **`figure`/`currency` OMITTED** (D-01 capability #1 → the primitive renders no money cell — never `formatMoney("")`, never an em-dash). `meta` = the `accounts:archivedChip` Chip for archived rows; per-row `sx: { opacity: 0.6 }` dims archived rows; `actions` = the preserved 44×44 Edit + Archive|Unarchive `IconButton`s.
- Single-column `columns=[{ label: t("transactions:incomeSourceColName") }]` (no `align: "end"` figure column).
- "Show archived" toggle + `Divider` preserved; archived sources render as a second extended `LedgerTable`.
- **NO delete:** no `useDelete*`/`DestructiveConfirmDialog` import, no delete IconButton — archive/unarchive is the only removal path. Inline add/edit `<Dialog>` is skin-only (theme-inherited, SP-5). Removed now-unused `Paper`/`List`/`ListItem` imports; grey/Paper surfaces gone. Stagger inherited from the primitive; no count-up.

**Task 2 — preserve no-delete test + add RTL/reduced-motion assertions (`88eb8ed`)**
- Swapped the `getAllByRole("listitem")` row lookup for `container.querySelectorAll(".ledger-row")` (the `List`→table transform, mirroring the AccountsPage 17-06 idiom) WITHOUT weakening the no-delete assertion.
- The existing `queryByRole("button", { name: /delete/i })`-absent assertions (both active and archived views) stay unchanged and green.
- Added an assertion that the figure-absent rows render **no `.figure` cell**.
- Added a dedicated test asserting the Edit + Archive buttons are **44×44** (`toHaveStyle`) and no delete button exists.
- Added a **reduced-motion** test (`matchMedia matches:true` for `reduce`) asserting the name rows are present in their final state (2 `.ledger-row`s, no `.figure`).

## Verification

- `docker compose exec -T frontend npx vitest run src/features/income-sources` → **13 passed** (10 pre-existing + 1 augmented + 2 new; the GSAP "target not found" stderr on archive/undo re-renders is benign, same as AccountsPage).
- `docker compose exec -T frontend npx tsc --noEmit` → exit 0.
- Grep gates: `LedgerTable` present; `! figure:`; `! DestructiveConfirmDialog|useDelete|/delete/i|DeleteOutlined|DeleteIcon`; `! Stamp`; `! grey.(100|200|400)|bgcolor: "grey"`; `! StatFigure|countUp` — all pass.
- `git diff --exit-code frontend/package.json frontend/package-lock.json` → CLEAN (zero new dependency).

## Deviations from Plan

None — plan executed exactly as written. Rules 1-4 not triggered; no auth gates; no architectural decisions.

## Known Stubs

None. The screen is fully wired to `useIncomeSourcesQuery` (real names + archive flags); no placeholder data, no unwired props.

## Threat Flags

None. No new network endpoint, auth path, file access, or schema change. The threat register mitigations are satisfied:
- **T-17-08-01** (data-safety): no delete introduced; grep gate clean; no-delete test green.
- **T-17-08-02** (back-compat): consumes the Wave-1 additive figure-optional prop; no primitive edit.
- **T-17-08-03** (semantic): archived is a lighter Chip, not a Stamp (grep clean).
- **T-17-08-04** (a11y/motion): stagger inherited; reduced-motion test asserts rows visible.
- **T-17-08-05** (supply chain): package.json/lock unchanged.

## Self-Check: PASSED

- FOUND: frontend/src/features/income-sources/IncomeSourcesPage.tsx (modified)
- FOUND: frontend/src/features/income-sources/IncomeSourcesPage.test.tsx (modified)
- FOUND: commit ad6bf7e (feat — page)
- FOUND: commit 88eb8ed (test — no-delete green + 44×44 + reduced-motion)
