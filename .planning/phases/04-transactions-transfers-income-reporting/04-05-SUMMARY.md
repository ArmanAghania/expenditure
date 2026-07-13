---
phase: 04-transactions-transfers-income-reporting
plan: 05
subsystem: frontend-data-layer
tags: [react, tanstack-query, useInfiniteQuery, hooks, transactions, transfers, income-sources, tdd]
requires:
  - "04-03: /api/transactions/ wire contract (list pagination, filters, summary params, signed amounts)"
  - "04-04: /api/transfers/ wire contract (POST/PATCH-by-group/DELETE, {transfer_group, legs} response)"
  - "Phase 3: apiFetch client, useAccounts/useCategories hook patterns, auth-store test harness"
provides:
  - "useTransactions.ts — the repo's first useInfiniteQuery: cursor-following transactions list keyed on filters (TXN-06), summary query (D-09), all 6 transaction/transfer mutations with double invalidation"
  - "toQueryString(filters) — the single filter serialization shared by list and summary queries"
  - "useIncomeSources.ts — bounded-list income source hooks: query + create/update + archive/unarchive wrappers (INCOME-01, D-05)"
  - "Account type extended with current_balance?: string (optional until 04-07)"
affects:
  - "04-07: AccountsPage consumes current_balance and tightens it to required; makeAccount fixture updated there"
  - "04-08/04-09: Transactions screen + dialog consume every hook exported here"
  - "IncomeSourcesPage plan: consumes useArchiveIncomeSource/useUnarchiveIncomeSource wrappers"
tech-stack:
  added: []
  patterns:
    - "useInfiniteQuery v5 shape (initialPageParam: null, getNextPageParam: lastPage.next) for unbounded lists — exhaust-all-pages loop reserved for bounded picker data only"
    - "invalidateLedger(queryClient) shared helper: every ledger mutation invalidates [\"transactions\"] (prefix covers list + summary) AND [\"accounts\"] (Pitfall 8)"
    - "Filters object inside the query key — changing filters restarts pagination for free"
key-files:
  created:
    - frontend/src/lib/api/useTransactions.ts
    - frontend/src/lib/api/useTransactions.test.ts
    - frontend/src/lib/api/useIncomeSources.ts
    - frontend/src/lib/api/useIncomeSources.test.ts
  modified:
    - frontend/src/lib/api/useAccounts.ts
decisions:
  - "toQueryString uses URLSearchParams over defined, non-empty entries only — insertion order of the filters object is the stable key order"
  - "current_balance added as OPTIONAL (current_balance?: string) — required would break AccountsPage.test.tsx's makeAccount factory outside this plan's scope; 04-07 tightens it (explicit plan-checker fix, followed as written)"
  - "useUpdateTransfer takes {transfer_group, ...full body} and PATCHes /api/transfers/{group}/ — full-body rewrite per 04-04's pair-rewrite contract"
  - "Flaky pagination-restart test hardened with a waitFor(hasNextPage) gate before fetchNextPage — calling it in the same tick the success render lands raced the page append in jsdom"
metrics:
  duration: "~11 min"
  completed: "2026-07-13"
  tasks: 2
  tests-added: 25
  tests-total-frontend: 133
---

# Phase 4 Plan 05: TanStack Query Data Layer (Transactions + Income Sources) Summary

**One-liner:** The repo's first `useInfiniteQuery` — a filter-keyed, cursor-following transactions list that never exhausts the ledger on mount (Pitfall 7) — plus a D-09 summary query sharing the exact `toQueryString` serialization, six transaction/transfer mutations all routed through a shared `invalidateLedger` helper (Pitfall 8), and a bounded-list income source module with archive-only lifecycle (D-05); 25 new tests, 133/133 frontend suite green.

## What Was Built

### Task 1 — useTransactions.ts: infinite list + summary + mutations (RED `4ea044d`, GREEN `20944dd`)
- `useTransactionsInfiniteQuery(filters)` — RESEARCH Pattern 7's v5 shape verbatim: `queryKey: ["transactions", "list", filters]`, `initialPageParam: null as string | null`, `getNextPageParam: (lastPage) => lastPage.next`. Page 1 fetches `/api/transactions/?` + `toQueryString(filters)`; `fetchNextPage` fetches EXACTLY DRF's `next` URL (asserted with a fetch spy); mount fetches only page 1 even when `next` is non-null — the Pitfall 7 test asserts `fetchMock` was called exactly once on mount. Zero `while (url)` loops in the file.
- `toQueryString(filters)` — `URLSearchParams` over defined, non-empty entries; `{date_from:"2025-03-21", account:2, amount_min:"100"}` → `"date_from=2025-03-21&account=2&amount_min=100"`; exported for the filter-bar plans.
- `useTransactionsSummaryQuery(filters)` — `queryKey: ["transactions", "summary", filters]`, GETs `/api/transactions/summary/?` + the SAME serialization (D-09: one filter state, two queries; test asserts the URL is built from the identical `toQueryString` output).
- Mutations, all via `apiFetch` with `if (!res.ok) throw`: `useCreateTransaction` (POST), `useUpdateTransaction` (PATCH by id), `useDeleteTransaction`, `useCreateTransfer` (POST `/api/transfers/` → `{transfer_group, legs}`), `useUpdateTransfer` (`{transfer_group, ...full body}` → PATCH `/api/transfers/{group}/`, full-body per 04-04's pair-rewrite contract), `useDeleteTransfer` (DELETE by group). Every `onSuccess` calls the shared `invalidateLedger(queryClient)` helper — `["transactions"]` (prefix-matches list + summary) AND `["accounts"]` (Pitfall 8); each of the six mutation tests asserts both invalidations via a spied `QueryClient.invalidateQueries`.
- Types per the wire contract: `Transaction` (signed `amount: string` with the house never-parse-to-Number comment), `TransactionFilters`, `TransactionCreatePayload` (kind excludes `"transfer"`), `TransactionUpdatePayload`, `TransferPayload`, `TransferUpdatePayload`, `TransferResponse`, `TransactionSummary` (index-signature per-currency maps), `TransactionPage`.
- `Account` type in useAccounts.ts gains `current_balance?: string` — OPTIONAL with an inline comment pointing at 04-07's tightening (type-only change; backend 04-06 delivers the field).

### Task 2 — useIncomeSources.ts: bounded-list clone (RED `45538dd`, GREEN `1241162`)
- Direct clone of useCategories.ts with a single list key `["income-sources"]` (no type split): `useIncomeSourcesQuery` keeps the exhaust-all-pages `while (url)` loop — correct here per Pitfall 7's bounded-data exception, cited in the code comment; two-page cursor-following test asserts rows from both pages and the exact page-2 URL.
- `useCreateIncomeSource` POSTs `{name}`; `useUpdateIncomeSource` PATCHes `{id, name?}`/`{id, is_archived?}`; both invalidate `["income-sources"]` (spy-asserted). `useArchiveIncomeSource`/`useUnarchiveIncomeSource` thin wrappers mirror useAccounts.ts's D-05 pattern (body-asserted `{is_archived: true/false}`).
- No delete mutation exists (D-05: archive only) — `grep -c useDeleteIncomeSource` returns 0.

## Verification Results

- `vitest run src/lib/api/useTransactions.test.ts` — 17/17 (stable across 3 consecutive full-file runs after the flake fix)
- `vitest run src/lib/api/useIncomeSources.test.ts` — 8/8
- Full frontend suite — 133/133 (23 files); `tsc --noEmit` clean
- Acceptance greps: `useInfiniteQuery` ×2 in useTransactions.ts, `while (url)` ×0 there, `initialPageParam` ×1 (v5 shape), `invalidateLedger` ×7 (1 definition + 6 mutations), `current_balance?: string` ×1 in useAccounts.ts, `useDeleteIncomeSource` ×0 in useIncomeSources.ts
- Threat greps: no bare `fetch(` outside tests in either hook module (T-04-15 — all requests via apiFetch); no `Number(`/`parseFloat` anywhere in either module (T-04-16 — amounts stay strings end-to-end, no client-side summing)
- All four must-have truths hold: cursor-following without mount exhaustion; filter change restarts pagination (test rerenders with new filters → new page-1 URL fetched, pages reset to 1); every mutation double-invalidates; income sources load fully with create/update/archive

## TDD Gate Compliance

- Task 1: RED `4ea044d` (suite fails — module absent) → GREEN `20944dd` (17 passing). Gate sequence intact. One RED test was restructured during GREEN (see Deviations) — the behavior it proves is unchanged.
- Task 2: RED `45538dd` (suite fails — module absent) → GREEN `1241162` (8 passing). Gate sequence intact.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Test bug] Pagination-restart test raced the page append in jsdom (flaky)**
- **Found during:** Task 1 (GREEN run — 16/17, the filters-restart test failed on `pages` staying at 1 after `fetchNextPage` despite the page-2 fetch firing and succeeding)
- **Issue:** Calling `fetchNextPage` in the same tick the initial success render lands intermittently discarded the appended page under jsdom; the props-based `renderHook` rerender variant hit it deterministically in some runs.
- **Fix:** Switched the filter change to a stable-variable + `rerender()` pattern and gated `fetchNextPage` behind `await waitFor(() => expect(result.current.hasNextPage).toBe(true))` so the observer state is fully committed first. Verified stable across 5 isolated runs + 3 full-file runs. The asserted behavior (fetch exact next URL, pages reset to 1 on filter change, new page-1 URL with new serialization) is exactly the plan's.
- **Files modified:** frontend/src/lib/api/useTransactions.test.ts
- **Commit:** `20944dd` (GREEN — test hardening committed with the implementation)

## Known Stubs

None — both modules are fully wired to the live 04-03/04-04 wire contracts. `useTransactionsSummaryQuery` targets `/api/transactions/summary/`, which backend plan 04-06 delivers (same wave-ordering situation as 04-03's `transfer_peer_account_name`); the hook's contract matches the plan's interfaces block exactly and its tests run against mocked responses of that shape.

## Threat Flags

None — all new surface (hooks → backend API boundary) was enumerated in the plan's threat model (T-04-15, T-04-16), and both `mitigate` dispositions are grep-verified above.

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 (RED) | `4ea044d` | test(04-05): failing useTransactions hook tests |
| 1 (GREEN) | `20944dd` | feat(04-05): implement infinite transactions + transfer hooks |
| 2 (RED) | `45538dd` | test(04-05): failing useIncomeSources hook tests |
| 2 (GREEN) | `1241162` | feat(04-05): implement income source hooks (bounded-list clone) |

## Self-Check: PASSED

All 5 claimed files exist on disk; all 4 task commit hashes present in git history; STATE.md/ROADMAP.md untouched (orchestrator-owned); working tree clean apart from this SUMMARY.
