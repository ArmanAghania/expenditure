---
phase: 04-transactions-transfers-income-reporting
plan: 09
subsystem: frontend-transactions-ui
tags: [react, mui, tanstack-query, useInfiniteQuery, jalali, filters, reporting, snackbar-undo, tdd]
requires:
  - "04-02: apiDate.ts (dateObjectToApi/apiToDateObject/thisMonthRange) + full transactions i18n namespace"
  - "04-05: useTransactionsInfiniteQuery/useTransactionsSummaryQuery + all six transaction/transfer mutations (invalidateLedger)"
  - "04-06: /api/transactions/summary/ per-currency response shape (D-06/D-07)"
  - "04-07: AddTransactionDialog props contract, amountPatternFor(currency, sign) in the money lib"
  - "Phase 3: formatMoney, AccountsPage states/snackbar/row house patterns, toEnglishDigits"
provides:
  - "TransactionsPage.tsx — D-09's combined daily-use surface: heading+CTA, FilterBar, SummarySection, infinite kind-styled list, dialog mount, reversible deletion; ready for routing in 04-10"
  - "FilterBar.tsx — TXN-06 controls: calendar-aware date-range pickers (Gregorian-only into filter state), account/category selects, digit-normalized min/max amount bounds, conditional Clear filters; exports filtersEqual"
  - "SummarySection.tsx — TXN-05/INCOME-02 per-currency spend/income panels with group-max proportion bars, formatMoney-only totals, per-panel states"
affects:
  - "04-10: routes /transactions to TransactionsPage and adds the nav menu item; live-browser E2E drives this surface"
tech-stack:
  added: []
  patterns:
    - "touchedFilters ?? defaultFilters: one filter state object (same reference) feeds FilterBar, SummarySection and the infinite list query; defaults re-derive if calendar_pref loads late and the user hasn't touched a control"
    - "filtersEqual exported from FilterBar so the page's never-used/filtered-empty branch uses the exact same equality as the Clear-button visibility"
    - "Signed-amount color rule implemented once at the row display layer: expense text.primary (formatMoney's own −), income success.main with display-layer +, transfer legs text.secondary — all inside <bdi>"
key-files:
  created:
    - frontend/src/features/transactions/FilterBar.tsx
    - frontend/src/features/transactions/FilterBar.test.tsx
    - frontend/src/features/transactions/SummarySection.tsx
    - frontend/src/features/transactions/SummarySection.test.tsx
    - frontend/src/features/transactions/TransactionsPage.tsx
    - frontend/src/features/transactions/TransactionsPage.test.tsx
  modified:
    - frontend/src/features/transactions/AddTransactionDialog.tsx
decisions:
  - "Amount-bound validation uses amountPatternFor(\"XAU\", \"unsigned\") — the most permissive per-currency limit (3 places, the storage precision) since filters span accounts/currencies; digits/decimal format only, per the plan's keep-it-permissive instruction"
  - "Row dates render via apiToDateObject(...).format(\"YYYY/MM/DD\") explicitly — apiToDateObject preserves the wire's YYYY-MM-DD format string, and YYYY/MM/DD is the picker's own default, keeping input and display consistent (UI-SPEC recommendation)"
  - "On the never-used empty state the header CTA yields to the centered CTA (sole accent focal point per UI-SPEC §2) while FilterBar/SummarySection stay mounted for stable structure; the centered CTA is then the only Add button on screen"
  - "Transfer delete with the peer leg not loaded: the pair cannot be reconstructed, so the Snackbar shows without an Undo action rather than offering an undo that would recreate half a pair"
  - "MUI icons v9 ships DeleteOutlined (no DeleteOutline module) — neutral outlined trash used per the reversible-deletion color rule"
metrics:
  duration: "~21 min"
  completed: "2026-07-14"
  tasks: 2
  tests-added: 26
  tests-total-frontend: 201
---

# Phase 4 Plan 09: Combined Transactions Screen (D-09) Summary

**One-liner:** The phase's primary surface — one Transactions screen where a single filter state object (this-month default in the user's own calendar) simultaneously drives the TXN-06 filter bar (Jalali picks provably entering the query state as Gregorian ISO), the TXN-05/INCOME-02 per-currency reporting panels (independent proportion bars, no blended total, transfers never present), and a cursor-following infinite list with the three-way signed-amount color rule, pair-aware editing, and reversible-by-default deletion; 26 new tests, 201/201 frontend suite green.

## What Was Built

### Task 1 — FilterBar + SummarySection (TDD: RED `42f7ba6`, GREEN `ba309bd`)
- **FilterBar** (`Paper`, responsive wrap/stack): From/To `DatePicker`s in the user's calendar (`useCalendarConfig` off the persisted `calendar_pref`, locale-derived fallback pre-load) — values prefill via `apiToDateObject` and every picked date passes through `dateObjectToApi` before entering filter state. **The Pitfall 6 contract test asserts the live-verified pair: a Jalali 1404-01-01 pick emits `date_from: "2025-03-21"`** against a REAL DateObject (only the popup UI is test-doubled). Account `Select` ("All accounts" + active accounts only; selecting All deletes the key), Category `Select` ("All categories" + both types), Min/Max amount `TextField`s (`dir="ltr"`, `inputMode="decimal"`, `toEnglishDigits` on every change — "۵۰۰" → "500" test-asserted — emitted as decimal strings, format-validated permissively). Clear-filters text button rendered only when `filtersEqual(filters, defaultFilters)` is false; clicking emits the defaults. Every control commits on change — no Apply button.
- **SummarySection** (two `Paper` panels, side-by-side md+/stacked below): runs `useTransactionsSummaryQuery(filters)` itself. Per currency key: outlined neutral `Chip` header (`<bdi>{currency}</bdi>`), rows of name + proportion bar + `formatMoney(total, currency, locale)` end-aligned in `<bdi>`. Bars: 8px normal-flow Box, `grey.400` fill on `grey.200` track, width = row total ÷ that currency group's own max (two-currency test proves IRR's 100%/33.3% and USD's independent 100%). **The two-currency test asserts NO blended number exists anywhere** (neither the group sum nor a cross-currency blend nor a raw `{total}` interpolation). Per-panel empty copy (`summarySpendEmpty`/`summaryIncomeEmpty`), per-panel `CircularProgress` loading and `Alert` error — panels stay mounted so the screen structure is stable. The one `parseFloat` is bar-width geometry only, gated with the plan's exact comment: `// presentation-only ratio; never a rendered money value (Pitfall 5)`.

### Task 2 — TransactionsPage (TDD: RED `76b3dd6`, GREEN `26f423a`)
- **D-09 composition** (`Container maxWidth="md"`): heading+CTA → FilterBar → SummarySection → list. One filters object — `touchedFilters ?? defaultFilters` where `defaultFilters = thisMonthRange(calendarPref)` — reaches all three consumers as the SAME reference (test-asserted with `toBe`).
- **Rows** (newest-first across all loaded pages): expense → category name, `formatMoney` amount in `text.primary` with formatMoney's own −; income → `success.main` with an explicit display-layer `+`, income-source name on the secondary line; transfer → `SwapHoriz` badge (tooltip/aria `transferBadgeLabel`, on transfer rows only) + "Transfer to/from {peer}" from `transfer_peer_account_name` per leg direction, amount `text.secondary`. All amounts inside `<bdi>`; row currency comes from the accounts query (id → currency map). Account-name chip shown only while the account filter is unset. Dates via `apiToDateObject(row.date, calendar, locale).format("YYYY/MM/DD")` — `grep -c "new Date(" TransactionsPage.tsx` returns 0. The three-way color rule is computed-style-asserted in tests (success.main / text.secondary / text.primary rgb values).
- **Pagination:** Load more text button while `hasNextPage` (calls `fetchNextPage` — the DRF `next` cursor, Pitfall 7), `CircularProgress` while `isFetchingNextPage`, nothing when exhausted.
- **Four distinct states:** initial loading (`CircularProgress` with `loadingLabel` aria-label), error `Alert`, never-used empty (`emptyHeading`+`emptyBody`+centered CTA — only when zero rows AND filters equal defaults), filtered empty (`filteredEmptyHeading` + Clear filters action restoring the defaults). The copy-never-shared rule and the filtered→never-used transition are both test-asserted.
- **Edit routing:** expense/income row → dialog with `editTarget`; either transfer leg → dialog with the whole pair found among loaded rows by `transfer_group`; documented fallback (test-asserted): if the peer leg isn't in any loaded page, the single leg is passed and the dialog prefills what it carries.
- **Reversible deletion (no confirmation dialog):** plain rows → `useDeleteTransaction` + `transactionDeleted` Snackbar whose Undo re-creates via `useCreateTransaction` with the original kind/account/category/income_source/UNSIGNED amount/date/note (payload exact-asserted); transfers (from either leg) → `useDeleteTransfer(transfer_group)` — never a per-leg delete (T-04-27, spy-asserted) — + `transferDeleted` Snackbar whose Undo re-creates the pair via `useCreateTransfer` from the captured legs (captured BEFORE the mutation fires). Every undo handler is try/caught → generic error Snackbar on failure (test-asserted); delete failures show `transactionDeleteError`/generic copy with no Undo.
- **Dialog feedback contract:** `onSaved`/`onError` message keys drive the success/error Snackbars (`transactionSaved`/`transferSaved`/`transactionSaveError`/`transferSaveError`).

## Verification Results

- `vitest run src/features/transactions` — 39/39 (FilterBar 4, SummarySection 7, TransactionsPage 15, AddTransactionDialog 13 regression-green)
- Full frontend suite — 201/201 (28 files); `tsc --noEmit` clean
- Acceptance greps: `"2025-03-21"` asserted in FilterBar.test.tsx; `dateObjectToApi` in FilterBar.tsx (the only path a picked date takes into onChange); `new Date(` ×0 and `formatMoney` ×4 in TransactionsPage.tsx; TransactionsPage.tsx 440 lines (min 200 met)
- All seven must-have truths hold: single-filter-state surface (same-reference test), Jalali→Gregorian contract pair, per-currency-never-blended panels with transfers structurally absent, cursor pagination with filter-keyed restart (04-05's query-key mechanism), formatMoney-only three-way-styled amounts, Snackbar-undoable deletion for rows and pairs, distinct never-used vs filtered empty copy

## TDD Gate Compliance

- Task 1: RED `42f7ba6` (both suites fail — unresolved `./FilterBar`/`./SummarySection` imports, the expected reason) → GREEN `ba309bd` (11/11 on the first run). Gate sequence intact.
- Task 2: RED `76b3dd6` (suite fails — unresolved `./TransactionsPage` import, the expected reason) → GREEN `26f423a` (15/15 after two implementation fixes below). Gate sequence intact.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking issue] AddTransactionDialog crashed on the plan's own single-leg fallback**
- **Found during:** Task 2 design (the plan's edit-routing behavior says: peer leg not loaded → "pass the single leg and let the dialog prefill from it", but the dialog's transfer prefill read `toLeg.account` where `toLeg` is `undefined` for a single negative leg — a guaranteed runtime crash)
- **Fix:** Transfer prefill now derives `negLeg`/`posLeg` independently by amount sign; a missing side prefills as `""` (empty select) for the user to re-pick, and amount/date/note come from whichever leg exists. Two-leg behavior is byte-identical (all 13 dialog tests untouched and green).
- **Files modified:** frontend/src/features/transactions/AddTransactionDialog.tsx (outside the plan's files_modified list)
- **Commit:** `26f423a`

**2. [Rule 1 - Bug] Nonexistent icon module `@mui/icons-material/DeleteOutline`**
- **Found during:** Task 2 GREEN (Vite import-analysis failure — the installed @mui/icons-material v9 ships `Delete`/`DeleteOutlined`, no `DeleteOutline`)
- **Fix:** `DeleteOutlinedIcon` from `@mui/icons-material/DeleteOutlined` (same outlined-variant neutral trash the UI-SPEC's reversible-deletion rule calls for).
- **Files modified:** frontend/src/features/transactions/TransactionsPage.tsx
- **Commit:** `26f423a`

### Scope notes (not deviations)

- `filtersEqual` was exported from FilterBar.tsx (a Task 1 file, re-touched in Task 2's commit) so the page's never-used/filtered-empty branch uses the exact comparison the Clear-button visibility uses — one equality definition, not two.
- The Pitfall 6 comment in TransactionsPage was worded to avoid a literal `new Date(` substring, keeping the plan's grep guard at 0 (same precedent as 04-07's doc-comment reword).

## Known Stubs

None — the page is fully wired to the live 04-05 hooks, the 04-07 dialog, the 04-02 date boundary and the real i18n namespaces. (TransactionsPage has no route yet by design — plan 04-10 mounts it at `/transactions`, per this plan's stated output.)

## Threat Flags

None — all touched surface maps to the plan's threat model: T-04-25 (formatMoney-only rendered values; the sole `parseFloat` is bar geometry with the gated comment, grep-verified), T-04-26 (dateObjectToApi contract-tested with the verified Jalali pair), T-04-27 (transfer rows route to the pair-level `useDeleteTransfer`; the test asserts `useDeleteTransaction` is never called for a leg).

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 (RED) | `42f7ba6` | test(04-09): failing FilterBar + SummarySection behavior tests |
| 1 (GREEN) | `ba309bd` | feat(04-09): implement FilterBar + per-currency SummarySection |
| 2 (RED) | `76b3dd6` | test(04-09): failing TransactionsPage composition + behavior tests |
| 2 (GREEN) | `26f423a` | feat(04-09): implement TransactionsPage — D-09 combined surface |

## Self-Check: PASSED

- FOUND: frontend/src/features/transactions/FilterBar.tsx (+ test)
- FOUND: frontend/src/features/transactions/SummarySection.tsx (+ test)
- FOUND: frontend/src/features/transactions/TransactionsPage.tsx (440 lines, min 200 met) (+ test)
- FOUND commits: 42f7ba6, ba309bd, 76b3dd6, 26f423a
- No file deletions in any commit; no untracked files left behind
- STATE.md/ROADMAP.md untouched (orchestrator-owned)

---
*Phase: 04-transactions-transfers-income-reporting*
*Completed: 2026-07-14*
