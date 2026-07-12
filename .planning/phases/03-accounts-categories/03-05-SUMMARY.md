---
phase: 03-accounts-categories
plan: 05
subsystem: ui
tags: [react, mui, react-hook-form, tanstack-query, vitest, i18n]

# Dependency graph
requires:
  - phase: 03-accounts-categories
    provides: "useCategories.ts TanStack Query hooks over /api/categories/ (Plan 03-03); categories i18n namespace content (Plan 03-02)"
provides:
  - "CategoriesPage.tsx -- twin independent expense/income category CRUD screen (TXN-04), not yet routed"
affects: [03-06-router-wiring]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Shared single-dialog-instance pattern for two logically-separate creation contexts: one useState<{open,type,editing}> tracks both which column's Add button opened the dialog (type) and whether it's create/edit (editing), rather than mounting two separate dialog instances"
    - "First destructive-confirmation dialog pattern in the app: separate useState<{open,category}> for the pending-delete target, Cancel button rendered first with `autoFocus` (not the destructive action), Delete rendered as `variant=\"contained\" color=\"error\"` -- this is the template Phase 4+ irreversible actions should copy"
    - "Native CSS flexbox `flexDirection: { xs: \"column\", md: \"row\" }` (not a hardcoded row-reverse) lets column order in the twin-column layout follow theme.direction automatically under RTL, consistent with Phase 2's AppBar logical-ordering precedent"

key-files:
  created:
    - frontend/src/features/categories/CategoriesPage.tsx
    - frontend/src/features/categories/CategoriesPage.test.tsx
  modified:
    - frontend/src/i18n/locales/en/categories.json
    - frontend/src/i18n/locales/fa/categories.json

key-decisions:
  - "Delete IconButton is rendered non-functional (onClick no-op) at the end of Task 1's GREEN commit, then wired to open the confirmation dialog in Task 2 -- deliberate incremental TDD staging matching the plan's own two-task split (twin columns+Add/Edit dialog first, delete-confirmation second), not a bug left in place across tasks"
  - "Added missing editTooltip/deleteTooltip i18n keys to categories.json (en/fa) -- Plan 03-02's namespace supplied every other Copywriting Contract string but omitted these two, unlike accounts.json's equivalent editTooltip/archiveTooltip/unarchiveTooltip keys; both row icon buttons need an accessible aria-label, so this was a Rule 2 (missing critical functionality) fix, not scope creep"
  - "Snackbar kind modeled as a single { open, kind: 'saved'|'saveError'|'deleted'|'deleteError' } state object (mirroring 03-04-SUMMARY.md's AccountsPage precedent) rather than four booleans, keeping one <Snackbar>/<Alert> pair for all four feedback messages"

requirements-completed: [TXN-04]

# Metrics
duration: ~14min
completed: 2026-07-13
---

# Phase 3 Plan 05: CategoriesPage — Twin Expense/Income Columns + Delete Confirmation Summary

**`CategoriesPage.tsx`: two fully independent expense/income category CRUD columns built on Plan 03-03's `useCategories` hooks, introducing the app's first destructive-confirmation dialog (Cancel-defaulted focus, `error.main` Delete button) per D-04's carve-out for category deletion.**

## Performance

- **Duration:** ~14 min
- **Started:** 2026-07-13T21:09:00Z (approx, first test run)
- **Completed:** 2026-07-13T21:15:00Z (approx, tsc clean)
- **Tasks:** 2
- **Files modified:** 4 (2 created, 2 modified)

## Accomplishments
- `CategoriesPage.tsx`: two `Paper` columns (Expense/Income), each with its own `h6` heading, "Add {expense|income} category" CTA, independent empty state, and alphabetically-sorted `List` populated from `useCategoriesQuery("expense")`/`useCategoriesQuery("income")` respectively — zero cross-contamination between the two lists, verified by a dedicated test asserting neither column's DOM subtree ever contains the other's category name.
- Shared Add/Edit dialog: title reflects whichever column's Add button was clicked ("Add expense category" / "Add income category") on create, or "Edit category" on edit; primary button gated on non-empty Name (create) or `isDirty` (edit), matching `SettingsPage.tsx`/`AccountsPage.tsx`'s established dirty-gate convention.
- Delete Category confirmation `Dialog` — this app's first genuinely irreversible action (per D-04's explicit carve-out): "Delete category?" / "This can't be undone.", Cancel rendered first with `autoFocus` so an accidental Enter keypress closes the dialog rather than deleting, Delete rendered `variant="contained" color="error"` and only calls `useDeleteCategory().mutateAsync(id)` on an explicit click. Successful delete removes the row and shows "Category deleted"; a failed delete (mocked 500) shows "Couldn't delete this category..." and leaves the row intact.
- 10/10 new `CategoriesPage.test.tsx` cases pass; 78/78 full frontend suite green (no regressions); `tsc --noEmit` clean.

## Task Commits

Each task followed the RED → GREEN TDD gate sequence:

1. **Task 1: Twin expense/income columns + Add/Edit Category dialog**
   - `78d1baa` (test) — RED: failing test importing the not-yet-existing `CategoriesPage` module (5 test cases: independent empty states, sorted/isolated column rendering, Add-dialog title-per-column + create flow, Edit flow, Edit/Delete icon-button presence with destructive color + 44×44 hit target)
   - `f6d4498` (feat) — GREEN: 5/5 passing; also added the missing `editTooltip`/`deleteTooltip` i18n keys (Rule 2) and anchored two test heading queries (`^expense categories$`) to disambiguate from the empty-state's own `subtitle1`-as-`h6` heading text
2. **Task 2: Delete Category confirmation dialog + full test suite**
   - `094dd5c` (test) — RED: 5 new failing test cases (dialog-opens-without-deleting, Cancel-default-focus/accidental-Enter-safety, Cancel-closes-no-API-call, successful-delete-removes-row+Snackbar, failed-delete-error-Snackbar+row-intact)
   - `e5639af` (feat) — GREEN: all 10/10 `CategoriesPage.test.tsx` cases pass, 78/78 full frontend suite, `tsc --noEmit` clean

**Plan metadata:** (this commit, following SUMMARY)

_No REFACTOR commits were needed — both GREEN implementations were minimal and clean on first pass._

## TDD Gate Compliance

Both tasks followed the mandatory RED → GREEN sequence, verified in git log:
- Task 1: `test(03-05)` commit `78d1baa` precedes `feat(03-05)` commit `f6d4498`.
- Task 2: `test(03-05)` commit `094dd5c` precedes `feat(03-05)` commit `e5639af`.

No REFACTOR gate commits were needed for either task.

## Files Created/Modified
- `frontend/src/features/categories/CategoriesPage.tsx` - the full twin-column Categories screen (list/dialog/delete-confirmation)
- `frontend/src/features/categories/CategoriesPage.test.tsx` - 10 tests covering independent empty states, sorted/isolated columns, create/edit flows, icon-button presence/color/hit-target, and the full delete-confirmation behavior set
- `frontend/src/i18n/locales/en/categories.json` - added `editTooltip`/`deleteTooltip` keys
- `frontend/src/i18n/locales/fa/categories.json` - added `editTooltip`/`deleteTooltip` keys

## Decisions Made
- Followed the plan's `<action>` instruction verbatim: a single `useState<{ open, type, editing }>` tracks the shared Add/Edit dialog's variant, and a separate `useState<{ open, category }>` tracks the pending-delete target, rather than combining them into one state object.
- Reused `AccountsPage.tsx`'s `{ open, kind }` Snackbar-state shape (extended to 4 `kind` values) instead of introducing a new feedback pattern.
- Column order left as plain DOM order (Expense first, Income second) inside a `flexDirection: { xs: "column", md: "row" }` `Box`, relying on native CSS flexbox's direction-awareness rather than a hardcoded `row-reverse`, per `03-UI-SPEC.md`'s explicit RTL-mirroring rule for this layout.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added missing `editTooltip`/`deleteTooltip` i18n keys**
- **Found during:** Task 1, GREEN implementation — needed accessible `aria-label`s for the row's Edit/Delete `IconButton`s, but `categories.json` (en/fa, from Plan 03-02) had no such keys, unlike `accounts.json`'s equivalent `editTooltip`/`archiveTooltip`/`unarchiveTooltip` keys.
- **Issue:** Icon-only buttons without an accessible name are a correctness/accessibility gap (Rule 2: missing critical functionality), and `03-UI-SPEC.md`'s Copywriting Contract table doesn't list separate tooltip copy for the Categories row actions (only Accounts' Edit/Archive/Unarchive tooltips are listed), leaving this namespace's coverage incomplete relative to the actual UI need.
- **Fix:** Added `"editTooltip": "Edit"` / `"ویرایش"` and `"deleteTooltip": "Delete"` / `"حذف"` to both locale files, consistent with `accounts.json`'s existing precedent and the UI-SPEC's own row-action Edit/Delete icon descriptions.
- **Files modified:** `frontend/src/i18n/locales/en/categories.json`, `frontend/src/i18n/locales/fa/categories.json`
- **Verification:** Both icon buttons render with accessible names ("Edit"/"Delete") queryable via `getByRole("button", { name: /^edit$/i })` / `/^delete$/i`; all 10 tests pass.
- **Committed in:** `f6d4498` (Task 1 GREEN commit)

**2. [Test-authoring correction, not a code defect] Anchored ambiguous heading-role test queries**
- **Found during:** Task 1, GREEN implementation — 2 of 5 tests initially failed with "Found multiple elements with the role heading" against a correct implementation.
- **Issue:** MUI's `Typography variant="subtitle1"` (used for the empty-state's own heading, e.g. "No expense categories yet") defaults to an `<h6>` element, the same heading role as the column's own `<h6>` heading ("Expense categories") — an unanchored `/expense categories/i` regex matched both.
- **Fix:** Anchored the column-heading test queries to `/^expense categories$/i` / `/^income categories$/i`. No implementation change needed — the component's heading structure was correct per the UI-SPEC's typography roles.
- **Files modified:** `frontend/src/features/categories/CategoriesPage.test.tsx`
- **Verification:** All 5 Task 1 tests pass; behavior itself was never wrong, only the test's query specificity.
- **Committed in:** `f6d4498` (Task 1 GREEN commit)

---

**Total deviations:** 2 (1 Rule 2 i18n content gap fixed, 1 test-query correction)
**Impact on plan:** No impact on functionality or scope — both were necessary to make the plan's own specified behavior (accessible icon buttons, unambiguous column headings) actually pass against the real MUI-rendered DOM.

## Issues Encountered
None beyond the two auto-fixes above.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- `CategoriesPage.tsx` is fully built and tested but **not yet routed** — Plan 03-06 is responsible for wiring `/categories` into `Router.tsx` and the AppBar hamburger menu, per this plan's own objective statement and `03-PATTERNS.md`'s file classification.
- Both `AccountsPage.tsx` (Plan 03-04) and `CategoriesPage.tsx` (this plan) are ready for Plan 03-06's final wire-up; no blockers.
- The Delete-confirmation dialog pattern established here (Cancel `autoFocus`, Delete `color="error"` + explicit click required) is the template Phase 4+ should copy for any future irreversible action (e.g. deleting a transaction, cheque, or asset holding).

---
*Phase: 03-accounts-categories*
*Completed: 2026-07-13*

## Self-Check: PASSED

All 4 created/modified files verified present on disk with expected content (`CategoriesPage.tsx`, `CategoriesPage.test.tsx`, `categories.json` en/fa with `editTooltip`/`deleteTooltip` keys); all 4 task commit hashes (`78d1baa`, `f6d4498`, `094dd5c`, `e5639af`) verified present in git history via `git log --oneline`.
