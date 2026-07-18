# Phase 10: Net Worth, Valuation & Data Export — Research

**Researched:** 2026-07-18
**Domain:** Cross-cutting financial aggregation (assets − liabilities), append-only historical reconstruction, synchronous CSV/ZIP export — on the existing Django + DRF + PostgreSQL + Valkey + Celery stack.
**Confidence:** HIGH on the backend code grounding (all claims read from real files this session), HIGH on the `@mui/x-charts`/MUI-v9 compatibility (verified against the npm registry), MEDIUM on the reconstruction caching strategy (a design choice, D-07 leaves it to the planner).

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Net worth = **accounts + assets + pending RECEIVED cheques − pending ISSUED cheques − outstanding installment/loan balances**, all converted to `default_currency`. Cheques/installment debt count **only while pending/outstanding** (counting a cashed cheque or paid installment again would double-count what already moved an account balance).
- **D-02:** Net worth is a **derived, on-demand computation over the append-only event history** — NO write-time `NetWorthSnapshot` table as source of truth. Current total and every historical point are computed the **same way**.
- **D-03:** The NETW-02 trend reconstructs each date with the **rates/valuations AS OF that date** (PITFALLS Pitfall 2). A past point never silently changes.
- **D-04:** Reconstruction is exact from existing dated logs for account balances (← transactions), asset prices (← `FxRateSnapshot`), and manual-asset valuations (← `ValuationSnapshot`). This phase **adds minimal forward event-logging** for the two components that lack it: (1) **cheque status-transition dates**, (2) **asset quantity-change log**.
- **D-05:** **Accuracy boundary** — exact from this phase's ship date forward (price legs additionally bounded by FX history). Pre-phase dates use best-available approximation (current quantity assumed; cheque `due_date`/current-status proxy). The trend must surface an **"exact from {date}" boundary** and visually distinguish the approximate region.
- **D-06:** Every component converts to `default_currency`. Current total → latest catalog rate; historical point → rate as of that date from `FxRateSnapshot`. Reuse the assets serializer `FX_SLUG`/`KIND_SLUG` pivot.
- **D-07:** The trend series MAY be cached/materialized for speed, but the **source of truth is on-demand reconstruction**, not a write-time snapshot. Caching strategy is the planner's choice (rebuildable derivative only).
- **D-08:** Export = **ZIP of per-entity CSVs** (`accounts.csv`, `transactions.csv`, `cheques.csv`, `assets.csv`), **UTF-8 with BOM**, every dated row carries **both Gregorian and Jalali** date columns, headers **localized to current UI locale**, money as **raw decimal strings**, **synchronous** download.
- **D-09:** The net-worth screen shows headline total + trend chart + composition breakdown + aggregate stale indicator. The total is **never blanked** — a stale component contributes its last-known value.

### Claude's Discretion
- New endpoint on a new `apps/reporting` app vs extending an existing one; the exact response shape; the reconstruction algorithm (cumulative sums + a single walk over rate history); the caching/materialization choice (D-07).
- Frontend charting approach (already resolved by the approved UI-SPEC → `@mui/x-charts`).
- Exact new-event-log model shapes for D-04 (dedicated fields on Cheque vs a transition-log table; a quantity-change log table vs event rows).
- The "exact from {date}" boundary computation + how the approximate region is annotated.
- Export column sets per entity; whether to include attachment metadata (probably not — bytes live in SeaweedFS).

### Deferred Ideas (OUT OF SCOPE)
- Async/queued CSV export (Celery-generated + download link).
- Exact reconstruction of pre-phase-10 history (inherently unrecoverable; documented approximation).
- Savings goals + spend prediction → Phase 11. Gamification → Phase 12.
- A write-time `NetWorthSnapshot` as source of truth (explicitly rejected).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **NETW-01** | View total net worth across all accounts and assets, converted to default currency | §Net-Worth Formula + §Conversion (reuses the accounting balance annotation + the assets `_value_irr`/`_pivot_to_default` helpers, extracted into a shared valuation module) |
| **NETW-02** | View a historical net-worth trend over time | §Historical Reconstruction Algorithm + §"Exact From" Boundary + the D-04 event-log models (§Event-Log Model Shapes) |
| **EXPORT-01** | Export accounts/transactions/cheques/assets to CSV | §CSV/ZIP Export (in-memory `zipfile` + `csv`, UTF-8-SIG, dual Gregorian/Jalali columns, owner-scoped) |
</phase_requirements>

## Summary

Phase 10 is an **aggregation-and-reconstruction** phase over infrastructure that already exists — there is very little genuinely new machinery, and almost every leg has a direct code precedent to reuse. The account leg reuses the exact `opening_balance + Sum(transactions.amount)` pattern already in `AccountViewSet.get_queryset` / `AccountSerializer.get_current_balance`. The asset leg reuses the `AssetSerializer` value-resolution chain (`_value_irr` → `_pivot_to_default`, keyed by `KIND_SLUG`, staleness via `catalog.catalog_is_stale`) essentially verbatim — the single most valuable action for the planner is to **extract that chain out of `AssetSerializer` into a reusable, as-of-date-parameterized valuation module** so the current total, the historical reconstruction, and the composition breakdown all call one code path. Cheques and installments are simple `values().annotate(Sum)` liability queries over `status='pending'` / unpaid `Occurrence` rows.

The hard part is NETW-02's historical reconstruction (D-02/D-03/D-05). The correct algorithm is **cumulative sums + a single ordered walk over the append-only rate history**, evaluated per date, using each date's *as-of* rate — never today's rate (PITFALLS Pitfall 2, the load-bearing rule for the whole phase). Reconstruction is **exact from the two new forward event logs onward** (D-04) and approximate before them; the trend surfaces an explicit "exact from {date}" boundary. A crucial code-grounded finding: **installment outstanding-at-date needs NO new event log** — the schedule is deterministic from the `RecurringItem` template (`installment_count` × `amount`) and each installment's paid-date is already recoverable from its `Occurrence.transaction.date`. Only cheque transition dates and asset quantity changes lack recoverable history and need the two minimal append-only logs.

The CSV export is a synchronous DRF endpoint building a ZIP in memory (`io.BytesIO` + `zipfile` + `csv`, UTF-8-SIG for the BOM), owner-scoped end-to-end via `.for_user()`, with hardcoded (non-user-controlled) archive member names so there is no path-traversal surface. `@mui/x-charts@^9.10.0` (MIT, community `LineChart` + `ChartsReferenceLine`) is **verified compatible** with the installed `@mui/material@9.2.0` (peer `^7.3.0 || ^9.0.0`, React 19 supported).

**Primary recommendation:** Create a new `apps/reporting` app for the net-worth + trend + export endpoints; extract the asset valuation chain into `apps/assets/valuation.py` as pure, as-of-date-aware functions and call them from both `AssetSerializer` and the reporting aggregator; add two minimal append-only forward logs (a `resolved_on` date on `Cheque`, an `AssetQuantitySnapshot` model); reconstruct the trend on-demand with cumulative sums + a single FX-history walk, deferring any materialized cache until proven necessary.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Net-worth total (NETW-01) | API / Backend (`apps/reporting` aggregator) | Database (per-currency `Sum` annotations) | All conversion arithmetic is server-side (D-06/D-12); the frontend does zero math. DB-side aggregation is the house pattern. |
| Currency/asset valuation | API / Backend (`apps/assets/valuation.py`) | Database (`FxRateSnapshot` reads) | Single place conversion happens (existing `AssetSerializer` discipline); extracted so reporting reuses it. |
| Historical reconstruction (NETW-02) | API / Backend (reporting service) | Database (append-only logs + cumulative sums) | Pure function of the logs at a given date (D-02); needs ordered walks over indexed history. |
| Forward event logging (D-04) | Database + API (models + wired into existing services/transitions) | — | Additive append-only tables/fields; written by the existing cash/pay/edit paths. |
| Aggregate staleness (D-09) | API / Backend (reuse `catalog.catalog_is_stale`) | — | Lift the Phase-9 per-asset stale concept to the aggregate. |
| CSV/ZIP export (EXPORT-01) | API / Backend (streaming/in-memory ZIP) | Database (`.for_user()` reads) | Synchronous server-side generation (D-08); owner-scoped. |
| Trend chart + total display | Frontend Server / Client (React + `@mui/x-charts`) | — | Read-only presentation; consumes pre-converted signed strings. |
| Export download trigger | Client (imperative fetch → Blob) | — | One button; not a cached query. |

## Standard Stack

### Core (already installed — reuse, do not re-add)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Django + DRF | installed | Aggregation viewsets, export endpoint | House framework; `OwnedModelViewSet` gives owner scoping for free `[VERIFIED: backend/apps/core/viewsets.py]` |
| `jdatetime` | installed | Jalali column in the CSV export | Already the sanctioned Jalali boundary util `[VERIFIED: backend/apps/core/dates.py]` |
| Python stdlib `csv`, `zipfile`, `io`, `decimal` | stdlib | In-memory ZIP-of-CSVs, Decimal-only money | No dependency needed; standard approach for synchronous export |
| `@mui/material` / `@mui/icons-material` | 9.2.0 | Screen composition | Installed `[VERIFIED: frontend/package.json]` |
| `@tanstack/react-query` | 5.101.2 | Net-worth + trend query hooks | Installed |

### Supporting (the ONE new dependency)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@mui/x-charts` | **^9.10.0** (latest v9 line) | NETW-02 trend `LineChart` + `ChartsReferenceLine` | The only new npm dependency; approved by the UI-SPEC. Community/**MIT** tier covers everything needed. |

**Version verification (performed this session):**
- `@mui/x-charts@9.10.0` — `license: MIT` `[VERIFIED: npm view @mui/x-charts@9.10.0 license]`
- Peer deps: `@mui/material: ^7.3.0 || ^9.0.0`, `@mui/system: ^7.3.0 || ^9.0.0`, `react: ...|| ^19.0.0` `[VERIFIED: npm view @mui/x-charts peerDependencies]` → **compatible with the installed `@mui/material@9.2.0` and React 19**.
- Runtime dep `@mui/utils: ^9.2.0` matches the installed MUI core exactly `[VERIFIED: npm view @mui/x-charts@9.10.0 dependencies]`.
- `LineChart` and `ChartsReferenceLine` are both in the community (MIT) `@mui/x-charts` package — no Pro license key required `[CITED: mui.com/x/react-charts/ — community vs pro]`.

**Installation:**
```bash
# frontend/
npm install @mui/x-charts@^9.10.0
# backend: no new dependency — csv/zipfile/io/decimal are stdlib; jdatetime already installed
```

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `@mui/x-charts` | Recharts | Different vendor/theming model — needs a bespoke bridge for palette + RTL + Persian-digit formatters (UI-SPEC rejected it). |
| `@mui/x-charts` | Hand-rolled SVG | Re-implements axes/ticks/tooltip/RTL/bidi by hand for the product's core-payoff screen (rejected). |
| New `apps/reporting` app | Extend `apps/accounting` | Net worth is cross-cutting (accounts + assets + cheques + recurring); it does not belong to accounting. A thin new app keeps the boundary clean. **Recommend the new app.** |
| Materialized daily-points cache table | On-demand reconstruction only | D-07 allows a rebuildable cache but the data is single-user/modest; start on-demand, add cache only if profiling demands it. |

## Architecture Patterns

### System Architecture Diagram

```
                          GET /api/reporting/net-worth/           GET /api/reporting/net-worth/trend/?range=…        GET /api/reporting/export/
                                    │                                          │                                              │
                                    ▼                                          ▼                                              ▼
                        ┌───────────────────────┐              ┌──────────────────────────────┐            ┌──────────────────────────────┐
                        │  NetWorthView (owner-  │              │  TrendView (owner-scoped)     │            │  ExportView (owner-scoped,    │
                        │  scoped, IsAuthenticated)│            │  reconstruct over date range  │            │  IsAuthenticated)             │
                        └───────────┬───────────┘              └───────────────┬──────────────┘            └───────────────┬──────────────┘
                                    │  (current, latest rates)                 │  (per-date, AS-OF rates)                   │  (.for_user per entity)
                                    ▼                                          ▼                                              ▼
        ┌──────────────────────────────────────────────────────────────────────────────────────┐        ┌──────────────────────────────┐
        │                        apps/reporting/services.py  (aggregator)                         │        │  csv.writer → StringIO       │
        │  net_worth(user, as_of=None) →  Σ legs → IRR → default_currency                          │        │  utf-8-sig (BOM)             │
        │    ├─ accounts:   Σ(opening + Σ txn.amount ≤ D) per currency  [accounting]               │        │  Gregorian + Jalali cols     │
        │    ├─ price assets: Σ qty@D × rate@D  [assets.valuation]                                  │        │  zipfile.writestr(           │
        │    ├─ manual assets: latest ValuationSnapshot ≤ D  [assets]                               │        │    "accounts.csv", …)        │
        │    ├─ + pending received cheques, − pending issued cheques  [cheques]                     │        └───────────────┬──────────────┘
        │    └─ − outstanding installment principal (schedule − paid≤D)  [recurring]                │                        │
        └───────────────┬──────────────────────────────────────────────────┬───────────────────────┘                        │
                        │ reuses (extracted)                                 │ reads AS-OF                                     │
                        ▼                                                    ▼                                                 ▼
        ┌──────────────────────────────┐                    ┌──────────────────────────────────────┐          HttpResponse(application/zip,
        │ apps/assets/valuation.py     │                    │  APPEND-ONLY history (source of truth) │          Content-Disposition: attachment)
        │  value_irr(asset, as_of)     │                    │  • FxRateSnapshot (rate as-of date)    │
        │  pivot_irr_to(v, cur, as_of) │◀───────────────────│  • ValuationSnapshot (manual, as-of)   │
        │  aggregate_staleness(...)    │                    │  • NEW Cheque.resolved_on (D-04)       │
        └──────────────────────────────┘                    │  • NEW AssetQuantitySnapshot (D-04)    │
                                                             │  • Occurrence.transaction.date (paid)  │
                                                             └──────────────────────────────────────┘
```

Everything flows: request → owner-scoped view → reporting aggregator → shared valuation module + append-only history, evaluated at a given date (`None` = now, a past date = reconstruction). The **same aggregator function** serves the current total and every trend point (D-02).

### Recommended Project Structure
```
backend/apps/
├── reporting/                    # NEW thin app (cross-cutting aggregation + export)
│   ├── services.py               # net_worth(user, as_of=None), reconstruct_trend(user, range)
│   ├── export.py                 # build_export_zip(user, locale) -> bytes
│   ├── views.py                  # NetWorthView, TrendView, ExportView (APIViews, owner-scoped)
│   ├── serializers.py            # response shaping (signed decimal strings)
│   └── tests/
├── assets/
│   ├── valuation.py              # NEW: value_irr / pivot_irr_to / staleness, extracted from AssetSerializer
│   └── models.py                 # + AssetQuantitySnapshot (append-only, owner-scoped)
├── cheques/
│   └── models.py                 # + Cheque.resolved_on (DateField, null) wired into cash/bounce/cancel
```
Frontend: a new `src/features/networth/` page + `src/features/networth/api/` query hooks; a nav item; reuse `src/lib/money/formatMoney.ts`, `src/lib/date/apiDate.ts`, `src/lib/api/useUserSettings.ts`, `src/features/assets/StalePriceBadge`.

### Pattern 1: Net-worth formula (NETW-01, D-01/D-06)
**What:** `net_worth = accounts + price_assets + manual_assets + pending_received_cheques − pending_issued_cheques − outstanding_installment_principal`, every leg pivoted through IRR then to `default_currency`.
**When to use:** the current total and (with `as_of=D`) each trend point.

```python
# Source: derived from backend/apps/accounting/viewsets.py (account balance annotation)
#         + backend/apps/assets/serializers.py (_value_irr / _pivot_to_default)  [VERIFIED]
def net_worth(user, as_of=None):
    total_irr = Decimal("0")
    # 1) ACCOUNTS — reuse opening_balance + Σ(txn.amount); group per currency, then → IRR
    txn = Transaction.objects.for_user(user)
    if as_of is not None:
        txn = txn.filter(date__lte=as_of)
    per_ccy = (Account.objects.for_user(user)
               .values("currency")
               .annotate(opening=Sum("opening_balance")))          # baseline
    deltas = (txn.values("account__currency")
                 .annotate(s=Sum("amount")))                        # signed → one Sum
    for ccy, bal in combine(per_ccy, deltas):
        total_irr += to_irr(bal, ccy, as_of)                        # rate AS OF D (D-06)
    # 2) ASSETS — reuse the extracted valuation module (price-kinds + manual)
    for asset in Asset.objects.for_user(user).prefetch_related("valuations"):
        total_irr += valuation.value_irr(asset, as_of=as_of) or 0   # ASSET-06 degrade → None→0
    # 3) CHEQUES — pending only; received +, issued − (D-01)
    for row in (Cheque.objects.for_user(user)
                .filter(pending_as_of(as_of))                       # status/ resolved_on (D-04)
                .values("direction", "currency").annotate(s=Sum("amount"))):
        sign = +1 if row["direction"] == "received" else -1
        total_irr += sign * to_irr(row["s"], row["currency"], as_of)
    # 4) INSTALLMENTS — outstanding principal (deterministic schedule − paid ≤ D)
    total_irr -= outstanding_installment_irr(user, as_of)
    return valuation.pivot_irr_to(total_irr, user.settings.default_currency, as_of)
```

**Efficiency:** the current total is a handful of `values().annotate(Sum)` queries (Pitfall "recompute net worth live" is mitigated by DB-side aggregation) plus one Python loop over the (few) assets. Currencies are ≤4 (`CURRENCY_CHOICES`), so conversion is a constant number of catalog lookups.

### Pattern 2: Historical reconstruction (NETW-02, D-02/D-03) — cumulative sums + single rate-history walk
**What:** compute net worth at each date over a range by replaying append-only logs with the *as-of* rate.
**When to use:** the trend endpoint.
**How to avoid O(days × entities × queries):**
1. **Account balances:** one query for per-currency daily deltas `txn.values("date","account__currency").annotate(Sum("amount"))`, then a forward cumulative sum over the date axis (a running dict per currency). Add the constant per-currency `opening_balance` baseline once.
2. **FX/price as-of:** pull each needed symbol's `FxRateSnapshot` history once, ordered by `fetched_at`; advance a pointer as the date `D` marches forward (merge-walk), so each date reads the current as-of rate in O(1) amortized — never a query per date.
3. **Manual assets:** pull each asset's `ValuationSnapshot` list once (append-only, `as_of_date` ordered); same pointer walk.
4. **Asset quantity as-of:** from the new `AssetQuantitySnapshot` log (pointer walk); pre-log dates fall back to current `Asset.quantity` (approximate).
5. **Cheque pending set as-of:** `pending_as_of(D)` = `created_at.date() ≤ D AND (resolved_on IS NULL OR resolved_on > D)`; pre-log dates fall back to `due_date`/current-status proxy (approximate).
6. **Installments:** deterministic schedule from the template minus payments with `transaction.date ≤ D` (exact — see Finding below).

```python
# Snapshot-at-write-time discipline (Pitfall 2): a past point reads THAT date's rate.
def rate_as_of(symbol, slug, D):
    return (FxRateSnapshot.objects
            .filter(source__slug=slug, symbol=symbol, fetched_at__date__lte=D)
            .order_by("-fetched_at", "-id").first())   # never today's rate for a past D
```

**Granularity:** daily points are fine for single-user/modest data. If a range is very wide (`All`), down-sample to weekly/monthly buckets (mirrors the PITFALLS "unbounded price-history / downsampling" performance note). Flag as a discretion refinement, non-blocking.

### Pattern 3: "Exact from {date}" boundary (D-05)
**What:** the trend labels each point `approximate: bool` and returns a single `exact_from` ISO date.
**Computation:** `exact_from = max(cheque_log_start, asset_qty_log_start)` — both equal the date the D-04 migrations/first-writes begin (this phase's ship date). Price-dependent legs are *additionally* bounded by the earliest `FxRateSnapshot.fetched_at` per symbol, but in practice FX history predates the new logs, so `exact_from ≈ phase-ship date`. A point is `approximate=True` when `date < exact_from`.
**Recoverable-history nuance:** cashed cheques' resolved date **is** recoverable from `cheque.transaction.date` (the cash service links it) — backfill `resolved_on` from that in the migration to push some cheque history into the exact region. Bounced/cancelled cheques with no linked transaction have no recoverable date (documented approximation, D-05).

### Anti-Patterns to Avoid
- **Joining live "current rate" for a historical point.** Always `rate_as_of(D)` from `FxRateSnapshot` (Pitfall 2). A past trend point must be byte-stable across re-views.
- **A write-time `NetWorthSnapshot` as source of truth.** Explicitly rejected (D-02). A rebuildable cache table is allowed; an authoritative write-time snapshot is not.
- **Blanking the total when a component is stale.** The total always sums last-known values; surface staleness via the aggregate badge (D-09, Pitfall 5).
- **Any `float` in the sum/convert chain.** Decimal end-to-end; wire money as strings (Pitfall 1). The assets serializer's `money_str` is the reference stringifier `[VERIFIED: backend/apps/assets/serializers.py]`.
- **`.objects.all()` anywhere in the aggregator or export.** Every user-owned read goes through `.for_user()` (Pitfall 7). The shared catalog (`PriceSource`/`FxRateSnapshot`/`TseInstrument`) is the only unscoped read and holds no user data.
- **User-controlled ZIP member names or filesystem paths.** Archive names are hardcoded constants (`accounts.csv`, …) written via `zipfile.writestr` — no path traversal.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Asset value resolution + IRR pivot + staleness | A second copy in `apps/reporting` | **Extract** `AssetSerializer._value_irr`/`_pivot_to_default`/`_value_source_symbols` into `apps/assets/valuation.py` and call from both | The logic (ASSET-06 degrade, tse `ignore_age`, per-symbol staleness) is subtle and already correct; two copies will diverge `[VERIFIED: backend/apps/assets/serializers.py]` |
| Account current balance | A new balance query | Reuse `opening_balance + Sum(transactions.amount)` (signed → one Sum) | Already the canonical Phase-4 pattern `[VERIFIED: backend/apps/accounting/viewsets.py]` |
| Rate as-of a date | Custom rate table | `FxRateSnapshot` filtered `fetched_at__date__lte=D`, latest first | Append-only, "any past date's rate is reconstructable" by design `[VERIFIED: backend/apps/assets/models.py]` |
| Staleness threshold logic | New stale rule | `catalog.catalog_is_stale(...)` (handles missing/never-fetched/failed/age + tse market-hours) | Phase-9 concept lifted to aggregate `[VERIFIED: backend/apps/assets/catalog.py]` |
| Jalali export column | Manual month arithmetic | `apps/core/dates.gregorian_to_jalali_str` | The sanctioned boundary util; leap-year-safe `[VERIFIED: backend/apps/core/dates.py]` |
| ZIP-of-CSVs | Custom archive/format code | stdlib `zipfile` + `csv` + `io.BytesIO/StringIO`, `encoding="utf-8-sig"` for the BOM | Stdlib is the standard synchronous-export approach; UTF-8-SIG is exactly the Excel-Persian BOM |
| Line chart | Hand-rolled SVG / second chart lib | `@mui/x-charts` `LineChart` + `ChartsReferenceLine` | In-family, MIT, RTL/Persian-digit via `valueFormatter` (UI-SPEC) |
| Installment paid-dates history | A new payment-log model | `Occurrence.transaction.date` (already links the ledger row) | Paid-date is already recoverable — no new log needed (see Finding) |

**Key insight:** ~80% of this phase is *reuse via extraction*, not new construction. The only genuinely new persistence is the two D-04 forward logs; the only new dependency is `@mui/x-charts`.

## Runtime State Inventory (rename/refactor — N/A) 

Not a rename/refactor phase. **No runtime-state inventory required.** The additive schema changes (a nullable `Cheque.resolved_on`, a new `AssetQuantitySnapshot` table) are covered under §Event-Log Model Shapes with their migration + backfill notes.

## Event-Log Model Shapes (D-04) — recommendations

### (a) Cheque status-transition date — RECOMMEND a single `resolved_on` DateField
The Cheque FSM is **terminal**: `pending` → exactly one of `cashed`/`bounced`/`cancelled`, and `status` already records *which* `[VERIFIED: backend/apps/cheques/models.py]`. So a single date field suffices; three separate fields (`cashed_on`/`bounced_on`/`cancelled_on`) are redundant with `status`.

```python
# backend/apps/cheques/models.py  (additive, nullable — no data migration pain)
resolved_on = models.DateField(null=True, blank=True, db_index=True)  # Gregorian; set on the pending→terminal transition
```

Wire it in:
- **`cash_cheque` service** (`backend/apps/cheques/services.py`): set `cheque.resolved_on = date` (the same confirmed ledger date it already passes to the Transaction) before `cheque.save()`.
- **bounce / cancel viewset actions**: set `resolved_on` to the action date (accept an optional date, default `date.today()`), since those transitions have no linked transaction.
- **Reconstruction read:** `pending_as_of(D)` = `created_at__date__lte=D AND (resolved_on__isnull=True OR resolved_on__gt=D)`.
- **Migration backfill:** for existing `cashed` cheques set `resolved_on = transaction.date` (recoverable!); for existing `bounced`/`cancelled` with no transaction, leave null (best-effort → `updated_at.date()` optional) — these are the documented pre-boundary approximations (D-05).

*(Alternative — a dedicated `ChequeTransition` log table — is over-engineered for a terminal single-transition FSM; recommend against it.)*

### (b) Asset quantity-change log — RECOMMEND an append-only `AssetQuantitySnapshot` (mirror `ValuationSnapshot`)
`Asset.quantity` is a single mutable field `[VERIFIED: backend/apps/assets/models.py]`. Add an append-only, owner-scoped, dated absolute-quantity log that mirrors the existing `ValuationSnapshot` shape exactly (D-11 precedent):

```python
# backend/apps/assets/models.py
class AssetQuantitySnapshot(OwnedModel):
    asset = models.ForeignKey(Asset, on_delete=models.CASCADE, related_name="quantity_snapshots")
    quantity = models.DecimalField(max_digits=30, decimal_places=8)  # absolute holding, matches Asset.quantity
    as_of_date = models.DateField(db_index=True)                     # Gregorian
    class Meta:
        ordering = ["-as_of_date", "-id"]
```

- **Write path:** append a row on price-kind asset create and on any quantity edit (in `AssetSerializer.create`/`update`).
- **Reconstruction read:** quantity as-of D = latest snapshot with `as_of_date ≤ D`; pre-log dates fall back to current `Asset.quantity` (approximate, D-05).
- **Migration backfill:** seed one snapshot per existing price-kind asset at `created_at.date()` with its current quantity (best-effort baseline for the approximate region).
- **Absolute vs delta:** absolute (like `ValuationSnapshot`) is simpler and directly readable; recommend it over a signed-delta log.

## Installment Outstanding-at-Date — Finding (Q4)

**Finding: outstanding installment balance at a past date IS exactly reconstructable from existing data — NO new event log is required for installments.** `[VERIFIED: backend/apps/recurring/models.py + services.py]`

Evidence:
1. **Materialized per-period rows exist.** `Occurrence` rows carry `due_date`, `expected_amount`, `status`, and a `transaction` OneToOne link. `pay_occurrence` sets `occurrence.transaction` to a real ledger `Transaction` and flips status to `paid` — so **each installment's paid-date is recoverable as `occurrence.transaction.date`** (exact, no new log).
2. **The full schedule is deterministic.** For a fixed-term installment (`kind='installment'` with non-null `installment_count`), the total principal is `installment_count × amount`; the number paid as-of D = occurrences with `transaction.date ≤ D`. So `outstanding_at(D) = amount × (installment_count − paid_count_as_of_D)` — exact even for future periods not yet materialized (`Occurrence` is only rolled forward monthly by the beat task, but the template already defines the whole schedule).

Scope rules (state explicitly in the plan):
- **Only `kind='installment'` counts as debt** (D-01 "installment/loan balances"). `kind='bill'` (open-ended recurring expenses like electricity) is **not** a liability — exclude it.
- **Only fixed-term installments** (`installment_count` non-null) have a computable principal. Open-ended `installment` items with null count behave like bills → exclude from the debt leg.
- **Net-worth neutrality of paying:** paying an installment creates an expense ledger `Transaction` (reduces the account leg) *and* removes it from outstanding (reduces the liability) — net ≈ zero, which is the D-01 double-count avoidance. Same neutrality holds for cashing a cheque.

**One approximation caveat (LOW risk):** the `RecurringItem` template is mutable (`amount`/`installment_count`/`end_date` can be edited) and there is no template-edit history. If the user edits an installment mid-life, historical reconstruction uses the *current* template values for past dates. Given single-user/modest data and rare template edits, accept this as a documented approximation rather than adding a template-history log. `[ASSUMED — template edits are rare; confirm with user if installment terms are frequently renegotiated]`

## Conversion (D-06) — how the pivot works

- IRR is the catalog quote currency (`PriceSource.quote_currency` default `IRR`). Everything pivots through IRR.
- **To IRR:** `amount × latest_rate(FX_SLUG, ccy)` for account/cheque currencies; price-kind assets use `quantity × latest_rate(KIND_SLUG[kind], symbol)` (gold/crypto/tse are quoted directly in IRR). IRR passes through as ×1.
- **IRR → default_currency:** divide by `latest_rate(FX_SLUG, default_currency)`; identity when default is IRR. This is exactly `AssetSerializer._pivot_to_default` `[VERIFIED: backend/apps/assets/serializers.py]`.
- **Historical:** swap `latest_rate` for `rate_as_of(symbol, slug, D)` (`FxRateSnapshot.fetched_at__date__lte=D`, newest first). The extracted valuation functions take an `as_of=None` parameter that toggles between the two.
- **Aggregate `is_stale` / `last_successful_fetch_at`:** union the source triples across every leg (each non-IRR account currency, each price-kind asset symbol, each manual-snapshot currency, plus the `default_currency` FX pivot); `is_stale = any(catalog_is_stale(...))`, `last_successful_fetch_at = min(...)`. This is `AssetSerializer._value_source_symbols` lifted to the aggregate `[VERIFIED]`.

## Endpoint Shapes (recommended)

```
GET /api/reporting/net-worth/                → 200
{
  "default_currency": "IRR",
  "total": "-125000000",                       // signed decimal string
  "is_stale": true,
  "last_successful_fetch_at": "2026-07-17T09:00:00Z" | null,
  "breakdown": [                               // signed decomposition (D-09)
    {"key": "accounts",           "amount": "480000000"},
    {"key": "currency",           "amount": "90000000"},
    {"key": "gold",               "amount": "60000000"},
    {"key": "crypto",             "amount": "0"},
    {"key": "tse",                "amount": "12000000"},
    {"key": "manual",             "amount": "300000000"},
    {"key": "chequesReceivable",  "amount": "40000000"},
    {"key": "chequesPayable",     "amount": "-70000000"},
    {"key": "installmentDebt",    "amount": "-1037000000"}
  ]
}

GET /api/reporting/net-worth/trend/?range=1m|3m|6m|1y|all  → 200
{
  "default_currency": "IRR",
  "exact_from": "2026-07-18",                  // ISO date | null
  "points": [
    {"date": "2026-01-01", "value": "…", "approximate": true},
    {"date": "2026-07-18", "value": "…", "approximate": false}
  ]
}

GET /api/reporting/export/                     → 200 application/zip
Content-Disposition: attachment; filename="expenditure-export-2026-07-18.zip"
```

All three: `IsAuthenticated`, owner-scoped, signed decimal strings, Gregorian ISO on the wire (UI localizes). Register under `backend/api/urls.py` as literal paths (mirror the `upcoming/` precedent) `[VERIFIED: backend/api/urls.py]`.

## CSV/ZIP Export (EXPORT-01, D-08)

```python
# Source: stdlib pattern — csv + zipfile + io, UTF-8-SIG for the Excel-Persian BOM
def build_export_zip(user, locale) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for member, rows, headers in _entity_datasets(user, locale):  # .for_user() each
            s = io.StringIO()
            w = csv.writer(s)
            w.writerow(headers)                    # localized to `locale`
            for r in rows:
                w.writerow(r)                       # money = str(Decimal); dates = both cols
            zf.writestr(member, s.getvalue().encode("utf-8-sig"))  # BOM; member is a CONSTANT
    return buf.getvalue()
# HttpResponse(build_export_zip(...), content_type="application/zip")
# resp["Content-Disposition"] = 'attachment; filename="expenditure-export-YYYY-MM-DD.zip"'
```

Requirements mapping:
- **UTF-8 BOM:** `.encode("utf-8-sig")` per CSV (Excel-Persian renders correctly).
- **Dual date columns:** every dated row writes `date.isoformat()` AND `gregorian_to_jalali_str(date)`.
- **Localized headers:** `locale = user.settings.locale`; a per-locale header dict (en/fa). ZWNJ preserved in Persian headers.
- **Raw decimal money:** `str(Decimal)` — no thousands separators, no currency symbol (re-import friendly).
- **Owner-scoped:** `Account/Transaction/Cheque/Asset.objects.for_user(user)`.
- **Columns (recommended):** accounts (name, currency, opening_balance, current_balance, is_archived, created_g, created_j); transactions (date_g, date_j, kind, account, category, income_source, amount, note); cheques (direction, counterparty, amount, currency, due_date_g, due_date_j, status, resolved_on_g/j, bank_name, cheque_number); assets (kind, name, symbol, quantity, value_irr, value_default, cost_basis, cost_currency). **Attachment bytes are NOT included** (they live in SeaweedFS; include at most a count/metadata — probably omit, per discretion).
- **Memory:** single-user modest data → in-memory `BytesIO` is fine (D-08). Async/streaming for large datasets is explicitly deferred.
- **Path traversal:** member names are hardcoded constants, never derived from user input.

## Frontend Integration (@mui/x-charts)

- **Version:** `@mui/x-charts@^9.10.0` (verified peer-compatible with `@mui/material@9.2.0` + React 19; MIT).
- **Chart:** `LineChart` in a fixed-height `Box`. X-axis = band/point scale of pre-formatted `calendar_pref` date strings (or numeric time + `valueFormatter` → `apiToDateObject`), chronological oldest→newest even under RTL (set axis data order explicitly). Y-axis `valueFormatter` → `formatMoney`; add `ChartsReferenceLine` at `y=0`.
- **Approximate region:** two-segment series split at `exact_from` — pre-boundary dashed + ~0.5 opacity (`strokeDasharray` via `sx`), post-boundary solid; a vertical `ChartsReferenceLine` at `exact_from`; caption + "Approximate" tooltip tag.
- **Persian digits:** every axis/tooltip numeral routes through `valueFormatter` → `formatMoney`/`toPersianDigits`; never raw `toLocaleString('fa-IR')` (PITFALLS 8.4).
- **Negative total:** `formatMoney` renders the `−` inside a `<bdi>`-wrapped internally-LTR run; Attention color only when `< 0`.
- **Hooks:** TanStack Query `useQuery` for net-worth + trend (cite `src/lib/api/useUserSettings.ts` for the `default_currency`/`calendar_pref` pivot). Export is **imperative** on button click (`fetch` → `res.blob()` → object-URL download), not a `useQuery`.
- **Reused utils (verified present):** `src/lib/money/formatMoney.ts`, `src/lib/date/apiDate.ts`, `src/lib/api/useUserSettings.ts`, `src/features/assets/StalePriceBadge` `[VERIFIED: frontend grep]`.

## Common Pitfalls

### Pitfall 1: A past trend point silently changes when a new rate is ingested
**What goes wrong:** reconstruction uses `latest_rate` (today's) instead of `rate_as_of(D)`. **Why:** it's the path of least resistance and looks right in a demo. **Avoid:** `FxRateSnapshot.filter(fetched_at__date__lte=D)` for every price/currency lookup in the historical path (PITFALLS Pitfall 2). **Warning sign:** the trend redraws differently after a Celery price refresh.

### Pitfall 2: Double-counting a cheque/installment against the account leg
**What goes wrong:** counting a cashed cheque or paid installment as *both* a moved account balance *and* a still-outstanding liability. **Avoid:** liabilities count **only while pending/outstanding** — `status='pending'` for cheques, unpaid installments for debt (D-01). Paying is net-worth-neutral by construction. **Warning sign:** net worth jumps when a cheque is cashed.

### Pitfall 3: Cross-tenant leak in the aggregate or the export
**What goes wrong:** an `.objects.all()` (or an unscoped subquery) slips into the aggregator or an export dataset — invisible with one user (Pitfall 7). **Avoid:** `.for_user()` on every user-owned read; a two-user isolation test for each endpoint. **Warning sign:** export size or total changes when a second user has data.

### Pitfall 4: `float` contamination in the sum/convert chain
**What goes wrong:** a `Decimal / Decimal` that hits Python `float`, or `Number()` on the frontend. **Avoid:** Decimal-only server-side; strings on the wire; reuse `money_str` for stringification (PITFALLS Pitfall 1). **Warning sign:** a total that differs by fractions between backend and any client-side re-sum.

### Pitfall 5: Blanking the total when a component is stale
**What goes wrong:** a stale/never-fetched rate makes a leg `None` and the whole total renders blank. **Avoid:** degrade a missing figure to its last-known value (ASSET-06); `None → 0` contribution is wrong for a priced asset — prefer last-known via `catalog.latest_rate` (which returns the last snapshot even when stale) and flag `is_stale`. The total is **never blanked** (D-09). **Warning sign:** the hero total disappears on a stale day.

### Pitfall 6: Django strips `Meta.ordering` from aggregated querysets
**What goes wrong:** `.values().annotate(Sum)` leaks the model's `Meta.ordering` fields into `GROUP BY`, corrupting the aggregation (the exact mechanism already handled in `AccountViewSet`/`summary`). **Avoid:** an explicit `.order_by(...)` after every `.values().annotate()` in the aggregator `[VERIFIED: backend/apps/accounting/viewsets.py]`. **Warning sign:** per-currency sums split into unexpected extra rows.

### Pitfall 7: `jdatetime.date` is not a `datetime.date`
**What goes wrong:** an `isinstance(x, datetime.date)` check or a DB write receives a Jalali object. **Avoid:** Jalali strings exist ONLY at the export boundary via `gregorian_to_jalali_str`; never store or compute with them (PITFALLS Pitfall 4) `[VERIFIED: backend/apps/core/dates.py]`.

## Code Examples

### Extracting the valuation chain (the central refactor)
```python
# backend/apps/assets/valuation.py  (NEW — pure functions, as-of aware)
# Source: extracted from backend/apps/assets/serializers.py  [VERIFIED]
def value_irr(asset, as_of=None):
    if asset.kind in PRICE_KINDS:
        if asset.quantity is None: return None
        qty = quantity_as_of(asset, as_of) if as_of else asset.quantity
        rate = _rate(asset.symbol, KIND_SLUG[asset.kind], as_of)
        return None if rate is None else qty * rate
    snap = valuation_as_of(asset, as_of)               # latest ValuationSnapshot ≤ D
    if snap is None: return None
    rate = _rate(snap.currency, FX_SLUG, as_of)
    return None if rate is None else snap.value * rate

def _rate(symbol, slug, as_of):
    if not symbol or symbol == "IRR": return Decimal(1)
    if as_of is None: return catalog.latest_rate(slug=slug, symbol=symbol)
    snap = (FxRateSnapshot.objects.filter(source__slug=slug, symbol=symbol,
            fetched_at__date__lte=as_of).order_by("-fetched_at", "-id").first())
    return snap.rate if snap else None
```
`AssetSerializer` then delegates its method fields to this module (no behavior change), and `apps/reporting` imports the same functions — one code path for current + historical.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Live-join "current rate" for reports | Snapshot/append-only rate history + as-of reconstruction | Established since Phase 8 (`FxRateSnapshot`) | The whole NETW-02 approach is the natural extension, not a new paradigm |
| Value logic inside `AssetSerializer` | Extracted `apps/assets/valuation.py` reused by reporting | This phase | Prevents divergent duplicate valuation code |
| MUI X charts pinned to MUI v5/v6 peers | `@mui/x-charts@9.x` peers `@mui/material ^7.3.0 || ^9.0.0` | v9 line | Compatible with the installed 9.2.0; no core upgrade needed |

**Deprecated/outdated:** none relevant. `@mui/x-charts` v7/v8 lines exist but v9.10.0 is the current `latest` and the right pin for MUI v9.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Installment template edits (`amount`/`installment_count`) are rare, so reconstructing past outstanding with current template values is an acceptable approximation | Installment Finding (Q4) | If terms are frequently renegotiated, historical debt points drift; would need a template-history log |
| A2 | Only `kind='installment'` with non-null `installment_count` is "debt"; `bill` and open-ended items are excluded from the liability leg | Net-Worth Formula / Q4 | If the user considers open-ended obligations as debt, the total under-counts liabilities — a scope confirmation, not a code risk |
| A3 | Daily granularity for the trend is adequate for single-user/modest data (down-sample only very wide ranges) | Reconstruction Pattern 2 | If history grows large, wide-range reconstruction could be slow; mitigated by the D-07 cache option |
| A4 | `exact_from ≈ phase-ship date` because FX history predates the new D-04 logs | "Exact From" Boundary | If a symbol's FX history starts *after* ship for some asset, that leg's exact boundary is later — handle per-symbol, minor |
| A5 | Backfilling `Cheque.resolved_on` from `transaction.date` for existing cashed cheques is acceptable (their linked ledger date == cash date) | Event-Log Shapes (a) | Slight if a cash date was edited post-hoc; negligible |

**These are the decisions the planner/discuss-phase should confirm before locking** — chiefly A2 (what counts as debt) and A1 (installment template mutability).

## Open Questions (RESOLVED)

*All resolved into concrete plan choices: Q1 (trend cache) → DEFER, on-demand is the source of truth (D-07; 10-03/10-04). Q2 (wide-range down-sampling) → daily ≤6 months, weekly beyond (10-04). Q3 (bounced/cancelled pre-boundary treatment) → leave `resolved_on` null for pre-phase transitions, approximate region flagged (10-02/10-04). A1 (mutable installment template — no edit history) and A2 (only `kind='installment'` with a fixed count counts as debt, open-ended bills excluded) → accepted per D-01 (10-03).*

1. **Materialized trend cache (D-07) — build now or defer?**
   - Known: on-demand reconstruction is the source of truth; a rebuildable cache is permitted.
   - Unclear: whether single-user data volume justifies the extra table/rebuild task now.
   - Recommendation: **defer** — ship on-demand; add a `NetWorthDailyPoint` rebuildable cache (Celery/mgmt-command populated) only if the trend endpoint profiles slow. Non-blocking.

2. **Down-sampling wide ranges (`All`).**
   - Known: daily points are fine for narrow ranges.
   - Unclear: the point-count ceiling before the chart/endpoint feels heavy.
   - Recommendation: down-sample `All`/`1Y` to weekly/monthly buckets server-side; keep `1M`/`3M` daily. Non-blocking refinement.

3. **Bounced/cancelled cheque pre-boundary treatment.**
   - Known: their transition date is unrecoverable (no linked transaction).
   - Recommendation: treat as approximate before `exact_from` (use `due_date`/current-status proxy), or optionally seed `resolved_on = updated_at.date()` as a best-effort. Document either way (D-05).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `jdatetime` | CSV Jalali column | ✓ | installed | — |
| Python `csv`/`zipfile`/`io`/`decimal` | Export | ✓ | stdlib | — |
| `@mui/material` / `@mui/icons-material` | Screen | ✓ | 9.2.0 | — |
| `@mui/x-charts` | NETW-02 trend | ✗ (to add) | ^9.10.0 (verified compatible) | none needed — single `npm install` |
| `@tanstack/react-query` | Query hooks | ✓ | 5.101.2 | — |
| Docker stack (Postgres/Valkey/Celery/backend/frontend) | Everything | ✓ (per env: running/healthy) | — | — |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** `@mui/x-charts` is the only add and is a straightforward install (verified registry availability + compatibility).

## Validation Architecture

> `workflow.nyquist_validation: true` in `.planning/config.json` — this section is REQUIRED. `[VERIFIED: .planning/config.json]`

### Test Framework
| Property | Value |
|----------|-------|
| Backend framework | pytest + `pytest-django` (existing `backend/apps/*/tests/` suites) |
| Frontend framework | Vitest 4.1.10 + Testing Library (`frontend/package.json` `"test": "vitest run"`) |
| Backend quick run | `docker compose exec backend pytest apps/reporting -x -q` |
| Backend full suite | `docker compose exec backend pytest` |
| Frontend quick run | `docker compose exec frontend npx vitest run src/features/networth` |
| Frontend full suite | `docker compose exec frontend npm test` |

### Phase Requirements → Test Map (each load-bearing truth → automated check → failure mode caught)
| Req | Load-bearing truth | Test type | Automated command | Failure mode caught | File |
|-----|--------------------|-----------|-------------------|---------------------|------|
| NETW-01 | Total = accounts + assets + received − issued cheques − installment debt, → default_currency | unit | `pytest apps/reporting/tests/test_net_worth.py::test_full_formula -x` | Wrong leg sign / missing leg / no conversion | ❌ Wave 0 |
| NETW-01 | Multi-currency legs convert via catalog (Decimal-only) | unit | `pytest .../test_net_worth.py::test_multicurrency_pivot -x` | float contamination / blended cross-currency total | ❌ Wave 0 |
| NETW-01 | Paying a cheque/installment is net-worth-neutral (no double count) | unit | `pytest .../test_net_worth.py::test_no_double_count -x` | Double-counting liability + account move | ❌ Wave 0 |
| NETW-01 | Aggregate `is_stale`/`last_successful_fetch_at` derived from union of sources; total never blanked | unit | `pytest .../test_net_worth.py::test_aggregate_stale_not_blanked -x` | Total blanked on stale day (Pitfall 5) | ❌ Wave 0 |
| NETW-02 | A past trend point is byte-stable after a new rate is ingested (Pitfall 2) | unit | `pytest apps/reporting/tests/test_trend.py::test_past_point_stable_after_new_rate -x` | Live-rate join corrupting history | ❌ Wave 0 |
| NETW-02 | `approximate` flag + `exact_from` boundary correct across the log-start date | unit | `pytest .../test_trend.py::test_exact_from_boundary -x` | Approximate region presented as authoritative | ❌ Wave 0 |
| NETW-02 | Reconstruction uses cumulative sums + as-of rates, not O(days×queries) | unit | `pytest .../test_trend.py::test_reconstruction_query_count -x` (assertNumQueries) | Per-date query blow-up | ❌ Wave 0 |
| NETW-02 | Installment outstanding-at-D = schedule − payments(txn.date ≤ D) | unit | `pytest .../test_trend.py::test_installment_outstanding_asof -x` | Wrong historical debt | ❌ Wave 0 |
| NETW-02 | Cheque pending-as-of via `resolved_on` (D-04) | unit | `pytest apps/cheques/tests/test_resolved_on.py -x` | Cashed cheque still counted as pending historically | ❌ Wave 0 |
| NETW-02 | Asset quantity-as-of via `AssetQuantitySnapshot` (D-04) | unit | `pytest apps/assets/tests/test_quantity_snapshot.py -x` | Quantity change not reflected historically | ❌ Wave 0 |
| EXPORT-01 | ZIP contains 4 CSVs, UTF-8 BOM, dual Gregorian+Jalali columns, raw decimals | unit | `pytest apps/reporting/tests/test_export.py::test_zip_shape -x` | Missing BOM (Excel-Persian broken) / missing Jalali col / formatted money | ❌ Wave 0 |
| EXPORT-01 | Localized headers per `settings.locale` | unit | `pytest .../test_export.py::test_localized_headers -x` | Wrong-locale headers | ❌ Wave 0 |
| Security | Net-worth + trend + export are owner-scoped (two-user isolation) | integration | `pytest apps/reporting/tests/test_isolation.py -x` | Cross-tenant leak (Pitfall 7) | ❌ Wave 0 |
| Security | Export requires auth; unauthenticated → 401/403 | integration | `pytest .../test_export.py::test_requires_auth -x` | Unauthenticated data exfil | ❌ Wave 0 |
| UI | Trend renders dashed approximate segment + y=0 ref line; negative total in Attention | component | `npx vitest run src/features/networth/Trend.test.tsx` | Approximate region indistinguishable / clamped negatives | ❌ Wave 0 |
| UI | Export button: loading state + Blob download + snackbar feedback | component | `npx vitest run src/features/networth/ExportButton.test.tsx` | Broken download UX | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** the relevant quick-run (`pytest apps/reporting -x -q` or the feature vitest).
- **Per wave merge:** full backend suite + full frontend suite.
- **Phase gate:** both suites green before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `apps/reporting/tests/test_net_worth.py` — NETW-01 formula, multicurrency, no-double-count, aggregate stale.
- [ ] `apps/reporting/tests/test_trend.py` — NETW-02 stability, boundary, query-count, installment as-of.
- [ ] `apps/reporting/tests/test_export.py` — EXPORT-01 ZIP shape, BOM, dual dates, localized headers, auth.
- [ ] `apps/reporting/tests/test_isolation.py` — two-user isolation for all three endpoints.
- [ ] `apps/cheques/tests/test_resolved_on.py` — D-04 cheque transition-date logging + backfill.
- [ ] `apps/assets/tests/test_quantity_snapshot.py` — D-04 quantity log + as-of read.
- [ ] `apps/assets/tests/test_valuation_module.py` — extracted valuation parity with `AssetSerializer`.
- [ ] `frontend/src/features/networth/*.test.tsx` — trend rendering, negative total, export button.
- [ ] Framework install: `npm install @mui/x-charts@^9.10.0` (frontend).

## Security Domain

> `security_enforcement` enabled (ASVS L1). This phase's aggregate + export are the two highest-risk surfaces.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V1/V2 Authentication | yes | `IsAuthenticated` on all three endpoints (net-worth, trend, export) |
| V4 Access Control (IDOR / tenant isolation) | **yes (critical)** | `.for_user()` on every user-owned read; the aggregate and every export dataset owner-scoped end-to-end; two-user isolation tests (Pitfall 7) |
| V5 Input Validation | yes | `range` param whitelisted (`1m/3m/6m/1y/all`); any date parse → 400 not 500; no user input in ZIP member names |
| V6 Cryptography | no | No new crypto; never hand-roll |
| V12 Files/Resources | yes | ZIP built in memory; member names are **hardcoded constants** (no path traversal); `Content-Disposition: attachment`; synchronous, bounded by single-user data |

### Known Threat Patterns for this phase
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cross-tenant leak in the net-worth aggregate or trend | Information Disclosure | `.for_user()` on every leg; only the shared price catalog is unscoped (no user data); two-user isolation test |
| Export as a data-exfil surface | Information Disclosure | Auth required + owner-scoped every entity; the ZIP contains only the requesting user's rows |
| Path traversal via export archive naming | Tampering | Hardcoded member names via `zipfile.writestr`; never a filesystem path or user string |
| Unbounded reconstruction DoS | Denial of Service | `range` whitelist bounds the date span; down-sample wide ranges; synchronous export bounded by modest single-user data |
| float rounding corrupting a financial figure | Tampering (integrity) | Decimal-only; strings on the wire (Pitfall 1) |
| IDOR on any entity in the export | Elevation / Info Disclosure | `.for_user()` (structural via `OwnedManager`); FKs never trusted from input on these read-only endpoints |

## Sources

### Primary (HIGH confidence)
- Codebase (read this session): `backend/apps/accounting/{models,serializers,viewsets,filters}.py`, `backend/apps/assets/{models,serializers,catalog}.py`, `backend/apps/cheques/{models,services}.py`, `backend/apps/recurring/{models,services}.py`, `backend/apps/users/models.py`, `backend/apps/core/{models,dates}.py`, `backend/api/urls.py`, `frontend/package.json`, `.planning/config.json`.
- npm registry (verified this session): `@mui/x-charts@9.10.0` version, license (MIT), `peerDependencies`, `dependencies`, `dist-tags`.
- `.planning/research/PITFALLS.md` — Pitfalls 1 (Decimal), 2 (snapshot/reconstruct), 7 (tenant scoping), 4 (jdatetime), plus the net-worth performance trap.

### Secondary (MEDIUM confidence)
- `10-CONTEXT.md` (D-01..D-09) and `10-UI-SPEC.md` (approved) — user decisions + UI contract.
- MUI X charts docs (community vs pro tier for `LineChart`/`ChartsReferenceLine`).

### Tertiary (LOW confidence)
- Assumption A1/A2 (installment template mutability + what counts as debt) — reasoned from code, flagged for user confirmation.

## Metadata

**Confidence breakdown:**
- Net-worth formula + conversion: HIGH — every leg maps to verified existing code.
- Reconstruction algorithm: MEDIUM-HIGH — algorithm is sound and grounded; caching/granularity are deliberate design choices left open (D-07).
- Installment finding (no new log): HIGH — verified `Occurrence.transaction` linkage + deterministic template schedule.
- Event-log shapes: HIGH — additive, mirror existing append-only precedents.
- `@mui/x-charts` compatibility: HIGH — verified against the live npm registry.
- Export approach: HIGH — stdlib, standard pattern.

**Research date:** 2026-07-18
**Valid until:** ~2026-08-18 (stable; re-verify `@mui/x-charts` latest pin at install time).
