# Phase 17: Ledger screens — Discussion Log

**Date:** 2026-07-21
**Mode:** discuss (default, interactive)
**For human reference only — not consumed by downstream agents (see 17-CONTEXT.md for the canonical decisions).**

## Gray areas presented (user selected all 4)
Ledger table grammar · Status + destructive deletes · Gold-asset treatment · Hero/count-up + filters/scope.

---

## Area 1 — Ledger table grammar
**Q: How should the almanac ledger tables be built (screens are MUI List today; several are multi-column)?**
- Options: Extend LedgerTable (reusable) / Screen-local tables / **Hybrid**
- **Selected: Hybrid** — extend LedgerTable for simple screens, screen-local tables for dense ones.

**Q: Which screens are dense vs simple (Assets is the swing case)?**
- Options: **Assets = dense** / Assets = simple / Decide in planning
- **Selected: Assets = dense** — Dense (screen-local): Transactions, Cheques, Recurring, Assets. Simple (extended LedgerTable): Accounts, Categories, Income sources.

## Area 2 — Status + destructive deletes
**Q: Where should the Stamp motif be used?**
- Options: **Cheque lifecycle only** / All status surfaces / Cheques + recurring + overdue
- **Selected: Cheque lifecycle only** — Stamp for cheque states (pending/cashed/bounced/cancelled); lighter markers for recurring state, archived accounts, transaction kind.

**Q: How should hard ledger deletes be confirmed?**
- Options: **DestructiveConfirmDialog** / Reversible + Undo everywhere / Keep existing per-screen
- **Selected: DestructiveConfirmDialog** — Assets/Accounts/Categories/Income sources/Recurring hard deletes route through the shipped primitive; Goals keep reversible+Undo (out of scope here); migrate existing guards (e.g. DeleteAssetConfirm) onto it.

## Area 3 — Gold-asset treatment
**Q: How should gold surface in the Assets ledger?**
- Options: **Gold-assay on gold rows** / Gold figure tint only / Decide in planning
- **Selected: Gold-assay on gold rows** — gold-kind rows get the LedgerBand gold-assay treatment; currency/crypto/tse/manual neutral ivory; gold border-top total. StalePriceBadge + stale handling preserved.

## Area 4 — Hero / count-up + filters + scope
**Q: Should each ledger screen get one count-up hero, or stay pure tables?**
- Options: **Hero where a total exists** / No count-up anywhere / Every screen gets a hero
- **Selected: Hero where a total exists** — count-up on Accounts (total), Transactions (month spend / SummarySection), Assets (total value); Categories, Income sources, Cheques, Recurring stay pure tables.

**Q: How should scope + structure be framed (7 screens + dialogs + FilterBar/Summary)?**
- Options: **All 7 in one phase, waved** / Split into two phases / Decide at planning
- **Selected: All 7 in one phase, waved** — Wave 1 = extend LedgerTable + shared bits; Wave 2+ = one plan per screen; dialogs skin-only (theme-inherited); FilterBar + SummarySection re-skinned with Transactions; app shippable each wave.

---

## Deferred ideas
- Goals-style reversible+Undo for ledger deletes (rejected → DestructiveConfirmDialog).
- Stamp on all statuses (rejected → cheques only).
- Splitting the 7 screens across two phases (rejected → all 7, waved).
- Shell/AppBar/Settings/auth (Phase 18); new features/endpoints/deps (out of scope).

## Claude's discretion (recorded in 17-CONTEXT.md)
Multi-column LedgerTable API shape; non-cheque marker treatment; gold-assay geometry; wave grouping; which new i18n keys are genuinely needed.
