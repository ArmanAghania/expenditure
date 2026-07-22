---
phase: 17-ledger-screens
plan: 03
subsystem: frontend / cheques screen re-skin
tags: [ui, re-skin, ledger, cheques, stamp, UISC-03, D-01, D-02]
requires:
  - components/almanac/Stamp.tsx (StampTone: due|overdue|bounced|paid|neutral)
  - components/almanac/Masthead.tsx (compact heading + gold sweep)
  - lib/date/tehranToday.ts (Asia/Tehran day boundary)
  - Wave-1 (17-01) cheques:col.{direction,counterparty,amount,due,status} i18n en+fa
provides:
  - "Cheques as an almanac dense screen-local ledger table (direction·counterparty·amount·due·status)"
  - "Stamp status motif wired to the cheque FSM (D-02's reserved home — the ONLY screen using Stamp)"
  - "Client-side overdue derivation via tehranToday() (Pitfall 8)"
affects:
  - "Cheques is the D-02 grep-gate anchor: Stamp must appear ONLY under features/cheques/"
tech-stack:
  added: []            # zero new npm dependency
  patterns:
    - "screen-local dense table reusing PredictedVsActualCard grammar (microLabel heads, .figure mono, leaf hairlines)"
    - "status enum → StampTone mapping; overdue DERIVED client-side, never trusted from the wire"
    - "skin-only dialogs left untouched — theme-inherited (SP-5)"
key-files:
  created: []
  modified:
    - frontend/src/features/cheques/ChequesPage.tsx
    - frontend/src/features/cheques/ChequesPage.test.tsx
decisions:
  - "direction gets its own microLabel column (reusing existing directionIssued/directionReceived keys); counterparty keeps the To/From-payee text so the /to acme ltd/i test and RTL semantics hold"
  - "cheque_number + bank_name ride a muted meta line under the counterparty (no v1.0 detail dropped) rather than adding non-spec columns"
  - "Stamp tone asserted via the inline color on the Chip root (relative equality) — no hardcoded theme hex in tests"
  - "language reset in before/afterEach so the fa-locale case cannot leak into sibling tests"
metrics:
  duration: ~35m
  completed: 2026-07-22
  tasks: 2
  files: 2
---

# Phase 17 Plan 03: Cheques screen re-skin Summary

Re-skinned the **Cheques** screen (UISC-03, DENSE) into the almanac language: a compact `Masthead`, a screen-local dense ledger table (direction · counterparty · amount · due · status) reusing `PredictedVsActualCard`'s grammar, and the **`Stamp`** status motif (D-02's reserved home — Cheques is the ONLY screen that uses it). Overdue is derived **client-side** against the Asia/Tehran day boundary (Pitfall 8). The full cheque FSM — pending-only transition buttons, `bouncedFollowUp`, the pending-only reversible delete + Undo, the 409-refetch path, and both distinct empty states — is preserved verbatim. Zero new dependency, no data-layer/FSM change.

## What shipped

**Task 1 — ChequesPage re-skin (`a93699d`)**
- Replaced the `Typography variant="h4"` heading with the compact `Masthead` (self-sweeping gold rule) + the `turq` `Add cheque` CTA in its `action` slot (SP-1).
- Replaced the `List` of `Paper bgcolor:"grey.100"` rows with a **screen-local dense table**: a `microLabel` header row on a `leaf` `borderBottom` (direction · counterparty · amount · due · status, amount logical-end) + body `className="ledger-row"` rows on `leaf` hairlines. Amount is money via `formatMoney(cheque.amount, cheque.currency, locale)` in a `.figure` mono `<bdi>`; due via `apiToDateObject`; counterparty via `dashboard:toPayee`/`fromPayer`. `cheque_number`/`bank_name` ride a muted meta line under the counterparty so no v1.0 detail is dropped.
- **Status = `Stamp`.** Replaced the `statusChip` switch with a `stampTone(cheque)` mapping: `cashed`→`paid`, `bounced`→`bounced`, `cancelled`→`neutral`, `pending`→`overdue` when `cheque.due_date < tehranToday()` else `neutral`. Rendered exactly like `GoalCard`: `<Stamp label={statusLabel(cheque)} tone={...} />` reusing the existing `cheques:status{Pending,Cashed,Bounced,Cancelled}` labels.
- Preserved verbatim: Issued/Received `Tabs`, the status `Select` filter, the three pending-only transition buttons (Cash→`MarkCashedPaidDialog`, Bounce, Cancel), the garnet `bouncedFollowUp` line, the 409 `invalidTransition`→refetch path, the pending-only 44×44 reversible delete + Undo Snackbar (WR-04 — a neutral trash, not a hard confirm), the `AttachmentIndicator`, and the TWO distinct empty states. Load sequence: Masthead sweep → rows `stagger` (`useGSAP` scope). No count-up.

**Task 2 — Stamp-mapping tests + skin-only dialogs (`9caf100`)**
- `AddChequeDialog` + `ChequeTransitionDialogs` are already theme-inherited (no hardcoded `grey.*`/`Paper`) — left untouched (SP-5), FSM/transition logic intact.
- Extended `ChequesPage.test.tsx` with three assertions (kept all 8 existing cheque tests green → 11 total): (1) the Stamp tone differs for cashed (paid) vs bounced (garnet), pending-overdue reads garnet exactly like bounced, and pending-future is neutral — proving the client-side overdue derivation; (2) fa locale renders the amount as Persian digits inside a `<bdi>`; (3) `prefers-reduced-motion` keeps the ledger rows visible (final state). Added `stampColor`/`stubReducedMotion` helpers and language reset in before/afterEach.

## Verification

- `docker compose exec -T frontend npx vitest run src/features/cheques` → **15 passed** (2 files: ChequesPage 11, AddChequeDialog 4).
- `docker compose exec -T frontend npx tsc --noEmit` → exit 0.
- Grep gates: `Stamp` present under `features/cheques/ChequesPage.tsx`; `tehranToday` present; `Masthead` present; **no** `DestructiveConfirmDialog` under `features/cheques/`; **no** `grey.100/200/400`/`bgcolor:"grey"`; **no** `Number(`/`parseFloat(` on money; **no** `StatFigure`/`countUp` (no count-up).
- `git diff --exit-code frontend/package.json frontend/package-lock.json` → unchanged (zero new dependency).

## Deviations from Plan

None — plan executed exactly as written. Rules 1-4 not triggered; no auth gates; no architectural decisions. Two in-plan discretionary calls (both anticipated by the plan/spec): a dedicated `direction` column reusing the existing `directionIssued`/`directionReceived` keys (the spec lists direction as a column, and the tab already scopes it — kept for grammar completeness), and preserving `cheque_number`/`bank_name` as a muted meta line rather than dropping them.

## Known Stubs

None. Every cell is wired to the real `useChequesQuery` data; no placeholder/mock data, no unwired props. The FSM, transitions, delete/Undo, and empty states all run against real hooks.

## Threat Flags

None. No new network endpoint, auth path, file access, or schema change. The threat register is satisfied: T-17-03-01 (Stamp reserved for cheques, tone mapping, overdue via `tehranToday()` not the wire), T-17-03-02 (`formatMoney` on Decimal, no `Number(`/`parseFloat(`), T-17-03-03 (pending-only reversible delete + FSM preserved, no `DestructiveConfirmDialog`, 409-refetch untouched), T-17-03-04 (reduced-motion → final state, asserted), T-17-03-05 (`package.json` unchanged).

## Self-Check: PASSED

- FOUND: frontend/src/features/cheques/ChequesPage.tsx (modified)
- FOUND: frontend/src/features/cheques/ChequesPage.test.tsx (modified)
- FOUND: commit a93699d (feat — ChequesPage re-skin)
- FOUND: commit 9caf100 (test — Stamp mapping + reduced-motion + fa)
