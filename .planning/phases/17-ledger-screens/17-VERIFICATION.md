---
phase: 17-ledger-screens
verified: 2026-07-22T20:10:00Z
status: human_needed
score: 38/38 automated must-haves verified
overrides_applied: 0
human_verification:
  - test: "Real-browser visual pass of all 7 re-skinned ledger screens in LTR + RTL"
    expected: "Almanac dense ledger tables (panel+leaf, gold border-top total); cheque Stamp states (paid/bounced/overdue/neutral); gold-assay tint ONLY on gold-kind asset value figures; one count-up hero on Accounts/Transactions/Assets (never blended across currencies); DestructiveConfirmDialog on Recurring/Assets-manual/Categories deletes; reduced-motion → final state (no count-up, no stagger); Persian digits + RTL-correct tabular figures"
    why_human: "Pixel / RTL-mirror / reduced-motion / Persian-tabular fidelity of dense tables cannot be asserted in jsdom (per 17-VALIDATION.md Manual-Only Verifications; mirrors the human-UAT items opened by Phases 13–16)"
---

# Phase 17: Ledger screens re-skin Verification Report

**Phase Goal:** Ledger screens re-skin — Transactions, Cheques, Recurring, Accounts, Assets, Categories, Income sources rendered in the almanac dense-ledger identity. FRONTEND-ONLY re-skin (UISC-03): zero new dependency, no data-layer/endpoint change.
**Verified:** 2026-07-22T20:10:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

All 38 automated observable truths across the 8 plans are VERIFIED against the actual codebase. Both hard phase-wide gates (zero-new-dependency, front-page consumer untouched) hold. tsc is clean (exit 0) and every touched test dir is green. The one remaining item is a real-browser visual/RTL/reduced-motion appearance pass, which is inherently un-assertable in jsdom and is explicitly scoped as manual-only in 17-VALIDATION.md.

### Phase-Wide Invariants

| Invariant | Status | Evidence |
| --------- | ------ | -------- |
| Zero new npm dependency | ✓ VERIFIED | `git diff fb73e31..HEAD -- frontend/package.json frontend/package-lock.json` is EMPTY |
| Front-page consumer untouched | ✓ VERIFIED | `git diff fb73e31..HEAD -- features/frontpage/LedgerBand.tsx` is EMPTY |
| Stamp ONLY under features/cheques/ | ✓ VERIFIED | `grep -rl Stamp` finds it only in cheques/{ChequesPage.tsx,test}; NONE in the other 6 screens |
| grey.100/200/400 / raw-grey surfaces gone | ✓ VERIFIED | `grep -rnE "grey\.(100\|200\|400)\|bgcolor: \"grey"` across all 7 screens → NONE |
| Raw `<Paper>` re-skinned | ✓ VERIFIED | 2 residual `<Paper>` (SummarySection:41, ManualAssetAccordion:205) render as almanac panel+leaf via the global `theme/index.ts:100 MuiPaper` override (elevation 0, backgroundImage none, `1px solid leaf.main`) |
| DCD on Recurring/Assets/Categories; NOT Accounts/Income/Transactions | ✓ VERIFIED | DCD present: recurring(2), assets(4), categories(2); absent: transactions(0), accounts(0), income-sources(0) |
| No hard delete on Accounts/Income sources | ✓ VERIFIED | `grep -rn "useDelete\|DestructiveConfirmDialog"` in accounts/ + income-sources/ → NONE |
| Money never via Number()/parseFloat (except sanctioned bar geometry) | ✓ VERIFIED | No coercion in TransactionsPage/AccountsPage; parseFloat isolated to SummarySection proportion-bar width (geometry) |
| tsc --noEmit clean | ✓ VERIFIED | exit 0 |

### Observable Truths (by plan)

| Plan | Truth | Status | Evidence |
| ---- | ----- | ------ | -------- |
| 01 | LedgerTable/LedgerRow extension byte-compatible (9+3 assertions green) | ✓ VERIFIED | LedgerTable.test.tsx = 12 it() green; LedgerBand diff empty |
| 01 | figure-absent → no money cell | ✓ VERIFIED | LedgerRow.tsx:106 `{figure !== undefined && (...)}`; test:140 `.figure` null |
| 01 | optional meta + actions slots | ✓ VERIFIED | LedgerRow.tsx:102 meta, :139 actions; test:148/156 |
| 01 | new col.*/hero.* keys en/fa parity + ZWNJ | ✓ VERIFIED | node parity check: all col/hero/delete groups identical en/fa; heroes present both locales; ZWNJ in «قابل بازگشت» |
| 01 | recurring:delete.{title,body,confirm} en/fa | ✓ VERIFIED | en {title,body,confirm} + fa parity confirmed |
| 02 | Transactions = almanac dense screen-local table | ✓ VERIFIED | Masthead present; List/Paper rows replaced |
| 02 | month-spend hero single-currency-guarded | ✓ VERIFIED | hero.monthSpend + StatFigure present; test:684 asserts multi-currency → no blended figure |
| 02 | reversible delete + Undo preserved (no DCD) | ✓ VERIFIED | Snackbar present; DCD absent |
| 02 | signed-money/transfer glyph/chip/Jalali/loadMore/attachment/44×44 preserved | ✓ VERIFIED | `startsWith("-")` sign; no Number/parseFloat; tests green |
| 02 | grey/Paper gone; reduced-motion → final | ✓ VERIFIED | no grey; turq bar fill; tests green |
| 03 | Cheques = dense table (dir·cp·amt·due·status) | ✓ VERIFIED | Masthead present |
| 03 | status via Stamp (D-02 reserved home) | ✓ VERIFIED | `tone=` mapping present; Stamp only here |
| 03 | overdue derived client-side | ✓ VERIFIED | `tehranToday` present in ChequesPage.tsx |
| 03 | transition buttons/bouncedFollowUp/reversible delete/empty states preserved | ✓ VERIFIED | Snackbar present; cheques tests green |
| 03 | no count-up; Stamp only under cheques | ✓ VERIFIED | no StatFigure/countUp in cheques; Stamp scope confirmed |
| 04 | Recurring = dense accordion-in-table | ✓ VERIFIED | Masthead + unmountOnExit present |
| 04 | delete → DCD, Undo REMOVED (the D-03 change) | ✓ VERIFIED | DCD present; `handleUndoDelete`/`recurring:undo` absent; test asserts no undo snackbar |
| 04 | lighter markers, never Stamp | ✓ VERIFIED | no Stamp in recurring/ |
| 04 | installment progress is a COUNT, not money | ✓ VERIFIED | installmentProgress present, not formatMoney-wrapped |
| 04 | no count-up | ✓ VERIFIED | no StatFigure/countUp |
| 05 | Assets = dense table + gold border-top total | ✓ VERIFIED | Masthead + addDecimals total present |
| 05 | gold-assay emphasis ONLY when kind==='gold' | ✓ VERIFIED | `kind === "gold"` gate present; AssetsPage gold-assay unit test green |
| 05 | total-value hero blend-safe; null → em-dash | ✓ VERIFIED | addDecimals + hero.totalValue; tests green |
| 05 | manual delete → DCD; currency delete stays reversible | ✓ VERIFIED | DeleteAssetConfirm→DCD; Undo path preserved in AssetsPage |
| 05 | StalePriceBadge verbatim; quantity via plainDecimal | ✓ VERIFIED | StalePriceBadge + plainDecimal present; currency-holding formatMoney is correct (quantity IS money for currency kind) |
| 06 | Accounts via extended LedgerTable (meta+actions) | ✓ VERIFIED | LedgerTable + meta:/actions: present |
| 06 | total-balance hero single-currency-guarded | ✓ VERIFIED | hero.totalBalance; test:389 asserts no blended figure |
| 06 | per-row currency; no cross-currency sum | ✓ VERIFIED | no Number/parseFloat on money |
| 06 | archive-only; NO hard delete introduced | ✓ VERIFIED | no useDelete/DCD in accounts/ |
| 06 | archived chip/opacity + toggle; reduced-motion | ✓ VERIFIED | accounts tests green |
| 07 | Categories = two-column figure-absent extended LedgerTable | ✓ VERIFIED | LedgerTable present; no `figure:` passed to rows |
| 07 | delete → DCD (migrated) | ✓ VERIFIED | DCD present |
| 07 | 409 in-use branch preserved verbatim | ✓ VERIFIED | 409 + deleteInUseError present; categories tests green |
| 07 | no count-up; delete icon garnet | ✓ VERIFIED | categories tests green |
| 08 | Income sources = single-column figure-absent extended LedgerTable | ✓ VERIFIED | LedgerTable present; no `figure:` |
| 08 | NO delete affordance/mutation introduced | ✓ VERIFIED | no DCD/useDelete/DeleteIcon; no-delete test green |
| 08 | archive/unarchive + toggle preserved; no count-up | ✓ VERIFIED | no StatFigure/countUp; tests green |
| 08 | grey/Paper gone; reduced-motion → final | ✓ VERIFIED | income-sources tests green |

**Score:** 38/38 automated truths verified

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Wave-1 primitive + assets/cheques/recurring tests | `vitest run almanac cheques recurring assets` | 102 passed (12 files) | ✓ PASS |
| Transactions/accounts/categories/income tests | `vitest run transactions accounts categories income-sources` | 92 passed (7 files) | ✓ PASS |
| Type safety | `tsc --noEmit` | exit 0 | ✓ PASS |
| Zero-dep gate | `git diff package.json package-lock.json` | empty | ✓ PASS |
| Front-page untouched | `git diff LedgerBand.tsx` | empty | ✓ PASS |
| Multi-currency blend guard tests present | grep it() in Accounts/Transactions tests | both present | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| ----------- | ----------- | ----------- | ------ | -------- |
| UISC-03 | 17-01..08 (all) | Ledger screens re-skinned — 7 screens in dense ledger tables, Stamp for status, gold for gold assets | ✓ SATISFIED (automated) | All 7 screens re-skinned; Stamp on cheques; gold-assay on gold rows; visual fidelity → human item |

REQUIREMENTS.md maps UISC-03 to Phase 17 only; no orphaned requirement IDs. (Note: REQUIREMENTS.md line 56 still shows UISC-03 as "Pending" — the orchestrator owns that traceability update.)

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| transactions/SummarySection.tsx | 41 | raw `<Paper>` | ℹ️ Info | Renders as almanac panel+leaf via global MuiPaper theme override — intentional skin-only inheritance, not a stub |
| assets/ManualAssetAccordion.tsx | 205 | `<Paper variant="outlined">` | ℹ️ Info | Same — theme-inherited panel+leaf surface |
| assets/AssetsPage.tsx | 329 | `formatMoney(asset.quantity,...)` | ℹ️ Info | Correct: currency-holding "quantity" IS money in the holding's own currency; natural-unit kinds (gold/crypto/tse) use plainDecimal (line 287). Pre-existing behavior preserved |

No blocker or warning anti-patterns found.

### Human Verification Required

**1. Real-browser visual pass of all 7 re-skinned ledger screens (LTR + RTL)**

- **Test:** Open Transactions, Cheques, Recurring, Accounts, Assets, Categories, Income sources in both LTR and RTL locales, with reduced-motion on and off.
- **Expected:** Almanac dense ledger tables (panel+leaf, gold border-top total); cheque Stamp states render (paid/bounced/overdue/neutral); gold-assay tint appears ONLY on gold-kind asset value figures (currency/crypto/tse neutral); exactly one count-up hero on Accounts/Transactions/Assets and never a blended cross-currency figure; DestructiveConfirmDialog (garnet) on Recurring/Assets-manual/Categories deletes; reduced-motion shows final state with no count-up or stagger; Persian digits + RTL-correct tabular figures.
- **Why human:** Pixel / RTL-mirror / reduced-motion / Persian-tabular fidelity of dense tables cannot be asserted in jsdom (explicitly scoped as Manual-Only in 17-VALIDATION.md; mirrors the human-UAT items opened by Phases 13–16, e.g. Phase 16 completed with 1 human-UAT open).

### Gaps Summary

No automated gaps. Every plan's must-have truths, artifacts, and key links are present, substantive, and wired in the actual codebase. Both hard phase-wide gates hold (zero new dependency; front-page consumer byte-unchanged). The one intentional behavior change (D-03: Recurring delete → DestructiveConfirmDialog with the Undo path removed) is confirmed in code and asserted by test. tsc is clean and 194 spot-run tests across the 8 plans are green (consistent with the orchestrator's full-suite 703/98 pass). The only open item is the inherent visual/RTL/reduced-motion appearance pass, routed to human verification rather than failed.

---

_Verified: 2026-07-22T20:10:00Z_
_Verifier: Claude (gsd-verifier)_
