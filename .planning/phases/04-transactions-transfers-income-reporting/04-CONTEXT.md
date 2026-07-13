# Phase 4: Transactions, Transfers, Income & Reporting - Context

**Gathered:** 2026-07-13
**Status:** Ready for planning

<domain>
## Phase Boundary

Users can record their day-to-day financial activity — expenses, income (including named income sources), and transfers between their own accounts — and see it summarized via spend-by-category reporting and search/filtering. This is the core daily-use ledger loop that every account/category built in Phase 3 exists to support. Recurring bills/installments (Phase 6), cheques (Phase 6), assets (Phase 8/9), goals/prediction (Phase 11), and full cross-currency net-worth conversion (Phase 10) are explicitly out of scope here.

</domain>

<decisions>
## Implementation Decisions

### Transaction & Transfer Modeling
- **D-01:** Follows `research/ARCHITECTURE.md`'s paired-transaction pattern (already architecturally decided, not re-discussed): a `Transfer` between two of the user's own accounts is modeled as an atomic pair of `Transaction` rows (one negative on the source account, one positive on the destination account), linked by a shared identifier, created inside one `transaction.atomic()` block. A `kind` discriminator (`income`/`expense`/`transfer`) excludes transfers from category-spend and income-by-source reporting while still showing them in the transaction list and affecting account balances.
- **D-02:** "Current balance" for an account is `opening_balance + sum(transactions)` (per Phase 3's D-01, which explicitly deferred this computation to this phase). `opening_balance` itself remains immutable and untouched by this phase.

### Income Source Model
- **D-03:** `IncomeSource` is its own model, separate from `Category` — not a repurposing of the existing income-category list. Minimal shape: a name field only (no notes/description field), matching `Category`'s own minimalism from Phase 3.
- **D-04:** An income `Transaction` carries **both** an income `Category` (answers "what kind of income" — e.g. "Salary", "Freelance") **and** an `IncomeSource` (answers "from whom" — e.g. "Acme Corp", "Client X"), independently. Both are required fields on an income transaction, matching the existing account+category requirement symmetry on expense transactions — this is the one sub-decision left to Claude's discretion during planning if a strong reason emerges to make one optional, but default to both required.
- **D-05:** `IncomeSource` supports the same archive pattern as `Account`/`Category` (Phase 3's D-04): an `is_archived` flag, hidden from pickers for new transactions but historical data referencing it stays fully intact and reportable. Reversible, not a deletion.

### Reporting Scope (TXN-05)
- **D-06:** "Overall" spend-by-category reports (across all accounts, not scoped to one account) are **grouped by currency, not converted**. If the user has an IRR account and a USD account, "overall" shows separate per-currency totals (e.g. "IRR: 12,000,000 spent this month" and "USD: 340 spent this month") rather than blending them into one number. No exchange-rate mechanism is built in this phase — that infrastructure is explicitly Phase 10's job (NETW-01: "converted to their default currency"). Per-account reports naturally have no ambiguity since each account has exactly one currency.
- **D-07:** Income-by-source reporting (a natural counterpart to spend-by-category, supporting INCOME-02) follows the same per-currency grouping rule as D-06.

### Transaction Entry UX
- **D-08:** A single "Add Transaction" flow/dialog with a type selector (Expense / Income / Transfer) at the top — not three separate entry points. Selecting a type adapts the visible fields: Expense/Income show account + category (+ income source for Income) + amount + date + optional note; Transfer shows source account + destination account + amount + date + optional note (no category).

### Screen Layout (TXN-05 + TXN-06)
- **D-09:** One "Transactions" screen is the primary surface: a filterable/searchable transaction list (filters: date range, account, category, amount) per TXN-06, with a category-spend/income-by-source reporting summary section fed by the same filter state, per TXN-05 — not two separate nav items. Transfers appear in the list (visually distinguished, e.g. an icon/badge) but are excluded from the reporting summary per D-01/D-06.

### Claude's Discretion
- Exact amount-filter UX (exact match vs. min/max range) — a min/max range is the more natural fit for "filter by amount" but the precise control (two number fields vs. a slider) is a UI-SPEC/implementation detail.
- Exact chart/visualization type for the category-spend reporting summary (bar chart, pie chart, or table) — resolved during UI-SPEC/planning, not locked here.
- Default date-range shown on first load of the Transactions screen (e.g. "this month" vs. "all time") — reasonable default, no strong user preference expressed.
- Whether a transaction note/memo field is plain text or supports any structure — plain text, no structure needed.
- Exact `Transaction`/`Transfer`/`IncomeSource` field names and table/model split beyond what's specified above (e.g. whether `Transfer` is a thin wrapper model over two `Transaction` rows, or purely a shared `transfer_id` field on `Transaction` with no separate table) — implementation detail as long as D-01's paired-atomic-transaction guarantee holds.
- Whether income Category is technically required or the DB allows null with UI-level enforcement (D-04's default is "both required").

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Context & Scope
- `.planning/PROJECT.md` — core value, requirement set, key decisions (Decimal money convention, multi-tenancy, manual-entry-only for v1)
- `.planning/REQUIREMENTS.md` — this phase covers TXN-01, TXN-02, TXN-03, TXN-05, TXN-06, INCOME-01, INCOME-02 (TXN-04, categories, already complete from Phase 3)
- `.planning/ROADMAP.md` — Phase 4 goal, success criteria, dependency position (depends on Phase 3); Phase 10's explicit scope boundary for cross-currency net-worth conversion (NETW-01) informs D-06/D-07's "no conversion yet" decision

### Research (architecture/pitfalls already decided the modeling approach)
- `.planning/research/ARCHITECTURE.md` §"Double-entry-ish transfers" (line ~162) and §"Conceptual Data Model" (line ~126-130) — the paired-transaction `Transfer` pattern (D-01), explicitly rejecting a full double-entry ledger engine as over-engineering for this domain
- `.planning/research/ARCHITECTURE.md` §"Transaction / Net-Worth Flow" (line ~317) — end-to-end flow: create → validate ownership → atomic wrap → balance/report recompute
- `.planning/research/PITFALLS.md` — money fields must be `DecimalField`, never float or int-cents-as-float; applies to `Transaction.amount` from day one, same as Phase 3's `opening_balance`
- `.planning/research/FEATURES.md` — table-stakes transaction/transfer/reporting patterns from mainstream tools (Firefly III, YNAB, Actual) informed this phase's scoping; explicitly flags "build the three transaction types (withdrawal/deposit/transfer) together" as a common pitfall to avoid bolting transfers on after the fact

### Existing Code (Phase 1-3 foundation this phase builds on)
- `backend/apps/core/models.py` — `OwnedModel`/`OwnedQuerySet`/`OwnedManager` — `Transaction`, `Transfer` (if separate), and `IncomeSource` MUST inherit `OwnedModel`, exposed only via a subclass of `OwnedModelViewSet` (`apps/core/viewsets.py`), per this file's own docstring mandate for every future owned model.
- `backend/apps/accounting/models.py` — `Account` (with `opening_balance`, `currency`, `is_archived`) and `Category` (with `category_type`) from Phase 3 — `Transaction.account`/`Transaction.category` FK into these; D-02's balance computation reads `Account.opening_balance` + this phase's new `Transaction` rows.
- `backend/apps/accounting/serializers.py`, `viewsets.py`, `admin.py` — existing DRF CRUD pattern (zero-override `OwnedModelViewSet` subclasses) to replicate for `Transaction`/`IncomeSource`.
- `frontend/src/lib/money/formatMoney.ts` — Decimal-safe, per-currency-aware money formatter (with the Phase 3 code-review fix: rounds correctly, does not truncate) — MUST be reused for all transaction/report amount display, never re-implemented.
- `frontend/src/lib/currency/currencyOptions.ts` — single-source `CURRENCY_OPTIONS`/`CURRENCY_DECIMAL_PLACES` — reuse for any currency-aware input/display in this phase.
- `frontend/src/lib/api/useAccounts.ts`, `useCategories.ts` — existing TanStack Query hook pattern (including the Phase 3 review-fix's pagination-cursor-following behavior) to replicate for `useTransactions`/`useIncomeSources`.
- `frontend/src/features/accounts/AccountsPage.tsx`, `frontend/src/features/categories/CategoriesPage.tsx` — existing screen patterns (dirty-gate/Snackbar, distinct loading/error/empty states per the Phase 3 review-fix, archive/unarchive UX) to follow for the new Transactions screen and IncomeSource management UI.
- `backend/apps/accounting/tests/test_account_isolation.py`, `test_category_isolation.py` — existing isolation test structure/fixture conventions (`alice`/`bob`, `api_client`) to extend for `Transaction`/`IncomeSource` tests.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `OwnedModel`/`OwnedQuerySet`/`OwnedManager`/`OwnedModelViewSet`/`IsOwner` (Phase 1) — the mandatory multi-tenancy base for `Transaction`, `Transfer`/transfer-linkage, and `IncomeSource`.
- `Account`/`Category` (Phase 3) — the two FKs every `Transaction` hangs off of; `Account.currency` determines a transaction's currency (no per-transaction currency field needed — inherited from the account).
- `formatMoney`/`CURRENCY_OPTIONS`/`CURRENCY_DECIMAL_PLACES` (Phase 3, post-review-fix) — reuse directly, do not re-implement rounding/truncation logic.
- `useAccounts`/`useCategories` TanStack Query hook pattern (Phase 3) — template for `useTransactions`/`useIncomeSources`.

### Established Patterns
- Every owned model inherits `OwnedModel`; every viewset inherits `OwnedModelViewSet` with zero `get_queryset`/`perform_create` overrides; every admin registration inherits `OwnedModelAdmin`.
- Money fields are always `DecimalField`, never float — `Transaction.amount` follows the same `decimal_places=3` (max across the 4 currencies) convention `Account.opening_balance` established.
- Archive pattern (`is_archived` boolean, hidden from pickers, historical data intact, reversible) — now a three-time-repeated convention (`Account`, `Category`, and this phase's `IncomeSource`) worth keeping consistent rather than reinventing.
- Distinct loading/error/empty states (not conflated) and try/catch on all mutating handlers — established as house style by the Phase 3 code review fix; apply from the start in this phase rather than needing a follow-up review fix.

### Integration Points
- `Transaction.account`/`Transaction.category` FK into Phase 3's models; balance computation (D-02) reads across both.
- Transfers write two `Transaction` rows atomically; reporting queries must filter by `kind` to exclude transfers.
- Reporting (D-06/D-07) groups by `Account.currency`, reusing the same `CURRENCY_CHOICES`/`CURRENCY_OPTIONS` single source of truth Phase 3 established — no new currency enum.

</code_context>

<specifics>
## Specific Ideas

- "Overall" reports explicitly must NOT silently blend currencies into one misleading number — group-by-currency was chosen specifically to avoid this trap, deferring real conversion to Phase 10's dedicated net-worth infrastructure.
- Income Source and Category are deliberately kept as two independent, both-required dimensions on an income transaction (not one replacing the other) — this was a considered choice, not settled on the simpler single-model option, because the user wants both "what kind of income" and "from whom" answerable separately.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within Phase 4 scope. (Full cross-currency conversion for "overall" reports is explicitly deferred to Phase 10 per the ROADMAP's existing phase boundary, not a new deferral surfaced in this discussion.)

</deferred>

---

*Phase: 04-transactions-transfers-income-reporting*
*Context gathered: 2026-07-13*
