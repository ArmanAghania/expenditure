# Phase 4: Transactions, Transfers, Income & Reporting - Research

**Researched:** 2026-07-13
**Domain:** Django/DRF ledger CRUD + aggregation reporting + React bilingual transaction entry (paired-transaction transfers, per-currency reports, Jalali/Gregorian date entry)
**Confidence:** HIGH (nearly everything verified directly against this repo's installed code and official library docs; zero new dependencies required)

## Summary

Phase 4 is almost entirely an exercise in extending patterns that already exist and are proven in this codebase: `Transaction` and `IncomeSource` are two more `OwnedModel`s exposed via `OwnedModelViewSet` subclasses (exactly like Phase 3's `Account`/`Category`), the frontend is two more TanStack Query hook modules plus one new screen following the `AccountsPage` house style, and every date/money display primitive this phase needs (`formatMoney`, `CURRENCY_OPTIONS`, `useCalendarConfig`, `dates.py`) already exists and is review-hardened. **No new backend or frontend package is needed** — `django-filter==25.2` is installed and already wired into `CategoryViewSet`, and `react-multi-date-picker@4.5.2`/`react-date-object@2.1.9` are installed but unused (this phase is their first real consumer).

The three genuinely novel pieces are: (1) the paired-transaction Transfer — recommended as a `transfer_group` UUID field on `Transaction` (no envelope table) with a dedicated `/api/transfers/` endpoint that creates/edits/deletes both legs inside `transaction.atomic()`, because per-leg edits through the generic transaction endpoint would silently break money conservation; (2) signed-amount storage (expense negative, income positive, transfer legs one of each per D-01's own language), which makes account balance a single `Coalesce(Sum(...))` annotation at query time — no caching, no signals, correct at this app's single-user volume; and (3) the decision that **the API speaks Gregorian ISO dates exclusively** — Jalali↔Gregorian conversion for both the date picker value and the filter query params happens in the frontend via `DateObject.convert()`, because django-filter's query-param parsing cannot reuse the DRF-only `JalaliDateField`, and a single calendar on the wire eliminates a whole class of per-request-negotiation bugs.

The highest-risk planning trap discovered: `Transaction.category` must be `on_delete=PROTECT` (historical integrity), but Phase 3 shipped a hard-delete Category UI — the first deletion of an in-use category will raise an unhandled `ProtectedError` (HTTP 500) unless this phase explicitly catches it and returns a friendly 409. A second trap: `useAccounts`' exhaust-all-pages fetch loop must NOT be copied for the transactions list (it's unbounded data) — use `useInfiniteQuery` against DRF's `next` cursor instead.

**Primary recommendation:** Build `Transaction` + `IncomeSource` in `apps/accounting` on the existing OwnedModel chain, signed amounts, `transfer_group` UUID pairing with a dedicated transfers endpoint, query-time balance annotation, one `/api/transactions/summary/` action reusing the list's FilterSet, and Gregorian-only wire dates with frontend `DateObject.convert()` at the picker boundary.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Transaction & Transfer Modeling
- **D-01:** Follows `research/ARCHITECTURE.md`'s paired-transaction pattern (already architecturally decided, not re-discussed): a `Transfer` between two of the user's own accounts is modeled as an atomic pair of `Transaction` rows (one negative on the source account, one positive on the destination account), linked by a shared identifier, created inside one `transaction.atomic()` block. A `kind` discriminator (`income`/`expense`/`transfer`) excludes transfers from category-spend and income-by-source reporting while still showing them in the transaction list and affecting account balances.
- **D-02:** "Current balance" for an account is `opening_balance + sum(transactions)` (per Phase 3's D-01, which explicitly deferred this computation to this phase). `opening_balance` itself remains immutable and untouched by this phase.

#### Income Source Model
- **D-03:** `IncomeSource` is its own model, separate from `Category` — not a repurposing of the existing income-category list. Minimal shape: a name field only (no notes/description field), matching `Category`'s own minimalism from Phase 3.
- **D-04:** An income `Transaction` carries **both** an income `Category` (answers "what kind of income" — e.g. "Salary", "Freelance") **and** an `IncomeSource` (answers "from whom" — e.g. "Acme Corp", "Client X"), independently. Both are required fields on an income transaction, matching the existing account+category requirement symmetry on expense transactions — this is the one sub-decision left to Claude's discretion during planning if a strong reason emerges to make one optional, but default to both required.
- **D-05:** `IncomeSource` supports the same archive pattern as `Account`/`Category` (Phase 3's D-04): an `is_archived` flag, hidden from pickers for new transactions but historical data referencing it stays fully intact and reportable. Reversible, not a deletion.

#### Reporting Scope (TXN-05)
- **D-06:** "Overall" spend-by-category reports (across all accounts, not scoped to one account) are **grouped by currency, not converted**. If the user has an IRR account and a USD account, "overall" shows separate per-currency totals (e.g. "IRR: 12,000,000 spent this month" and "USD: 340 spent this month") rather than blending them into one number. No exchange-rate mechanism is built in this phase — that infrastructure is explicitly Phase 10's job (NETW-01: "converted to their default currency"). Per-account reports naturally have no ambiguity since each account has exactly one currency.
- **D-07:** Income-by-source reporting (a natural counterpart to spend-by-category, supporting INCOME-02) follows the same per-currency grouping rule as D-06.

#### Transaction Entry UX
- **D-08:** A single "Add Transaction" flow/dialog with a type selector (Expense / Income / Transfer) at the top — not three separate entry points. Selecting a type adapts the visible fields: Expense/Income show account + category (+ income source for Income) + amount + date + optional note; Transfer shows source account + destination account + amount + date + optional note (no category).

#### Screen Layout (TXN-05 + TXN-06)
- **D-09:** One "Transactions" screen is the primary surface: a filterable/searchable transaction list (filters: date range, account, category, amount) per TXN-06, with a category-spend/income-by-source reporting summary section fed by the same filter state, per TXN-05 — not two separate nav items. Transfers appear in the list (visually distinguished, e.g. an icon/badge) but are excluded from the reporting summary per D-01/D-06.

### Claude's Discretion
- Exact amount-filter UX (exact match vs. min/max range) — a min/max range is the more natural fit for "filter by amount" but the precise control (two number fields vs. a slider) is a UI-SPEC/implementation detail.
- Exact chart/visualization type for the category-spend reporting summary (bar chart, pie chart, or table) — resolved during UI-SPEC/planning, not locked here.
- Default date-range shown on first load of the Transactions screen (e.g. "this month" vs. "all time") — reasonable default, no strong user preference expressed.
- Whether a transaction note/memo field is plain text or supports any structure — plain text, no structure needed.
- Exact `Transaction`/`Transfer`/`IncomeSource` field names and table/model split beyond what's specified above (e.g. whether `Transfer` is a thin wrapper model over two `Transaction` rows, or purely a shared `transfer_id` field on `Transaction` with no separate table) — implementation detail as long as D-01's paired-atomic-transaction guarantee holds.
- Whether income Category is technically required or the DB allows null with UI-level enforcement (D-04's default is "both required").

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within Phase 4 scope. (Full cross-currency conversion for "overall" reports is explicitly deferred to Phase 10 per the ROADMAP's existing phase boundary, not a new deferral surfaced in this discussion.)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| TXN-01 | User can manually record an expense transaction against an account and category | `Transaction` model shape (Pattern 1), `TransactionSerializer` with owner-scoped FK fields (Pattern 2), Add Transaction dialog with type toggle (Pattern 6) |
| TXN-02 | User can manually record an income transaction against an account and category | Same as TXN-01 plus `income_source` FK; kind/category_type match validation (Pattern 2) |
| TXN-03 | User can transfer money between two of their own accounts without it being counted as income or expense | `transfer_group` UUID pairing + `/api/transfers/` atomic create/edit/delete service (Pattern 3); `kind` filter excludes transfers from all report aggregation (Pattern 5) |
| TXN-05 | User can view spend-by-category reports, per account and overall | `/api/transactions/summary/` action reusing the list FilterSet, `values().annotate(Sum)` grouped by `account__currency` (Pattern 5); frontend summary section fed by same filter state (Pattern 7) |
| TXN-06 | User can search/filter transactions by date range, account, category, and amount | `TransactionFilterSet` with django-filter 25.2 (Pattern 4); `useInfiniteQuery` pagination (Pattern 7); frontend Gregorian conversion of Jalali-picked filter dates (Pattern 6) |
| INCOME-01 | User can define income sources (jobs/clients) | `IncomeSource` OwnedModel + zero-override viewset + archive pattern — direct clone of Phase 3's `Category` CRUD (Pattern 1) |
| INCOME-02 | User can log income received from a specific source, linked to an account | `Transaction(kind="income")` carries both `category` and `income_source` (D-04); income-by-source aggregation in the summary endpoint (Pattern 5) |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **Money:** `DecimalField` everywhere, never float. `Transaction.amount` follows `Account.opening_balance`'s `max_digits=20, decimal_places=3` convention. Frontend transmits money as strings; `formatMoney` for all display — never re-implement rounding. [VERIFIED: CLAUDE.md + backend/apps/accounting/models.py + frontend/src/lib/money/formatMoney.ts]
- **Dates:** stored as Gregorian only; Jalali conversion happens only at the API/UI display boundary. Due dates / transaction dates are `DateField`, never `DateTimeField` (PITFALLS.md Pitfall 3). [VERIFIED: CLAUDE.md + apps/core/dates.py docstring]
- **Multi-tenancy:** every owned model inherits `OwnedModel`; exposed only via `OwnedModelViewSet` subclass — the `apps/core/models.py` docstring mandates this for every future owned model. [VERIFIED: backend/apps/core/models.py]
- **GSD tooling:** `gsd-sdk` CLI is not installed in this environment — planning/execution falls back to manual file edits + direct subagent invocation. [VERIFIED: CLAUDE.md]
- No project skills directory exists (`.claude/skills/` and `.agents/skills/` both absent). [VERIFIED: ls]

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Transaction/IncomeSource CRUD + ownership isolation | API / Backend (DRF) | — | `OwnedModelViewSet` chain is the project's structural isolation mechanism; never trust client-supplied owner/FK IDs |
| Transfer atomicity (both legs or neither) | API / Backend (service fn + `transaction.atomic()`) | Database (constraints) | Money conservation is a data-integrity invariant; the frontend only ever submits one transfer intent |
| Account balance computation (D-02) | API / Backend (queryset annotation) | Database (SUM aggregate) | Balance must be consistent with the ledger at read time; frontend never sums amounts (float risk) |
| Spend-by-category / income-by-source aggregation | API / Backend (ORM `values/annotate/Sum`) | — | Aggregating in the DB avoids shipping all rows to the client and avoids JS decimal math |
| Filter param parsing (date/account/category/amount) | API / Backend (django-filter FilterSet) | Frontend (builds query string) | Backend is the enforcement point; frontend only assembles params |
| Jalali↔Gregorian conversion for picker values and filter dates | Frontend (react-date-object `convert()`) | — | API wire format is Gregorian ISO only; the picker already holds the calendar machinery via `useCalendarConfig` |
| Money display formatting (digits, grouping, per-currency decimals) | Frontend (`formatMoney`) | — | Established Phase 3 boundary: backend serves Decimal strings, frontend renders |
| Transaction list pagination | Frontend (`useInfiniteQuery` following DRF `next`) | API (PageNumberPagination, PAGE_SIZE=50) | Unbounded dataset — must not copy `useAccounts`' exhaust-all-pages loop |
| Type-adaptive Add Transaction dialog (D-08) | Frontend (react-hook-form + zod) | API (serializer re-validates) | UI adapts fields per kind; backend independently enforces kind-specific required fields |

## Standard Stack

**Key finding: zero new packages.** Everything this phase needs is already pinned, installed, and (except the date picker) already exercised in production code.

### Core (all already installed)
| Library | Version | Purpose | Status in repo |
|---------|---------|---------|----------------|
| Django | 5.2.x | ORM, `transaction.atomic()`, aggregation | In use since Phase 1 [VERIFIED: requirements/base.txt] |
| djangorestframework | 3.17.1 | Serializers/viewsets, Decimal→string serialization | In use [VERIFIED: requirements/base.txt] |
| django-filter | 25.2 | `TransactionFilterSet` (date range, account, category, amount) | Installed Phase 1, already wired into `CategoryViewSet` via `DjangoFilterBackend` [VERIFIED: requirements/base.txt + apps/accounting/viewsets.py] |
| jdatetime | 5.3.0 | Backend Jalali conversion (available; NOT needed on the wire this phase — see Pattern 6) | In use [VERIFIED: requirements/base.txt] |
| @tanstack/react-query | 5.101.2 | `useTransactions` (infinite query) / `useIncomeSources` hooks | In use [VERIFIED: package.json] |
| react-multi-date-picker | 4.5.2 | Bilingual Jalali/Gregorian date input — **first real consumer this phase** | Installed Phase 2, unused so far [VERIFIED: package.json + grep] |
| react-date-object | 2.1.9 | `DateObject.convert()` calendar conversion for API-bound values | Installed; `useCalendarConfig` already imports its calendars/locales [VERIFIED: frontend/src/lib/date/dateAdapter.ts] |
| react-hook-form + zod + @hookform/resolvers | 7.81.0 / 4.4.3 / 5.4.0 | Add Transaction dialog form state + validation | Installed Phase 2 [VERIFIED: package.json] |
| MUI (@mui/material) | 9.2.0 | Dialog, ToggleButtonGroup (type selector), table/list UI | In use [VERIFIED: package.json] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Plain MUI table + proportion bars for the report summary | `@mui/x-charts` or recharts | A chart lib adds a dependency, RTL/Persian-digit rendering risk, and float-based tooltips near money values. For a per-currency category breakdown, an MUI table with a `LinearProgress`-style proportion bar per row is RTL-safe, uses `formatMoney` directly, and needs zero new packages. **Recommend: no chart library in this phase** (within Claude's discretion per CONTEXT). |
| `transfer_group` UUID field on `Transaction` | Separate `Transfer` envelope model (FK from both legs) | Envelope model adds a table, a serializer, and a three-object atomic write for zero query benefit at this volume — the UUID field answers "which rows are my pair" with one indexed filter. CONTEXT explicitly leaves this to discretion; the UUID field is the simpler shape that still satisfies D-01. |
| Query-time balance annotation | Denormalized cached balance via signals / nightly job | Signals introduce drift risk and ordering bugs; a nightly job means stale balances all day. ARCHITECTURE.md itself notes per-account volume is low. Aggregate at read time; revisit only if the accounts list becomes measurably slow (PITFALLS.md places that at years of history). |
| Frontend converts filter dates to Gregorian | Backend `JalaliDateField`-style filter parsing | `JalaliDateField` is a DRF serializer field — django-filter parses query params through **Django form fields**, so it cannot be reused; a Jalali-aware filter would be a parallel hand-rolled parser keyed off per-request user settings. Frontend `DateObject.convert()` is one line and already locale-correct. |

**Installation:** none required.

## Architecture Patterns

### System Architecture Diagram

```
                         ┌──────────────────────── Frontend ────────────────────────┐
                         │                                                          │
User picks date in       │  TransactionsPage                                        │
calendar_pref (Jalali/   │  ├── FilterBar (date range / account / category /        │
Gregorian picker via     │  │     amount min-max)   ──── one shared filter state ──┼──┐
useCalendarConfig)       │  ├── TransactionList (useInfiniteQuery, follows `next`) │  │
        │                │  ├── SummarySection (spend-by-category +                 │  │
        ▼                │  │     income-by-source, same filter state)              │  │
DateObject.convert(      │  └── AddTransactionDialog (type toggle: Expense/         │  │
  gregorian,gregorian_en)│        Income/Transfer → adaptive fields, RHF+zod)       │  │
= Gregorian ISO string   └──────────────┬───────────────────────┬──────────────────┘  │
                                        │ POST/PATCH/DELETE     │ GET (filter params   │
                                        │ (JSON, Gregorian ISO  │  as Gregorian ISO) ◄─┘
                                        ▼ dates, string money)  ▼
        ┌─────────────────────────── API layer (api/urls.py router) ─────────────────┐
        │                                                                            │
        │  /api/transactions/            /api/transfers/          /api/income-sources/│
        │  TransactionViewSet            TransferView(s)          IncomeSourceViewSet │
        │  (OwnedModelViewSet            (create/update/delete    (zero-override      │
        │   + TransactionFilterSet)       BOTH legs inside         OwnedModelViewSet) │
        │        │                        transaction.atomic())         │             │
        │        ├── @action summary/ ──► filter_queryset() then        │             │
        │        │    .exclude/filter(kind=...) .values().annotate(Sum) │             │
        │        ▼                              │                       ▼             │
        │  reject per-leg edit/delete           │              archive flag only      │
        │  of kind="transfer" rows (400)        │                                     │
        └────────┬──────────────────────────────┼─────────────────────┬───────────────┘
                 ▼                              ▼                     ▼
        ┌──────────────────────────── PostgreSQL ────────────────────────────────────┐
        │  accounting_transaction (owner, kind, account FK PROTECT,                  │
        │    category FK PROTECT nullable, income_source FK PROTECT nullable,        │
        │    SIGNED amount Decimal(20,3), date DateField, note, transfer_group UUID) │
        │  accounting_incomesource (owner, name, is_archived)                        │
        │  accounting_account.current_balance = opening_balance                      │
        │    + Coalesce(Sum(transactions.amount)) ← annotated at query time (D-02)   │
        └─────────────────────────────────────────────────────────────────────────────┘
```

A reader can trace TXN-01 end-to-end: dialog → signed-amount serializer → owned FK validation → row insert → account list annotation reflects new balance → summary endpoint re-aggregates.

### Recommended Project Structure (additions only)

```
backend/apps/accounting/
├── models.py            # + Transaction, IncomeSource (same app as Account/Category —
│                        #   FKs stay local, one migration graph; ARCHITECTURE.md's
│                        #   separate `ledger` app was already collapsed into
│                        #   `accounting` by Phase 3's implementation)
├── serializers.py       # + TransactionSerializer, TransferSerializer, IncomeSourceSerializer
├── services.py          # NEW — create_transfer/update_transfer/delete_transfer (atomic pair ops)
├── filters.py           # NEW — TransactionFilterSet
├── viewsets.py          # + TransactionViewSet (with summary action), IncomeSourceViewSet
├── views.py or viewsets.py  # + transfer endpoints
├── admin.py             # + OwnedModelAdmin registrations
└── tests/
    ├── test_transactions_api.py
    ├── test_transaction_isolation.py
    ├── test_transfers.py            # atomicity, pair edit/delete, cross-currency rejection
    ├── test_reports.py              # summary aggregation, per-currency grouping, transfer exclusion
    ├── test_filters.py              # date/account/category/amount filtering
    └── test_income_sources_api.py   # CRUD + isolation + archive

frontend/src/
├── lib/api/
│   ├── useTransactions.ts     # useInfiniteQuery list + create/update/delete + transfer mutations
│   └── useIncomeSources.ts    # clone of useCategories.ts shape
├── lib/date/
│   └── apiDate.ts             # NEW — DateObject ↔ Gregorian ISO helpers (Pattern 6)
├── features/transactions/
│   ├── TransactionsPage.tsx   # D-09 combined list + summary screen
│   ├── AddTransactionDialog.tsx  # D-08 type-toggle dialog
│   ├── FilterBar.tsx
│   └── SummarySection.tsx
├── features/income-sources/   # management UI (list/add/rename/archive) — mirrors CategoriesPage
└── i18n/locales/{en,fa}/transactions.json  # new namespace
```

### Pattern 1: Transaction + IncomeSource models (signed amounts, transfer_group UUID)

**What:** One `Transaction` table for all three kinds; sign convention stores expense/transfer-out negative and income/transfer-in positive, which makes D-02's balance a single SUM and matches D-01's explicit "one negative on the source account, one positive on the destination" wording.
**When to use:** This exact shape for this phase.

```python
# Source: repo conventions (apps/accounting/models.py) + Django 5.2 stable APIs
import uuid
from django.db import models
from apps.core.models import OwnedModel

TRANSACTION_KIND_CHOICES = [
    ("expense", "Expense"),
    ("income", "Income"),
    ("transfer", "Transfer"),
]


class IncomeSource(OwnedModel):
    """D-03: name-only, archivable (D-05), independent from Category."""
    name = models.CharField(max_length=100)
    is_archived = models.BooleanField(default=False)

    class Meta:
        ordering = ["name"]


class Transaction(OwnedModel):
    """Signed-amount ledger row. amount < 0 for expense and transfer-out,
    amount > 0 for income and transfer-in (D-01). Balance (D-02) is
    opening_balance + SUM(amount) — no CASE logic anywhere."""
    kind = models.CharField(max_length=10, choices=TRANSACTION_KIND_CHOICES)
    account = models.ForeignKey(
        "accounting.Account", on_delete=models.PROTECT, related_name="transactions"
    )
    category = models.ForeignKey(  # null for transfers only (D-01/D-04)
        "accounting.Category", on_delete=models.PROTECT,
        related_name="transactions", null=True, blank=True,
    )
    income_source = models.ForeignKey(  # non-null iff kind == "income" (D-04)
        "accounting.IncomeSource", on_delete=models.PROTECT,
        related_name="transactions", null=True, blank=True,
    )
    # Same precision ceiling as Account.opening_balance — never FloatField.
    amount = models.DecimalField(max_digits=20, decimal_places=3)
    date = models.DateField(db_index=True)  # calendar day, Gregorian, never DateTimeField
    note = models.CharField(max_length=500, blank=True, default="")
    # Shared pair identifier for transfers; NULL for income/expense.
    transfer_group = models.UUIDField(null=True, blank=True, db_index=True)

    class Meta:
        ordering = ["-date", "-id"]  # newest first; -id tiebreak keeps pagination stable
        indexes = [
            models.Index(fields=["owner", "date"]),
            models.Index(fields=["owner", "kind"]),
        ]
        constraints = [
            # transfer rows must have a pair id; non-transfers must not
            models.CheckConstraint(
                condition=(
                    models.Q(kind="transfer", transfer_group__isnull=False)
                    | (~models.Q(kind="transfer") & models.Q(transfer_group__isnull=True))
                ),
                name="transfer_group_iff_transfer",
            ),
            models.CheckConstraint(
                condition=~models.Q(amount=0), name="amount_nonzero"
            ),
        ]
```

Notes:
- `on_delete=PROTECT` on all three FKs — the archive pattern is the sanctioned "remove from use" path; hard deletes of in-use rows must fail loudly, not cascade-delete ledger history or null it out. See Pitfall 1 for the required 409 handling.
- `Meta.ordering` closes the deferred `UnorderedObjectListWarning` item for this model from day one (as `Account`/`Category` did).
- Django 5.1+ renamed `CheckConstraint(check=...)` to `condition=...`; Django 5.2 is installed so use `condition`. [VERIFIED: Django 5.2 in requirements; `check` kwarg removed in Django 6.0, deprecated since 5.1]

### Pattern 2: Owner-scoped FK serializer fields (isolation-critical)

**What:** `OwnedModelViewSet` scopes the *object being fetched*, but a `ModelSerializer`'s default `PrimaryKeyRelatedField` queryset is **unscoped** — without explicit scoping, user A could create a transaction pointing at user B's account/category. This is the single most important security detail in the phase.
**When to use:** Every FK field on `TransactionSerializer` (and future owned-FK serializers — worth adding as a reusable field in `apps/core`).

```python
# Source: DRF 3.17 documented pattern (relations + serializer context)
from rest_framework import serializers

class OwnedPrimaryKeyRelatedField(serializers.PrimaryKeyRelatedField):
    """PrimaryKeyRelatedField whose queryset is scoped to request.user via
    the OwnedQuerySet.for_user() convention. Cross-owner IDs 400 as
    'object does not exist' — indistinguishable from a nonexistent ID,
    matching the viewset layer's 404-not-403 convention."""
    def get_queryset(self):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        return super().get_queryset().for_user(user)

class TransactionSerializer(serializers.ModelSerializer):
    account = OwnedPrimaryKeyRelatedField(queryset=Account.objects.all())
    category = OwnedPrimaryKeyRelatedField(
        queryset=Category.objects.all(), required=False, allow_null=True
    )
    income_source = OwnedPrimaryKeyRelatedField(
        queryset=IncomeSource.objects.all(), required=False, allow_null=True
    )
    ...
```

Kind-specific validation belongs in `validate()` (cross-field):
- `kind="expense"` → `category` required, `category.category_type == "expense"`, `income_source` must be absent.
- `kind="income"` → `category` required with `category_type == "income"`, **and** `income_source` required (D-04 default).
- `kind="transfer"` → rejected on this serializer entirely (use `/api/transfers/`).
- Input `amount` must be `> 0`; serializer applies the sign from `kind` (`expense` → negate) before save. Responses return the stored signed value so the list can render sign/color without recomputation.
- Reject `account.is_archived` / `category.is_archived` / `income_source.is_archived` on **create** only (archived entities stay valid on existing rows per D-05).

### Pattern 3: Transfer as a service function + dedicated endpoint (atomic pair semantics)

**What:** All transfer mutations go through `apps/accounting/services.py` functions wrapped in `transaction.atomic()`; the pair is addressed by `transfer_group`, never by a single leg. `TransactionViewSet` refuses `PATCH`/`DELETE` on rows with `kind="transfer"` (400 with a machine-readable code) so one leg can never be mutated alone.
**When to use:** Exactly per D-01's atomic guarantee. ARCHITECTURE.md's "api/ is thin; 'create a transfer' is one function" mandate applies verbatim.

```python
# Source: Django 5.2 transaction.atomic docs + repo OwnedModel conventions
# apps/accounting/services.py
import uuid
from django.db import transaction

@transaction.atomic
def create_transfer(*, owner, from_account, to_account, amount, date, note=""):
    """Creates the D-01 pair. Both legs or neither — any exception rolls
    back both. amount is a positive Decimal (validated upstream)."""
    group = uuid.uuid4()
    out_leg = Transaction.objects.create(
        owner=owner, kind="transfer", account=from_account,
        amount=-amount, date=date, note=note, transfer_group=group,
    )
    in_leg = Transaction.objects.create(
        owner=owner, kind="transfer", account=to_account,
        amount=amount, date=date, note=note, transfer_group=group,
    )
    return out_leg, in_leg

@transaction.atomic
def update_transfer(*, owner, transfer_group, **changes):
    legs = list(
        Transaction.objects.for_user(owner)
        .select_for_update()
        .filter(transfer_group=transfer_group)
    )
    # rewrite both legs from the new values (amount re-signed per leg,
    # date/note synced, from/to accounts reassigned) ...

@transaction.atomic
def delete_transfer(*, owner, transfer_group):
    Transaction.objects.for_user(owner).filter(transfer_group=transfer_group).delete()
```

Endpoint shape (recommended):
- `POST /api/transfers/` — body `{from_account, to_account, amount, date, note}`; a plain (non-model) `Serializer` validates: both accounts owned (via `OwnedPrimaryKeyRelatedField`), `from_account != to_account`, `from_account.currency == to_account.currency` (see Assumption A1), `amount > 0`. Returns the two created legs.
- `PATCH /api/transfers/{transfer_group}/` and `DELETE /api/transfers/{transfer_group}/` — pair-level edit/delete. 404 for a group not owned by the requester (matching the 404-not-403 convention).
- Wire it as a small `ViewSet`/`APIView` set registered in `api/urls.py`; it is not an `OwnedModelViewSet` because a transfer is not itself a model — but every queryset touch goes through `.for_user()`.

Transfer legs in the list (D-09 "visually distinguished"): annotate each transfer leg with its peer account name via a scalar subquery so the frontend can render "Transfer to Savings" / "Transfer from Checking" without N+1:

```python
# Source: Django 5.2 Subquery/OuterRef documented pattern
from django.db.models import OuterRef, Subquery

peer_account_name = Subquery(
    Transaction.objects.filter(
        transfer_group=OuterRef("transfer_group")
    ).exclude(pk=OuterRef("pk")).values("account__name")[:1]
)
queryset = queryset.annotate(transfer_peer_account_name=peer_account_name)
```

Expose `transfer_group` and `transfer_peer_account_name` as read-only fields on `TransactionSerializer` (null for non-transfers).

### Pattern 4: TransactionFilterSet (django-filter 25.2)

**What:** Declarative FilterSet giving TXN-06's four filters with explicit, frontend-friendly param names. Amount filters operate on **absolute magnitude** (the user thinks "between 100 and 500", not in signs) using a Q-expression — no `Abs()` annotation needed, so no alias-collision risk when both bounds are supplied.

```python
# Source: django-filter 25.2 documented FilterSet API (installed, already used in repo)
# apps/accounting/filters.py
import django_filters as filters

class TransactionFilterSet(filters.FilterSet):
    date_from = filters.DateFilter(field_name="date", lookup_expr="gte")
    date_to = filters.DateFilter(field_name="date", lookup_expr="lte")
    account = filters.NumberFilter(field_name="account_id")
    category = filters.NumberFilter(field_name="category_id")
    income_source = filters.NumberFilter(field_name="income_source_id")
    kind = filters.ChoiceFilter(choices=TRANSACTION_KIND_CHOICES)
    amount_min = filters.NumberFilter(method="filter_amount_min")
    amount_max = filters.NumberFilter(method="filter_amount_max")

    def filter_amount_min(self, queryset, name, value):
        # abs(amount) >= value  ⇔  amount >= value OR amount <= -value
        return queryset.filter(Q(amount__gte=value) | Q(amount__lte=-value))

    def filter_amount_max(self, queryset, name, value):
        # abs(amount) <= value  ⇔  -value <= amount <= value
        return queryset.filter(amount__gte=-value, amount__lte=value)

    class Meta:
        model = Transaction
        fields = []
```

`NumberFilter` parses through `forms.DecimalField` → the `value` arriving in the method is a `Decimal`, never a float. [VERIFIED: django-filter NumberFilter uses forms.DecimalField — stable documented behavior]

`DateFilter` parses ISO `YYYY-MM-DD` (Gregorian) — which is exactly what the frontend sends after `DateObject.convert()` (Pattern 6).

### Pattern 5: Balance annotation + summary endpoint (DRF aggregation)

**Balance (D-02)** — annotate on `AccountViewSet.get_queryset()`:

```python
# Source: Django 5.2 aggregation docs (Coalesce/Sum with DecimalField output_field)
from decimal import Decimal
from django.db.models import DecimalField, Sum, Value
from django.db.models.functions import Coalesce

class AccountViewSet(OwnedModelViewSet):
    def get_queryset(self):
        return super().get_queryset().annotate(
            txn_sum=Coalesce(
                Sum("transactions__amount"),
                Value(Decimal("0")),
                output_field=DecimalField(max_digits=20, decimal_places=3),
            )
        )
```

```python
# AccountSerializer addition
current_balance = serializers.SerializerMethodField()

def get_current_balance(self, obj) -> str:
    txn_sum = getattr(obj, "txn_sum", None)
    if txn_sum is None:  # instance from create/update (not the annotated list queryset)
        txn_sum = obj.transactions.aggregate(
            s=Coalesce(Sum("amount"), Value(Decimal("0")),
                       output_field=DecimalField(max_digits=20, decimal_places=3))
        )["s"]
    return str(obj.opening_balance + txn_sum)
```

The `getattr` fallback matters: `perform_create`/`update` serialize a non-annotated instance, and without the fallback the create/edit response would silently report `opening_balance` as the balance. All arithmetic is `Decimal + Decimal`; DRF serializes the result as a string.

**Summary endpoint (TXN-05, D-06/D-07)** — one `@action` on `TransactionViewSet` that reuses the exact same FilterSet, so the frontend feeds it the identical query string it uses for the list (D-09's "same filter state"):

```python
# Source: DRF 3.17 @action + Django values/annotate documented patterns
from rest_framework.decorators import action
from rest_framework.response import Response

class TransactionViewSet(OwnedModelViewSet):
    queryset = Transaction.objects.all()
    serializer_class = TransactionSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_class = TransactionFilterSet

    @action(detail=False, methods=["get"])
    def summary(self, request):
        qs = self.filter_queryset(self.get_queryset())
        spend = (
            qs.filter(kind="expense")   # kind filter inherently excludes transfers (D-01)
            .values("account__currency", "category_id", "category__name")
            .annotate(total=Sum("amount"))
            .order_by("account__currency", "total")  # most-negative (biggest spend) first
        )
        income = (
            qs.filter(kind="income")
            .values("account__currency", "income_source_id", "income_source__name")
            .annotate(total=Sum("amount"))
            .order_by("account__currency", "-total")
        )
        return Response({
            "spend_by_category": _group_by_currency(spend, negate=True),
            "income_by_source": _group_by_currency(income, negate=False),
        })
```

Response shape (grouped per currency, D-06/D-07 — totals as strings, magnitudes positive):

```json
{
  "spend_by_category": {
    "IRR": [{"category": 3, "name": "Groceries", "total": "12000000"}],
    "USD": [{"category": 7, "name": "Software", "total": "340.00"}]
  },
  "income_by_source": {
    "IRR": [{"income_source": 1, "name": "Acme Corp", "total": "95000000"}]
  }
}
```

Notes:
- Expense sums are negative under signed storage — negate at the response-shaping step (`negate=True`), keep everything `Decimal`/`str`.
- `.order_by(...)` after `.values()` is required to override the model's default `Meta.ordering`, which would otherwise inject `date`/`id` into the GROUP BY and break the aggregation. This is a classic Django trap — see Pitfall 4.
- "Per account" reports (TXN-05) need no separate endpoint: pass `?account=<id>` — the FilterSet scopes both the list and the summary.

### Pattern 6: Bilingual date entry + Gregorian-only wire format

**Decision: the API speaks Gregorian ISO (`YYYY-MM-DD`) exclusively — in POST/PATCH bodies, in responses, and in filter query params.** All Jalali handling lives in the frontend at the picker boundary. Rationale:
- `JalaliDateField` (apps/core/serializer_fields.py) is a DRF serializer field; django-filter parses query params through Django form fields, so filter params **cannot** reuse it — a backend-conversion approach would need two parallel Jalali parsers plus per-request calendar negotiation on the serializer. [VERIFIED: repo source + django-filter architecture]
- Its own docstring says to use it "ONLY when the client explicitly requested Jalali representation… do not make this the default". The frontend already possesses full calendar conversion via `react-date-object` (installed, subpath typings already declared in Phase 2). This phase does not use `JalaliDateField`; it remains available for any future endpoint that genuinely wants Jalali on the wire.

Wiring (verified against official react-multi-date-picker docs):

```tsx
// Source: https://shahabyazdi.github.io/react-multi-date-picker/calendars/ +
//         https://shahabyazdi.github.io/react-multi-date-picker/events/
import DatePicker, { DateObject } from "react-multi-date-picker";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";
import { useCalendarConfig } from "../../lib/date/dateAdapter";

const { calendar, locale } = useCalendarConfig(calendarPref); // existing Phase 2 hook

// Display: picker renders in the user's calendar (Jalali w/ Persian digits when
// calendarPref === "jalali" — persian_fa locale handles digit rendering).
<DatePicker
  calendar={calendar}
  locale={locale}
  value={value}                     // DateObject in the display calendar
  onChange={(d: DateObject) => setValue(d)}
/>

// To API (create/update bodies AND filter params): convert to Gregorian ASCII ISO.
// gregorian_en locale guarantees ASCII digits regardless of display calendar.
export function dateObjectToApi(d: DateObject): string {
  return new DateObject(d).convert(gregorian, gregorian_en).format("YYYY-MM-DD");
}

// From API (a stored Gregorian ISO string) into the display calendar:
export function apiToDateObject(
  iso: string, calendar: Calendar, locale: Locale,
): DateObject {
  return new DateObject({
    date: iso, format: "YYYY-MM-DD", calendar: gregorian, locale: gregorian_en,
  }).convert(calendar, locale);
}
```

Put `dateObjectToApi`/`apiToDateObject` in `frontend/src/lib/date/apiDate.ts` next to `dateAdapter.ts` so the dialog, the filter bar, and every future date-bearing screen (Phase 6 cheques) reuse one tested boundary. Integrate with react-hook-form via `<Controller>` (the picker is a controlled component). For read-only display of a transaction's date in the list, the same `apiToDateObject(...).format()` path applies — never `new Date(iso).toLocaleDateString()`.

**Default date range ("this month" — Claude's discretion, recommended):** compute the first day of the *current month in the user's calendar_pref* — a Jalali month boundary differs from the Gregorian one, and "this month" must mean the month the user perceives. `new DateObject({ calendar, locale })` gives today in that calendar; derive the month's first day, convert both endpoints via `dateObjectToApi`. `DateObject` exposes `.toFirstOfMonth()` [ASSUMED — method name from training knowledge of react-date-object; verify at implementation time, fallback is `.setDay(1)`].

### Pattern 7: Frontend data hooks — infinite pagination + shared filter state

**Transactions list must not copy `useAccounts`' exhaust-all-pages loop** (fine for a handful of accounts, wrong for an unbounded ledger). Use TanStack Query's `useInfiniteQuery` following DRF's `next` URL:

```typescript
// Source: TanStack Query v5 useInfiniteQuery documented API (v5.101.2 installed)
export function useTransactionsInfiniteQuery(filters: TransactionFilters) {
  return useInfiniteQuery({
    queryKey: ["transactions", filters],       // filter object in the key —
    queryFn: async ({ pageParam }) => {        // changing filters restarts pagination
      const url = pageParam ?? `/api/transactions/?${toQueryString(filters)}`;
      const res = await apiFetch(url);
      if (!res.ok) throw new Error("Failed to load transactions");
      return res.json();                        // { count, next, previous, results }
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.next,  // null ⇒ no more pages
  });
}

export function useTransactionsSummaryQuery(filters: TransactionFilters) {
  return useQuery({
    queryKey: ["transactions", "summary", filters],  // same filters object (D-09)
    queryFn: async () => { /* GET /api/transactions/summary/?… */ },
  });
}
```

- Mutations (create/update/delete transaction, transfer ops) invalidate `["transactions"]` (prefix-matches both list and summary) **and** `["accounts"]` — balances changed.
- `amount` fields in payloads/responses are strings end-to-end (matching the `Account.opening_balance` convention); display via `formatMoney(value, currency, locale)` with the row's `account.currency`.
- `useIncomeSources.ts` is a direct clone of `useCategories.ts` (small bounded list — the follow-all-pages loop is appropriate there).
- Amount filter UX (Claude's discretion, recommended): two number fields (min/max) validated with the existing `amountPatternFor()` per-currency input pattern; a slider is wrong for unbounded money ranges.
- Report visualization (Claude's discretion, recommended): per-currency section → MUI table rows with a proportion bar (row total ÷ currency max) — no chart dependency, RTL-safe, `formatMoney` everywhere.

### Anti-Patterns to Avoid

- **Editing/deleting one transfer leg via `/api/transactions/{id}/`:** breaks money conservation silently. The viewset must reject mutations on `kind="transfer"` rows with a 400 + machine-readable code; the frontend routes transfer edits to the transfer endpoint.
- **Unscoped FK querysets in serializers:** `ModelSerializer`'s default `PrimaryKeyRelatedField` would accept another user's account/category ID. Every FK field uses the owner-scoped field (Pattern 2); isolation tests must cover this write path, not just reads.
- **Summing amounts in JavaScript:** any client-side total (even "sum of visible rows") re-introduces float money math. All totals come from the summary endpoint.
- **A `Transfer` envelope table:** more moving parts than the UUID field with zero benefit at this scale; CONTEXT leaves this open and the UUID satisfies D-01.
- **Per-request calendar negotiation on the API:** doubles the parser surface (serializer + filter) and couples the wire format to user settings. Gregorian-only wire; convert at the picker.
- **Storing a computed balance column:** drift risk with no payoff at this volume (ARCHITECTURE.md's own note); annotation is correct by construction.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Query-param filtering (dates, FKs, ranges) | Manual `request.query_params.get()` parsing + `.filter()` chains | `django-filter` FilterSet (installed 25.2) | Type coercion, validation errors as 400s, and `filter_queryset()` reuse by the summary action come free |
| Jalali↔Gregorian conversion (frontend) | Any hand math or a second Jalali lib | `react-date-object` `DateObject.convert()` (installed 2.1.9) | Leap-year (Esfand 29/30) rules are already implemented and shared with the picker itself — one calendar implementation, PITFALLS.md Pitfall 4's "two libraries disagree" trap avoided |
| Money display (grouping, Persian digits, per-currency decimals, rounding) | Any new formatter, `toLocaleString`, `Number()` | `formatMoney` + `CURRENCY_DECIMAL_PLACES` + `amountPatternFor` (Phase 3, review-hardened) | The Phase 3 CR-01 fix (BigInt round-half-up) lives here; re-implementing would re-open that bug |
| List pagination bookkeeping | Hand-rolled page state / offset math | `useInfiniteQuery` + DRF `next` URL | Cursor-following, cache-per-filter, and refetch semantics are exactly its job |
| Atomic multi-row writes | Two sequential `.create()` calls "that usually both succeed" | `transaction.atomic()` (decorator or context manager) | D-01's guarantee is only real under a DB transaction; a mid-pair exception must roll back leg 1 |
| Decimal-safe SUM defaults | Python-side `sum()` over fetched rows | `Coalesce(Sum(...), Value(Decimal("0")), output_field=DecimalField(...))` | DB-side aggregation returns `Decimal`; Python summing pulls every row and invites float contamination |

**Key insight:** this phase's difficulty is invariants (money conservation, sign conventions, ownership of every FK, calendar boundaries), not machinery — every piece of machinery is already installed and proven. Plans should spend their verification budget on invariant tests, not plumbing.

## Common Pitfalls

### Pitfall 1: Phase 3's Category hard-delete starts 500ing once transactions exist
**What goes wrong:** `CategoriesPage` ships a delete-with-confirmation flow (Phase 3). With `Transaction.category` as `on_delete=PROTECT`, deleting an in-use category raises `django.db.models.deletion.ProtectedError` → unhandled → HTTP 500.
**Why it happens:** PROTECT is correct for ledger integrity (D-05's "historical data stays intact" philosophy), but nobody taught the existing destroy path about it.
**How to avoid:** Override `destroy` (or add a shared mixin in `apps/core`) on `CategoryViewSet` — and apply the same to `AccountViewSet` and `IncomeSourceViewSet` — catching `ProtectedError` and returning **409** with an i18n-keyed error code (e.g. `{"detail": "in_use", ...}`); frontend shows "This category is used by existing transactions — archive it instead." Add en/fa strings.
**Warning signs:** any `destroy` test that only covers the unused-row case.

### Pitfall 2: Serializer FK fields accept cross-owner IDs
**What goes wrong:** POST `/api/transactions/` with another user's `account` ID succeeds; money "appears" in a victim's balance computation.
**Why it happens:** `OwnedModelViewSet` scopes `get_queryset()` for the transaction rows themselves — it does nothing for related-field validation querysets.
**How to avoid:** `OwnedPrimaryKeyRelatedField` (Pattern 2) on every FK; isolation tests asserting a cross-owner account/category/income_source ID yields 400 on create AND update, for transactions and transfers both.
**Warning signs:** `PrimaryKeyRelatedField(queryset=Model.objects.all())` or bare `ModelSerializer` `fields = [...]` including FKs with no explicit field declaration.

### Pitfall 3: One transfer leg edited/deleted through the generic endpoint
**What goes wrong:** DELETE on a single leg leaves an orphan; money is created or destroyed. PATCHing one leg's amount desynchronizes the pair.
**Why it happens:** Both legs are ordinary `Transaction` rows visible to the standard viewset.
**How to avoid:** `TransactionViewSet.perform_update`/`perform_destroy` (or `get_object`-level check) rejects `kind="transfer"` rows with 400 + code `use_transfer_endpoint`. Pair mutations only via the service functions. Test: PATCH and DELETE on each leg individually → 400; pair endpoints → both legs changed/gone; forced exception between the two creates → zero rows persisted (atomicity proof).
**Warning signs:** no `kind` guard in the viewset; transfer tests that only cover create.

### Pitfall 4: Default `Meta.ordering` corrupts `values().annotate()` GROUP BY
**What goes wrong:** The summary aggregation returns one row per (category, date, id) instead of per category — totals look "unaggregated."
**Why it happens:** Django injects `Meta.ordering` columns into GROUP BY for aggregated querysets; `Transaction.Meta.ordering = ["-date", "-id"]` (needed for the list) silently poisons the aggregation.
**How to avoid:** Always terminate aggregation querysets with an explicit `.order_by(...)` (or `.order_by()` to clear) after `.values(...)` — as shown in Pattern 5. Add a regression test with ≥2 transactions in the same category on different dates asserting a single grouped row.
**Warning signs:** summary tests that use only one transaction per category (they'd pass either way).

### Pitfall 5: Signed amounts leak into UX or reports with the wrong sign
**What goes wrong:** Spend-by-category totals show negative; the amount filter misses expenses ("100 to 500" never matches `-250`); the dialog stores a positive expense.
**Why it happens:** Sign convention decided at the model layer but not enforced at every boundary.
**How to avoid:** One documented rule: **storage is signed; wire input is positive-with-kind; report totals are positive magnitudes; amount filters compare absolute values** (Pattern 4's Q-expressions). Serializer `validate` rejects non-positive input amounts; response returns signed. Frontend renders sign/color from `kind` + sign, via `formatMoney` (which already handles leading `-`).
**Warning signs:** any `abs()`/negation appearing ad hoc in components instead of at the documented boundaries.

### Pitfall 6: Jalali filter dates sent raw to the backend
**What goes wrong:** User picks "1405-04-01" in the Jalali picker; frontend sends it verbatim as `date_from`; django-filter parses it as Gregorian year 1405 → silently empty (or wrong) results, no error.
**Why it happens:** `DateFilter` accepts any parseable date string — a valid-looking Jalali string IS a parseable (ancient) Gregorian date. Fails silently, not loudly.
**How to avoid:** Filter bar values flow through `dateObjectToApi()` (Pattern 6) exactly like the dialog's date field — one conversion helper, used everywhere. Test: component test asserting the emitted query string contains the Gregorian conversion of a picked Jalali date (fixed known pair, e.g. Jalali 1404-01-01 ↔ 2025-03-21, already live-verified in Phase 2's test suite).
**Warning signs:** any `?date_from=${value.format(...)}` that doesn't go through the shared helper.

### Pitfall 7: Copying `useAccounts`' exhaust-all-pages loop for transactions
**What goes wrong:** The list fetches every page of the user's entire ledger on mount — grows unbounded, defeats pagination entirely.
**Why it happens:** The Phase 3 review fix made follow-all-pages the visible house pattern; it's correct for bounded reference data only.
**How to avoid:** `useInfiniteQuery` + "load more" (Pattern 7). Keep follow-all-pages for `useIncomeSources` (bounded picker data, like categories).
**Warning signs:** a `while (url)` loop in `useTransactions.ts`.

### Pitfall 8: Balance/summary responses drift after mutations
**What goes wrong:** After adding a transaction, the Accounts screen still shows the old balance; the summary section shows stale totals next to a fresh list.
**Why it happens:** Mutation `onSuccess` invalidates only `["transactions"]`.
**How to avoid:** Every transaction/transfer mutation invalidates both `["transactions"]` (prefix covers list + summary since both keys start with it) and `["accounts"]`. Also note the `current_balance` fallback in Pattern 5 for create/update response bodies.
**Warning signs:** `invalidateQueries` calls listing only one key family.

## Code Examples

Core verified patterns are embedded in Architecture Patterns above (models, scoped FK field, atomic transfer service, Coalesce/Sum annotation, FilterSet, summary action, DateObject conversion, useInfiniteQuery). One addition — the isolation test shape to extend, matching the existing suite's conventions:

```python
# Source: repo — backend/apps/accounting/tests/test_account_isolation.py conventions
# (alice/bob fixtures, force_authenticate-style api_client, 404-not-403 assertions)
def test_cross_owner_account_rejected_on_create(api_client, alice, bob, bob_account):
    api_client.force_authenticate(alice)
    resp = api_client.post("/api/transactions/", {
        "kind": "expense",
        "account": bob_account.id,       # bob's account — must be invisible to alice
        "category": alice_expense_category.id,
        "amount": "100.000",
        "date": "2026-07-13",
    }, format="json")
    assert resp.status_code == 400       # scoped FK field: "object does not exist"
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `CheckConstraint(check=Q(...))` | `CheckConstraint(condition=Q(...))` | Django 5.1 deprecation; `check` removed in 6.0 | Use `condition=` — Django 5.2 is installed; using `check` emits deprecation warnings that would pollute the test suite |
| django-filter `filterset_fields` shorthand for everything | Explicit `FilterSet` class for anything beyond exact-match | long-standing | Date ranges, abs-amount logic, and choice filters need the class form; `CategoryViewSet`'s shorthand remains fine |
| TanStack Query v4 `useInfiniteQuery` (no `initialPageParam`) | v5 requires `initialPageParam` + `getNextPageParam` | TanStack Query v5 (installed: 5.101.2) | Copying v4-era snippets fails typecheck; use the v5 shape in Pattern 7 |

**Deprecated/outdated:** nothing else relevant — every library in play is the repo's pinned, current version.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Transfers should be restricted to **same-currency** account pairs in this phase (validated with a clear 400; cross-currency transfers deferred until Phase 10's exchange-rate infrastructure exists). D-01's "one negative, one positive" pair with a single amount implies equal magnitude, which is only meaningful same-currency — but CONTEXT never says this explicitly. `[ASSUMED]` | Pattern 3 | If the user expects to move money from an IRR account to a USD account now, the plan needs a two-amount transfer shape (amount_out/amount_in per leg, Firefly-III-style) — a small model/serializer change, best confirmed before planning locks the single-amount API |
| A2 | `DateObject.toFirstOfMonth()` is the method for computing the calendar-pref-aware "this month" default range. `[ASSUMED — training knowledge of react-date-object; trivial to verify at implementation, fallback `.setDay(1)`]` | Pattern 6 | One-line fix at implementation time; zero design impact |
| A3 | Rejecting archived account/category/income_source on **create** (while keeping them valid on existing rows) is the intended reading of "hidden from pickers for new transactions" (D-05). `[ASSUMED — D-05 specifies picker behavior; backend enforcement is an extrapolation]` | Pattern 2 | If the user wants to back-fill history against an archived entity, drop the backend check and rely on picker hiding only |

## Open Questions (RESOLVED)

1. **Cross-currency transfers (= Assumption A1)** — **RESOLVED: same-currency-only this phase.** Locked in the approved 04-UI-SPEC.md §2e (To-account picker filtered to same-currency active accounts + persistent helper copy; backend 400 mapped to the same i18n string) and implemented by plan 04-04's same-currency validation. Conversion arrives with Phase 10's exchange-rate infrastructure. The two-amount extension remains additive later (new nullable column + serializer branch), not a rewrite.
   - What we knew: D-06 explicitly defers all currency conversion to Phase 10; a single-amount transfer pair is only coherent same-currency.
   - Original recommendation (adopted verbatim): plan same-currency-only with an explicit, i18n'd validation error.

2. **Transfer edit UX scope** — **RESOLVED: pair-level edit via the same dialog.** Locked in the approved 04-UI-SPEC.md §2d (transfer rows open the type-locked dialog in edit mode, PATCHing the pair via `/api/transfers/{group}/`) and implemented by plans 04-04 (pair-level PATCH/DELETE backend) and 04-07 (dialog edit mode).
   - What we knew: pair-level PATCH is straightforward backend-side (Pattern 3).
   - Original recommendation: backend pair-level ops regardless; UI approach planner's choice — the planner chose full dialog editing over delete-and-recreate.

## Environment Availability

No new external dependencies. Everything runs inside the existing, cold-start-verified Docker Compose stack.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| PostgreSQL (db service) | Transaction/IncomeSource tables, aggregation | ✓ | pinned in compose (Phase 1) | — |
| Django/DRF/django-filter | all backend work | ✓ | 5.2.x / 3.17.1 / 25.2 | — |
| Node/Vite/Vitest toolchain (frontend service) | hooks, screens, tests | ✓ | Phase 2 toolchain | — |
| react-multi-date-picker / react-date-object | date entry | ✓ (installed, unused until now) | 4.5.2 / 2.1.9 | — |
| `gsd-sdk` CLI | GSD automation steps | ✗ | — | Manual file edits + direct subagent invocation (established project convention per CLAUDE.md) |

**Missing dependencies with no fallback:** none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Backend framework | pytest + pytest-django (config: `backend/pyproject.toml`, fixtures: `backend/conftest.py`) — 55 tests green at Phase 3 close |
| Frontend framework | Vitest (jsdom, jest-dom matchers; config in `frontend/`) — 95 tests green at Phase 3 close |
| Quick run command | `docker compose exec backend pytest apps/accounting -x` / `docker compose exec frontend npx vitest run src/lib/api src/features/transactions` |
| Full suite command | `docker compose exec backend pytest` + `docker compose exec frontend npx vitest run` + `docker compose exec frontend npx tsc --noEmit` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| TXN-01 | Expense create against owned account+expense-category; sign stored negative; cross-owner FK → 400 | integration (API) | `pytest apps/accounting/tests/test_transactions_api.py -x` | ❌ Wave 0 |
| TXN-02 | Income create requires income-category AND income_source (D-04); category_type mismatch → 400 | integration (API) | `pytest apps/accounting/tests/test_transactions_api.py -x` | ❌ Wave 0 |
| TXN-03 | Transfer creates exactly 2 rows atomically (forced mid-pair failure → 0 rows); pair delete/edit; per-leg mutation via generic endpoint → 400; excluded from summary; balances move on both accounts | integration (API + service) | `pytest apps/accounting/tests/test_transfers.py -x` | ❌ Wave 0 |
| TXN-05 | Summary groups by currency (2-currency fixture asserts NO blended total); per-account via `?account=`; expense totals positive magnitudes; transfers absent; multi-date GROUP BY regression (Pitfall 4) | integration (API) | `pytest apps/accounting/tests/test_reports.py -x` | ❌ Wave 0 |
| TXN-06 | date_from/date_to/account/category filters; amount_min/max match absolute values across signs; combined filters; summary honors identical params | integration (API) | `pytest apps/accounting/tests/test_filters.py -x` | ❌ Wave 0 |
| INCOME-01 | IncomeSource CRUD + archive/unarchive + two-user isolation (clone of category suite) | integration (API) | `pytest apps/accounting/tests/test_income_sources_api.py -x` | ❌ Wave 0 |
| INCOME-02 | Income transaction linked to source+account appears in income-by-source totals under the right currency | integration (API) | `pytest apps/accounting/tests/test_reports.py -x` | ❌ Wave 0 |
| D-02 | `current_balance = opening_balance + Σ(amount)` incl. transfer legs; create/update response fallback path | integration (API) | `pytest apps/accounting/tests/test_accounts_api.py -x` (extend existing file) | ✅ extend |
| AUTH-05 (regression) | Two-user isolation for Transaction incl. FK-attachment write path (Pitfall 2) | integration (API) | `pytest apps/accounting/tests/test_transaction_isolation.py -x` | ❌ Wave 0 |
| D-08/D-09 frontend | Dialog type-toggle field adaptation; Jalali-picked date emits Gregorian query param (Pitfall 6); useInfiniteQuery follows `next`; mutations invalidate transactions+accounts | unit/component (Vitest) | `npx vitest run src/features/transactions src/lib/api/useTransactions.test.ts src/lib/date` | ❌ Wave 0 |

Manual-only residue: visual RTL rendering of the picker popup and the transactions screen in `fa` — same standing human-verification convention as Phases 2/3 (browser-driven Playwright pass in the phase's final plan, per Plan 03-06 precedent).

### Sampling Rate
- **Per task commit:** the touched app's quick run (`pytest apps/accounting -x` or targeted `vitest run`)
- **Per wave merge:** full backend + full frontend suites + `tsc --noEmit`
- **Phase gate:** full suites green + live browser end-to-end (real stack, per Plan 02-07/03-06 precedent) before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `backend/apps/accounting/tests/test_transactions_api.py` — TXN-01, TXN-02
- [ ] `backend/apps/accounting/tests/test_transaction_isolation.py` — AUTH-05 regression incl. FK write path
- [ ] `backend/apps/accounting/tests/test_transfers.py` — TXN-03 (atomicity is the load-bearing test of the phase)
- [ ] `backend/apps/accounting/tests/test_reports.py` — TXN-05, INCOME-02
- [ ] `backend/apps/accounting/tests/test_filters.py` — TXN-06
- [ ] `backend/apps/accounting/tests/test_income_sources_api.py` — INCOME-01
- [ ] Frontend: `useTransactions.test.ts`, `useIncomeSources.test.ts`, `apiDate.test.ts`, `AddTransactionDialog.test.tsx`, `TransactionsPage.test.tsx`, `FilterBar.test.tsx`
- Framework install: none — both harnesses exist and are green.

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (unchanged) | Existing allauth-headless + SimpleJWT bridge (Phase 1) — this phase adds no auth surface |
| V3 Session Management | no (unchanged) | Existing HttpOnly refresh-cookie flow |
| V4 Access Control | **yes — the phase's core risk** | `OwnedModelViewSet` + `IsOwner` for object access; **`OwnedPrimaryKeyRelatedField` for every FK write path** (Pattern 2); transfer endpoints scope all queries via `.for_user()`; 404-not-403 convention preserved |
| V5 Input Validation | yes | DRF serializer validation (kind/category_type match, positive amount, same-currency transfers) is the enforcement layer; zod schemas in the dialog are UX-layer only, never trusted |
| V6 Cryptography | no | Nothing cryptographic in scope |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| IDOR via FK attachment (create a txn against another user's account) | Elevation of privilege / Information disclosure | Owner-scoped related-field querysets (Pattern 2) + isolation tests on the write path |
| Mass assignment (`owner`, `transfer_group`, signed `amount` overrides) | Tampering | `read_only_fields = ["owner", ...]`; `transfer_group` read-only on `TransactionSerializer`; serializer computes sign, ignores client sign |
| SQL injection via filter params | Tampering | django-filter → ORM parameterized queries only; no raw SQL anywhere in this phase |
| Money-conservation violation via partial transfer writes | Tampering (integrity) | `transaction.atomic()` service functions + DB CheckConstraints + per-leg mutation rejection |
| ProtectedError → 500 information leak / DoS-ish annoyance | Denial of service (minor) | Catch `ProtectedError` → 409 with generic i18n code (Pitfall 1) |

## Sources

### Primary (HIGH confidence)
- Repo source (read directly this session): `backend/apps/core/{models,viewsets,permissions,serializer_fields,dates}.py`, `backend/apps/accounting/{models,serializers,viewsets}.py`, `backend/api/urls.py`, `backend/config/settings/base.py` (DRF pagination PAGE_SIZE=50, JWT auth), `backend/requirements/base.txt` (django-filter 25.2, DRF 3.17.1, jdatetime 5.3.0), `frontend/package.json` (all pinned versions), `frontend/src/lib/{api/useAccounts.ts, date/dateAdapter.ts, money/formatMoney.ts, currency/currencyOptions.ts}`
- react-multi-date-picker official docs — calendar/locale props and `DateObject.convert()`/`format()`/`toDate()` API: https://shahabyazdi.github.io/react-multi-date-picker/calendars/ and https://shahabyazdi.github.io/react-multi-date-picker/events/ [CITED]
- `.planning/research/ARCHITECTURE.md` (paired-transaction pattern, thin-api mandate, balance-computation note), `.planning/research/PITFALLS.md` (Decimal rule, DateField rule, Gregorian-storage rule), `04-CONTEXT.md` (D-01…D-09)

### Secondary (MEDIUM confidence)
- Django 5.x `CheckConstraint` `check`→`condition` rename, `values().annotate()` + `Meta.ordering` GROUP BY behavior, `Coalesce`/`Sum` output_field requirements, `Subquery`/`OuterRef` — long-stable documented Django behavior, training knowledge consistent with the installed Django 5.2 [CITED: docs.djangoproject.com/en/5.2/ref/models/constraints/ + /topics/db/aggregation/]
- TanStack Query v5 `useInfiniteQuery` shape (`initialPageParam` required) — v5 documented API, matching installed 5.101.2 [CITED: tanstack.com/query/v5/docs/framework/react/reference/useInfiniteQuery]
- django-filter `NumberFilter`→`forms.DecimalField`, `DateFilter` ISO parsing, `filterset_class` + `filter_queryset()` reuse in actions — documented stable API of the installed 25.2 [CITED: django-filter.readthedocs.io]

### Tertiary (LOW confidence)
- `DateObject.toFirstOfMonth()` method name (Assumption A2) — training knowledge only, flagged for one-line verification at implementation.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — zero new packages; every version read from the repo's own pins
- Architecture (model shape, transfer semantics, aggregation, filtering): HIGH — built from locked decisions + repo conventions + stable documented Django/DRF APIs
- Frontend date wiring: HIGH for the convert/format flow (official docs fetched this session); LOW only on the `toFirstOfMonth` convenience method (A2, trivial)
- Pitfalls: HIGH — Pitfalls 1, 2, 4, 6, 7 were derived directly from reading the current code, not hypothesized

**Research date:** 2026-07-13
**Valid until:** ~2026-08-13 (stable stack, all versions pinned in-repo; nothing fast-moving in scope)
