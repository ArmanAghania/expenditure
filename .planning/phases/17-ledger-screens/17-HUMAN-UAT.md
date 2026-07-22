---
status: partial
phase: 17-ledger-screens
source: [17-VERIFICATION.md]
started: 2026-07-22T20:15:00Z
updated: 2026-07-22T20:15:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Real-browser visual pass of all 7 re-skinned ledger screens (Transactions, Cheques, Recurring, Accounts, Assets, Categories, Income sources) in LTR + RTL
expected: Almanac dense ledger tables (panel+leaf surfaces, gold `border-top` total row); cheque `Stamp` states render correctly (paid / bounced / overdue / neutral) and overdue is client-derived; gold-assay tint appears ONLY on gold-kind asset value figures (currency/crypto/tse/manual stay neutral ivory); exactly one count-up hero on Accounts / Transactions / Assets, never blended across currencies (multi-currency → static per-currency subtotals with no count-up); garnet `DestructiveConfirmDialog` on Recurring / Assets-manual / Categories deletes, with reversible delete+Undo preserved on Transactions / Cheques / Assets-currency-holdings and archive-only on Accounts / Income sources; `prefers-reduced-motion` → final state (no count-up, no stagger); Persian digits + RTL-correct tabular figures throughout.
why_human: Pixel / RTL-mirror / reduced-motion / Persian-tabular fidelity of the dense tables cannot be asserted in jsdom (per 17-VALIDATION.md Manual-Only Verifications; mirrors the human-UAT items opened by Phases 13–16).
result: [pending]

## Summary

total: 1
passed: 0
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps
