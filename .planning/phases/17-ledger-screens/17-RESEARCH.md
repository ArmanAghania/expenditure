# Phase 17: Ledger screens — Research

**Researched:** 2026-07-22
**Domain:** Frontend re-skin (React 19 + MUI 9 almanac design system) — composing shipped Phase-13/14/15/16 primitives onto SEVEN v1.0 ledger screens (UISC-03)
**Confidence:** HIGH (codebase-grounded; every primitive / hook / screen / test read directly from source this session)

## Summary

Phase 17 re-skins the SEVEN shipped ledger screens — Transactions, Cheques, Recurring, Accounts, Assets, Categories, Income sources — into the almanac language (UISC-03). It is **frontend-only**: no endpoint, no wire-type change, no data-layer touch, **zero new npm dependency**. Every v1.0 data/logic hook (`useTransactions*`/`useChequesQuery`/`useRecurring*`/`useAccountsQuery`/`useAssetsQuery`/`useCategoriesQuery`/`useIncomeSourcesQuery`, the cheque FSM, `plainDecimal`, the reversible-delete/Undo handlers) is reused verbatim. The work is composition + re-typesetting: the seven screens today render as MUI `List`/`ListItem`/`Paper` rows (Recurring + Assets-manual as `Accordion`) — this phase transforms them into almanac ledger tables, swaps `grey.100`/`grey.200`/`grey.400`/`Paper` surfaces for `panel` + `leaf` hairlines, remaps the ad-hoc `h4`/`h5`/`h6` variants onto the frozen five-variant ramp, wires ONE reduced-motion-guarded load sequence per screen, and routes the three hard-destructive deletes through `DestructiveConfirmDialog`.

Six forks are LOCKED (17-CONTEXT.md D-01..D-06) and the UI-SPEC is APPROVED. The load-bearing structural facts the planner needs are all about the EXISTING shipped code:

1. **The `LedgerTable`/`LedgerRow` extension (D-01, Wave-1 foundation).** Today `LedgerEntry.figure` and `LedgerEntry.currency` are BOTH **required**, `LedgerRow` renders exactly `label + one formatMoney figure`, and there is **no action slot and no meta cell**. The SIMPLE screens (Accounts/Categories/Income sources) need three purely-additive capabilities — optional/absent figure, an action slot, a start-side meta cell — that must NOT break the sole existing consumer `features/frontpage/LedgerBand.tsx` or the nine assertions in `components/almanac/LedgerTable.test.tsx`.
2. **The multi-currency hazard (Open Q1) is REAL and asymmetric.** `Account.current_balance` is denominated per `account.currency` (IRR/USD/EUR/XAU) with **no default-currency pivot on the Accounts screen**; `TransactionSummary.spend_by_category` is a **per-currency map** (`{ [currency]: {…,total}[] }`) with **no single spend total** — the summary is deliberately un-blended. **Only Assets is blend-safe** (`asset.value` is already in `default_currency`). A single summed count-up on Accounts or Transactions would silently blend currencies — a correctness defect.
3. **D-03 changes exactly one behavior.** Recurring delete is reversible+Undo today (`useDeleteRecurringItem` + `handleUndoDelete` re-creates); D-03 replaces it with a hard `DestructiveConfirmDialog`. Categories has a bespoke delete dialog + a 409-in-use branch that MUST survive the migration. Assets-manual's `DeleteAssetConfirm` migrates onto the shared primitive. **Accounts and Income sources have NO delete mutation at all** (archive-only) — the Income-sources test asserts no delete button exists; the planner must introduce none.

**Primary recommendation:** Compose in place. Wave 1 = the additive `LedgerTable`/`LedgerRow` extension (figure-optional + `actions` slot + `meta` cell) with `LedgerBand.tsx` + `LedgerTable.test.tsx` kept green as a hard gate. Waves 2+ = one plan per screen. Dense screens (Transactions/Cheques/Recurring/Assets) compose screen-local tables reusing the visual grammar (the Phase-16 forecast precedent). `Stamp` on cheques only (D-02). `DestructiveConfirmDialog` on Recurring/Assets-manual/Categories only (D-03). Gold-assay on `asset.kind === "gold"` rows only (D-04). One `settle` money hero on Accounts/Transactions/Assets only (D-05) — with the per-currency guard on the first two. `addDecimals` was promoted to `lib/money/decimalMath.ts` in Phase 16, so the Assets total needs no new helper.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Transactions / Cheques / Recurring / Accounts / Assets / Categories / Income-sources reads | API (unchanged) | — | Every `use*Query` already owns the paginated fetch + derived payload; the re-skin re-typesets, never re-computes |
| Cheque FSM transitions (cash/bounce/cancel) | API (unchanged) | — | Dedicated `@action` endpoints; client never PATCHes `status` |
| Reversible delete + Undo (Transactions/Cheques/Assets-currency) | API mutation (unchanged) | Browser (Snackbar) | Delete then re-create from captured row state; logic frozen, only trash-icon presentation is re-skinned |
| Hard delete confirm (Recurring/Assets-manual/Categories) | Browser (dialog shell) | API mutation (unchanged) | `DestructiveConfirmDialog` is presentational; the delete mutation + 409 branch are unchanged |
| Re-skin / table composition | Browser (React components) | — | The ONLY tier this phase edits |
| Count-up / draw / stagger motion | Browser (GSAP via `src/motion`) | — | Client-only; `prefersReducedMotion()` read at call-time |
| Money formatting + decimal math | Browser (`formatMoney` / `decimalMath`) | — | Decimal strings re-typeset at the display boundary; never `Number()` on money |
| Jalali / Persian-digit display | Browser (`apiToDateObject` / `toPersianDigits` / `plainDecimal`) | — | Conversion only at the display boundary; wire stays Gregorian ISO |

**Every capability that touches data lives in a tier this phase does NOT edit.** Any task proposing a hook change, endpoint, wire-type edit, or a NEW delete mutation is out-of-scope drift.

---

<user_constraints>
## User Constraints (from 17-CONTEXT.md)

### Locked Decisions
- **D-01 — HYBRID table grammar.** **Extend `LedgerTable`/`LedgerRow`** (backward-compatible multi-column / action-slot / figure-optional enhancement) for the SIMPLE screens; compose **screen-local tables** (reusing `LedgerTable`'s visual grammar — `microLabel` headers + `.figure` mono cells + `leaf` hairline rules + gold `border-top` total) for the DENSE, multi-column screens where the primitive's label+single-figure row model does not fit.
  - **Dense (screen-local table):** Transactions (date/kind/account/category/amount/note), Cheques (direction/counterparty/amount/due/status), Recurring (item/cadence/next/amount), Assets (kind/name/symbol/quantity/value + stale + gold).
  - **Simple (extended `LedgerTable`):** Accounts (name + balance), Categories (name [+ kind]), Income sources (name).
  - Both honor right-aligned tabular `.figure` mono via `formatMoney` + Persian digits + `<bdi>`, RTL-correct, `leaf` hairline rules, gold `border-top` total where a total exists.
- **D-02 — `Stamp` reserved for the cheque lifecycle ONLY** (pending / cashed / bounced / cancelled). Everything else uses lighter markers (Chip / glyph / tone), NOT the Stamp: recurring state, archived accounts/income-sources, transaction kind.
- **D-03 — Hard-destructive deletes route through `DestructiveConfirmDialog`** (garnet, explicit confirm) on the screens with REAL hard deletes: **Recurring / Assets-manual / Categories**. Migrate the existing `DeleteAssetConfirm` + the Categories bespoke dialog onto the shared primitive. **Accounts + Income sources are archive-only (no hard delete — introduce none); Transactions / Cheques / Assets-currency stay reversible+Undo.** The Goals reversible-delete + Undo pattern is NOT extended here.
- **D-04 — Gold-assay on gold-KIND asset rows.** `asset.kind === "gold"` rows get `emphasis="gold"` on the value figure (reusing the `LedgerBand` gold-assay). Currency / crypto / tse / manual rows stay NEUTRAL `ivory`. Gold `border-top` total on the Assets table. `StalePriceBadge` + stale handling carry in verbatim.
- **D-05 — One count-up hero ONLY on screens with a natural aggregate:** Accounts (total balance), Transactions (month spend — reuse `SummarySection`), Assets (total value). Categories / Income sources / Cheques / Recurring stay pure tables. Money aggregates use `StatFigure` (money) via `decimalMath`; reduced-motion → final state.
- **D-06 — All 7 ship in Phase 17, waved.** Wave 1 = shared foundation (extend `LedgerTable`/`LedgerRow` + shared i18n). Wave 2+ = one plan per screen, parallel where files are disjoint. Add/Edit dialogs re-skin is skin-only (theme-inherited). FilterBar + SummarySection re-skinned with Transactions. App shippable each wave.

### Claude's Discretion
- Exact `LedgerTable`/`LedgerRow` multi-column API shape (cells array + per-cell align/tone/currency) — within the D-01 hybrid contract, verified against existing consumers (front page must stay green).
- The exact lighter-marker treatment for non-cheque statuses (Chip vs glyph vs tone).
- Gold-assay geometry (figure tint vs hairline accent) against the shipped `LedgerBand` gold-assay.
- Per-screen wave grouping / whether any screen pair can safely parallelize.
- Which new i18n keys (if any) are genuinely needed vs reused from existing namespaces.

### Deferred Ideas (OUT OF SCOPE)
- Extending the Goals reversible-delete + Undo pattern to ledger deletes → NOT chosen (DestructiveConfirmDialog instead).
- Using the Stamp on all status surfaces → NOT chosen (lighter markers; Stamp reserved for cheques).
- Splitting the 7 screens into two phases → NOT chosen (all 7 in Phase 17, waved).
- App shell / AppBar / nav / Settings / auth re-skin → Phase 18.
- Any new product feature / new endpoint / data-layer change / new npm dependency → out of scope (frontend-only re-skin).
- Light "ivory paper" theme variant → v1.1 stretch, out of scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| UISC-03 | The seven ledger screens (Transactions, Cheques, Recurring, Accounts, Assets, Categories, Income sources) re-skinned in the almanac language — dense ledger tables, Stamp for cheque status, gold for gold assets | Every screen's shipped structure + hook data shape is documented below (§Target Screens As Shipped); the composable primitive APIs (§Primitive & Hook APIs); the D-01 extension contract (§Pattern 1); the delete/archive matrix (§Delete & Archive Matrix); the multi-currency guard (§Multi-Currency Hazard); and the money/non-money + motion + RTL disciplines (§Common Pitfalls) fully enable the re-skin. Only NEW i18n keys are the column headers + the three hero eyebrows. |
</phase_requirements>

---

## Standard Stack

**Every item below is already installed — this phase adds ZERO dependencies.** [VERIFIED: `frontend/package.json`, 2026-07-22]

### Core (composed, not installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@mui/material` | `9.2.0` | Component + theme system (almanac-themed) | Inherited Phase 13; re-platform off MUI is out of scope [VERIFIED] |
| `@mui/icons-material` | `9.2.0` | Glyphs (no emoji-as-icons) | Verify each glyph export name in-container before import (project idiom) [VERIFIED] |
| `gsap` | `3.15.0` | Motion engine behind `src/motion` | Inherited Phase 13 [VERIFIED] |
| `@gsap/react` | `2.1.2` | `useGSAP` scoped hook | Inherited Phase 13 [VERIFIED] |
| `@tanstack/react-query` | `5.101.2` | All seven data hooks | Inherited; unchanged [VERIFIED] |
| `react-i18next` | `17.0.9` | The seven namespaces + `dashboard`/`common` | Unchanged; + new column-header & hero keys [VERIFIED] |
| `react-hook-form` | (installed) | Add/Edit dialog validation (skin-only) | Unchanged [VERIFIED in dialog usage] |
| `react-multi-date-picker` | `4.5.2` | Date fields in Add dialogs (skin-only) | Unchanged [VERIFIED] |
| `vitest` | `4.1.10` | Validation | Inherited [VERIFIED] |

**No charts this phase** — the ledger screens are tables, not charts. `@mui/x-charts` is not touched.

### Supporting — the shipped almanac primitive library
Barrel: `frontend/src/components/almanac/index.ts` [VERIFIED: read]. The import surface for this phase:

| Export | Purpose in this phase | When to Use |
|--------|----------------------|-------------|
| `Masthead` | Compact editorial heading + gold rule sweep | All 7 page headings (replaces every `Typography variant="h4"`) |
| `StatFigure` (+`StatFigureProps`) | Serif headline money figure + opt-in `countUp` | Accounts total-balance / Transactions month-spend / Assets total-value heroes ONLY (routes value through `formatMoney`) |
| `LedgerTable` / `LedgerRow` (+ `LedgerEntry` / `LedgerColumn` / `LedgerMiniBar`) | Dense figure-column grammar + gold total row + row stagger | Simple screens via the **D-01 extension**; dense screens reuse the visual grammar screen-locally |
| `Stamp` (+ `StampTone`) | Garnet/status rotated callout | **Cheque status ONLY** (D-02) — NOT recurring/accounts/txn-kind |
| `DestructiveConfirmDialog` (+props) | Hard-delete confirm shell (garnet) | Recurring / Assets-manual / Categories (D-03) |

**NOT used this phase (from the barrel):** `YearWheel`, `InkLineChart`, `almanacChartSx`, `inkLineSeries`, `almanacBarChartSx`, `almanacBarSeries` (all chart-layer; the ledger screens are tables).

### Motion layer
`frontend/src/motion/index.ts` [VERIFIED] exports `gsap`, `useGSAP`, `prefersReducedMotion`, `settle`, `draw`, `stagger`. One orchestrated sequence per screen; `prefersReducedMotion()` read at call-time.

### Money / date helpers
| Helper | Path | Signature / note |
|--------|------|------------------|
| `formatMoney` | `lib/money/formatMoney.ts` | `formatMoney(value: string\|null\|undefined, currency: CurrencyCode, locale: "en"\|"fa")` → grouped Decimal string; `null`/`""` → em-dash `—`; `CurrencyCode = "IRR"\|"USD"\|"EUR"\|"XAU"`. Sign read from the STRING; rounds to per-currency places (IRR 0, USD/EUR 2, XAU 3). Never coerces to `Number` [VERIFIED: read] |
| `decimalMath` | `lib/money/decimalMath.ts` | Exports: **`addDecimals`** (promoted from `LedgerBand` in Phase 16 — now available), `subtractDecimals`, `divideDecimals`, `percentString`, `isZeroDecimal`, `absDecimal`. All BigInt-exact on scaled digit strings [VERIFIED: read] |
| `plainDecimal` | `features/assets/plainDecimal.ts` | `plainDecimal(raw: string\|null, locale): string` — quantity localizer: trims trailing zeros, swaps decimal separator, Persian-digits in fa; NEVER `formatMoney`, NEVER `Number()`; `null` → `""` [VERIFIED: read] |
| `toPersianDigits` | `lib/date/persianDigits.ts` | ASCII→Persian numeral swap for counts / progress / % [VERIFIED in usage] |
| `apiToDateObject` + `useCalendarConfig` | `lib/date/apiDate.ts` / `lib/date/dateAdapter.ts` | Jalali-at-boundary; wire stays Gregorian ISO. Format `"YYYY/MM/DD"` is the house pattern [VERIFIED in every screen] |
| `tehranToday` + `isOccurrenceOverdue` | `lib/date/tehranToday.ts` / `features/recurring/OccurrenceList.tsx` | Asia/Tehran day boundary for overdue detection [VERIFIED] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Additive `LedgerTable`/`LedgerRow` extension (D-01 recommended path) | Screen-local table for ALL 7 (skip the extension) | Screen-local is least-churn but forfeits the reusable simple-screen primitive; D-01 explicitly designates the SIMPLE screens as the extension's home. Fallback if a clean additive shape proves awkward: screen-local reusing the grammar (Phase-16 precedent) |
| Cheque overdue derived client-side (`pending && due_date < tehranToday()`) | Show pending as plain `neutral` with no overdue split | Overdue is not a server field on `Cheque`; a `due`/`overdue` Stamp split needs the client date compare (mirror `isOccurrenceOverdue`). Recommend deriving it — it is display-only, no data change |

**No installation step — `npm install` runs nothing new.**

---

## Primitive & Hook APIs (exact signatures — the planner's grep-verifiable contract)

### `LedgerTable` / `LedgerRow` — `components/almanac/LedgerTable.tsx` / `LedgerRow.tsx` [VERIFIED: read]
```ts
// CURRENT (v1.0) — figure AND currency are REQUIRED; no action slot, no meta cell.
export type LedgerEntry = {
  label: string;
  figure: string;                         // REQUIRED today — a Decimal string
  currency: CurrencyCode;                 // REQUIRED today
  emphasis?: "gold" | "neutral";
  miniBar?: LedgerMiniBar;                // { fraction: number (0..1 GEOMETRY); tone: "turq"|"gold" }
};
export type LedgerColumn = { label: string; align?: "start" | "end" };   // "end" = figure column
export type LedgerTableProps = {
  columns: LedgerColumn[]; rows: LedgerEntry[]; totalRow?: LedgerEntry;
  showMiniBars?: boolean; dense?: boolean;
  loading?: boolean; loadingLabel?: string; emptyHeading?: string; emptyBody?: string;
};
```
- `LedgerRow` renders exactly: a `flex:1` start label (`body1`/`body2`) + a logical-end column that is a `.figure` mono `<bdi>{formatMoney(figure, currency, locale)}</bdi>` (+ optional mini-bar). **No affordance for row actions or a start-side meta chip.**
- `LedgerTable` runs `stagger(".ledger-row")` in a `useGSAP` scope on `rows` change (reduced-motion → rows snap visible). Total row = a bold `LedgerRow` with `borderTop: 1px solid gold.main` and class `ledger-total-row` (the ONE gold moment).
- **Sole consumer today:** `features/frontpage/LedgerBand.tsx` — passes `columns` (2), `rows` (every row has `figure` + `currency`, gold-assay via `emphasis: r.key==="gold"?"gold":"neutral"`), `totalRow`, `emptyHeading`, `emptyBody`. **The D-01 extension MUST keep this call site compiling and rendering unchanged.**

### `StatFigure` — `components/almanac/StatFigure.tsx` [VERIFIED: read]
```ts
type StatFigureProps = {
  label: string;                          // microLabel eyebrow
  value: string;                          // Decimal STRING — RUN THROUGH formatMoney internally
  currency: CurrencyCode;
  delta?: { value: string; direction: "up" | "down" };
  countUp?: boolean;                      // D-05 opt-in; default false = static
  emphasis?: "gold" | "neutral";          // heroes use "neutral" (a total is not "income")
};
```
- Count-up internals: `useGSAP` → `settle(Number(value), render)`; each frame re-typeset via `formatMoney`; lands exactly on `formatMoney(value)`; reduced-motion → final immediately. **Money heroes ONLY** (Accounts/Transactions/Assets).

### `Stamp` — `components/almanac/Stamp.tsx` [VERIFIED: read]
```ts
type StampTone = "due" | "overdue" | "bounced" | "paid" | "neutral";
type StampProps = { label: string; tone?: StampTone; rotate?: number /* default -4 */ };
```
- Colors: `due`/`overdue`/`bounced` → `error.main` (garnet); `paid` → `grow.main`; `neutral` → `text.secondary`. Rotation applied to the Chip ELEMENT (RTL flow intact). **Cheques only (D-02).**

### `DestructiveConfirmDialog` — `components/almanac/DestructiveConfirmDialog.tsx` [VERIFIED: read]
```ts
type DestructiveConfirmDialogProps = {
  open: boolean;
  title: string;        // serif "Delete {item}?" via the MuiDialogTitle override
  body: string;         // "This can't be undone."
  confirmLabel: string; // garnet color="error" variant="contained"
  cancelLabel: string;
  busy?: boolean;       // gates both buttons while the async delete is in flight
  onConfirm: () => void;
  onClose: () => void;
};
```
- **No typed-confirm** (no "type the name" gate) — a single garnet confirm button. Purely presentational: caller owns `open` state, i18n copy, and the mutation. This is the shell for Recurring / Assets-manual / Categories.

### Data hooks (unchanged wire — the re-skin re-typesets, never re-computes) [VERIFIED: read]
| Hook | Returns | Fields the table reads |
|------|---------|------------------------|
| `useTransactionsInfiniteQuery(filters)` | pages of `Transaction[]` | `{ id, kind: "expense"\|"income"\|"transfer", account, category, income_source, amount (SIGNED string), date (ISO), note, transfer_group, transfer_peer_account_name, attachments? }` — supports `hasNextPage`/`fetchNextPage` |
| `useTransactionsSummaryQuery(filters)` | `TransactionSummary` | `spend_by_category: { [currency]: {category,name,total}[] }`, `income_by_source: { [currency]: {income_source,name,total}[] }` — **per-currency; NO blended total** |
| `useChequesQuery({direction})` | `Cheque[]` | `{ id, direction, counterparty, amount (string), currency, due_date (ISO), status: "pending"\|"cashed"\|"bounced"\|"cancelled", cheque_number, bank_name, note, attachments? }` |
| `useRecurringItemsQuery()` | `RecurringItem[]` | `{ id, kind: "bill"\|"installment", name, amount (string), currency, next_due_date (ISO), installment_count: number\|null, is_active }` |
| `useOccurrencesQuery(id)` | `Occurrence[]` | `{ id, period, due_date, expected_amount, status: "unpaid"\|"paid"\|"overdue", transaction }` |
| `useAccountsQuery()` | `Account[]` | `{ id, name, currency: "IRR"\|"USD"\|"EUR"\|"XAU", current_balance (string, per-account-currency), is_archived }` — **no delete mutation exists** (only `useArchiveAccount`/`useUnarchiveAccount`) |
| `useAssetsQuery({kind?})` | `Asset[]` | `{ id, kind: "currency"\|"gold"\|"crypto"\|"tse"\|"manual", subtype, name, symbol, quantity (string\|null), value (string\|null, in default_currency), value_irr, cost_basis, gain (string\|null), is_stale, last_successful_fetch_at, display_name, unit, resolved_name, valuations? }` |
| `useCategoriesQuery("expense"\|"income")` | `Category[]` | `{ id, name, category_type }` — `useDeleteCategory` throws typed `ApiMutationError` (status **409** on in-use) |
| `useIncomeSourcesQuery()` | `IncomeSource[]` | `{ id, name, is_archived }` — **no delete mutation exists by design** (only archive/unarchive) |

---

## Architecture Patterns

### System Architecture Diagram
```
                       (unchanged v1.0 data tier — NOT edited this phase)
  DRF API ── /api/transactions/ (+summary) ► useTransactions{Infinite,Summary}Query ┐
            /api/cheques/ ─────────────────► useChequesQuery                        │
            /api/recurring-items/,/occurrences/ ► useRecurring*Query                 │  Decimal STRINGS +
            /api/accounts/ ────────────────► useAccountsQuery (per-currency balance) ┤  per-currency maps +
            /api/assets/ ──────────────────► useAssetsQuery (value in default_ccy)   │  plain-int/qty fields
            /api/categories/,/income-sources/ ► useCategoriesQuery/useIncomeSources   ┘
                                                                                     │
                                                                                     ▼
  ┌──────────────────────────  RE-SKIN LAYER (the only tier this phase edits) ──────────────────────────┐
  │  Each screen:  Container ─► Masthead(compact, gold sweep, Add… turq CTA) ─► filters (re-skinned)     │
  │                          ─► state machine (loading spinner / error Alert / typed empty / table)       │
  │                                                                                                        │
  │  DENSE (screen-local table, reuse LedgerTable grammar):                                                 │
  │    Transactions ─ date·kind·account·category·amount·note · [hero: month-spend StatFigure, per-ccy Q1] │
  │    Cheques      ─ direction·counterparty·amount·due·status(Stamp D-02)                                  │
  │    Recurring    ─ item·cadence·next·amount (AccordionSummary=row; details=OccurrenceList) · delete→DCD  │
  │    Assets       ─ kind·name·symbol·qty(plainDecimal)·value(gold-assay D-04) +StalePriceBadge           │
  │                   [hero: total-value StatFigure, BLEND-SAFE] · manual delete→DCD; currency delete=Undo  │
  │  SIMPLE (extended LedgerTable: figure? + actions slot + meta cell):                                     │
  │    Accounts     ─ name(+ccy Chip meta)·balance · [hero: total-balance StatFigure, per-ccy Q1] · archive │
  │    Categories   ─ name(+type tag) figure-absent · delete→DCD (preserve 409 in-use)                      │
  │    Income src   ─ name figure-absent · archive-only (NO delete — test-locked)                           │
  │                                                                                                        │
  │  Shared: src/motion (settle/draw/stagger + call-time prefersReducedMotion) · formatMoney/decimalMath   │
  │          (money) · plainDecimal/toPersianDigits (qty/count) · apiToDateObject (Jalali boundary)         │
  │  DCD = DestructiveConfirmDialog (garnet). grey.100/200/400/Paper → panel + leaf.                        │
  └────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### Recommended Project Structure (files edited in place — no new dirs)
```
frontend/src/components/almanac/LedgerTable.tsx, LedgerRow.tsx   (Wave 1: additive extension + tests)
frontend/src/features/
├── transactions/  TransactionsPage · FilterBar · SummarySection · AddTransactionDialog(skin-only)
├── cheques/       ChequesPage · AddChequeDialog(skin) · ChequeTransitionDialogs(skin)
├── recurring/     RecurringPage · OccurrenceList · AddRecurringDialog(skin)   (delete→DCD)
├── accounts/      AccountsPage   (extended LedgerTable + total-balance hero)
├── assets/        AssetsPage · ManualAssetAccordion · UpdateValuationDialog(skin) · DeleteAssetConfirm→DCD · StalePriceBadge(verbatim)
├── categories/    CategoriesPage (extended LedgerTable, figure-absent + DCD preserving 409)
└── income-sources/ IncomeSourcesPage (extended LedgerTable, figure-absent, archive-only)
frontend/src/i18n/locales/{en,fa}/*.json  (+ col.* headers per namespace, + 3 hero.* eyebrows)
```

### Pattern 1: The D-01 `LedgerTable`/`LedgerRow` additive extension (Wave-1 foundation)
**What:** Add three OPTIONAL capabilities to `LedgerEntry`/`LedgerRow` so the SIMPLE screens (Accounts/Categories/Income sources) share one primitive, without touching the `LedgerBand` call site or the test rows:
1. **Optional/absent figure** — `figure?: string`; make `currency?: CurrencyCode` (required only when `figure` is present). When `figure` is undefined, render NO figure cell (not an em-dash, not `formatMoney("")`). Categories + Income sources are name-only.
2. **Action slot** — `actions?: ReactNode` rendered in a logical-end slot for the per-row Edit / Archive|Unarchive / Delete `IconButton`s (each keeps `sx={{ width: 44, height: 44 }}`).
3. **Start-side meta cell** — `meta?: ReactNode` beside the label (Accounts: the currency `Chip`; Categories: the type tag; the `archived` chip).

**Why additive-safe:** all three are new optional props; existing rows (which supply `figure` + `currency`, no `actions`, no `meta`) render byte-identically. Keep `emphasis`/`miniBar`/`bold`/`className`/`sx` untouched.

**Hard gate:** `LedgerBand.tsx` compiles + renders unchanged AND all nine `LedgerTable.test.tsx` assertions stay green (figure right-aligned, microLabel headers, gold total border-top, empty state, spinner, Persian `<bdi>`, `stagger('.ledger-row')`, reduced-motion rows visible, mini-bar opt-in). If a clean additive shape proves awkward, the fallback is a screen-local table reusing the grammar (Open Q3).

### Pattern 2: Screen-local dense table (Transactions / Cheques / Recurring / Assets)
**What:** `LedgerTable`'s native row model is `label + single figure` — a 4–6-column dense row does not fit. Compose a screen-local table from the SAME tokens: `microLabel` header row on a `borderBottom: 1px solid leaf.main`; body rows on `leaf` hairline rules; figure columns `textAlign:"end"` mono `tabular-nums` `<bdi>` via `formatMoney`; gold `border-top` total where a total exists; carry class `.ledger-row` (or a screen equivalent) so `stagger` reveals rows. This is the exact Phase-16 forecast-table precedent.

### Pattern 3: The count-up money hero (D-05) with the per-currency guard
**What:** `StatFigure` with `countUp` for the ONE hero per eligible screen. **Assets** is blend-safe: sum `asset.value` (already in `default_currency`) via `addDecimals`, a `null` contribution → em-dash (the `LedgerBand` total precedent). **Accounts + Transactions** must NOT blend currencies (see §Multi-Currency Hazard) — resolve Open Q1 first.

### Pattern 4: Accordion-in-table preserved (Recurring / Assets-manual) — Open Q4
**What:** Recurring's `RecurringAccordion` (`AccordionSummary` = the row; `AccordionDetails` = `OccurrenceList` with `unmountOnExit`) and Assets' `ManualAssetAccordion` (valuation history + `UpdateValuationDialog`) stay as **restyled accordion rows within the table grammar** — restyle the summary to match the table row; do NOT flatten. Preserves Mark-paid / valuation-history behaviors.

### Anti-Patterns to Avoid
- **Breaking the `LedgerBand` consumer / the test rows** when extending the primitive — the extension is additive-only; run `LedgerTable.test.tsx` + the front-page test as the gate.
- **A single summed count-up on Accounts or Transactions** — blends currencies (correctness defect). Guard per Open Q1.
- **Using `Stamp` for anything but cheque status** — recurring state / archived / txn-kind use lighter Chip/glyph/tone (D-02).
- **Adding a hard delete to Accounts or Income sources** — no delete mutation exists; the Income-sources test asserts no delete button. Archive-only is the removal path (D-03).
- **`formatMoney` on a quantity / count / installment-progress / %** — those use `plainDecimal`/`toPersianDigits` (crypto 8dp must not truncate).
- **`Number()`/`parseFloat` on a money figure** — allowed ONLY for isolated bar geometry (`SummarySection` proportion ratio, `LedgerRow` mini-bar fraction).
- **Re-coloring the count-up heroes gold** — a total balance / month spend / total value is not "income" → `ivory` neutral (Phase-15 net-worth-total precedent). Gold stays on income figures + gold-KIND asset value + the total border-top only.
- **Reaching into primitive module files** — import from the barrel `components/almanac`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Hard-delete confirm dialog | A bespoke MUI Dialog per screen | `DestructiveConfirmDialog` | Shipped garnet shell; caller supplies copy + mutation + `busy` |
| Money display | `toLocaleString` / `Number` | `formatMoney` | Per-currency precision, `<bdi>`, em-dash on null, string-safe sign |
| Decimal money math (totals) | `Number(a)+Number(b)` | `addDecimals` (now in `decimalMath.ts`) | BigInt-exact; float loses precision on large IRR |
| Quantity / count / % display | `formatMoney` or ad-hoc `.replace` | `plainDecimal` / `toPersianDigits` | Never truncates crypto 8dp; ZWNJ/locale-correct |
| Count-up animation | `setInterval` counter | `settle()` (via `StatFigure`) | Reduced-motion final-state + exact landing + no overshoot |
| Reduced-motion detection | Module-load `matchMedia` | `prefersReducedMotion()` (call-time) | OS/toggle changes honored |
| Jalali conversion | Manual date math | `apiToDateObject` + `useCalendarConfig` | Jalali-at-boundary; wire stays Gregorian |
| Overdue-day compare | `new Date()` / UTC | `tehranToday()` + `isOccurrenceOverdue` | Asia/Tehran boundary matches the backend scan |
| Stale-price surfacing | New badge | `StalePriceBadge` (props `lastSuccessfulFetchAt`, `isStale`) | Reused verbatim on the Assets ledger |
| Ledger row grammar / gold total | New table CSS | `LedgerRow`/`LedgerTable` grammar (extend or reuse) | Shipped, tested, RTL-correct |

**Key insight:** Almost nothing needs building. The genuinely-new authored work is (1) the additive `LedgerTable`/`LedgerRow` extension (Wave 1), (2) four screen-local dense tables reusing the grammar, and (3) the cheque status→Stamp map + the gold-assay tint on gold rows. Everything else is composition + token swaps + routing three deletes onto `DestructiveConfirmDialog`.

---

## Target Screens As Shipped (v1.0) — preserved behaviors that MUST survive

> All seven render today as MUI `List`/`ListItem`/`Paper` rows (Recurring + Assets-manual as `Accordion`). `grey.100`/`grey.200`/`grey.400`/`Paper` surface counts confirmed present on every screen [VERIFIED: grep]. Every row-action `IconButton` carries `sx={{ width: 44, height: 44 }}` — preserve verbatim.

### 1. Transactions (`features/transactions/`) [VERIFIED: read]
- `TransactionsPage.tsx`: `Container maxWidth="md"` → `h4` heading + `contained` Add CTA → `FilterBar` → `SummarySection` → four DISTINCT list states (loading / error / never-used-empty / filtered-empty) → infinite `List` with `hasNextPage`/`fetchNextPage` "Load more" → `AddTransactionDialog` + reversible-delete `Snackbar`.
- **Row data:** `kind` (transfer shows `SwapHoriz` glyph + `transferTo/FromRow`; income/expense carry the sign), `date` via `apiToDateObject(...).format("YYYY/MM/DD")`, category name via `categoryNameById`, account `Chip` shown ONLY when `filters.account === undefined`, note/income-source in the secondary line, `AttachmentIndicator`.
- **Signed money (the single sanctioned sign-styling site):** income → `+${formatMoney(...)}` in `success.main`; transfer legs → `text.secondary`; expense → `text.primary` with `formatMoney`'s own `−`. Sign read from `amount.startsWith("-")`.
- **Delete = reversible + Undo (PRESERVE VERBATIM):** `handleDelete` (transaction OR transfer-pair), captures the row BEFORE mutating, `undo` re-creates via `createTransaction`/`createTransfer` from `unsignedAmount(...)`. Neutral trash icon. **NOT `DestructiveConfirmDialog`.**
- **Month-spend hero source (D-05):** `SummarySection` → `useTransactionsSummaryQuery` → `spend_by_category: { [currency]: {name,total}[] }`. **There is no single spend total** — it is a per-currency map. See §Multi-Currency Hazard (Open Q1).
- i18n namespace `transactions` (+`common`): existing keys incl. `pageHeading`, `addTransactionCta`, `editTooltip`, `deleteTooltip`, `undoAction`, `loadMore`, `loadingLabel`, `emptyHeading`/`emptyBody`, `filteredEmptyHeading`, `clearFilters`, `transactionDeleted`/`transferDeleted`, `summarySpendHeading`/`summaryIncomeHeading`, `transferToRow`/`transferFromRow`, `transferBadgeLabel`.

### 2. Cheques (`features/cheques/ChequesPage.tsx`) [VERIFIED: read]
- Tabs Issued/Received + a status `Select` filter → `List` of `Paper bgcolor:"grey.100"` rows → two DISTINCT empty states (`emptyIssued`/`emptyReceived` vs `emptyFiltered`+`clearFilter`) → `AddChequeDialog` + `MarkCashedPaidDialog` + `ChequeTransitionDialog` + delete `Snackbar`.
- **Current status marker:** MUI `Chip` (`statusChip`): cashed→`color="success"`, bounced→`color="error"`, cancelled→default+opacity, else Pending. **D-02 replaces this with `Stamp`** — mapping: `cashed`→`paid` (grow), `bounced`→`bounced` (garnet), pending past `due_date`→`overdue` (garnet), pending→`neutral`/`due`, `cancelled`→`neutral` (muted). **Overdue is NOT a server field** — derive `status === "pending" && due_date < tehranToday()` client-side (mirror `isOccurrenceOverdue`).
- **Preserve:** the three pending-only transition buttons (Cash → `MarkCashedPaidDialog`, Bounce, Cancel), the `bouncedFollowUp` garnet line, the 409 `invalidTransition` → refetch path, `counterpartyText` via `dashboard:fromPayer`/`toPayee`, `dueDateText`.
- **Delete = reversible + Undo, pending-only (WR-04):** `handleDelete`/`handleUndoDelete` re-creates the cheque. Delete `IconButton` renders ONLY when `isPending`. **NOT `DestructiveConfirmDialog`. No count-up.**
- i18n `cheques` (+`dashboard`/`transactions`/`accounts`/`common`): `pageHeading`, `addCheque`, `tabIssued`/`tabReceived`, `status{Pending,Cashed,Bounced,Cancelled}`, `statusFilterAll`, `bouncedFollowUp`, `transitionCash`/`transitionBounce`/`transitionCancel`, `deletedFeedback`, `undo`.

### 3. Recurring (`features/recurring/RecurringPage.tsx` + `OccurrenceList.tsx`) [VERIFIED: read]
- `RecurringAccordion` per item: `AccordionSummary` = kind Chip (`EventRepeat` + `dashboard:kindBill`/`kindInstallment`) + name (`h6`) + schedule secondary (`scheduleMonthly` + `installmentProgress {paid}/{count}` + `formatMoney(amount)`) + `completedChip` (grow, when `!is_active`) + `dueNowChip` (`occurrenceOverdue` garnet via `isOccurrenceOverdue(currentUnpaid, tehranToday())`, else `occurrenceUnpaid` neutral) + Edit/Delete. `AccordionDetails` = `OccurrenceList` (`unmountOnExit`). "Show completed" toggle + kind filter `Select`.
- **Non-cheque status → lighter markers (D-02):** the kind Chip / `completedChip` / `dueNowChip` stay Chips, NOT the Stamp. `installmentProgress` `{paid}/{count}` is a COUNT — never `formatMoney`.
- **DELETE BEHAVIOR CHANGE (D-03, Open Q2):** TODAY it is reversible + Undo — `handleDelete` → `deleteItem.mutateAsync` → info Snackbar with `recurring:undo` → `handleUndoDelete` re-creates via `createItem`. **D-03 replaces this with a hard `DestructiveConfirmDialog`** (garnet, `"Delete {item}?"` / `"This can't be undone."` / Delete / Cancel), removing the Undo. This is the ONE place D-03 changes a behavior. Confirm intended (Open Q2). **No count-up.**
- i18n `recurring` (+`dashboard`/`transactions`/`common`): `pageHeading`, `addRecurring`, `scheduleMonthly`, `installmentProgress`, `completedChip`, `occurrenceUnpaid`/`occurrenceOverdue`, `showCompleted`, `kindFilterAll`, `deletedFeedback`, `undo`, `saveError`. NEW needed: `delete.{title,body,confirm}` (verb+noun) if not present.

### 4. Accounts (`features/accounts/AccountsPage.tsx`) [VERIFIED: read]
- `Container maxWidth="sm"` → `h4` + Add CTA → `List` of `Paper` rows (name + currency `Chip` + `archivedChip` when archived + `current_balance` figure + Edit + Archive|Unarchive) → "Show archived" `Switch` + `Divider` → archived `List`.
- **`current_balance` is per `account.currency`** — `formatMoney(account.current_balance, account.currency, locale)`. Multiple currencies coexist across rows.
- **NO delete mutation exists** — only `useArchiveAccount`/`useUnarchiveAccount`. Archive is immediate + reversible (Undo unarchives). **Do NOT introduce a hard delete** (Open Q2).
- **Total-balance hero (D-05):** sum of `current_balance` — but per-currency (Open Q1). No default-currency pivot on this screen.
- **SIMPLE screen → extended `LedgerTable`:** meta cell = currency `Chip`; action slot = Edit + Archive|Unarchive; per-row `currency` drives `formatMoney` (already supported).
- i18n `accounts` (+`common`): `pageHeading`, `addAccountCta`, `balanceLabel`, `archivedChip`, `editTooltip`, `archiveTooltip`/`unarchiveTooltip`, `showArchivedToggle`, `savedFeedback`, `archivedFeedback`/`restoredFeedback`, `undoAction`, `emptyStateHeading`/`emptyStateBody`, `loadingLabel`.

### 5. Assets (`features/assets/AssetsPage.tsx` + cluster) [VERIFIED: read]
- Kind filter `ToggleButtonGroup` (all/currency/gold/crypto/tse/manual) → `List` of rows; manual rows render as `ManualAssetAccordion`, others as `Paper bgcolor:"grey.100"` rows (kind Chip+glyph, `primaryLabel`, `secondaryLine` quantity, neutral `value`, `renderGainLoss`, `StalePriceBadge`, Edit + Delete). Two DISTINCT empty states.
- **Gold-assay (D-04):** the value figure is TODAY always neutral (`text.primary`). Change: `emphasis="gold"` ONLY when `asset.kind === "gold"` (note: the `LedgerBand` precedent keys on `r.key==="gold"` — the Assets screen keys on `asset.kind`). Currency/crypto/tse/manual stay neutral `ivory`.
- **`value` is in `default_currency`** (`settings.default_currency`) → the total-value hero is **BLEND-SAFE**: `addDecimals` over `asset.value`, a `null` contribution → em-dash. `asset.value == null` → em-dash row figure.
- **Quantity is NOT money:** `secondaryLine` uses `plainDecimal(asset.quantity, locale)` + unit tokens (`row.grams`/`row.coins`/`row.coinAmount`/`row.shares`) — NEVER `formatMoney`. Rate line + gain% via `divideDecimals`/`percentString`/`subtractDecimals`. `renderGainLoss` colored (grow up / garnet down / muted break-even); the VALUE stays neutral.
- **Delete matrix:** manual → `DeleteAssetConfirm` TODAY (neutral/primary confirm button, no Undo) → **migrate to `DestructiveConfirmDialog` (garnet, D-03)**; currency-holding delete stays **reversible + Undo** (`handleDelete`/`handleUndoDelete` re-creates from captured quantity/cost). Both paths use `useDeleteAsset`.
- **`StalePriceBadge`** props `{ lastSuccessfulFetchAt, isStale }` — reused verbatim; renders `null` when fresh, never replaces the value.
- i18n `assets` (+`transactions`/`cheques`/`common`): `pageHeading`, `addAsset`, `kind.*`, `filter.*`, `row.{grams,coins,coinAmount,shares,costBasis,rate,quantityHeld,gain,loss,breakEven}`, `instrument.*`/`coin.*`, `stale.*`, `delete.{confirmTitle,confirmBody,dismiss}`, `feedback.{deleted,deleteError,saved,valuationUpdated}`. `empty.{heading,body,filtered}`, `clearFilter`, `loadingAriaLabel`.

### 6. Categories (`features/categories/CategoriesPage.tsx`) [VERIFIED: read]
- Two-column band (expense / income), each a `Paper` column with per-column Add CTA + a `List` of `Paper` rows (name + Edit + garnet Delete `IconButton` `color="error"`).
- **Delete + 409 in-use branch (PRESERVE):** a bespoke `deleteDialog` (`deleteDialogTitle`/`deleteDialogBody`/`deleteConfirmButton`/`cancelButton`). `handleConfirmDelete` → `deleteCategory.mutateAsync`; on failure branches `status === 409 ? "deleteInUse" (deleteInUseError) : "deleteError"`. **D-03: migrate the shell to `DestructiveConfirmDialog`, keep the 409 branch verbatim** — only the confirm shell changes.
- **SIMPLE screen → extended `LedgerTable` (figure-absent rows):** name-only rows; optional type tag as meta; action slot = Edit + Delete. **No count-up.**
- i18n `categories` (+`common`): `pageHeading`, `expenseColumnHeading`/`incomeColumnHeading`, `addExpenseCta`/`addIncomeCta`, `editTooltip`/`deleteTooltip`, `deleteDialogTitle`/`deleteDialogBody`/`deleteConfirmButton`, `cancelButton`, `deletedFeedback`/`deleteErrorFeedback`/`deleteInUseError`, `expenseEmptyHeading`/`incomeEmptyHeading`, `loadingLabel`.

### 7. Income sources (`features/income-sources/IncomeSourcesPage.tsx`) [VERIFIED: read]
- Single-column `List` of `Paper` rows (name + `archivedChip` + Edit + Archive|Unarchive), "Show archived" `Switch` + `Divider`. **A single-column AccountsPage clone minus currency/balance.**
- **NO delete mutation, NO delete affordance** (D-05). `IncomeSourcesPage.test.tsx` asserts `queryByRole("button", { name: /delete/i })` is NOT present [VERIFIED: test lines 142-143, 163]. **Introduce none.**
- **SIMPLE screen → extended `LedgerTable` (figure-absent rows):** name-only; `archivedChip` meta; action slot = Edit + Archive|Unarchive.
- i18n uses the **`transactions` namespace** for its strings (`incomeSourcesPageHeading`, `addIncomeSourceCta`, `incomeSource{Saved,Archived,Restored}`, `showArchivedToggle`, `incomeSourcesEmptyHeading`/`Body`, `incomeSourcesLoadingLabel`) + `accounts:archivedChip` + `accounts:archiveTooltip`/`unarchiveTooltip` + `common:genericError`.

---

## Multi-Currency Hazard (Open Q1 — the count-up correctness guardrail)

| Screen | Money source | Denomination | Blend-safe? |
|--------|-------------|--------------|-------------|
| **Accounts** | `Account.current_balance` | per `account.currency` (IRR/USD/EUR/XAU) — **no default-currency pivot on this screen** | **NO** — summing across currencies is a correctness defect |
| **Transactions** | `TransactionSummary.spend_by_category` | per-currency map `{ [currency]: {…,total}[] }` — **no single spend total exists** (SummarySection is deliberately un-blended; "Phase 10 owns FX") | **NO** |
| **Assets** | `asset.value` | already pivoted to `default_currency` | **YES** — `addDecimals` sum, null → em-dash |

**Recommendation (grounded in what the hooks return):**
- **Assets** — count up the total value unconditionally (blend-safe). No guard needed.
- **Accounts + Transactions** — pick per Open Q1. The cleanest given no pivot exists: **Option (a)** — render the count-up hero ONLY when exactly ONE currency is present among the active accounts / among the summary's currency groups; otherwise render the per-currency subtotals statically (no count-up). This is the same guardrail class as Phase-15's YearWheel Option 2. Do NOT silently sum across currencies. **Option (c)** (count-up on Assets only, static per-currency subtotals on the other two) is the zero-risk fallback and is fully spec-compliant.

---

## Delete & Archive Matrix (D-03 — grep-verifiable)

| Screen | v1.0 behavior | Phase-17 target | Notes |
|--------|--------------|-----------------|-------|
| Transactions | reversible + Undo (`useDeleteTransaction`/`useDeleteTransfer` + re-create) | **UNCHANGED** — reversible + Undo, neutral trash | NOT `DestructiveConfirmDialog` |
| Cheques | reversible + Undo, **pending-only** (WR-04) | **UNCHANGED** — reversible + Undo | Delete button renders only when `isPending` |
| Recurring | reversible + Undo (`useDeleteRecurringItem` + re-create) | **→ `DestructiveConfirmDialog`** (hard, no Undo) | **The one D-03 behavior change** (Open Q2) |
| Accounts | **no delete mutation** — archive/unarchive only | **UNCHANGED** — archive-only | Do NOT add a hard delete (Open Q2) |
| Assets (manual) | `DeleteAssetConfirm` (neutral/primary confirm, no Undo) | **→ `DestructiveConfirmDialog`** (garnet) | Migrate; `useDeleteAsset` unchanged |
| Assets (currency) | reversible + Undo | **UNCHANGED** — reversible + Undo | Trivially re-creatable |
| Categories | bespoke `deleteDialog` + 409 in-use branch | **→ `DestructiveConfirmDialog`**, **preserve the 409 branch** | `status===409 ? deleteInUse : deleteError` stays |
| Income sources | **no delete mutation** — archive-only (test-locked) | **UNCHANGED** — archive-only | Test asserts NO delete button |

---

## Money / Non-Money Discipline (LOAD-BEARING — CLAUDE.md + milestone constraint)

| Value | Path | Rule |
|-------|------|------|
| Balance / amount / value / gain / totals | `formatMoney` on Decimal strings; arithmetic via `decimalMath` (`addDecimals`/`subtractDecimals`/`absDecimal`/`isZeroDecimal`) | **NEVER `Number()`/`parseFloat()` on money** |
| Asset quantity, installment progress `{paid}/{count}`, any count, % | `plainDecimal(qty, locale)` / `toPersianDigits`, `<bdi>` | **NEVER `formatMoney`, NEVER gold** |
| Bar / plot geometry ONLY | `SummarySection` proportion `parseFloat(total)` ratio; `LedgerMiniBar.fraction` | `Number()`/`parseFloat` permitted, isolated from any displayed figure |

`addDecimals` is now in `lib/money/decimalMath.ts` (promoted in Phase 16) — the Assets total needs NO new helper. RTL: logical props (`ms`/`me`, `paddingInline`, `textAlign:"end"`, `theme.direction`) throughout; figure columns logical-end; every numeral run `<bdi>`-wrapped; `Stamp` rotates the element, not the flow. Dates via `apiToDateObject` (Jalali in fa); wire stays Gregorian ISO.

---

## Runtime State Inventory

> In-place frontend re-skin — no rename / migration. Categories verified below.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None — no DB keys, collection names, or IDs change (no data-layer touch) | None |
| Live service config | None — frontend-only; no external service config | None |
| OS-registered state | None — no tasks/daemons | None |
| Secrets/env vars | None — no new endpoint, no auth surface, no env var | None |
| Build artifacts | None new — zero new npm dependency; vitest config unchanged | None |

**Net-new persisted content (not runtime state): i18n keys.** Per-namespace `col.*` column headers and three `hero.*` eyebrows (`accounts:hero.totalBalance`, `transactions:hero.monthSpend`, `assets:hero.totalValue`) do NOT exist today [VERIFIED: grep found no `col.`/`hero` keys]. Add with en/fa parity, ZWNJ preserved. The planner may reuse existing field labels (e.g. `accounts:balanceLabel`, `assets:kind.*`) where a column header already has an owner.

---

## Common Pitfalls

### Pitfall 1: `LedgerEntry.figure`/`currency` are REQUIRED today
**What goes wrong:** Assuming a name-only row already works, or making `figure` optional in a way that changes the `LedgerBand`/test rows.
**Avoid:** Make the additions strictly optional (`figure?`, `currency?`, `actions?`, `meta?`); when `figure` is absent render no figure cell; keep the `LedgerBand` call + all nine `LedgerTable.test.tsx` assertions green as the gate.

### Pitfall 2: Blending currencies in a count-up
**What goes wrong:** A single summed hero on Accounts/Transactions silently mixes IRR + USD + EUR + XAU.
**Avoid:** Per Open Q1 — single-currency-only count-up (Option a) or Assets-only (Option c). Assets is the only blend-safe screen.

### Pitfall 3: `Stamp` semantic dilution
**What goes wrong:** Reusing the garnet Stamp for recurring/archived/txn-kind erodes its cheque-attention meaning.
**Avoid:** Stamp on cheque `status` ONLY (D-02); everything else Chip/glyph/tone.

### Pitfall 4: Dropping the Categories 409 branch during migration
**What goes wrong:** Migrating the delete dialog to `DestructiveConfirmDialog` but losing the `status===409 → deleteInUse` copy path.
**Avoid:** Keep `handleConfirmDelete`'s catch branch verbatim; only the dialog shell changes.

### Pitfall 5: Adding a delete where none exists
**What goes wrong:** "Standardizing" deletes leads to a hard-delete on Accounts or Income sources.
**Avoid:** Neither has a delete mutation; the Income-sources test asserts no delete button. Archive-only (D-03, Open Q2).

### Pitfall 6: `formatMoney` on a quantity / count
**What goes wrong:** Crypto 8dp truncated to 0dp, or `{paid}/{count}` rendered as "IRR 3/12".
**Avoid:** `plainDecimal`/`toPersianDigits` for quantities/counts/%; `formatMoney` for money only.

### Pitfall 7: Re-skin silently changing a preserved behavior
**What goes wrong:** Losing the reversible Undo (Transactions/Cheques/Assets-currency), the pending-only cheque delete (WR-04), the cheque FSM 409→refetch path, the recurring occurrence/Mark-paid flow, the stale-price last-known display, or a 44×44 target.
**Avoid:** Treat every state machine + delete/archive branch as frozen logic; edit only presentation (surface tokens, variant, glyph tint, table grammar).

### Pitfall 8: Cheque "overdue" assumed to be a server field
**What goes wrong:** Mapping a non-existent `status==="overdue"` to the Stamp.
**Avoid:** `Cheque.status` is only pending/cashed/bounced/cancelled. Derive overdue = `pending && due_date < tehranToday()` client-side (mirror `isOccurrenceOverdue`); it is display-only, no data change.

---

## Validation Architecture

> `workflow.nyquist_validation: true` [VERIFIED: `.planning/config.json`]. `security_enforcement` absent → no dedicated security gate needed for this frontend-only re-skin (see §Security Domain).

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.10 + @testing-library/react + jest-dom [VERIFIED: package.json] |
| Config file | `frontend/vitest.config.*` (present; existing per-screen tests run) |
| Quick run command | `cd frontend && npx vitest run src/components/almanac src/features/{accounts,categories,income-sources,transactions,cheques,recurring,assets}` |
| Full suite command | `cd frontend && npm test` (`vitest run`) |

### Phase Requirements → Test Map
| Req | Behavior (must-be-true) | Test type | Automated command | Exists? |
|-----|-------------------------|-----------|-------------------|---------|
| UISC-03 | `LedgerTable`/`LedgerRow` extension is backward-compatible | unit | `npx vitest run src/components/almanac/LedgerTable.test.tsx` (all 9 stay green) | ✅ extend |
| UISC-03 | Front-page consumer stays green after extension | unit | run the LedgerBand / FrontPage test | ✅ existing |
| UISC-03 | figure-absent row renders no money cell (Categories/Income) | unit | new `LedgerTable` assertion: `figure` undefined → no `.figure` node | ❌ Wave 0 |
| UISC-03 | action-slot + meta-cell render (Accounts/Categories/Income) | unit | new `LedgerTable` assertions for `actions`/`meta` | ❌ Wave 0 |
| UISC-03 | `Stamp` used on Cheques only | grep gate | `! grep -rn "Stamp" src/features/{transactions,recurring,accounts,assets,categories,income-sources}/` (none); `grep -rn "Stamp" src/features/cheques/` (found) | ❌ Wave 0 gate |
| UISC-03 | `DestructiveConfirmDialog` on Recurring/Assets/Categories; NOT on Accounts/Income | grep gate | `grep -rn "DestructiveConfirmDialog" src/features/{recurring,assets,categories}/` (found); `! grep -rn "DestructiveConfirmDialog\|useDelete" src/features/{accounts,income-sources}/` | ❌ Wave 0 gate |
| UISC-03 | Categories 409 in-use branch preserved | unit | `CategoriesPage.test.tsx` asserts 409 → `deleteInUseError` copy | ✅ extend |
| UISC-03 | Income sources still has NO delete button | unit | `IncomeSourcesPage.test.tsx` (already asserts `queryByRole delete` absent) | ✅ existing (keep green) |
| UISC-03 | Recurring delete now hard-confirm (no Undo) | unit | `RecurringPage.test.tsx`: delete opens confirm, confirm deletes, NO undo snackbar | ✅ extend |
| UISC-03 | Gold-assay only on `kind==="gold"` rows | unit | `AssetsPage.test.tsx`: gold row value `gold`, others neutral | ✅ extend |
| UISC-03 | One count-up per screen; multi-currency NOT blended | unit | Accounts/Transactions hero test: multi-currency → static/scoped, single → count-up | ❌ Wave 0 |
| UISC-03 | Money/non-money discipline | grep gate | `! grep -rnE "formatMoney\(.*quantity\|formatMoney\(.*installment" ...`; quantities via `plainDecimal` | ❌ Wave 0 gate |
| UISC-03 | Zero new npm dependency | gate | `git diff --exit-code frontend/package.json frontend/package-lock.json` | ✅ gate |
| UISC-03 | RTL / Persian-digit parity | unit | fa-locale render asserts `<bdi>` + Persian numerals on figures | ✅ extend per screen |
| UISC-03 | `grey.100`/`200`/`400`/`Paper` → `panel`+`leaf` | grep gate | `! grep -rnE "grey\.(100\|200\|400)\|bgcolor: \"grey" src/features/{...}/` after re-skin | ❌ Wave 0 gate |
| UISC-03 | Reduced-motion → final state (count-up, stagger) | unit | matchMedia(reduce)=true asserts final figure/rows visible | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** quick run (almanac + the touched feature dir) + the grep gates.
- **Per wave merge:** full `npm test`.
- **Phase gate:** full suite green + all gates pass before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `LedgerTable.test.tsx` — new assertions for figure-absent, `actions` slot, `meta` cell (all additive; existing 9 stay green).
- [ ] Grep-gate script: Stamp-on-cheques-only; DCD on the 3 real-delete screens + none on Accounts/Income; no `formatMoney` on quantities; no residual `grey.100/200/400`/`Paper`; `package.json` unchanged.
- [ ] Multi-currency count-up guard tests (Accounts + Transactions) — depend on the Open Q1 decision.
- [ ] Reduced-motion assertions on the three count-up heroes + the table row stagger (final state).
- [ ] i18n parity gate for the new `col.*` headers + three `hero.*` eyebrows (en/fa).

---

## State of the Art

| Old (v1.0 screen) | New (almanac re-skin) | Impact |
|-------------------|-----------------------|--------|
| MUI `List`/`ListItem`/`Paper` rows | almanac ledger tables (extended primitive or screen-local grammar) | The core `List`→table transform on all 7 |
| `grey.100`/`200`/`400` / `Paper` surfaces | `panel` (`background.paper`) + `leaf` hairlines | Every surface token swaps |
| `h4`/`h5`/`h6`/`subtitle1` ad-hoc variants | `Masthead` compact heading + frozen five-variant ramp | Intentional remap, no new size |
| Cheque MUI `Chip` status | `Stamp` (paid/bounced/overdue/neutral) | The reserved cheque motif (D-02) |
| Recurring reversible Undo delete | hard `DestructiveConfirmDialog` | The one D-03 behavior change (Open Q2) |
| Assets `DeleteAssetConfirm` (neutral) | `DestructiveConfirmDialog` (garnet) | Shared primitive |
| Assets value always neutral | `emphasis="gold"` on `kind==="gold"` rows | The gold-assay (D-04) |
| No hero figures | ONE `settle` money hero on Accounts/Transactions/Assets | D-05 (per-currency-guarded on the first two) |

**Not deprecated — inherited verbatim:** the palette (`theme/tokens.ts`: `panel #111A3D`, `gold #E3C06A`, `garnet #D06D63`, `turq #48C4B0`, `grow #C9D18A`, `ivory #F2ECD8`, `muted #9AA4C6`, `faint #5C6690`, `leaf rgba(227,192,106,.22)`), the five type variants, 8-pt spacing, motion helpers, primitive APIs, all seven data hooks, RTL/Jalali/Decimal engine.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Cheque "overdue" must be derived client-side (`pending && due_date < tehranToday()`); it is not a server `status` value | §Cheques / Pitfall 8 | LOW — `ChequeStatus` verified = pending/cashed/bounced/cancelled [VERIFIED: useCheques.ts]. If a server overdue flag is later added, prefer it. |
| A2 | Accounts has NO default-currency pivot available on-screen for a blended total | §Multi-Currency Hazard | LOW — `Account` carries only per-currency `current_balance`; no `value_default`/pivot field [VERIFIED: useAccounts.ts]. Planner should confirm no settings-level pivot is intended before choosing Option (b). |
| A3 | `vitest.config.*` exists and the listed per-screen test files run under `npm test` | Validation Architecture | LOW — every screen has a `.test.tsx` [VERIFIED: ls]; config filename assumed standard. Confirm in Wave 0. |
| A4 | The additive `LedgerTable` extension can express all three simple screens without touching `LedgerBand` | §Pattern 1 / Open Q3 | LOW-MEDIUM — extension is purely additive optional props; if awkward, fallback to screen-local (Open Q3 sanctions this). |

**All primitive / hook / screen / token / test facts in this document are `[VERIFIED]` against source read on 2026-07-22.** The above are the only non-verified inferences.

---

## Open Questions (all planner decisions — mirror UI-SPEC §Open Questions; none block the contract)

1. **Count-up multi-currency safety (Accounts + Transactions).** No default-currency pivot exists on either screen (`current_balance` per-currency; `spend_by_category` a per-currency map). Pick per screen: (a) count-up only when a single currency is present, else static per-currency subtotals; (b) count-up the default/largest-currency subtotal only, clearly scoped; or (c) no count-up on these two (Assets only). **Recommendation: (a) or (c). Never silently sum across currencies.** Assets total is blend-safe.
2. **Recurring delete → hard `DestructiveConfirmDialog` vs preserve reversible-Undo.** D-03 lists Recurring; CONTEXT §Deferred rejects extending reversible-Undo to ledger deletes. This spec encodes the hard confirm, REPLACING the v1.0 Undo — the one place D-03 changes behavior. **Confirm intended. Also confirm the planner adds NO hard delete on Accounts/Income sources** (archive-only; a new delete is scope creep / a data-safety change).
3. **Extension vs screen-local for the SIMPLE screens.** Recommended: the additive extension (figure-optional + `actions` + `meta`) so Accounts/Categories/Income share one primitive; fallback (if awkward without touching `LedgerBand`) is a screen-local table reusing the grammar (Phase-16 precedent). Either way: no new hex/type/dep, and `LedgerBand.tsx` + `LedgerTable.test.tsx` stay green.
4. **Assets/Recurring accordion-in-table.** Keep `ManualAssetAccordion` + `OccurrenceList` expandable details as restyled accordion rows within the table grammar (recommended — preserves valuation-history / occurrence / Mark-paid) vs flattening. **Recommendation: keep, restyle only.**

---

## Environment Availability

> Frontend-only; all dependencies already installed. No external services, runtimes, or CLI beyond the existing Vite/Vitest toolchain.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `@mui/material` / `@mui/icons-material` | all screens | ✓ | 9.2.0 | — |
| `gsap` / `@gsap/react` | motion helpers | ✓ | 3.15.0 / 2.1.2 | — |
| `@tanstack/react-query` | all data hooks | ✓ | 5.101.2 | — |
| `vitest` | validation | ✓ | 4.1.10 | — |

**No missing dependencies. No `npm install` step this phase.**

---

## Security Domain

> No new attack surface: frontend-only re-skin, no endpoint, no auth change, no new input field (Add/Edit dialog validation/RHF untouched — skin only). `security_enforcement` is not set in config.

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V5 Input Validation | no-change | Dialog RHF validation + `toEnglishDigits` digit normalization preserved verbatim; no new inputs |
| V6 Cryptography | no | Not touched |
| V2/V3/V4 Auth/Session/Access | no-change | `apiFetch` bearer + owner-scoped backend unchanged |

**Threat note:** the only mutation surfaces are the pre-existing owner-scoped deletes/archives (reversible or confirm-gated). No new XSS sink — all copy flows through i18n; numerals via `toPersianDigits`/`plainDecimal`; figures via `formatMoney`; no `dangerouslySetInnerHTML`. Routing three deletes through `DestructiveConfirmDialog` ADDS a confirmation gate (a safety improvement), never removes one from a hard-destructive path.

---

## Sources

### Primary (HIGH confidence — read directly this session, 2026-07-22)
- `frontend/src/components/almanac/{LedgerTable,LedgerRow,Stamp,StatFigure,DestructiveConfirmDialog,index}.tsx` + `LedgerTable.test.tsx`
- `frontend/src/lib/money/{formatMoney,decimalMath}.ts`; `frontend/src/features/assets/plainDecimal.ts`
- `frontend/src/lib/api/{useTransactions,useCheques,useRecurring,useAccounts,useAssets,useCategories,useIncomeSources}.ts`
- `frontend/src/features/transactions/{TransactionsPage,SummarySection}.tsx`
- `frontend/src/features/cheques/ChequesPage.tsx`; `frontend/src/features/recurring/RecurringPage.tsx`
- `frontend/src/features/accounts/AccountsPage.tsx`; `frontend/src/features/categories/CategoriesPage.tsx`; `frontend/src/features/income-sources/{IncomeSourcesPage.tsx,IncomeSourcesPage.test.tsx}`
- `frontend/src/features/assets/{AssetsPage,DeleteAssetConfirm,StalePriceBadge}.tsx`
- `frontend/src/features/frontpage/LedgerBand.tsx` (the sole `LedgerTable` consumer + gold-assay precedent)
- `frontend/src/theme/tokens.ts`; `frontend/package.json`; `.planning/config.json`
- `.planning/phases/17-ledger-screens/{17-CONTEXT,17-UI-SPEC}.md`; `.planning/phases/16-forward-looking-screens/16-RESEARCH.md`

### Secondary / Tertiary
- None — codebase-grounded re-skin; no external/web sources required.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — versions verified in `package.json`; nothing new added.
- Primitive/hook APIs: HIGH — every signature read from source.
- Preserved behaviors + delete/archive matrix: HIGH — state machines read line-by-line; Income-sources no-delete confirmed in its test.
- Multi-currency hazard: HIGH — `current_balance` per-currency and `spend_by_category` per-currency map both verified in the hooks.
- LedgerTable extension shape: MEDIUM — the additive contract is clear and verified against the sole consumer + tests; exact prop names are executor discretion within the D-01 contract.

**Research date:** 2026-07-22
**Valid until:** stable (internal codebase; re-verify only if the Phase 13–16 primitives change before Phase 17 executes)
