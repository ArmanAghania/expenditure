# Phase 17: Ledger screens - Context

**Gathered:** 2026-07-21
**Status:** Ready for planning (recommend `/gsd-ui-phase 17` first)

<domain>
## Phase Boundary

Phase 17 re-skins the SEVEN existing ledger screens into the almanac language (UISC-03) — **frontend-only**, composing the shipped Phase-13/14/15/16 primitives + patterns. Reuses the v1.0 data/logic hooks — **NO new endpoint, NO data-layer change, ZERO new npm dependency.**

Screens (all edited in place):
- **Transactions** (`TransactionsPage` + `FilterBar` + `SummarySection` + `AddTransactionDialog`)
- **Cheques** (`ChequesPage` + `AddChequeDialog` + `ChequeTransitionDialogs`)
- **Recurring** (`RecurringPage` + `OccurrenceList` + `AddRecurringDialog`)
- **Accounts** (`AccountsPage`)
- **Assets** (`AssetsPage` + `AddAssetDialog` + `ManualAssetAccordion` + `UpdateValuationDialog` + `DeleteAssetConfirm` + `StalePriceBadge`)
- **Categories** (`CategoriesPage`)
- **Income sources** (`IncomeSourcesPage`)

**In scope:** these 7 screen groups (list/table surfaces + their inherited Add/Edit dialogs, skin-only) only. **Out of scope:** the app shell / AppBar / nav / Settings / auth (Phase 18), the front page + forward-looking screens (done, Phases 15/16). Money/non-money discipline holds (money via `formatMoney`/`decimalMath`; never `Number()` on money; points/%/counts never money-formatted). Persian digits + RTL parity + reduced-motion + a11y + the v1.0 behaviors (reversible-delete on Goals is NOT here; owner-scoping; cheque FSM; stale prices) preserved. Zero new npm dependency.

**Note (today's shape):** the ledger screens currently render as MUI `List`/`ListItem` (not tables) — so this is a real `List` → almanac-ledger-table transformation, not just a surface-token swap.
</domain>

<locked_inputs>
## Locked Upstream (read before planning)
- **`.planning/design/ALMANAC-DESIGN-SYSTEM.md`** — "dense ledger tables, Stamp motif for status, gold for gold assets" naming + anti-cliché.
- **`.planning/phases/13/14/15/16-UI-SPEC.md`** + shipped code — the theme, `src/motion/`, the `components/almanac/` primitive library (incl. `LedgerTable`/`LedgerRow`/`Stamp`/`StatFigure`/`Masthead`/`DestructiveConfirmDialog`/Card), the Phase-15 front-page composition + gold-assay pattern, and the Phase-16 re-skin precedents (screen-local table, one-count-up-per-screen, skin-only dialogs).
- **`.planning/REQUIREMENTS.md`** — UISC-03 + §Constraints + §Out of scope.
- **Recommended:** run `/gsd-ui-phase 17` to produce `17-UI-SPEC.md` (the per-screen element→primitive map) before planning, as with Phases 13–16.
</locked_inputs>

<decisions>
## Implementation Decisions

### Ledger table grammar — HYBRID (D-01)
- **D-01: HYBRID table grammar.** **Extend `LedgerTable`/`LedgerRow`** to support multi-column rows (a reusable enhancement — keep the gold total row + mini-bar + states + stagger) for the SIMPLE screens; compose **screen-local tables** (reusing `LedgerTable`'s visual grammar — `microLabel` headers + `.figure` mono cells + `leaf` hairline rules + gold `border-top` total) for the DENSE, multi-column screens where the primitive's label+single-figure row model does not fit cleanly.
  - **Dense (screen-local table):** **Transactions** (date/kind/account/category/amount/note), **Cheques** (direction/counterparty/amount/due/status), **Recurring** (item/cadence/next/amount), **Assets** (kind/name/symbol/quantity/value + stale + gold).
  - **Simple (extended `LedgerTable`):** **Accounts** (name + balance), **Categories** (name [+ kind]), **Income sources** (name).
  - Both honor right-aligned tabular `.figure` mono via `formatMoney` + Persian digits + `<bdi>`, RTL-correct, `leaf` hairline rules, gold `border-top` total where a total exists. `LedgerTable`'s row model today = `LedgerEntry {label, figure, currency, …}` + `LedgerColumn[]` + `totalRow` (label + single figure) — the extension adds multi-cell rows without breaking existing consumers (front page).

### Status treatment — Stamp for cheques only (D-02)
- **D-02: The `Stamp` primitive is RESERVED for the cheque lifecycle** (pending / cashed / bounced / cancelled) — its strongest semantic home (garnet/attention for bounced/overdue). **Everything else uses lighter markers** (Chip / glyph / tone), NOT the Stamp: recurring state (active/paused/ended), archived accounts, transaction kind (income/expense/transfer). Keeps the Stamp meaningful and the garnet/attention semantics undiluted.

### Destructive deletes — DestructiveConfirmDialog (D-03)
- **D-03: Hard-destructive ledger deletes route through the shipped `DestructiveConfirmDialog`** (Phase 14; garnet, explicit confirm) on **Assets, Accounts, Categories, Income sources, Recurring**. Migrate any existing per-screen guard (e.g. the assets `DeleteAssetConfirm`) onto the shared primitive. The Goals reversible-delete + Undo pattern is NOT extended here (Goals is out of scope; that pattern stays Goals-only).

### Gold-asset treatment — gold-assay on gold rows (D-04)
- **D-04: Gold-kind asset rows get the front-page "gold-assay" treatment** (gold-tinted value figure / hairline accent, reusing the shipped `LedgerBand` gold-assay pattern). **Currency / crypto / tse / manual asset rows stay NEUTRAL `ivory`.** Gold `border-top` total row on the Assets table. Gold stays OFF non-gold figures. The reused `StalePriceBadge` + stale-price handling (last-known value, never blanked) carry into the Assets ledger verbatim.

### Per-screen hero + count-up — where a total exists (D-05)
- **D-05: One editorial hero figure with a `settle` count-up ONLY on screens with a natural aggregate** (the Phase-16 D-03 "at most one count-up per screen" rule): **Accounts** (total balance), **Transactions** (month spend — reuse the existing `SummarySection`), **Assets** (total value). **Categories, Income sources, Cheques, Recurring stay pure tables — NO count-up.** Money aggregates use `StatFigure` (money) via `decimalMath` (`addDecimals` promoted in Phase 16); reduced-motion → final state.

### Scope & structure — all 7, waved (D-06)
- **D-06: All 7 screen groups ship in Phase 17, planned as waves.** Wave 1 = shared foundation (extend `LedgerTable`/`LedgerRow` for multi-column + any shared tokens/i18n). Wave 2+ = one plan per screen/group, parallel where files are disjoint. **Add/Edit dialogs re-skin is skin-only** (theme-inherited automatically, like Phase 16's `AddEditGoalDialog` — RHF validation / date-picker / digit-normalization untouched). The transactions **FilterBar + SummarySection** are re-skinned with Transactions. App stays shippable each wave.

### Claude's Discretion
- Exact `LedgerTable`/`LedgerRow` multi-column API shape (cells array + per-cell align/tone/currency) — within the D-01 hybrid contract, verified against existing consumers (front page must stay green).
- The exact lighter-marker treatment for non-cheque statuses (Chip vs glyph vs tone).
- Gold-assay geometry (figure tint vs hairline accent) against the shipped `LedgerBand` gold-assay.
- Per-screen wave grouping / whether any screen pair can safely parallelize.
- Which new i18n keys (if any) are genuinely needed vs reused from existing namespaces (transactions/cheques/recurring/accounts/assets/categories/income-sources).
</decisions>

<canonical_refs>
## Canonical References
- `.planning/design/ALMANAC-DESIGN-SYSTEM.md` — locked direction ("dense ledger tables, Stamp for status, gold for gold assets").
- `.planning/phases/13-design-system-foundation/13-UI-SPEC.md`, `14-.../14-UI-SPEC.md`, `15-.../15-UI-SPEC.md`, `16-.../16-UI-SPEC.md` — theme, primitives, front-page + re-skin patterns.
- `.planning/REQUIREMENTS.md` — UISC-03 + §Constraints + §Out of scope.
- Real screens: `frontend/src/features/{transactions,cheques,recurring,accounts,assets,categories,income-sources}/*`; hooks `frontend/src/lib/api/use*.ts`.
- Shipped primitives: `frontend/src/components/almanac/*` (`LedgerTable`/`LedgerRow` [`LedgerEntry`/`LedgerColumn`/`LedgerMiniBar`], `Stamp`/`StampTone`, `StatFigure`, `Masthead`, `DestructiveConfirmDialog`, Card/Button/Chip/Dialog overrides) + `charts/{inkLine,almanacBar}.ts`. Motion: `frontend/src/motion/*`. Money/date: `frontend/src/lib/money/{formatMoney,decimalMath}.ts` (`addDecimals`/`subtractDecimals`/…), `frontend/src/lib/date/persianDigits.ts`.
- Gold-assay pattern: `frontend/src/features/frontpage/LedgerBand.tsx`. Stale badge: `frontend/src/features/assets/StalePriceBadge.tsx`.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **`components/almanac/` library** — `LedgerTable`/`LedgerRow` (extend for D-01 simple screens), `Stamp` (cheques, D-02), `StatFigure` (D-05 money heroes), `Masthead` (all headings), `DestructiveConfirmDialog` (D-03).
- **v1.0 hooks + logic** (`useTransactions`/`useCheques`/`useRecurring`/`useAccounts`/`useAssets`/`useCategories`/`useIncomeSources`, cheque FSM, `plainDecimal`) — reused verbatim; no recompute, no new endpoint.
- **`features/frontpage/LedgerBand.tsx`** — the gold-assay + gold-total-row pattern to mirror for Assets (D-04). **`features/assets/StalePriceBadge.tsx`** — reused verbatim in the Assets ledger.

### Established Patterns
- Compose-don't-rebuild; frontend-only; Decimal/`formatMoney` + Persian + RTL + reduced-motion; points/%/counts never money-formatted; `grey.100`/`Paper` surfaces → almanac Card (`background.paper` + `leaf`).
- Today the ledger screens use MUI `List`/`ListItem` → transform to almanac ledger tables.
- Dialogs re-skin is skin-only (theme-inherited) — the Phase-16 `AddEditGoalDialog` precedent.

### Integration Points
- The 7 screens re-skinned in place; no shell/nav/AppBar change; no backend change. Hard deletes centralized on `DestructiveConfirmDialog`. Cheque status uses `Stamp`.
</code_context>

<specifics>
## Specific Ideas
- HYBRID tables: dense screens (Transactions/Cheques/Recurring/Assets) = screen-local; simple screens (Accounts/Categories/Income sources) = extended `LedgerTable`.
- Stamp = cheques only; gold-assay = gold-kind asset rows only; one count-up hero only on Accounts/Transactions/Assets.
- Hard deletes → `DestructiveConfirmDialog` everywhere on the ledger; Goals keep their reversible+Undo (not touched here).
- Plan all 7 as waves (shared LedgerTable-extension first, then one plan per screen); dialogs skin-only.
- Recurring boundary: after Phase 17, only Phase 18 (shell + auth + polish, UISC-04/UIQA/FIX/UAT) remains.
</specifics>

<deferred>
## Deferred Ideas
- Extending the Goals reversible-delete + Undo pattern to ledger deletes → NOT chosen (DestructiveConfirmDialog instead).
- Using the Stamp on all status surfaces (recurring/accounts/txn kind) → NOT chosen (lighter markers; Stamp reserved for cheques).
- Splitting the 7 screens into two phases → NOT chosen (all 7 stay in Phase 17, waved).
- App shell / AppBar / nav / Settings / auth re-skin → Phase 18.
- Any new product feature / new endpoint / data-layer change / new npm dependency → out of scope (frontend-only re-skin).
- Light "ivory paper" theme variant → v1.1 stretch, out of scope.

None pulled into scope — discussion stayed within the 7-screen ledger re-skin boundary.
</deferred>

---

*Phase: 17-ledger-screens*
*Context gathered: 2026-07-21*
