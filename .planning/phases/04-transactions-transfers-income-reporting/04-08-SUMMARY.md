---
phase: 04-transactions-transfers-income-reporting
plan: 08
subsystem: frontend-income-sources-ui
tags: [react, mui, react-hook-form, archive-pattern, i18n, 409, tdd]
requires:
  - "04-02: transactions i18n namespace (income-sources keys en/fa); categories:deleteInUseError key"
  - "04-05: useIncomeSources hooks (query + create/update + archive/unarchive wrappers)"
  - "04-06: backend 409 {\"detail\": \"in_use\"} contract on DELETE /api/categories/{id}/"
  - "04-07: ApiMutationError status+body error convention in the hooks layer"
  - "Phase 3: AccountsPage archive UX, CategoriesPage dialog/snackbar conventions, apiFetch client"
provides:
  - "IncomeSourcesPage.tsx — INCOME-01 management screen (AccountsPage archive-UX clone minus currency/balance), ready for routing in plan 04-10"
  - "Category delete 409 branch: in-use deletion shows categories:deleteInUseError instead of the generic error (Pitfall 1 frontend half)"
  - "ApiMutationError type + apiMutationError(message, res) helper hoisted to lib/api/client.ts as the shared status-carrying mutation-error convention (re-exported from useTransactions.ts)"
affects:
  - "04-10: routes /income-sources to IncomeSourcesPage and adds the nav menu item"
  - "04-09: TransactionsPage/AddTransactionDialog keep importing ApiMutationError from useTransactions (re-export preserved)"
tech-stack:
  added: []
  patterns:
    - "Shared ApiMutationError convention now lives in lib/api/client.ts — any hook needing status-branchable mutation errors imports apiMutationError from there instead of defining its own error class"
    - "Archive-pattern screen clone: AccountsPage scaffold/renderRow/Switch/snackbar+Undo/four-states copied wholesale with entity-specific keys swapped in"
key-files:
  created:
    - frontend/src/features/income-sources/IncomeSourcesPage.tsx
    - frontend/src/features/income-sources/IncomeSourcesPage.test.tsx
  modified:
    - frontend/src/lib/api/client.ts
    - frontend/src/lib/api/useTransactions.ts
    - frontend/src/lib/api/useCategories.ts
    - frontend/src/features/categories/CategoriesPage.tsx
    - frontend/src/features/categories/CategoriesPage.test.tsx
    - frontend/src/lib/api/useCategories.test.ts
    - frontend/src/i18n/locales/en/transactions.json
    - frontend/src/i18n/locales/fa/transactions.json
decisions:
  - "Reused 04-07's ApiMutationError convention (hoisted to client.ts) instead of the plan's fallback ApiStatusError class in useCategories.ts — the plan itself forbids duplicating an equivalent, and the orchestrator directed reuse of the hooks-layer convention; the 409 branch therefore checks (err as ApiMutationError).status === 409 rather than instanceof"
  - "Undo on income-source archive shows incomeSourceRestored on success (plan behavior spec) — a deliberate divergence from AccountsPage's silent Undo, test-asserted"
  - "Added transactions:incomeSourcesLoadingLabel (en/fa) — no existing key carried correct copy for the loading aria-label (accounts/transactions labels name the wrong entity)"
  - "Reused keys resolved by reading locale JSONs: accounts:archivedChip / archiveTooltip / unarchiveTooltip / cancelButton; transactions:editTooltip / saveChanges; common:genericError"
metrics:
  duration: "~68 min (wall clock)"
  completed: "2026-07-14"
  tasks: 2
  tests-added: 13
  tests-total-frontend: 175
---

# Phase 4 Plan 08: Income Sources Screen + Category 409 Handling Summary

**One-liner:** INCOME-01's archive-only management screen — a near-exact AccountsPage clone (four distinct states, alphabetical rows, Show-archived toggle, name-gated/dirty-gated dialog, archive→Undo→restored snackbar chain, zero delete affordances per D-05) — plus Pitfall 1's frontend half: in-use category deletion now branches on the backend's 409 and shows the exact UI-SPEC §4 contract copy via the ApiMutationError convention hoisted into the shared API client; 13 new tests, 175/175 frontend suite green.

## What Was Built

### Task 1 — IncomeSourcesPage (TDD: RED `460ee81`, GREEN `dd6f7e7`)
- `frontend/src/features/income-sources/IncomeSourcesPage.tsx` (298 lines): `Container maxWidth="sm"` + `py: 3`, `h4` Display heading with the accent "Add income source" CTA at the logical end, `ListItem`+`Paper` rows (name Body-role, Edit + Archive/Unarchive 44×44 icon actions), "Show archived income sources" Switch revealing archived rows below a `Divider` at 0.6 opacity with the `accounts:archivedChip` chip (archived rows keep Edit + Unarchive).
- Four visually distinct states: loading (`CircularProgress` with the new `incomeSourcesLoadingLabel` aria-label), error (`Alert` with `common:genericError`), empty (centered heading + body + CTA, no list), populated.
- Single-Name RHF dialog (CategoriesPage's name-only dialog analog): create primary "Add income source" disabled until non-empty, edit primary "Save changes" dirty-gated, Cancel secondary.
- Snackbar contract: create/rename success → `incomeSourceSaved`; any mutation failure → `incomeSourceSaveError` (all handlers in try/catch); archive → `incomeSourceArchived` with accent Undo; Undo unarchives and shows `incomeSourceRestored`, Undo failure shows the save error (its own try/catch — Phase 3 review-fix precedent); direct unarchive → `incomeSourceRestored` with no Undo action.
- Data exclusively through the 04-05 hooks (`useIncomeSourcesQuery` + create/update/archive/unarchive) — no ad-hoc fetch.
- D-05 / T-04-24: `grep -c "useDeleteIncomeSource\|DeleteIcon\|DeleteOutline"` returns 0; the no-delete-button assertion is also test-enforced in both active and archived row states.

### Task 2 — Category delete 409 handling (TDD: RED `4a4f1e0`, GREEN `4ff225e`)
- `lib/api/client.ts`: gained the shared `ApiMutationError` type (`Error & { status?: number; body?: unknown }`) and `apiMutationError(message, res)` helper — hoisted verbatim from useTransactions.ts (04-07's convention) so a second status-carrying error class is never duplicated. `useTransactions.ts` imports the helper and re-exports the type, keeping AddTransactionDialog's import path intact.
- `useCategories.ts` `useDeleteCategory`: `throw new Error(...)` replaced with `throw await apiMutationError("Failed to delete category", res)` — the rejection now carries `status` + parsed `body` (hook test asserts `{status: 409, body: {detail: "in_use"}}`).
- `CategoriesPage.tsx` `handleConfirmDelete` catch: branches on `status === 409` → new `deleteInUse` snackbar kind rendering `categories:deleteInUseError` ("This category is used by existing transactions and can't be deleted."); every other failure keeps the generic `deleteErrorFeedback`; the confirmation dialog closes in both branches. T-04-23: the branch keys off the status code only — the response body is never rendered.
- Three-way test matrix green: new 409 test (exact contract copy rendered, generic copy absent, row intact), existing 500 test (generic copy), existing 204 test (success path) — both untouched and passing as regression coverage.

## Verification Results

- `vitest run src/features/income-sources` — 11/11; `vitest run src/features/categories src/lib/api/useCategories.test.ts src/lib/api/useTransactions.test.ts src/features/transactions` — 52/52
- Full frontend suite — 175/175 (25 files); `tsc --noEmit` clean after each task
- Acceptance greps: zero delete-path hits in IncomeSourcesPage.tsx; `apiMutationError`/`status` in useCategories.ts's delete mutation; `deleteInUseError` + `status === 409` conditional in CategoriesPage.tsx; IncomeSourcesPage.tsx 298 lines (min 150 met)
- All four must-have truths hold: full list/add/rename/archive/unarchive lifecycle with the AccountsPage archive UX; no delete action anywhere in the income sources UI; archive→Undo→restored round-trip including the Undo-failure branch (test-asserted); 409 shows the specific copy, not the generic error

## TDD Gate Compliance

- Task 1: RED `460ee81` (suite fails — unresolved `./IncomeSourcesPage` import, the expected reason) → GREEN `dd6f7e7` (11/11 on first run). Gate sequence intact.
- Task 2: RED `4a4f1e0` (exactly the 2 new tests fail — bare Error without status; generic copy shown on 409 — 19 existing pass) → GREEN `4ff225e` (52/52). Gate sequence intact.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] No i18n key existed for the income sources loading aria-label**
- **Found during:** Task 1 (GREEN — the behavior spec requires a `CircularProgress` with an aria-label, but `transactions:loadingLabel` says "Loading transactions" and `accounts:loadingLabel` says "Loading accounts…" — both wrong copy for this screen)
- **Fix:** Added `transactions:incomeSourcesLoadingLabel` — en "Loading income sources", fa «در حال بارگذاری منابع درآمد» (copy follows the UI-SPEC loading-label convention)
- **Files modified:** frontend/src/i18n/locales/en/transactions.json, frontend/src/i18n/locales/fa/transactions.json
- **Commit:** `dd6f7e7`

**2. [Rule 3 - Convention reuse outside the plan's file list] ApiMutationError hoisted to client.ts instead of defining ApiStatusError in useCategories.ts**
- **Found during:** Task 2 (the plan's action says to define an `ApiStatusError` class *unless* an equivalent can be reused without duplication; 04-07 had meanwhile added the `ApiMutationError` convention to useTransactions.ts, and the orchestrator directed reusing it for the 409 detection)
- **Fix:** Moved the type + helper to the shared `lib/api/client.ts`; useTransactions.ts imports the helper and re-exports the type (zero behavior change there — its 6 hook tests + AddTransactionDialog's 13 stay green); useCategories.ts and CategoriesPage.tsx consume the shared shape. Net effect: one convention, no duplicate error classes. The page branch uses a `status === 409` check on the typed error rather than `instanceof` (the convention is a typed plain Error, not a class).
- **Files modified:** frontend/src/lib/api/client.ts, frontend/src/lib/api/useTransactions.ts (both outside the plan's files_modified list)
- **Commit:** `4ff225e`

## Known Stubs

None — the screen is fully wired to the live 04-05 hooks and the real i18n namespaces; the 409 branch is wired to 04-06's live backend contract. (IncomeSourcesPage has no route yet by design — plan 04-10 mounts it, per this plan's stated output.)

## Threat Flags

None — all touched surface maps to the plan's threat model: T-04-23 (409 branch keys off status only; rendered copy comes from i18n, the response body is never echoed — enforced in code comment and test) and T-04-24 (no delete mutation/UI, grep- and test-gated). The `apiMutationError` hoist relocates an existing same-origin error shape; it introduces no new trust boundary.

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 (RED) | `460ee81` | test(04-08): failing IncomeSourcesPage behavior tests |
| 1 (GREEN) | `dd6f7e7` | feat(04-08): implement income sources management screen (INCOME-01) |
| 2 (RED) | `4a4f1e0` | test(04-08): failing category 409 in_use delete tests |
| 2 (GREEN) | `4ff225e` | feat(04-08): surface 409 in_use on category delete (Pitfall 1 frontend) |

## Self-Check: PASSED

- FOUND: frontend/src/features/income-sources/IncomeSourcesPage.tsx (298 lines, min 150 met)
- FOUND: frontend/src/features/income-sources/IncomeSourcesPage.test.tsx
- FOUND: `deleteInUseError` in frontend/src/features/categories/CategoriesPage.tsx
- FOUND commits: 460ee81, dd6f7e7, 4a4f1e0, 4ff225e
- No file deletions in any commit; no untracked files left behind
- STATE.md/ROADMAP.md untouched (orchestrator-owned)

---
*Phase: 04-transactions-transfers-income-reporting*
*Completed: 2026-07-14*
