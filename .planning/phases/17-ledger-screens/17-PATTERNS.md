# Phase 17: Ledger screens - Pattern Map

**Mapped:** 2026-07-22
**Files analyzed:** 18 (7 primary pages + 11 supporting components/dialogs) + 1 shared-foundation primitive pair
**Analogs found:** 18 / 18 (every file is a re-skin-in-place or an extension of a shipped primitive — no green-field files)

> **Nature of this phase:** a frontend-only re-skin. Almost every "file to modify" already exists and keeps its logic verbatim; the analog is the file's own current body PLUS the shipped almanac primitive/precedent it is being re-typeset onto. The single new-code surface is the **backward-compatible `LedgerTable`/`LedgerRow` extension (Wave 1)**. Group is by screen (per the orchestrator), with a Shared Patterns section for the two load-bearing cross-cutting rules (money/non-money + the LedgerTable back-compat gate).

---

## Two load-bearing rules (apply to EVERY screen — verify per file)

**RULE A — Money vs non-money (CLAUDE.md, milestone constraint).**
- **Money** (amount / balance / value / gain / totals) → `formatMoney(value, currency, locale)` on Decimal **strings**, `<bdi>`-wrapped; arithmetic via `decimalMath` (`addDecimals`/`subtractDecimals`/`absDecimal`). **Never `Number()`/`parseFloat()` on money.** `Number()`/`parseFloat` permitted ONLY for isolated bar geometry (`SummarySection` proportion ratio, `LedgerRow` mini-bar width, `StatFigure`'s display proxy).
- **NOT money** (asset quantity, installment `{paid}/{count}`, any count/percent) → `plainDecimal(raw, locale)` / `toPersianDigits` (fa) / ASCII (en). **NEVER `formatMoney`** (crypto 8dp must not truncate — see `plainDecimal.ts:23`).
- `null` money → neutral em-dash (`formatMoney(null, …)` already yields it; or explicit `"—"`), never a false 0, never a crash.

**RULE B — LedgerTable back-compat gate (Wave 1 only, but every SIMPLE screen depends on it).**
The `LedgerTable`/`LedgerRow` extension MUST be purely additive (new OPTIONAL props). The hard gate: `frontend/src/features/frontpage/LedgerBand.tsx` and `frontend/src/components/almanac/LedgerTable.test.tsx` MUST stay green with zero edits. Existing call shape (`columns[] + rows: LedgerEntry[] + totalRow?`) renders identically.

---

## File Classification

| File | Role | Data Flow | Closest Analog | Match Quality |
|------|------|-----------|----------------|---------------|
| `components/almanac/LedgerRow.tsx` | primitive (extend) | transform/render | itself + `LedgerBand.tsx` consumer | self / exact |
| `components/almanac/LedgerTable.tsx` | primitive (extend) | transform/render | itself + `LedgerBand.tsx` consumer | self / exact |
| `components/almanac/LedgerTable.test.tsx` | test (extend) | assertion | itself (add cases; keep existing green) | self |
| `features/transactions/TransactionsPage.tsx` | page (re-skin) | CRUD + infinite list | self + `PredictedVsActualCard` (dense table) + `GoalsPage` (Masthead/hero/states) | exact |
| `features/transactions/SummarySection.tsx` | component (re-skin) | read/aggregate | self (token swap) + `LedgerRow` mini-bar geometry | exact |
| `features/transactions/FilterBar.tsx` | component (re-skin) | request-response | self (surface token swap only) | exact |
| `features/transactions/AddTransactionDialog.tsx` | dialog (skin-only) | CRUD | `AddEditGoalDialog` (theme-inherited) | exact |
| `features/cheques/ChequesPage.tsx` | page (re-skin) | CRUD + FSM | self + `PredictedVsActualCard` (dense table) + `Stamp` + `GoalCard` (Stamp usage) | exact |
| `features/cheques/AddChequeDialog.tsx` | dialog (skin-only) | CRUD | `AddEditGoalDialog` | exact |
| `features/cheques/ChequeTransitionDialogs.tsx` | dialog (skin-only) | FSM transition | `AddEditGoalDialog` | role-match |
| `features/recurring/RecurringPage.tsx` | page (re-skin) | CRUD + accordion | self + `PredictedVsActualCard` + `ManualAssetAccordion` (accordion-in-table) + `DestructiveConfirmDialog` | exact |
| `features/recurring/OccurrenceList.tsx` | component (re-skin) | CRUD | self (surface token swap) | exact |
| `features/recurring/AddRecurringDialog.tsx` | dialog (skin-only) | CRUD | `AddEditGoalDialog` | exact |
| `features/accounts/AccountsPage.tsx` | page (re-skin) | CRUD + archive | `LedgerBand` (extended LedgerTable) + `GoalsPage` (hero/Masthead) | exact |
| `features/categories/CategoriesPage.tsx` | page (re-skin) | CRUD | `LedgerBand` (extended LedgerTable, figure-absent) + `DestructiveConfirmDialog` | exact |
| `features/income-sources/IncomeSourcesPage.tsx` | page (re-skin) | CRUD + archive | `LedgerBand` (extended LedgerTable, figure-absent) + `AccountsPage` (twin) | exact |
| `features/assets/AssetsPage.tsx` | page (re-skin) | CRUD + accordion | self + `PredictedVsActualCard` + `LedgerBand` gold-assay + `StalePriceBadge` + `GoalsPage` hero | exact |
| `features/assets/DeleteAssetConfirm.tsx` | dialog (MIGRATE→delete) | CRUD | `DestructiveConfirmDialog` (replace bespoke shell) | exact |
| `features/assets/ManualAssetAccordion.tsx` | component (re-skin) | CRUD + accordion | self (surface token swap) | exact |
| `features/assets/{AddAssetDialog,UpdateValuationDialog}.tsx` | dialog (skin-only) | CRUD | `AddEditGoalDialog` | exact |
| `features/assets/StalePriceBadge.tsx` | component (REUSE verbatim) | render | itself — no change | exact |

---

## Shared Patterns (cross-cutting — apply to all relevant plans)

### SP-1 — Compact Masthead heading + gold sweep (replaces every `Typography variant="h4"` page heading)
**Source:** `features/goals/GoalsPage.tsx:193-200` (consumer) + `components/almanac/Masthead.tsx:22-82`
Every current page heading looks like `TransactionsPage.tsx:400-413` (a `<Box space-between>` with `<Typography variant="h4">` + an `Add` `<Button variant="contained">`). Replace with:
```tsx
<Masthead
  title={t("<ns>:pageHeading")}
  action={
    <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
      {t("<ns>:add…Cta")}
    </Button>
  }
/>
```
The Masthead self-runs its gold-rule `draw` sweep (RTL-mirrored via `theme.direction`); no per-screen motion wiring for the heading. Keep the "CTA yields to centered CTA on never-used-empty" logic where a screen has it (`TransactionsPage.tsx:406-412`).

### SP-2 — One orchestrated load sequence per screen (motion)
**Source:** `GoalsPage.tsx:128-134` (`useGSAP` + `stagger` + `draw`) and `LedgerTable.tsx:67-72` (row stagger, self-guarded).
Screens with a table get `stagger(".ledger-row")`; the extended-LedgerTable screens inherit the stagger from the primitive itself (`LedgerTable.tsx:67`). Dense screen-local tables replicate the `PredictedVsActualCard.tsx:56-61` pattern (own `useRef` scope + `useGSAP(() => stagger(".ledger-row"), { scope, dependencies: [rows] })`). Reduced-motion → final state is guaranteed by the helpers themselves (call-time guard). **At most one count-up per screen** (SP-3).

### SP-3 — Count-up money hero (ONLY Accounts / Transactions / Assets — D-05)
**Source:** `GoalsPage.tsx:59-66` (aggregate via `addDecimals`) + `:173-181` (StatFigure wiring) + `StatFigure.tsx:36-108`.
```tsx
// Aggregate: BigInt-exact, a single null → "" → em-dash (never false 0).
const total = ((): string => {
  let acc = "0";
  for (const x of rows) { if (x.amount == null) return ""; acc = addDecimals(acc, x.amount); }
  return acc;
})();
// Hero: NEUTRAL (a total is not income → never gold). countUp gated on real figure + motion.
<StatFigure label={t("<ns>:hero.…")} value={total} currency={defaultCurrency}
  countUp={total !== "" && !reducedMotion} emphasis="neutral" />
```
`reducedMotion` via `prefersReducedMotion()` call-time read (`GoalsPage.tsx:48`). **Multi-currency guard (Open Q1):** Accounts `current_balance` and Transactions `SummarySection` spend are per-currency/un-blended — do NOT sum across currencies. Planner picks the Q1 option per screen; Assets `value` is already pivoted to `default_currency` → blend-safe.

### SP-4 — DestructiveConfirmDialog wiring (D-03: Recurring, Assets-manual, Categories)
**Source:** `components/almanac/DestructiveConfirmDialog.tsx:38-69` (garnet `color="error" variant="contained"` confirm; serif title via theme override).
Replaces every bespoke delete `<Dialog>`. Parent owns `open` + `busy`; supplies i18n copy + `onConfirm`/`onClose`:
```tsx
<DestructiveConfirmDialog
  open={deleteTarget !== null}
  title={t("<ns>:delete.title", { item: name })}
  body={t("<ns>:delete.body")}
  confirmLabel={t("<ns>:delete.confirm")}
  cancelLabel={t("<ns>:cancelButton")}
  busy={busy}
  onConfirm={handleConfirmDelete}
  onClose={() => setDeleteTarget(null)}
/>
```
Preserve any 409/in-use branch in the caller's `catch` (see Categories, PA-Categories below). **Do NOT extend this to Transactions/Cheques/Assets-currency (reversible+Undo stay) or add a delete where none exists (Accounts/Income sources).**

### SP-5 — Skin-only dialogs (D-06)
**Source:** `features/goals/AddEditGoalDialog.tsx:182-183` — a plain MUI `<Dialog open onClose fullWidth maxWidth="xs"><DialogTitle>…` with NO manual palette/`sx` styling; the almanac theme (`MuiDialog*` overrides) restyles it automatically. RHF + `react-multi-date-picker` + `toEnglishDigits` untouched.
Apply verbatim to `AddTransactionDialog`, `AddChequeDialog`, `ChequeTransitionDialogs`, `AddRecurringDialog`, `AddAssetDialog`, `UpdateValuationDialog`, and the two inline Accounts/Income-sources/Categories add-edit dialogs: **change nothing but let the theme flow**; only touch a dialog if it hardcodes a `grey.*`/`Paper` surface.

### SP-6 — Surface token swap (mechanical, every screen)
`grey.100` / `grey.200` / `grey.400` / `Paper` (as a raw surface) → almanac `background.paper` (`panel`) + `1px solid leaf.main`. Grep targets: `bgcolor: "grey.100"` (`ChequesPage.tsx:201`, `AssetsPage.tsx:387`), `bgcolor: "grey.200"`/`"grey.400"` (`SummarySection.tsx:90,94`), bare `<Paper sx={{ … p: 2 }}>` row wrappers on all seven current screens.

---

## Wave 1 — Shared Foundation: `LedgerTable`/`LedgerRow` extension (D-01)

### `components/almanac/LedgerRow.tsx` + `LedgerTable.tsx` (primitive, extend)

**Analog:** the files themselves + their only consumer `LedgerBand.tsx`.

**Current `LedgerRow` prop shape** (`LedgerRow.tsx:13-34`) — a label + ONE right-aligned formatMoney figure:
```ts
export type LedgerRowProps = {
  label: string;
  figure: string;          // Decimal STRING
  currency: CurrencyCode;
  emphasis?: "gold" | "neutral";
  dense?: boolean; bold?: boolean;
  miniBar?: LedgerMiniBar; showMiniBars?: boolean;
  sx?: SxProps<Theme>; className?: string;
};
```
**Current `LedgerEntry` / `LedgerTable`** (`LedgerTable.tsx:8-41`):
```ts
export type LedgerEntry = { label: string; figure: string; currency: CurrencyCode; emphasis?: "gold"|"neutral"; miniBar?: LedgerMiniBar };
export type LedgerColumn = { label: string; align?: "start" | "end" };
export type LedgerTableProps = { columns; rows: LedgerEntry[]; totalRow?; showMiniBars?; dense?; loading?; loadingLabel?; emptyHeading?; emptyBody? };
```

**The three additive capabilities the SIMPLE screens need (UI-SPEC §D-01, Q3):**
1. **Optional/absent figure** — Categories + Income sources rows are name-only. Make `figure` optional on `LedgerEntry`/`LedgerRow`; when absent, render NO figure cell (skip the `<Box>…formatMoney</Box>` block entirely — do not pass `""` through `formatMoney`, do not em-dash).
2. **Action slot** — a logical-END slot for per-row `Edit`/`Archive`/`Delete` `IconButton`s (44×44 preserved). New optional prop e.g. `actions?: ReactNode` on `LedgerEntry`/`LedgerRow`; renders after the figure/label at row end.
3. **Secondary meta cell** — a small logical-START cell beside the label (Accounts currency `Chip`; Categories type tag; `archived` chip). New optional prop e.g. `meta?: ReactNode`.

**Exact current render to extend** (`LedgerRow.tsx:63-111`): the row is a `flex` box (label `flex:1` at `textAlign:"start"`, then the figure column at `flex-end`). Insert `meta` next to the label (start), make the figure column conditional on `figure != null`, append `actions` at the end. The `.ledger-row` class + `leaf` `borderBottom` + `py:1` stay so the table's stagger (`LedgerTable.tsx:67-72`) keeps working.

**Back-compat gate (RULE B):** every new prop OPTIONAL, default undefined → existing `LedgerBand` rows (which pass `{label, figure, currency, emphasis}`) render byte-identically. Do not reorder existing props. Verify against `LedgerTable.test.tsx` cases at `:63-157` (figure right-aligned, microLabel headers, gold total border-top, empty state, spinner, Persian digits, stagger spy, reduced-motion, mini-bar).

### `components/almanac/LedgerTable.test.tsx` (test, extend)

**Analog:** itself. Keep all 9 existing cases green; ADD cases for the three new capabilities. Mirror the existing harness exactly: `renderWithProviders` (`:38-44`), the `stagger` call-through spy (`:15-21`), `stubReducedMotion` (`:25-36`), fixtures `COLUMNS`/`ROWS` (`:46-54`). New assertions: a figure-absent row renders no `.figure` node; an `actions` slot renders its buttons at row end; a `meta` node renders beside the label.

---

## Screen 1 — Transactions (DENSE, screen-local table)

### `features/transactions/TransactionsPage.tsx` (page, re-skin)
**Analogs:** own body (`renderRow` at `:223-336`, states `:344-398`, heading `:400-413`) + `PredictedVsActualCard.tsx` (dense screen-local table grammar) + `GoalsPage.tsx` (Masthead SP-1, hero SP-3, load sequence SP-2).

**Dense screen-local table (columns: date · kind · account · category · amount · note).** Replicate the `PredictedVsActualCard.tsx` grammar exactly:
- Header row `microLabel` (`PredictedVsActualCard.tsx:204-241`): `flex` box, `pb:0.5`, `borderBottom: 1px solid leaf.main`, each header `variant="microLabel"` color `text.secondary`; figure column (amount) uses a fixed-width logical-end cell like `FIGURE_COL` (`:38`).
- Body rows `className="ledger-row"` (`:243-266`): `flex`, `gap:2`, `py:1`, `borderBottom: 1px solid leaf.main`; label `variant="body1"` `flex:1 minWidth:0 textAlign:"start"`; amount as a `.figure` mono cell.
- **Amount cell (money, RULE A + the single sanctioned sign-styling site):** carry over the existing color logic from `TransactionsPage.tsx:285-303` verbatim — income `success.main` with explicit `+` prefix; expense `text.primary` with formatMoney's own `−`; transfer legs `text.secondary`; sign read from the STRING (`row.amount.startsWith("-")`), never `Number()`. Wrap in `.figure` mono + `tabular-nums` + `<bdi>`.
- **Kind = LIGHTER marker (D-02, NOT Stamp):** keep the `SwapHorizIcon` transfer glyph (`:259-267`); income/expense carry no marker (the amount sign is the signal).
- **`account` Chip** preserved when `filters.account === undefined` (`:276-283`).
- **`date`** via `apiToDateObject(row.date, calendar, dateLocale).format("YYYY/MM/DD")` (`:239`) — unchanged.
- Preserve `AttachmentIndicator` (`:307-311`), 44×44 Edit/Delete buttons (`:312-331`), infinite `loadMore`/`hasNextPage` (`:384-395`), the four distinct list states (`:341-398`).
- **Delete = reversible + Undo, NO DestructiveConfirmDialog** (`handleDelete` `:144-203` + Snackbar `:432-445`) — untouched.

**Count-up (SP-3):** month-spend hero fed from the `SummarySection` spend total. **Per-currency (Open Q1):** do not blend; planner picks the Q1 option. New i18n `transactions:hero.monthSpend`.
**Load sequence:** heading sweep (Masthead) → hero settles → rows `stagger`.

### `features/transactions/SummarySection.tsx` (component, re-skin)
**Analog:** itself (surface token swap, SP-6) + `LedgerRow` mini-bar geometry discipline.
- `Paper` panels (`:41`) → `panel` + `leaf` card.
- Proportion-bar track `grey.200` → `panel`, fill `grey.400` → `turq.main` (`:90,94`). The width `%` is GEOMETRY: keep `parseFloat(row.total)` ratio math (`:65,76`) — this is the one sanctioned `parseFloat` on a money-derived value, exactly like `LedgerRow.tsx:61`. Per-currency panels stay un-blended (`:62-106`) — no cross-currency total.
- Money figure stays `formatMoney(row.total, currency, locale)` in `<bdi>` (`:99`).

### `features/transactions/FilterBar.tsx` (component, re-skin)
**Analog:** itself. Surface/token swap only (SP-6); `grey.100` → `panel`+`leaf`. Logic/query untouched.

### `features/transactions/AddTransactionDialog.tsx` (dialog, skin-only)
**Analog:** `AddEditGoalDialog` (SP-5). Theme-inherited; touch only if it hardcodes a `grey.*`/`Paper` surface.

---

## Screen 2 — Cheques (DENSE, screen-local table)

### `features/cheques/ChequesPage.tsx` (page, re-skin)
**Analogs:** own body (`renderRow` `:196-292`, `statusChip` `:172-194`, states `:294-333`) + `PredictedVsActualCard` (dense table grammar) + `Stamp.tsx` + `GoalCard.tsx:121` (Stamp usage precedent).

**Dense screen-local table (direction · counterparty · amount · due · status)** — same `PredictedVsActualCard` grammar as Transactions.
- **Status = `Stamp` (D-02's RESERVED home).** Replace the current `statusChip` switch (`:172-194`) with a `Stamp`. Mapping (`StampTone` at `Stamp.tsx:3`): `cashed`→`paid` (grow); `bounced`→`bounced` (garnet); pending past `due_date`→`overdue` (garnet); pending-not-overdue→`neutral`; `cancelled`→`neutral` (muted). Usage exactly like `GoalCard.tsx:121`: `<Stamp label={t("cheques:status…")} tone={tone} />`. Labels reuse existing `cheques:status{Pending,Cashed,Bounced,Cancelled}`. The garnet `bouncedFollowUp` line (`:284-288`) preserved.
- `counterparty` via `t("dashboard:fromPayer"/"toPayee")` (`:154-157`); `due` via `apiToDateObject` (`:159-160`); `amount` via `formatMoney(cheque.amount, cheque.currency, locale)` (money, RULE A).
- Preserve Tabs Issued/Received (`:351-358`), status `Select` filter (`:360-381`), the three pending transition buttons (`:224-248`), the pending-only 44×44 delete (`:270-280`), and the TWO distinct empty states (`:309-330`).
- **Delete = reversible + Undo, pending-only (WR-04), NOT DestructiveConfirmDialog** (`:119-152`) — untouched.
- **No count-up.**
**Load sequence:** heading sweep → rows `stagger`.

### `features/cheques/AddChequeDialog.tsx` + `ChequeTransitionDialogs.tsx` (dialogs, skin-only)
**Analog:** `AddEditGoalDialog` (SP-5). Theme-inherited; FSM logic untouched.

---

## Screen 3 — Recurring (DENSE screen-local table; accordion detail preserved)

### `features/recurring/RecurringPage.tsx` (page, re-skin)
**Analogs:** own `RecurringAccordion` (`:78-210`) + `PredictedVsActualCard` (dense grammar) + `ManualAssetAccordion.tsx` (accordion-in-table precedent, Q4) + `DestructiveConfirmDialog` (SP-4).

**Dense table summary row (item · cadence · next · amount) with accordion detail.** The current `RecurringAccordion` (`AccordionSummary` at `:140-204` → `AccordionDetails`→`OccurrenceList` at `:205-207`) is ALREADY the accordion-in-table shape — re-typeset the `AccordionSummary` into the ledger grammar (microLabel-aligned cells + `leaf` hairline + `.figure` amount), keep `slotProps={{ transition: { unmountOnExit: true } }}` (`:137`) so occurrences load on demand.
- **LIGHTER markers (D-02, NOT Stamp):** keep the kind `Chip` (`EventRepeatIcon` + Bill/Installment, `:152-157`); `completed`→`success` chip (`:166-173`); current-unpaid due-now → neutral chip, overdue → `error` chip via `isOccurrenceOverdue` (`:119-132`).
- **Installment progress `{paid}/{count}`** (`:113-115`) is a COUNT — `t("recurring:installmentProgress", { paid, count })`, NEVER `formatMoney` (RULE A). Amount is money (`formatMoney(item.amount, item.currency, locale)` `:116`).
- **Delete → `DestructiveConfirmDialog` (D-03, the ONE sanctioned behavior change, Open Q2):** REPLACE the current reversible-Undo (`handleDelete` `:243-255` + Undo Snackbar `:399-412`) with SP-4 wiring. New i18n `recurring:delete.{title,body,confirm}`. "Show completed" toggle (`:329-357`) preserved.
- **No count-up.**

### `features/recurring/OccurrenceList.tsx` (component, re-skin)
**Analog:** itself. Surface token swap (SP-6); Mark-paid → shared confirm flow untouched.

### `features/recurring/AddRecurringDialog.tsx` (dialog, skin-only)
**Analog:** `AddEditGoalDialog` (SP-5).

---

## Screen 4 — Accounts (SIMPLE, extended `LedgerTable`)

### `features/accounts/AccountsPage.tsx` (page, re-skin)
**Analogs:** `LedgerBand.tsx:100-160` (extended-LedgerTable consumer shape) + `GoalsPage` (Masthead SP-1, hero SP-3) + own `renderRow` (`:135-192`).

**Extended `LedgerTable` (name (+currency Chip) · balance).** Feed the Wave-1-extended primitive:
```tsx
const rows: LedgerEntry[] = shownAccounts.map((a) => ({
  label: a.name,
  figure: a.current_balance,      // money, per-account currency (RULE A)
  currency: a.currency,           // per-row currency already supported
  meta: <Chip label={<bdi>{a.currency}</bdi>} variant="outlined" size="small" />, // + archivedChip when archived
  actions: <>{/* Edit + Archive|Unarchive IconButtons, 44×44 preserved from :159-188 */}</>,
}));
<LedgerTable columns={[{label:t("accounts:col.name")},{label:t("accounts:col.balance"),align:"end"}]}
  rows={rows} loading={isLoading} loadingLabel={t("accounts:loadingLabel")}
  emptyHeading={t("accounts:emptyStateHeading")} emptyBody={t("accounts:emptyStateBody")} />
```
- **Balance is money:** `current_balance` in `account.currency` via the primitive's own `formatMoney` (`:157` today → primitive). Do NOT sum across currencies.
- `archived` rows: `archivedChip` (`accounts:archivedChip`) + `opacity 0.6` (lighter marker, `:144,150`). "Show archived" toggle + Divider preserved (`:348-358`).
- **Count-up (SP-3):** total balance hero. **Per-currency (Open Q1)** — no default-currency pivot on this screen; do NOT blend. New i18n `accounts:hero.totalBalance`.
- **Delete: NONE** — archive/unarchive (reversible) is the only removal path (`:100-127`); introduce NO hard delete (Open Q2). The inline add/edit `<Dialog>` (`:194-265`) is skin-only (SP-5).
**New i18n:** `accounts:col.{name,balance}`, `accounts:hero.totalBalance`.

---

## Screen 5 — Assets (DENSE screen-local table; manual rows keep accordion)

### `features/assets/AssetsPage.tsx` (page, re-skin)
**Analogs:** own `renderRow` (`:369-451`), `secondaryLine` (`:248-323`), `renderGainLoss` (`:328-367`) + `PredictedVsActualCard` (dense grammar) + `LedgerBand.tsx:79-98` (gold-assay) + `StalePriceBadge` (verbatim) + `GoalsPage` hero.

**Dense screen-local table (kind · name · symbol · quantity · value; +stale +gold).**
- **Gold-assay (D-04) — the exact `LedgerBand` pattern** (`LedgerBand.tsx:86`): `emphasis: asset.kind === "gold" ? "gold" : "neutral"` on the VALUE `.figure` only. Currency/crypto/tse/manual stay neutral `ivory`. `LedgerRow.tsx:91` shows the tint: `color: emphasis === "gold" ? gold.main : text.primary`. Replicate in the screen-local value cell.
- **Value is money** (`formatMoney(asset.value, defaultCurrency, locale)`, `:239-240`); `asset.value == null` → em-dash (RULE A).
- **Quantity is NOT money** — `plainDecimal(asset.quantity, locale)` + unit token (`:254-289` `secondaryLine`), NEVER `formatMoney` (crypto 8dp; `plainDecimal.ts:23`). Keep the singular/plural STRING selector (`:245-246`).
- **`StalePriceBadge` reused VERBATIM** beside the value (`:423-426`) — fed `is_stale` + `last_successful_fetch_at`; value shown never blanked.
- **Gain/loss delta** (`renderGainLoss` `:328-367`) preserved — colored (grow up / garnet down / muted break-even); the value figure itself stays neutral.
- **Kind = LIGHTER Chip+glyph (D-02, NOT Stamp)** — keep `kindBadge` (`:192-214`).
- **Manual assets keep the accordion** (`ManualAssetAccordion`, `:373-383`) — the accordion-in-table pattern (Q4).
- **Total row above the gold `border-top`** (the `PredictedVsActualCard.tsx:299-320` gold-total pattern; `LedgerTable.tsx:145-157` in the primitive).
- **Count-up (SP-3):** total value hero, NEUTRAL. **Blend-safe** — `asset.value` already in `default_currency`; sum via `addDecimals`, a null → em-dash (SP-3 aggregate). New i18n `assets:hero.totalValue`.
**New i18n:** `assets:col.{kind,name,symbol,quantity,value}`, `assets:hero.totalValue`.

### `features/assets/DeleteAssetConfirm.tsx` (dialog → MIGRATE to DestructiveConfirmDialog, D-03)
**Analog:** `DestructiveConfirmDialog.tsx:38-69` replaces the bespoke shell in `DeleteAssetConfirm.tsx:55-74`. The current dialog uses a NEUTRAL/primary confirm (`:69`); D-03 makes the manual hard-delete route through the garnet shared primitive (SP-4). Keep the mutation logic (`useDeleteAsset` + `busy` + `onDeleted`/`onError`, `:39-53`) — only the `<Dialog>` shell changes. Either delete this file and inline SP-4 into `AssetsPage` (mount at `:563-579`), or keep it as a thin wrapper around `DestructiveConfirmDialog`. **Currency-holding delete stays reversible + Undo** (`AssetsPage.tsx:155-189`) — untouched.

### `features/assets/ManualAssetAccordion.tsx` (component, re-skin)
**Analog:** itself. Surface token swap (SP-6, `Paper` history rows `:205`); value neutral `formatMoney` (`:94`), `StalePriceBadge` (`:147-152`), append-only history untouched.

### `features/assets/{AddAssetDialog,UpdateValuationDialog}.tsx` (dialogs, skin-only)
**Analog:** `AddEditGoalDialog` (SP-5).

### `features/assets/StalePriceBadge.tsx` (component, REUSE VERBATIM)
**Analog:** itself — NO change. `:53-64` (neutral outlined Chip + clock glyph). Carried into the Assets ledger as-is.

---

## Screen 6 — Categories (SIMPLE, extended `LedgerTable`, figure-absent rows)

### `features/categories/CategoriesPage.tsx` (page, re-skin)
**Analogs:** `LedgerBand.tsx:100-160` (extended-LedgerTable, figure-absent capability #1) + `DestructiveConfirmDialog` (SP-4) + own two-column band (`renderColumn` `:179-205`, `renderRow` `:142-177`).

**Two-column band (expense / income), each an extended `LedgerTable` of figure-absent name rows:**
```tsx
const rows: LedgerEntry[] = sorted.map((c) => ({
  label: c.name,                 // figure ABSENT — name-only (capability #1)
  meta: <TypeTag/>,              // optional type tag
  actions: <>{/* Edit + Delete IconButtons, 44×44 from :155-173 */}</>,
}));
```
The `figure`/`currency` are OMITTED — the extended primitive renders no money cell (do NOT pass `""`). Per-column Add CTA preserved (`:188-193`). Column headings/empty states from existing copy.
- **Delete → `DestructiveConfirmDialog` (D-03, SP-4):** migrate the bespoke `deleteDialog` (`:233-248`) onto the shared primitive. **PRESERVE the 409 in-use branch** verbatim — `handleConfirmDelete` (`:113-129`) branches `status === 409 ? "deleteInUse" : "deleteError"` (`:126-127`) and shows `categories:deleteInUseError` (`:260-261`); that behavior is untouched, only the confirm shell changes. Reuse existing `categories:deleteDialogTitle/deleteDialogBody/deleteConfirmButton/cancelButton`.
- **Delete `IconButton` stays `color="error"`** (garnet, `:167`) — the one place a row action is garnet.
- **No count-up.** The inline add/edit `<Dialog>` (`:207-231`) is skin-only (SP-5).
**New i18n:** `categories:col.{name,type}` (planner may reuse existing field labels).

---

## Screen 7 — Income sources (SIMPLE, extended `LedgerTable`, figure-absent rows)

### `features/income-sources/IncomeSourcesPage.tsx` (page, re-skin)
**Analogs:** `LedgerBand.tsx:100-160` (extended-LedgerTable, figure-absent) + `AccountsPage.tsx` (its structural twin — same archive/toggle/Divider shape) + own `renderRow` (`:121-171`).

**Single-column extended `LedgerTable` of figure-absent name rows:**
```tsx
const rows: LedgerEntry[] = shownSources.map((s) => ({
  label: s.name,                 // figure ABSENT (capability #1)
  meta: s.is_archived ? <Chip label={t("accounts:archivedChip")} size="small"/> : undefined,
  actions: <>{/* Edit + Archive|Unarchive IconButtons, 44×44 from :138-167 */}</>,
}));
```
- `archived` chip + `opacity 0.6` lighter marker (`:130,135`). "Show archived" toggle + Divider preserved (`:282-291`).
- **Delete: NONE** — archive-only (reversible, v1.0 D-05, `:85-113`); `DestructiveConfirmDialog` NOT triggered. Introduce no delete (Open Q2).
- **No count-up.** The inline add/edit `<Dialog>` (`:173-199`) is skin-only (SP-5).
**New i18n:** `income-sources:col.name` (note: this screen currently reads from the `transactions` namespace — `:33` — planner decides namespace placement).

---

## No Analog Found

None. Every file is either (a) a re-skin-in-place of an existing screen, (b) an additive extension of a shipped primitive, or (c) a skin-only theme-inherited dialog. RESEARCH.md fallback patterns are not required for any file.

## Metadata

**Analog search scope:** `frontend/src/components/almanac/*`, `frontend/src/features/{frontpage,goals,predictions,transactions,cheques,recurring,accounts,assets,categories,income-sources}/*`, `frontend/src/motion/*`, `frontend/src/lib/money/*`.
**Files scanned:** 20 read in full (primitives, precedents, all 7 pages + supporting components).
**Pattern extraction date:** 2026-07-22
