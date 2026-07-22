---
phase: 17-ledger-screens
plan: 04
subsystem: frontend / recurring screen re-skin
tags: [ui, re-skin, ledger, recurring, UISC-03, D-01, D-02, D-03, behavior-change]
requires:
  - components/almanac/Masthead.tsx (shipped primitive)
  - components/almanac/DestructiveConfirmDialog.tsx (shipped primitive, Phase 14)
  - "17-01: recurring:col.{item,cadence,next,amount} + recurring:delete.{title,body,confirm} i18n"
  - motion/{useGSAP,stagger} (shipped)
provides:
  - "Recurring screen as an almanac dense accordion-in-table (item · cadence · next · amount)"
  - "Recurring hard delete via DestructiveConfirmDialog (garnet, hard-confirm) — the v1.0 reversible Undo REMOVED (D-03, Open Q2)"
affects:
  - "Only Phase 18 (shell + auth + polish) remains after the 7-screen ledger re-skin"
tech-stack:
  added: []            # zero new npm dependency
  patterns:
    - "dense accordion-in-table: AccordionSummary re-typeset as a ledger row with microLabel header + leaf hairline + mono .figure amount cell; unmountOnExit detail preserved (Q4)"
    - "lighter status markers only (kind Chip / grow chip / garnet chip) — no Stamp (D-02)"
    - "installment progress {paid}/{count} is a COUNT via i18n, never formatMoney (RULE A)"
    - "hard-confirm delete replaces reversible+Undo (the one Phase-17 behavior change)"
key-files:
  created: []
  modified:
    - frontend/src/features/recurring/RecurringPage.tsx
    - frontend/src/features/recurring/OccurrenceList.tsx
    - frontend/src/features/recurring/RecurringPage.test.tsx
    - frontend/src/i18n/locales/en/recurring.json
    - frontend/src/i18n/locales/fa/recurring.json
decisions:
  - "cadence column body needed a label; Wave-1 shipped only the header key col.cadence, so added an additive recurring:cadenceMonthly (en+fa) for the cell value"
  - "cancelLabel = common:cancel (recurring namespace has no cancel key; matches the DestructiveConfirmDialog contract)"
  - "delete confirm gated by deleteItem.isPending (busy); dialog closes on success, stays open on error for retry"
  - "AddRecurringDialog untouched — SP-5 skin-only, it hardcodes no grey.*/Paper surface"
metrics:
  duration: ~20m
  completed: 2026-07-22
  tasks: 2
  files: 5
---

# Phase 17 Plan 04: Recurring screen re-skin Summary

Re-skinned the Recurring screen into the almanac language — a DENSE accordion-in-table (item · cadence · next · amount) with lighter status markers and the accordion `OccurrenceList` detail preserved — and applied the phase's single behavior change (D-03, Open Q2): the delete now routes through the garnet `DestructiveConfirmDialog` and the v1.0 reversible Undo is REMOVED.

## What shipped

**Task 1 — Masthead + dense accordion-in-table + lighter markers (`0262d4f`)**
- Replaced the `Typography variant="h4"` heading with `<Masthead>` (gold-rule sweep, self-mirrored under RTL) + the Add CTA (SP-1).
- Re-typeset the `RecurringAccordion` `AccordionSummary` into a dense ledger row: an `item` cell (kind Chip + name + status chips), a `cadence` cell ("Monthly" + the installment `{paid}/{count}` count), a `next` due-date cell, and a logical-end mono `.figure` amount cell (`formatMoney`, `<bdi>`, tabular-nums). A `microLabel` header row (`recurring:col.{item,cadence,next,amount}`) precedes the rows over a `leaf` hairline. `slotProps={{ transition: { unmountOnExit: true } }}` kept so `OccurrenceList` mounts on demand (Q4 — keep the accordion, restyle only).
- **Lighter markers (D-02):** kept the kind `Chip` (`EventRepeatIcon` + Bill/Installment), the `completed` grow chip, and the current-unpaid due-now neutral / overdue garnet chip. No Stamp imported.
- **Money vs count (RULE A):** amount → `formatMoney`; installment progress → `t("recurring:installmentProgress", { paid, count })` (a COUNT, never money-formatted).
- `OccurrenceList` surface swap (SP-6): the per-occurrence `Paper variant="outlined"` → a `Box` with `background.paper` + `1px solid leaf.main`; Mark-paid / MarkCashedPaidDialog flow untouched.
- Added a `stagger(".ledger-row")` load sequence (reduced-motion self-guards). No count-up (D-05).
- The item name stays a heading element (`component="h3"`) so the existing `getByRole("heading")` tests remain valid.

**Task 2 — hard-confirm delete, Undo removed (`3cc8561`)**
- Added `deleteTarget` state; the row delete IconButton now sets it (opens the dialog) instead of deleting immediately.
- Rendered `<DestructiveConfirmDialog>` with `recurring:delete.{title,body,confirm}` (title interpolates `deleteTarget?.name`), `common:cancel`, and `busy={deleteItem.isPending}`.
- `handleConfirmDelete` awaits `deleteItem.mutateAsync(id)` then closes the dialog. **Removed** `handleUndoDelete`, the `deletedItem` snackbar plumbing, the Undo Snackbar action, and the now-unused `useCreateRecurringItem` hook — no re-create path (D-03, Open Q2 confirmed).
- Tests: replaced the "offers an Undo action" test with one that asserts the row delete OPENS the confirm dialog, that nothing is deleted before confirm, that confirm calls `deleteItem` with the id and closes the dialog, and that NO undo snackbar/button appears afterward. Added a cancel test (closes without deleting).

## Verification

- `docker compose exec -T frontend npx vitest run src/features/recurring` → **9 passed**.
- `docker compose exec -T frontend npx tsc --noEmit` → exit 0.
- Grep gates (all pass): no `Stamp` under `features/recurring/`; `Masthead` present; `unmountOnExit` preserved; `installmentProgress` present and NOT wrapped in `formatMoney`; no `grey.100/200/400`; no `StatFigure`/`countUp`; `DestructiveConfirmDialog` present; no `handleUndoDelete`/`recurring:undo`/`deletedItem`; `recurring:delete.title` used.
- `git diff --exit-code frontend/package.json frontend/package-lock.json` → exit 0 (zero new dependency).

## Deviations from Plan

### Auto-fixed / additive

**1. [Rule 3 - Blocking] Added `recurring:cadenceMonthly` i18n key (en + fa)**
- **Found during:** Task 1
- **Issue:** The plan's dense table has a `cadence` column, but Wave-1 shipped only the *header* key `recurring:col.cadence` ("Cadence") — there was no body value for the cell (`scheduleMonthly` bundles the next-due date, which now has its own column). The plan context note "do NOT edit i18n" refers to the Wave-1 col/delete keys (don't redo them); the cadence cell still needed a standalone label.
- **Fix:** Added an additive `"cadenceMonthly": "Monthly"` / «ماهانه» to `en/recurring.json` and `fa/recurring.json` (en/fa parity preserved). No Wave-1 key modified.
- **Files modified:** `frontend/src/i18n/locales/{en,fa}/recurring.json`
- **Commit:** `0262d4f`

**2. [Rule 2 - Coverage] Added a cancel-path test**
- **Found during:** Task 2
- **Issue:** The plan required a test proving the confirm-first flow + no undo snackbar. The cancel path (dialog closes without deleting) was uncovered.
- **Fix:** Added `"closes the confirm dialog without deleting when cancelled"`.
- **Files modified:** `frontend/src/features/recurring/RecurringPage.test.tsx`
- **Commit:** `3cc8561`

## Known Stubs

None. Every displayed value is wired to real data (`useRecurringItemsQuery` / `useOccurrencesQuery`); no placeholder/empty-flow-through data.

## Threat Flags

None. No new network endpoint, auth path, file access, or schema change. The threat register mitigations are satisfied: T-17-04-01 (hard delete now gated by DestructiveConfirmDialog, Undo removed, test asserts confirm-first) ✅; T-17-04-02 (amount via `formatMoney`, installment count via i18n count) ✅; T-17-04-03 (no Stamp under recurring) ✅; T-17-04-04 (stagger reduced-motion self-guard + `unmountOnExit` accordion preserved) ✅; T-17-04-05 (package.json/lock unchanged) ✅.

## Pre-existing (out of scope)

- MUI logs `<button> cannot contain a nested <button>` for the Edit/Delete IconButtons inside the `AccordionSummary` (itself a button). This is inherent to the accordion-in-table pattern and pre-dates this plan (present at the baseline run); not introduced here and out of scope for a re-skin.

## Self-Check: PASSED

- FOUND: frontend/src/features/recurring/RecurringPage.tsx (modified)
- FOUND: frontend/src/features/recurring/OccurrenceList.tsx (modified)
- FOUND: frontend/src/features/recurring/RecurringPage.test.tsx (modified)
- FOUND: frontend/src/i18n/locales/en/recurring.json (modified)
- FOUND: frontend/src/i18n/locales/fa/recurring.json (modified)
- FOUND: commit 0262d4f (Task 1)
- FOUND: commit 3cc8561 (Task 2)
