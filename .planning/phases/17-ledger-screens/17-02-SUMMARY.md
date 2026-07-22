---
phase: 17-ledger-screens
plan: 02
subsystem: frontend / Transactions screen re-skin (UISC-03, DENSE / D-01)
tags: [ui, re-skin, ledger, dense-table, count-up-hero, multi-currency-guard, UISC-03, D-01, D-02, D-05, SP-1, SP-2, SP-6]
requires:
  - components/almanac/Masthead.tsx (SP-1 heading)
  - components/almanac/StatFigure.tsx (D-05 money hero, count-up opt-in)
  - components/almanac LedgerTable/LedgerRow grammar (screen-local table precedent via PredictedVsActualCard)
  - motion/{useGSAP,stagger,prefersReducedMotion} (SP-2 load sequence + reduced-motion guard)
  - lib/money/decimalMath addDecimals (BigInt-exact per-currency aggregate)
  - lib/api/useTransactions useTransactionsSummaryQuery (per-currency spend source)
provides:
  - "Transactions as an almanac dense screen-local ledger table (date·kind·account·category·amount·note) on panel + leaf hairline rules"
  - "Month-spend count-up hero, single-currency-guarded (Open Q1 -> Option a); multi-currency renders static per-currency subtotals with NO blend"
  - "SummarySection proportion bar re-skinned (leaf track / turq fill); FilterBar on the flat almanac panel"
affects:
  - Remaining Wave-2 DENSE screens (Cheques 17-03, Recurring 17-04, Assets 17-05) reuse this exact screen-local-table + hero pattern
tech-stack:
  added: []            # zero new npm dependency (git diff --exit-code clean)
  patterns:
    - "screen-local dense ledger table (PredictedVsActualCard grammar) — microLabel header + .figure mono amount on leaf hairline rules, not the single-figure LedgerTable primitive"
    - "signed-money coloring at the single sanctioned site: sign read from row.amount.startsWith('-'), never Number()"
    - "count-up hero guarded by currency cardinality — count-up only when exactly one currency; never addDecimals across currencies"
    - "MUI Paper already renders as the almanac panel+leaf via the Phase-13 MuiPaper theme override — only raw grey.* tokens needed removal"
key-files:
  created: []
  modified:
    - frontend/src/features/transactions/TransactionsPage.tsx
    - frontend/src/features/transactions/SummarySection.tsx
    - frontend/src/features/transactions/FilterBar.tsx
    - frontend/src/features/transactions/TransactionsPage.test.tsx
decisions:
  - "Masthead title renders as a div (component='div'), so the existing getByRole('heading') assertion was retargeted to getByText — a necessary consequence of the SP-1 heading swap, not a behavior change"
  - "SummarySection keeps <Paper> (SummarySection.test binds .MuiPaper-root) — the almanac theme already renders Paper as the flat panel+leaf card, so only the grey.200/grey.400 bar tokens were swapped (leaf track / turq fill)"
  - "Proportion-bar track uses leaf.main (visible neutral hairline tone) rather than the literally-identical panel surface, so the bar stays legible; fill uses turq.main"
  - "FilterBar's raw <Paper> converted to an explicit panel+leaf Box (no test binds its surface) to literally remove the raw Paper element"
  - "AddTransactionDialog left untouched — it hardcodes no grey.*/Paper surface, so the almanac theme reskins it automatically (SP-5)"
  - "Month-spend hero is NEUTRAL ivory (a spend is not income → never gold); count-up gated on total !== '' && !reducedMotion"
metrics:
  duration: ~35m (incl. one mid-run API stall + clean resume from Task 3)
  completed: 2026-07-22
  tasks: 3
  files: 4
---

# Phase 17 Plan 02: Transactions screen re-skin Summary

The densest ledger screen re-typeset into the almanac language: a serif **Masthead** + gold sweep, a **month-spend count-up hero** with the load-bearing **single-currency guard**, and a **screen-local dense ledger table** (date·kind·account·category·amount·note) on `leaf` hairline rules — replacing the MUI `List`/`Paper` rows. Every v1.0 behavior (reversible delete + Undo, infinite `loadMore`, signed-money coloring, transfer glyph, attachments, Jalali dates, 44×44 targets) is preserved; presentation only, zero new dependency.

## What shipped

**Task 1 — Masthead + dense screen-local ledger table (`7463f6b`)**
- Replaced the `Typography variant="h4"` heading with the almanac `Masthead` (SP-1); the header "Add transaction" CTA still yields to the centered CTA on the never-used-empty state (`action={!isNeverUsedEmpty ? … : undefined}`).
- Replaced the MUI `List`/`ListItem`/`Paper` rows with a screen-local dense table replicating the `PredictedVsActualCard` grammar: a `microLabel` header row on a `leaf` `borderBottom` (columns from `transactions:col.{date,kind,account,category,amount,note}`), body rows `className="ledger-row"` on `leaf` hairline rules (`py:1`, `gap:2`), shared column-width tokens so header and body align.
- **Amount cell (RULE A + the single sanctioned sign-styling site):** carried the color logic verbatim — income `success.main` with explicit `+`; expense `text.primary` with `formatMoney`'s own `−`; transfer legs `text.secondary`; sign read from `row.amount.startsWith("-")`, never `Number()`. Wrapped in a `.figure` `tabular-nums` `<bdi>`.
- **Kind = LIGHTER marker (D-02):** kept the `SwapHorizIcon` transfer glyph; income/expense carry no marker. No `Stamp` imported.
- Preserved verbatim: Jalali `date` via `apiToDateObject`, account `Chip` (only when `filters.account === undefined`), note/income-source secondary text, `AttachmentIndicator`, the 44×44 Edit/Delete `IconButton`s, the four distinct list states, infinite `loadMore`/`hasNextPage`, and `handleDelete`/`undo` + the reversible Snackbar (no `DestructiveConfirmDialog`).
- Added the one orchestrated load sequence (SP-2): `useGSAP(() => stagger(".ledger-row"), { scope, dependencies: [rows.length] })` on a `Container` scope ref; Masthead self-sweeps its gold rule.
- Retargeted the one existing heading assertion (`getByRole("heading")` → `getByText`) since the Masthead title is a `div`.

**Task 2 — SummarySection bar + FilterBar surface (`1801bfc`)**
- SummarySection proportion bar: track `grey.200` → `leaf.main` (neutral hairline tone), fill `grey.400` → `turq.main`. Kept the `parseFloat(row.total)` ratio math (the one sanctioned `parseFloat` on a money-derived value — bar geometry only, `LedgerRow.tsx:61` discipline) and the `formatMoney` money figures. Per-currency panels stay un-blended.
- FilterBar: raw `<Paper>` → flat almanac panel `<Box>` (`background.paper` + `leaf` hairline). Filter logic/query untouched.
- AddTransactionDialog: theme-inherited (SP-5) — no hardcoded surface, so untouched.

**Task 3 — month-spend count-up hero with single-currency guard (`f7c7aa2`)**
- Computed per-currency spend totals from `spend_by_category` via `addDecimals` (BigInt-exact; a null contribution → `""` → em-dash, never a false 0).
- **Single currency (Open Q1 → Option a, LOCKED):** renders a NEUTRAL `StatFigure` count-up hero (`label=transactions:hero.monthSpend`, `emphasis="neutral"`, `countUp={total !== "" && !reducedMotion}`) — a month spend is not income, so never gold.
- **Multi-currency:** renders STATIC per-currency subtotals (`formatMoney` `.figure` headlineFigures) — no `StatFigure` count-up, no blended single figure, and `addDecimals` is NEVER called across two currencies.
- `reducedMotion` via `prefersReducedMotion()` call-time read; hero positioned between the Masthead and the FilterBar/table.
- Added 3 tests: single-currency hero renders the summed `formatMoney` value + the "This month" eyebrow; multi-currency renders each per-currency subtotal separately with NO blended (5030) figure in any currency (the T-17-02-01 guard); reduced-motion → the final figure is present.

## Verification

- `docker compose exec -T frontend npx vitest run src/features/transactions` → **50 passed** (19 TransactionsPage incl. 3 new + 6 FilterBar + 7 SummarySection + 18 AddTransactionDialog).
- `docker compose exec -T frontend npx tsc --noEmit` → exit 0.
- Grep gates (all clean): no `Stamp`, no `DestructiveConfirmDialog` under `features/transactions/`; no `grey.(100|200|400)`/`bgcolor: "grey` in TransactionsPage/SummarySection/FilterBar; no `Number(`/`parseFloat(` in TransactionsPage.tsx; `Masthead`, `StatFigure`, `hero.monthSpend`, `startsWith("-")` all present; `turq` + `parseFloat` (bar-width only) + `formatMoney` present in SummarySection.
- `git diff --exit-code frontend/package.json frontend/package-lock.json` → unchanged (zero new dependency).

## Deviations from Plan

### Auto-fixed / necessary maintenance

**1. [Rule 3 - Blocking] Retargeted the existing heading assertion to `getByText`**
- **Found during:** Task 1
- **Issue:** The SP-1 swap replaces the `Typography variant="h4"` (a heading-role element) with the almanac `Masthead`, whose title renders as `component="div"` — so `TransactionsPage.test.tsx`'s `getByRole("heading", { name: /^transactions$/i })` would no longer match, failing Task 1's own verify step.
- **Fix:** Changed that one assertion to `getByText(/^transactions$/i)` (unambiguous — no other element has that exact text), matching the GoalsPage.test precedent for Masthead-headed screens.
- **Files modified:** `frontend/src/features/transactions/TransactionsPage.test.tsx`
- **Commit:** `7463f6b`

### Interpretation notes (not behavior changes)

- **SummarySection kept `<Paper>`** rather than converting to a `Box`, because `SummarySection.test.tsx:153` binds `.MuiPaper-root`. This is not a re-skin gap: the Phase-13 `MuiPaper` theme override already renders `<Paper>` as the flat panel + `leaf` hairline card (theme/index.ts:100-105), so the "Paper surface → panel+leaf" swap is satisfied at the theme layer; only the raw `grey.*` bar tokens needed removal.
- **Proportion-bar track uses `leaf.main`** (a visible neutral hairline tone) instead of the literally-identical panel surface named in the plan text, so the track stays legible against the panel card. Fill is `turq.main` as specified. All acceptance greps pass.
- **AddTransactionDialog was not modified** — it hardcodes no `grey.*`/`Paper` surface, so per the plan's own "touch ONLY if it hardcodes a surface" instruction it stays theme-inherited (SP-5).

## Known Stubs

None. The hero is fully wired to `useTransactionsSummaryQuery` (the same per-currency source SummarySection uses); no placeholder data, no unwired props. Every list behavior is the preserved v1.0 logic.

## Threat Flags

None. No new network endpoint, auth path, file access, or schema change — a presentation-only re-skin reusing the existing hooks. The threat register's mitigations are satisfied: single-currency guard on the hero (T-17-02-01, test-asserted no-blend), `formatMoney`/`addDecimals`-only money path with sign from string (T-17-02-02, grep gate on `Number(`/`parseFloat(`), reversible delete preserved (T-17-02-03, grep gate on `DestructiveConfirmDialog`), no `Stamp` under transactions (T-17-02-04), `prefersReducedMotion()` → final state (T-17-02-05, reduced-motion test), zero new dependency (T-17-02-06, `git diff --exit-code`).

## Self-Check: PASSED

- FOUND: frontend/src/features/transactions/TransactionsPage.tsx (modified)
- FOUND: frontend/src/features/transactions/SummarySection.tsx (modified)
- FOUND: frontend/src/features/transactions/FilterBar.tsx (modified)
- FOUND: frontend/src/features/transactions/TransactionsPage.test.tsx (modified)
- FOUND: commit 7463f6b (Task 1), 1801bfc (Task 2), f7c7aa2 (Task 3)
- VERIFIED: 50 transactions tests green; tsc exit 0; zero new dependency
