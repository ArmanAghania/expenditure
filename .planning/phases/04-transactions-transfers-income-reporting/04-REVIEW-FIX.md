---
phase: 04-transactions-transfers-income-reporting
fixed_at: 2026-07-14T09:40:00Z
review_path: .planning/phases/04-transactions-transfers-income-reporting/04-REVIEW.md
iteration: 1
findings_in_scope: 1
fixed: 1
skipped: 0
status: all_fixed
---

# Phase 4: Code Review Fix Report

**Fixed at:** 2026-07-14T09:40:00Z
**Source review:** .planning/phases/04-transactions-transfers-income-reporting/04-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 1 (Warning only; the 2 Info findings were explicitly excluded this round)
- Fixed: 1
- Skipped: 0

## Fixed Issues

### WR-01: Invalid amount-filter input is committed to filter state and sent to the API, forcing a 400 error screen

**Files modified:** `frontend/src/features/transactions/FilterBar.tsx`, `frontend/src/features/transactions/FilterBar.test.tsx`
**Commit:** b10fc0a
**Applied fix:** Amount bound text now lives in local input state (mirroring
`AddTransactionDialog`'s watch/validate split). `handleAmountChange` only
commits a value into shared filter state when it matches
`AMOUNT_BOUND_PATTERN`; invalid or empty input DROPS the corresponding
`amount_min`/`amount_max` key instead, so an unparseable value can never
become a query param that django-filter 400s. The inline "Enter a valid
amount." helper still renders (driven by the local text). A resync effect
adopts committed bounds changed from outside the inputs (in-bar Clear
filters, TransactionsPage's filtered-empty clear) without clobbering
mid-typing text; the in-bar Clear button also resets the local text
explicitly (an invalid entry commits nothing, so the effect alone cannot
detect it).

Tests added to `FilterBar.test.tsx`:
1. Invalid input (`"abc"`, `".5"`) never appears in any emitted filter object.
2. The inline error helper still shows for invalid text.
3. A previously-committed valid bound (`"900"`) is removed from filter state
   when the text turns invalid (`"900."`), and re-commits when valid again
   (`"900.5"`).
4. Valid input still commits as before (existing digit-normalization test,
   plus the re-commit assertions above).

**Verification:**
- `docker compose exec -T frontend npx vitest run src/features/transactions` — 41/41 passed (4 files)
- `docker compose exec -T frontend npm test -- --run` — 203/203 passed (28 files)
- `docker compose exec -T frontend npx tsc --noEmit` — clean

## Out-of-Scope Findings (logged, deliberately not fixed this round)

- **IN-01** (`frontend/src/lib/money/formatMoney.ts`): negative-zero display for tiny magnitudes that round to zero.
- **IN-02** (`backend/apps/accounting/services.py`): unhandled `StopIteration` (500) on a corrupt same-sign transfer pair.

---

_Fixed: 2026-07-14T09:40:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
