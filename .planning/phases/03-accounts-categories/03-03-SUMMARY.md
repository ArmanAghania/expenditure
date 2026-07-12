---
phase: 03-accounts-categories
plan: 03
subsystem: api
tags: [react, tanstack-query, typescript, hooks]

# Dependency graph
requires:
  - phase: 03-accounts-categories
    provides: "/api/accounts/ and /api/categories/ live DRF CRUD endpoints (Plan 03-01)"
provides:
  - "useAccounts.ts -- useAccountsQuery/useCreateAccount/useUpdateAccount/useArchiveAccount/useUnarchiveAccount, apiFetch-only CRUD data layer over /api/accounts/"
  - "useCategories.ts -- useCategoriesQuery(type)/useCreateCategory/useUpdateCategory/useDeleteCategory, apiFetch-only type-filtered CRUD data layer over /api/categories/"
affects: [03-04-accounts-page, 03-05-categories-page]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "TanStack Query hook pair per resource mirroring useUserSettings.ts's queryFn/mutationFn/apiFetch/invalidateQueries shape, extended from singleton PATCH to full list CRUD"
    - "Thin-wrapper mutations (useArchiveAccount/useUnarchiveAccount) delegate to useUpdateAccount() rather than duplicating apiFetch/invalidation logic"
    - "Dual query-key invalidation (useCategories' create/update/delete invalidate both ['categories','expense'] and ['categories','income'] since a mutation doesn't know in advance which list a category affects)"

key-files:
  created:
    - frontend/src/lib/api/useAccounts.ts
    - frontend/src/lib/api/useAccounts.test.ts
    - frontend/src/lib/api/useCategories.ts
    - frontend/src/lib/api/useCategories.test.ts
  modified: []

key-decisions:
  - "useArchiveAccount/useUnarchiveAccount are literal thin wrappers over useUpdateAccount() (return its full mutation object with a narrower mutateAsync(id) signature), per the plan's own <action> instruction -- this means apiFetch( is called 3 times textually in useAccounts.ts (once per useQuery/useCreateAccount/useUpdateAccount), not 4+, even though 5 hooks are exported and all 5 ultimately go through apiFetch at runtime."
  - "Category type-filtered query keys are ['categories', categoryType] tuples (not two separate hook files) so useCreateCategory/useUpdateCategory/useDeleteCategory can invalidate both expense and income lists via two explicit invalidateQueries calls in a shared helper"

requirements-completed: [ACCT-01, ACCT-03, TXN-04]

# Metrics
duration: 12min
completed: 2026-07-13
---

# Phase 3 Plan 03: TanStack Query Hooks for Accounts/Categories Summary

**`useAccounts.ts`/`useCategories.ts` TanStack Query hook pairs, both built as a strict extension of `useUserSettings.ts`'s proven query/mutation shape, giving the upcoming AccountsPage/CategoriesPage a single apiFetch-only CRUD data-access layer with pagination-aware `.results` unwrapping.**

## Performance

- **Duration:** ~12 min
- **Started:** 2026-07-13T00:24:00+03:30 (approx)
- **Completed:** 2026-07-13T00:28:09+03:30
- **Tasks:** 2
- **Files modified:** 4 (all new)

## Accomplishments
- `useAccounts.ts`: `useAccountsQuery`, `useCreateAccount`, `useUpdateAccount`, `useArchiveAccount`, `useUnarchiveAccount` — full CRUD + archive/unarchive over `/api/accounts/`, exclusively through `apiFetch`, pagination `.results` unwrap, `Account` type exported for Plan 03-04's `AccountsPage.tsx`.
- `useCategories.ts`: `useCategoriesQuery(categoryType)`, `useCreateCategory`, `useUpdateCategory`, `useDeleteCategory` — type-filtered list (`?category_type=expense|income`) + full CRUD over `/api/categories/`, dual-invalidating both category-type query keys on every mutation, `Category` type exported for Plan 03-05's `CategoriesPage.tsx`.
- 13/13 new tests pass (7 `useAccounts.test.ts` + 6 `useCategories.test.ts`); 60/60 full frontend suite green (no regressions); `tsc --noEmit` clean.

## Task Commits

Each task followed the RED -> GREEN TDD gate sequence:

1. **Task 1: `useAccounts.ts` hooks**
   - `6bb0d54` (test) — RED: failing test importing the not-yet-existing module (7 test cases covering list unwrap, error surfacing, create/update/archive/unarchive payload shape)
   - `3e10b65` (feat) — GREEN: 7/7 `useAccounts.test.ts` passing
2. **Task 2: `useCategories.ts` hooks**
   - `d02c83c` (test) — RED: failing test importing the not-yet-existing module (6 test cases covering expense/income filtering, create/update/delete request shape, error surfacing)
   - `f7735b8` (feat) — GREEN: 6/6 `useCategories.test.ts` passing, 60/60 full suite, `tsc --noEmit` clean

**Plan metadata:** (this commit, following SUMMARY)

_No REFACTOR commits were needed — both GREEN implementations were already minimal and clean on first pass._

## TDD Gate Compliance

Both tasks followed the mandatory RED -> GREEN sequence:
- Task 1: `test(03-03)` commit `6bb0d54` precedes `feat(03-03)` commit `3e10b65` — verified in git log.
- Task 2: `test(03-03)` commit `d02c83c` precedes `feat(03-03)` commit `f7735b8` — verified in git log.

No REFACTOR gate commits were needed for either task.

## Files Created/Modified
- `frontend/src/lib/api/useAccounts.ts` - `Account` type + `useAccountsQuery`/`useCreateAccount`/`useUpdateAccount`/`useArchiveAccount`/`useUnarchiveAccount`, all via `apiFetch`
- `frontend/src/lib/api/useAccounts.test.ts` - 7 tests using `renderHook` + `QueryClientProvider` wrapper + mocked `globalThis.fetch`
- `frontend/src/lib/api/useCategories.ts` - `Category`/`CategoryType` types + `useCategoriesQuery`/`useCreateCategory`/`useUpdateCategory`/`useDeleteCategory`, all via `apiFetch`
- `frontend/src/lib/api/useCategories.test.ts` - 6 tests using the same `renderHook` + mocked-fetch approach

## Decisions Made
- Followed the plan's explicit instruction that `useArchiveAccount`/`useUnarchiveAccount` are thin wrappers over `useUpdateAccount()` (spreading its mutation object, narrowing `mutateAsync` to accept just `id: number`) rather than independent mutations with their own `apiFetch` call — this is more DRY and matches the plan's `<action>` block verbatim, but it also means the acceptance-criteria grep `apiFetch(` count in `useAccounts.ts` is 3, not "at least 4" as the plan's acceptance criteria literally states (see Deviations below).
- Used tuple query keys (`["categories", "expense"]` / `["categories", "income"]`) rather than two separate hook modules for expense vs. income, since D-03 only requires the two lists to be genuinely kept separate in the UI, not in the data-access module structure — this keeps `useCategories.ts` a single file per the plan's own file list.
- Test files use `@testing-library/react`'s `renderHook` (already available via the pinned `16.3.2` version) with a `React.createElement`-based wrapper rather than JSX, keeping the `.test.ts` extension the plan's frontmatter specifies (JSX inside a `.ts`-extensioned file is rejected by esbuild's default loader, a gotcha already documented in Plan 02-04's SUMMARY).

## Deviations from Plan

**1. [Acceptance-criteria mismatch, not a code defect] `useAccounts.ts`'s literal `apiFetch(` grep count is 3, not "at least 4"**
- **Found during:** Task 1, post-implementation acceptance-criteria check
- **Issue:** The plan's acceptance criteria state `grep -c "apiFetch(" frontend/src/lib/api/useAccounts.ts` should return at least 4 ("one per hook"), but the same plan's `<action>` block explicitly instructs `useArchiveAccount`/`useUnarchiveAccount` to be thin wrappers delegating to `useUpdateAccount()` internally rather than making their own independent `apiFetch` call. Implementing the action block as written (which is also the more correct, DRY design, and matches the `<behavior>` spec's "thin wrappers over the same update mutation" language) necessarily produces exactly 3 literal `apiFetch(` occurrences (`useAccountsQuery`, `useCreateAccount`, `useUpdateAccount`), since `useArchiveAccount`/`useUnarchiveAccount` reuse `useUpdateAccount`'s call rather than adding new ones.
- **Resolution:** No code change made — the underlying substance (every hook's request ultimately goes through `apiFetch`, never a raw `fetch()`) is satisfied; all 5 hooks are exported and functional, and all behavior test cases (including the archive/unarchive payload-shape tests) pass. This mirrors the exact same category of plan-authoring artifact documented in `03-01-SUMMARY.md` ("plan-authoring artifact, not a code defect").
- **Files affected:** `frontend/src/lib/api/useAccounts.ts` (no change needed)
- **Verification:** `grep -c "globalThis.fetch\|global.fetch"` returns 0 (no direct fetch call bypassing `apiFetch`); all 7 `useAccounts.test.ts` cases pass, including archive/unarchive.

---

**Total deviations:** 1 (acceptance-criteria/plan-authoring mismatch, no code fix needed)
**Impact on plan:** None on functionality or scope — both hook files fully satisfy every behavior case and every other acceptance criterion (query key exports, no raw fetch, pagination unwrap, category_type filter).

## Issues Encountered
None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- `useAccounts.ts`/`useCategories.ts` are live, fully tested against a mocked `fetch`, and export the `Account`/`Category` types Plan 03-04 (`AccountsPage.tsx`) and Plan 03-05 (`CategoriesPage.tsx`) will import directly.
- No blockers. Both hooks are independent of any UI component and ready to be consumed by Wave 3's page components.

---
*Phase: 03-accounts-categories*
*Completed: 2026-07-13*
