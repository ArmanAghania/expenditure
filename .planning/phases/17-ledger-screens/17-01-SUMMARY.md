---
phase: 17-ledger-screens
plan: 01
subsystem: frontend / almanac primitives + i18n
tags: [ui, re-skin, ledger, primitive-extension, i18n, UISC-03, D-01, D-06]
requires:
  - components/almanac/LedgerRow.tsx (pre-existing primitive)
  - components/almanac/LedgerTable.tsx (pre-existing primitive)
  - features/frontpage/LedgerBand.tsx (back-compat gate — untouched)
provides:
  - "LedgerRow/LedgerEntry: optional figure?/currency? + new meta?/actions? slots + per-row sx"
  - "All Wave-2 ledger i18n keys: col.* headers, hero.* count-up eyebrows, recurring:delete.*"
affects:
  - Wave-2 SIMPLE screens (17-06 Accounts, Categories, Income sources) consume the extension + sx dimming
  - Wave-2 DENSE screens consume the new col.*/hero.* i18n keys
tech-stack:
  added: []            # zero new npm dependency
  patterns:
    - "purely-additive primitive extension (new OPTIONAL props, existing call sites byte-identical)"
    - "figure-absent → no money cell (never formatMoney(''), never em-dash)"
    - "per-row sx pass-through for whole-row archived dimming without owning the primitive"
key-files:
  created: []
  modified:
    - frontend/src/components/almanac/LedgerRow.tsx
    - frontend/src/components/almanac/LedgerTable.tsx
    - frontend/src/components/almanac/LedgerTable.test.tsx
    - frontend/src/i18n/locales/en/transactions.json
    - frontend/src/i18n/locales/fa/transactions.json
    - frontend/src/i18n/locales/en/cheques.json
    - frontend/src/i18n/locales/fa/cheques.json
    - frontend/src/i18n/locales/en/recurring.json
    - frontend/src/i18n/locales/fa/recurring.json
    - frontend/src/i18n/locales/en/accounts.json
    - frontend/src/i18n/locales/fa/accounts.json
    - frontend/src/i18n/locales/en/assets.json
    - frontend/src/i18n/locales/fa/assets.json
    - frontend/src/i18n/locales/en/categories.json
    - frontend/src/i18n/locales/fa/categories.json
decisions:
  - "figure/currency made OPTIONAL (not a separate name-only variant) — keeps one primitive, additive"
  - "meta/actions rendered with logical sx (ms:1, flexShrink:0) — RTL-correct, 44×44 targets owned by caller"
  - "currency ?? \"IRR\" default only satisfies the optional type; figure-present rows always carry currency"
  - "assets.json already owned a `delete` object — added only col/hero, left delete untouched"
metrics:
  duration: ~10m
  completed: 2026-07-22
  tasks: 3
  files: 15
---

# Phase 17 Plan 01: Ledger-screen shared foundation Summary

Backward-compatible `LedgerTable`/`LedgerRow` extension (optional figure + logical-start `meta` + logical-end `actions` slots + per-row `sx`) plus all Wave-2 i18n keys (per-namespace `col.*` headers, three `hero.*` count-up eyebrows, `recurring:delete.*`), unblocking the 7-screen ledger re-skin while keeping the front page green.

## What shipped

**Task 1 — additive primitive extension (`ec46fef`)**
- `LedgerRowProps`: `figure` and `currency` are now OPTIONAL; added `meta?: ReactNode` and `actions?: ReactNode`. Render: `meta` after the label at logical start; the entire figure column wrapped in `{figure !== undefined && (…)}` so an absent figure renders **no money cell** (no `formatMoney`, no em-dash, no empty box); `actions` as the last child at logical end. `.ledger-row` class, `leaf` `borderBottom`, and `py:1` preserved.
- `LedgerEntry`: mirrored optionality + `meta`/`actions` + **`sx?: SxProps<Theme>`** (per-row); the row map passes `meta`/`actions`/`sx` through to `<LedgerRow>`. `totalRow` render unchanged.
- Back-compat gate held: `LedgerBand.tsx` diff empty, `tsc --noEmit` clean, 9 existing `LedgerTable.test.tsx` assertions green.

**Task 2 — new test assertions (`278cd15`)**
- Added 3 `it(...)` cases inside the existing `describe("LedgerTable")`, reusing `renderWithProviders`/`COLUMNS`: figure-absent row renders no `.figure` node but keeps the label; `actions` slot renders its button at row end; `meta` node renders beside the label. 9 original cases untouched → **12 assertions green**.

**Task 3 — i18n keys (`58f611e`)**
- `transactions`: `col.{date,kind,account,category,amount,note}`, `hero.monthSpend`, `incomeSourceColName`.
- `cheques`: `col.{direction,counterparty,amount,due,status}`.
- `recurring`: `col.{item,cadence,next,amount}`, `delete.{title,body,confirm}` (`{{item}}` interpolation).
- `accounts`: `col.{name,balance}`, `hero.totalBalance`.
- `assets`: `col.{kind,name,symbol,quantity,value}`, `hero.totalValue` (existing `delete` object untouched).
- `categories`: `col.{name,type}`.
- Full en/fa key parity verified programmatically; ZWNJ preserved (spot-checked «قابل بازگشت»); all 12 JSON files valid.

## Verification

- `docker compose exec -T frontend npx vitest run src/components/almanac/LedgerTable.test.tsx` → **12 passed**.
- `docker compose exec -T frontend npx tsc --noEmit` → exit 0.
- `git diff frontend/src/features/frontpage/LedgerBand.tsx` → empty (front-page consumer untouched).
- en/fa parity node check across all 6 namespaces → no missing/extra keys; all JSON valid.
- `git diff --exit-code frontend/package.json frontend/package-lock.json` → unchanged (zero new dependency).

## Deviations from Plan

None — plan executed exactly as written. Rules 1-4 not triggered; no auth gates; no architectural decisions.

## Known Stubs

None. This plan delivers a primitive extension + i18n keys; both are fully wired for their Wave-2 consumers (no placeholder data, no unwired props).

## Threat Flags

None. No new network endpoint, auth path, file access, or schema change. The threat register's mitigations (T-17-01-01…04) are all satisfied: additive optional props, figure-absent renders no cell, en/fa parity verified, zero new dependency.

## TDD Gate Compliance

Tasks 1-2 are marked `tdd="true"` but the plan deliberately orders implementation (Task 1) before the new assertions (Task 2) because the hard gate is the **9 pre-existing** `LedgerTable.test.tsx` assertions staying green throughout — that RED-equivalent regression guard ran green after Task 1, and the 3 new GREEN assertions were added in Task 2. Commit sequence: `feat` (ec46fef) → `test` (278cd15) → `feat` i18n (58f611e).

## Self-Check: PASSED

- FOUND: frontend/src/components/almanac/LedgerRow.tsx (modified)
- FOUND: frontend/src/components/almanac/LedgerTable.tsx (modified)
- FOUND: frontend/src/components/almanac/LedgerTable.test.tsx (modified)
- FOUND: all 12 i18n JSON files (modified, valid, en/fa parity)
- FOUND: commit ec46fef, 278cd15, 58f611e
