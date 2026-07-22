---
phase: 17-ledger-screens
plan: 06
subsystem: frontend / accounts screen re-skin
tags: [ui, re-skin, ledger, accounts, extended-ledger-table, count-up-hero, multi-currency-guard, UISC-03, D-01, D-05]
requires:
  - components/almanac LedgerTable/LedgerRow (Wave-1 extended: figure?/currency?/meta?/actions?/sx)
  - components/almanac StatFigure (count-up money hero)
  - components/almanac Masthead (editorial heading)
  - lib/money/decimalMath addDecimals (BigInt-exact money add)
  - accounts:col.{name,balance} + accounts:hero.totalBalance i18n (shipped in 17-01)
provides:
  - "Accounts screen re-skinned onto Masthead + extended LedgerTable (meta currency chip + Edit/Archive actions)"
  - "The second multi-currency guard site: single-currency count-up hero, else static per-currency subtotals (Open Q1 -> Option a, LOCKED)"
affects:
  - "Income sources (17-07) is the structural twin — same archive/toggle/Divider + extended-LedgerTable shape (figure-absent)"
tech-stack:
  added: []            # zero new npm dependency
  patterns:
    - "canonical SIMPLE-screen consumer of the Wave-1 extended LedgerTable (per-row currency, meta chip, action slot, per-row opacity dimming)"
    - "single-currency count-up guard: StatFigure only when one currency present; else static per-currency subtotals, never a blended figure"
    - "archive/unarchive is the only removal path — no hard delete introduced (no useDelete, no DestructiveConfirmDialog)"
key-files:
  created: []
  modified:
    - frontend/src/features/accounts/AccountsPage.tsx
    - frontend/src/features/accounts/AccountsPage.test.tsx
decisions:
  - "Multi-currency hero renders per-currency subtotals under the same `hero.totalBalance` eyebrow (static Typography figures) — the guard test asserts NO blended single figure rather than label absence"
  - "The `accounts.length === 0` full-page centered-CTA empty state is preserved as-is (keeps the loading/error/empty tests green); the extended LedgerTable's own empty state only shows if all accounts are archived-and-hidden"
  - "count-up test waits past the ~1.4s settle for the exact final figure (findByText timeout 3000) — the gsap count-up genuinely ticks under jsdom"
metrics:
  duration: ~30m
  completed: 2026-07-22
  tasks: 2
  files: 2
---

# Phase 17 Plan 06: Accounts screen re-skin Summary

Re-skinned the **Accounts** screen (UISC-03, SIMPLE / extended `LedgerTable`, D-01) into the almanac language: a compact `Masthead`, the Wave-1-extended `LedgerTable` (name + currency-chip `meta` + per-row balance figure + Edit/Archive `actions`), and a **total-balance count-up hero** (D-05) guarded by the **single-currency rule** (Open Q1 → Option a, LOCKED). Archive/unarchive stays the only removal path — **no hard delete introduced**.

## What shipped

**Task 1 — Masthead + extended LedgerTable (`dd50dd4`)**
- Replaced the `h4` heading `<Box>` with `<Masthead title={pageHeading} action={<Button …>addAccountCta</Button>} />` (SP-1; self-drawing gold rule).
- Replaced the `List`/`Paper`-row markup with the extended `LedgerTable`: each account maps to a `LedgerEntry` with `label` (name), `figure` (`current_balance`, per-account currency → formatted by the primitive), `currency`, `meta` (outlined currency `Chip` + `archivedChip` when archived), `sx: { opacity: 0.6 }` for archived rows, and an `actions` slot carrying the 44×44 Edit + Archive|Unarchive `IconButton`s verbatim.
- Columns = `col.name` + `col.balance` (`align: "end"`). "Show archived" toggle + `Divider` preserved; archived accounts render as a second `LedgerTable`.
- **No hard delete**: archive/unarchive (reversible, with the Undo Snackbar) is the only removal path — no `useDelete*`, no `DestructiveConfirmDialog`, no `Stamp`.
- Updated the one existing DOM test that relied on the removed `List`/`listitem` structure to assert order + per-row balances via scoped `.ledger-row` queries.

**Task 2 — total-balance count-up hero + single-currency guard (`57e426a`)**
- Group active (non-archived) accounts by `currency`; per-currency subtotal via BigInt-exact `addDecimals` (never coercing money to a float, **never across currencies**).
- **Single currency present** → a NEUTRAL `StatFigure` money hero (`hero.totalBalance`, `emphasis="neutral"` — a total balance is not income → never gold) that counts up when motion is allowed (`countUp={total !== "" && !reducedMotion}`, `prefersReducedMotion()` read call-time).
- **Multiple currencies** → static per-currency subtotal figures under the `hero.totalBalance` eyebrow — **no count-up, no blended single number**. The hero sits between the Masthead and the table.
- Added 3 tests: (1) single-currency accounts → hero sums via `formatMoney` (1000+500 → `IRR 1,500`, waited past the settle); (2) two-currency accounts → each subtotal renders separately and **no element equals the naive cross-currency sum** (`IRR 1,200`/`$1,200.00` absent — the guard); (3) reduced-motion → the final figure is present immediately.

## Verification

- `docker compose exec -T frontend npx vitest run src/features/accounts/AccountsPage.test.tsx` → **16 passed** (13 preserved + 3 new).
- `docker compose exec -T frontend npx vitest run src/components/almanac/LedgerTable.test.tsx` → **12 passed** (Wave-1 back-compat gate held).
- `docker compose exec -T frontend npx tsc --noEmit` → exit 0.
- Grep gates: `LedgerTable` used; `actions:`/`meta:` present; `hero.totalBalance`/`StatFigure` present; **no** `DestructiveConfirmDialog`/`useDelete`; **no** `Stamp`; **no** `grey.(100|200|400)`/`bgcolor:"grey"`; **no** `Number(`/`parseFloat(` in `AccountsPage.tsx`.
- `git diff --exit-code -- frontend/package.json frontend/package-lock.json` → unchanged (zero new dependency).

## Deviations from Plan

**1. [Rule 3 - Blocking] Updated the existing List/listitem DOM test**
- **Found during:** Task 1
- **Issue:** The re-skin removes the MUI `List`/`ListItem` markup, so the existing "renders active accounts sorted alphabetically…" test (which used `getAllByRole("listitem")` and global `getByText` on balance figures) no longer matched the DOM.
- **Fix:** Rewrote that test to assert row order + each row's own per-currency balance via container-scoped `.ledger-row` queries (also avoids collision with the Task-2 per-currency hero subtotals). All other existing tests were untouched and stayed green.
- **Files modified:** `frontend/src/features/accounts/AccountsPage.test.tsx`
- **Commit:** `dd50dd4`

No architectural changes (Rule 4) were required; no auth gates occurred.

## Known Stubs

None. The hero and table are fully wired to `useAccountsQuery` live data; no placeholder values, no unwired props.

## Threat Flags

None. Frontend-only re-skin — no new network endpoint, auth path, file access, or schema change. The threat register mitigations are all satisfied: single-currency guard with a guard test (T-17-06-01); no hard delete introduced, grep-verified (T-17-06-02); additive Wave-1 props with `LedgerTable.test`/`LedgerBand` green (T-17-06-03); no `Stamp` for archived, grep-verified (T-17-06-04); reduced-motion → final figure with a test (T-17-06-05); `package.json`/lockfile unchanged (T-17-06-06).

## Self-Check: PASSED

- FOUND: frontend/src/features/accounts/AccountsPage.tsx (modified)
- FOUND: frontend/src/features/accounts/AccountsPage.test.tsx (modified)
- FOUND: commit dd50dd4 (Task 1)
- FOUND: commit 57e426a (Task 2)
- Accounts tests: 16 passed; LedgerTable back-compat: 12 passed; tsc clean; package.json unchanged
