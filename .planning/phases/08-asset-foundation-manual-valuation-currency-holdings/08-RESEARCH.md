# Phase 8: Asset Foundation — Manual Valuation & Currency Holdings - Research

**Researched:** 2026-07-17
**Domain:** Multi-tenant asset modelling + fragile external price ingestion (Celery) + stale-degradation UX, on a mature Django/DRF/PostgreSQL/Valkey/Celery + React stack
**Confidence:** HIGH on data model / Celery / multi-tenant / frontend patterns (grounded in the actual Phase 1–7 codebase); LOW on the specific FX source's long-term stability + ToS/legality (flagged, de-risked by design)

## Summary

Phase 8 builds the **asset foundation** as a new `apps.assets` Django app plus one new frontend `/assets` surface. The load-bearing architectural split is already locked by the codebase's own conventions: a **shared, unscoped, append-only price catalog** (prices are identical for every user) versus **owner-scoped holdings/valuations** (`OwnedModel`). Everything the planner needs already has a proven precedent in this repo — `OwnedModel`/`OwnedModelViewSet`/`OwnedModelAdmin` for scoping, `Account`'s `DecimalField(20,3)` money ceiling, the `apps.recurring`/`apps.notifications` `@shared_task` + `CELERY_BEAT_SCHEDULE` pattern for the refresh task, the hand-rolled `httpx.Client` (Telegram) pattern for the fragile external adapter, and `useCheques`/`useTransactions` + `formatMoney` for the UI.

**The one genuinely new, genuinely risky piece is the free-market FX adapter.** Community PyPI packages exist (`bonbast`, `tgju_api`) but they are reverse-engineered scrapers, unmaintained-risk, and pull a dependency into the security-sensitive Celery worker. The recommendation is to **hand-roll a minimal `httpx`-based source adapter behind a source-adapter interface** — exactly as Phase 5 did for Telegram — rather than depend on a scraper library. Treat the source as untrusted, fragile input (PITFALLS Pitfall 5): per-source health tracking, jittered backoff, capped retries, graceful degradation to last-known value with a visible stale badge, and a **manual rate override (admin-only this phase, D-07)** that seeds/de-risks the whole pipeline so the app works even if the source is permanently down.

**Primary recommendation:** New `apps.assets` app with a 4-model core — `PriceSource`/`FxRateSnapshot` (unscoped catalog: append-only history + upserted per-(source,symbol) health) + `Asset` (generic owner-scoped, `kind`+`symbol`+`quantity`+optional `cost_basis`/`cost_currency`) + `ValuationSnapshot` (owner-scoped, append-only dated manual valuations). One `@shared_task refresh_fx_rates` per source, idempotent upsert, `retry_backoff=True, retry_jitter=True`, `max_retries` capped, beat cadence ~hourly. **Critical integration gate:** the `pricing` Celery queue is routed (`CELERY_TASK_ROUTES`) but **not consumed by the worker** (`-Q celery,notifications`) — Phase 8 MUST add `pricing` to the worker's `-Q` or the task silently never runs.

## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** A foreign-currency holding is a NEW, distinct owner-scoped `Asset` entity, NOT derived from Phase-3 Accounts. Accounts stay spendable money containers; Assets are investment positions. Phase-3 foreign-currency Accounts are untouched.
- **D-02:** The `Asset` model is generic — a `kind` discriminator (Phase 8: `currency`, `manual`) + `symbol`/identity + `quantity` + optional `cost_basis`/`cost_currency`. Phase 9 adds `gold`/`crypto`/`tse` kinds against this same model with no schema rewrite.
- **D-03:** Currency-holding value is derived, never stored as a live-joined figure that rewrites history: `value_irr = quantity × latest_catalog_rate(symbol→IRR)`; `gain = value_irr − cost_basis(converted)`. The rate used is **snapshot-safe** — historical valuation must be reconstructable from snapshotted rates (D-11), not from whatever the catalog says today.
- **D-04:** Phase 8 builds the full pipeline: shared catalog + source-adapter interface + per-source Celery refresh task + stale tracking, AND wires ONE live free-market FX adapter (tgju/bonbast-style USD/EUR→IRR).
- **D-05:** The rate tracked is the FREE-MARKET rate (tgju/bonbast style — what Iranians actually transact at), NOT the CBI "official" rate. Correctness requirement, not preference.
- **D-06:** The FX adapter is a fragile scraper (PITFALLS Pitfall 5): behind an adapter interface with per-source health (`last_successful_fetch_at`, `last_price`, `is_stale`), exponential backoff + jitter, capped retries, graceful degradation. A fetch failure NEVER blanks the value or crashes.
- **D-07:** Manual rate override is always available as fallback/seed — user (or admin) can enter a rate by hand; the catalog + stale logic treat it like any other snapshot. **UI-SPEC resolves this to admin-only for Phase 8** (no user-facing rate-entry surface).
- **D-08:** External fetches happen ONLY in Celery tasks, never in the request/response path. One task PER source (not a monolith), idempotent upsert on natural key `(source, symbol, interval-rounded timestamp)`.
- **D-09:** A price is stale when its last successful fetch is older than a configurable threshold (default ~24h) OR the last fetch attempt failed. Age-based, not failure-only. Driven by per-source `last_successful_fetch_at`.
- **D-10:** Stale is surfaced as a small per-holding/per-asset badge ("rate from 2 days ago") next to the value, last-known value still shown. Per-source attribution, not a global banner. The reusable mechanism every Phase-9 source reports through.
- **D-11:** Manual-asset value updates are stored as dated valuation snapshots (append-only: value + currency + as-of date + optional note); "current value" = the latest snapshot. Same snapshot discipline applies to the FX catalog.
- **D-12:** Internal canonical valuation pivots through IRR, then display-converts to the user's `default_currency` at the display boundary via `formatMoney`. Phase 10 does cross-asset net-worth sum on top.
- **D-13:** Every monetary/quantity/rate column is `DecimalField` with explicit precision. Never `FloatField`/JS `number`. Mirror `Account`'s `DecimalField(20,3)` unless a column needs more (FX rates may need more decimal places — confirm in planning).

### Claude's Discretion

- Exact table/model names, serializer/viewset breakdown, precise adapter interface signature (mirror `apps/core` + `apps/documents`/`apps/recurring`).
- The specific tgju-style endpoint/library and its parsing (community libs are reverse-engineered/fragile).
- FX-rate decimal precision, exact staleness threshold default, refresh cadence (crontab) — sensible defaults, confirm in planning.
- UI layout — resolved by 08-UI-SPEC.md (approved).

### Deferred Ideas (OUT OF SCOPE)

- Gold / crypto / TSE (بورس) live pricing → **Phase 9** (ASSET-01/03/04). Build generic so Phase 9 only adds adapters + kinds.
- Net-worth aggregation screen + historical trend → **Phase 10** (NETW-01/02). Phase 8 only *produces* valued holdings + valuation history.
- Linking asset acquisition to account cash flow (buying $5,000 debits an IRR account) — not in ASSET-02/05/06.
- Configurable per-user staleness threshold / refresh cadence in Settings UI — code/settings default only this phase.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ASSET-02 | User can track foreign currency holdings with periodically-refreshed exchange rates | `Asset(kind='currency')` + shared FX catalog + `refresh_fx_rates` Celery beat task; value resolved via latest catalog rate (D-03/D-12). Adapter + task design below. |
| ASSET-05 | User can track manually-valued assets (real estate, vehicles) with user-updated valuations | `Asset(kind='manual', subtype=…)` + append-only `ValuationSnapshot`; "Update valuation" appends a dated snapshot (D-11). Model + serializer design below. |
| ASSET-06 | System shows a visible "stale" indicator when a price source is unavailable, instead of failing silently or breaking | Per-(source,symbol) health (`last_successful_fetch_at`, `is_stale`) surfaced on the serializer → `StalePriceBadge`; last-known value always shown. Staleness computation + serializer exposure below. |

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Fetch free-market FX rate from external source | API / Backend (Celery worker only) | — | D-08 locked: external fetch NEVER in request path. Runs in the already-healthy celery-worker container. |
| Store price history (append-only) | Database / Storage (unscoped catalog) | — | Prices identical for all users → not owner-scoped. Append-only for D-03/D-11 reconstructability. |
| Compute per-source staleness | API / Backend (serializer/model property) | — | `is_stale` derived from health row at read time (age OR last-fetch-failed); cheap, no external call. |
| Own currency holdings + manual assets | Database / Storage (owner-scoped `OwnedModel`) | API (scoped viewset) | Multi-tenant row-level scoping — the locked project architecture. |
| Resolve value → IRR → display currency | API / Backend (serializer computes) | Browser (formatMoney display only) | D-12: API returns already-pivoted decimal strings; UI does zero conversion arithmetic. |
| Render value / gain-loss / stale badge | Browser / Client (React) | — | Pure display; `formatMoney` + `StalePriceBadge`. No money math in JS (Pitfall 1). |
| Admin manual rate override (seed/fallback) | API / Backend (Django admin) | — | D-07: admin-only this phase; catalog is unscoped/shared. |

## Standard Stack

### Core (all already installed — verified against `backend/requirements/base.txt` + `frontend`)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Django | 5.2.16 | ORM, models, admin | Project base; `OwnedModel` lives here. |
| djangorestframework | 3.17.1 | Serializers, viewsets | All existing APIs; `OwnedModelViewSet` base. |
| celery | 5.6.3 | Async refresh task | D-08 external-fetch-in-Celery-only; existing `apps.recurring`/`apps.notifications` tasks. |
| django-celery-beat | 2.9.0 | Beat scheduling (DatabaseScheduler) | Existing `CELERY_BEAT_SCHEDULE` entries; PeriodicTask DB rows. |
| httpx | 0.28.1 | Sync HTTP client for the FX adapter | Already the Telegram client's transport; sync-fits Celery prefork; `MockTransport` test seam. |
| jdatetime | 5.3.0 | Jalali display-boundary conversion | Existing; valuation as-of dates. |
| redis (Valkey) | 5.2.1 | Cache/broker + cross-worker lock | Existing; broker for `pricing` queue. |
| @tanstack/react-query | (installed) | Query hooks + cache invalidation | `useCheques`/`useTransactions` pattern. |
| @mui/material + @mui/icons-material | 9.x | Assets UI (Chip/Accordion/Dialog) | 08-UI-SPEC.md: no new frontend dependency. |

### Supporting (NO new dependency needed)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| django-fsm-2 | 4.2.4 | (Not needed here) | Asset/valuation have no FSM; plain fields suffice (cf. `Occurrence.status` plain CharField). |
| decimal (stdlib) | — | `Decimal(str(x))` at ingestion boundary | Convert external JSON numbers to Decimal immediately (Pitfall 1). Never `Decimal(float)`. |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Hand-rolled httpx FX adapter | `bonbast` / `tgju_api` PyPI package | REJECT: reverse-engineered scrapers, unmaintained-risk, adds a dependency to the security-sensitive worker, wraps the same fragility you must own anyway. The repo already hand-rolls thin HTTP clients (Telegram) for exactly this reason. |
| bonbast.com (token-then-JSON) | tgju.org (HTML/embedded JSON) or api.priceto.day (`/v1/latest/irr/usd`) | Evaluate all three at plan time; adapter interface makes the source swappable. priceto.day is a JSON API (less brittle than HTML scraping) but daily-granularity + third-party uptime; bonbast/tgju are the "real free-market" numbers the user wants (D-05). Keep the adapter thin so swapping is a one-file change. |
| Separate append-only + health rows | Single "latest rate" upsert row only | REJECT: loses D-03/D-11 history reconstructability. Keep BOTH (append-only snapshot log + upserted health/current row). |

**Installation:** No `pip install` / `npm install` required — every library is already pinned and running.

**Version verification:** Versions above are read directly from `backend/requirements/base.txt` (pinned) and are the live running versions in the healthy Docker stack — not training-data guesses.

## Architecture Patterns

### System Architecture Diagram

```
                       ┌─────────────────────────────────────────────┐
   Celery Beat  ──────▶│  refresh_fx_rates  (@shared_task, per-source)│
  (~hourly, beat       │   queue: "pricing"  [MUST be in worker -Q]   │
   schedule entry)     └───────────────┬─────────────────────────────┘
                                       │ httpx GET/POST (10s timeout, backoff+jitter)
                                       ▼
                       ┌─────────────────────────────┐   fail/parse-error
                       │  FreeMarketFxAdapter.fetch() │──────────────┐
                       │  (untrusted external input)  │              │
                       └───────────────┬─────────────┘              │
                            success     │                            │ degrade
                     Decimal(str(rate)) │                            │ (no crash)
                                        ▼                            ▼
                       ┌──────────────────────────────────────────────────────┐
                       │  UNSCOPED price catalog (shared, all users identical)  │
                       │  • FxRateSnapshot  (APPEND-ONLY history — D-03/D-11)   │
                       │      upsert key: (source, symbol, fetched_at_bucket)   │
                       │  • PriceSource/health row (UPSERTED per source,symbol) │
                       │      last_successful_fetch_at, last_price, last_ok      │
                       └───────────────┬──────────────────────────────────────┘
   Admin manual         ▲              │ read (request path, NO external call)
   override (D-07) ─────┘              ▼
                       ┌──────────────────────────────┐
   HTTP GET /api/assets/│  AssetViewSet (OwnedModel)   │
        (JWT, scoped)   │  serializer resolves:        │
                        │   value_irr = qty × rate     │
                        │   → display_convert(default) │
                        │   gain/loss, is_stale flag   │
                        └───────────────┬──────────────┘
                                        ▼
                       ┌──────────────────────────────┐
                       │  React /assets               │
                       │  useAssetsQuery → list rows  │
                       │  formatMoney(value, default) │
                       │  <StalePriceBadge> (neutral) │
                       │  Add / Update-valuation dialog│
                       └──────────────────────────────┘

  OWNER-SCOPED holdings (OwnedModel):
    Asset(kind, symbol, quantity, cost_basis?, cost_currency?, subtype?)
    ValuationSnapshot(asset, value, currency, as_of_date, note)  ← append-only (D-11)
```

Trace of the primary use case (ASSET-02): beat fires `refresh_fx_rates` → adapter fetches USD→IRR → upserts a new `FxRateSnapshot` + updates the health row → user GETs `/api/assets/` → serializer multiplies the holding's `quantity` by the latest catalog rate, pivots through IRR, display-converts to `default_currency`, and attaches `is_stale` → React renders the value + optional `StalePriceBadge`.

### Recommended Project Structure

```
backend/apps/assets/
├── __init__.py
├── apps.py                 # AppConfig (mirror apps/recurring/apps.py)
├── models.py               # PriceSource, FxRateSnapshot, Asset, ValuationSnapshot
├── adapters.py             # source-adapter interface + FreeMarketFxAdapter (httpx)
├── catalog.py              # upsert_rate() / latest_rate() / is_stale() helpers (thin service)
├── tasks.py                # refresh_fx_rates @shared_task (per source)
├── serializers.py          # AssetSerializer, ValuationSnapshotSerializer
├── viewsets.py             # AssetViewSet(OwnedModelViewSet), ValuationSnapshot action/nested
├── admin.py                # unscoped catalog admin + manual-rate override; OwnedModelAdmin for Asset
├── migrations/
└── tests/                  # test_models, test_adapter, test_refresh_task, test_assets_api,
                            # test_staleness, test_valuation, test_isolation (two-user)

frontend/src/
├── lib/api/useAssets.ts    # query + mutation hooks (mirror useCheques.ts)
└── features/assets/        # AssetsPage, AssetList, CurrencyRow, ManualAssetAccordion,
                            # StalePriceBadge, AddAssetDialog, UpdateValuationDialog
```

Registration: add `"apps.assets"` to `INSTALLED_APPS`; register `AssetViewSet` in `backend/api/urls.py` (`router.register("assets", …)`); add the beat entry to `CELERY_BEAT_SCHEDULE`.

### Pattern 1: Shared unscoped catalog vs owner-scoped holdings

**What:** The catalog models are plain `models.Model` (NOT `OwnedModel`) — prices are identical for all users. Holdings/valuations are `OwnedModel`.
**When to use:** Any data that is globally identical (prices) → unscoped; any user data (holdings) → scoped.
**Example (concrete model shapes — Claude's discretion on exact names):**

```python
# apps/assets/models.py  — Source: grounded in apps/accounting/models.py + apps/core/models.py

from django.db import models
from apps.core.models import OwnedModel
from apps.users.models import CURRENCY_CHOICES

ASSET_KIND_CHOICES = [("currency", "Currency"), ("manual", "Manual")]  # Phase 9 adds gold/crypto/tse
MANUAL_SUBTYPE_CHOICES = [("real_estate", "Real estate"), ("vehicle", "Vehicle"), ("other", "Other")]

# ---- UNSCOPED shared catalog (NOT OwnedModel — see OwnedModel docstring's
# "deliberate exception of the shared Asset price catalog, which is unscoped by design") ----

class PriceSource(models.Model):
    """Registry + per-(source,symbol) health. One row per (source, symbol) so
    staleness (D-09) and last-known price (D-06/D-10) are read cheaply without
    scanning the append-only history."""
    slug = models.CharField(max_length=50)          # e.g. "freemarket_fx"
    symbol = models.CharField(max_length=12)        # "USD" / "EUR" / (Phase 9: "XAU"/"BTC"/…)
    quote_currency = models.CharField(max_length=10, default="IRR")  # pivot currency
    last_price = models.DecimalField(max_digits=30, decimal_places=8, null=True, blank=True)
    last_successful_fetch_at = models.DateTimeField(null=True, blank=True)  # drives is_stale (D-09)
    last_attempt_at = models.DateTimeField(null=True, blank=True)
    last_attempt_ok = models.BooleanField(default=False)   # D-09: failed attempt ⇒ stale
    is_active = models.BooleanField(default=True)
    class Meta:
        constraints = [models.UniqueConstraint(fields=["slug", "symbol"], name="uniq_source_symbol")]

class FxRateSnapshot(models.Model):
    """APPEND-ONLY history (D-03/D-11) — never updated in place. Any past date's
    rate is reconstructable from this log. Idempotent per (source, symbol,
    fetched_at bucket) so a retried task never double-writes (Pitfall 6)."""
    source = models.ForeignKey(PriceSource, on_delete=models.CASCADE, related_name="snapshots")
    symbol = models.CharField(max_length=12)
    rate = models.DecimalField(max_digits=30, decimal_places=8)   # symbol→IRR
    fetched_at = models.DateTimeField(db_index=True)             # bucket-rounded natural key
    source_timestamp = models.DateTimeField(null=True, blank=True)
    is_manual = models.BooleanField(default=False)               # D-07 admin override snapshot
    class Meta:
        constraints = [models.UniqueConstraint(fields=["source", "symbol", "fetched_at"],
                                               name="uniq_snapshot_bucket")]
        ordering = ["-fetched_at", "-id"]

# ---- OWNER-SCOPED holdings ----

class Asset(OwnedModel):
    """Generic (D-02): Phase 8 kinds currency|manual; Phase 9 adds gold/crypto/tse
    with NO schema change. `symbol` links a currency holding to the catalog."""
    kind = models.CharField(max_length=12, choices=ASSET_KIND_CHOICES)
    subtype = models.CharField(max_length=20, choices=MANUAL_SUBTYPE_CHOICES, blank=True, default="")
    name = models.CharField(max_length=200)
    symbol = models.CharField(max_length=12, blank=True, default="")  # "USD"/"EUR" for currency; "" for manual
    # Quantity 30/8 (not 20/3) to be Phase-9-ready for crypto/gram fractions; currency holdings use ≤3.
    quantity = models.DecimalField(max_digits=30, decimal_places=8, null=True, blank=True)
    cost_basis = models.DecimalField(max_digits=20, decimal_places=3, null=True, blank=True)
    cost_currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES, blank=True, default="")
    class Meta:
        ordering = ["name"]

class ValuationSnapshot(OwnedModel):
    """APPEND-ONLY dated manual valuation (D-11). "Current value" = latest by as_of_date.
    Read-only in the UI; a new value is appended via 'Update valuation', never overwritten."""
    asset = models.ForeignKey(Asset, on_delete=models.CASCADE, related_name="valuations")
    value = models.DecimalField(max_digits=20, decimal_places=3)
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)
    as_of_date = models.DateField(db_index=True)   # Gregorian on the wire (Pitfall 3/4)
    note = models.CharField(max_length=500, blank=True, default="")
    class Meta:
        ordering = ["-as_of_date", "-id"]
```

**Decimal precision recommendation (confirm in planning — D-13):**
- **Rates:** `DecimalField(max_digits=30, decimal_places=8)`. USD→IRR is a large integer (~900,000+), XAU→IRR is far larger, and Phase-9 crypto→IRR/quantities need 8 fractional places. 30/8 covers all without a later migration.
- **Quantity:** `30/8` (Phase-9 crypto/gold-gram ready). Currency holdings only use up to 3 places in practice.
- **Money/value (`cost_basis`, `ValuationSnapshot.value`, resolved value strings):** `20/3` — mirror `Account.opening_balance` exactly.
- **Ingestion boundary rule:** convert external JSON numbers with `Decimal(str(x))`, NEVER `Decimal(x)` on a float (Pitfall 1).

### Pattern 2: Source-adapter interface + manual override coexistence (D-06/D-07)

**What:** A thin adapter contract so every source (Phase 8 FX, Phase 9 gold/crypto/tse) plugs in identically; manual overrides are just another snapshot written through the same `upsert_rate()` path.

```python
# apps/assets/adapters.py — Source: mirrors apps/notifications/telegram.py (hand-rolled httpx, MockTransport seam)

from dataclasses import dataclass
from decimal import Decimal
import httpx

@dataclass(frozen=True)
class RateResult:
    symbol: str          # "USD"
    rate: Decimal        # symbol→IRR, already Decimal(str(x))
    source_timestamp: "datetime | None" = None

class PriceAdapter:
    """Contract every source implements. fetch() returns RateResult list or raises.
    Never called in the request path (D-08) — only from a Celery task."""
    slug: str
    def fetch(self) -> list[RateResult]: ...

class FreeMarketFxAdapter(PriceAdapter):
    slug = "freemarket_fx"
    def __init__(self, timeout: float = 10.0, transport: httpx.BaseTransport | None = None):
        self._client = httpx.Client(timeout=timeout, transport=transport)  # transport = test seam
    def fetch(self) -> list[RateResult]:
        # e.g. bonbast: GET homepage → extract token → POST /json {data: token};
        #      or GET api.priceto.day/v1/latest/irr/usd. Parse defensively; on any
        #      shape mismatch raise (task degrades to stale, never crashes the app).
        ...
```

Manual override (admin) and fetched rates coexist because both funnel through one write path:

```python
# apps/assets/catalog.py
def upsert_rate(*, slug, symbol, rate, fetched_at, is_manual=False, ok=True):
    """Idempotent upsert (Pitfall 6): append a bucketed FxRateSnapshot AND update the
    PriceSource health row. Admin override calls this with is_manual=True — the catalog +
    stale logic treat it identically to a fetched snapshot (D-07)."""
```

**When to use:** The task calls the adapter then `upsert_rate(...)`; the admin form calls `upsert_rate(is_manual=True)`. Neither the serializer nor the UI can tell the difference — de-risking the scraper exactly as D-07 requires.

### Pattern 3: Value resolution through IRR → display currency (D-12)

**What:** The serializer computes everything server-side and returns decimal **strings**; the UI does zero conversion arithmetic.

```python
# apps/assets/serializers.py — Source: grounded in AccountSerializer.get_current_balance (str(Decimal) only)

class AssetSerializer(serializers.ModelSerializer):
    value = serializers.SerializerMethodField()          # in user's default_currency, decimal str
    value_irr = serializers.SerializerMethodField()      # canonical pivot
    gain = serializers.SerializerMethodField()           # signed decimal str or None
    is_stale = serializers.SerializerMethodField()
    last_successful_fetch_at = serializers.SerializerMethodField()
    # ... quantity, symbol, cost_basis, cost_currency, kind, subtype, valuations (nested) ...

    def get_value_irr(self, obj):
        if obj.kind == "currency":
            rate = latest_rate(slug="freemarket_fx", symbol=obj.symbol)  # Decimal or None
            return str(obj.quantity * rate) if rate is not None else None  # last-known; never crash
        # manual: latest ValuationSnapshot, converted to IRR via its own currency's rate
    def get_is_stale(self, obj):  # D-09
        return catalog_is_stale(slug="freemarket_fx", symbol=obj.symbol)  # age>threshold OR last_attempt failed
```

- **Stale-but-still-valued:** `get_value` uses the **latest available** rate even when `is_stale` is True (last-known value, ASSET-06 non-negotiable — never blank/zero/crash). Staleness is a *flag alongside* the value, never a replacement for it.
- **gain/loss:** `gain = value_irr − cost_basis_in_irr`, rendered only when `cost_basis` is set (08-UI-SPEC.md). **See Open Question 1** for the cost-currency-≠-IRR nuance.
- **Snapshot-safety (D-03):** for *current* display the latest rate is fine; for Phase-10 historical net-worth-over-time the append-only `FxRateSnapshot` + `ValuationSnapshot` logs make any past date reconstructable. Phase 8 must not add a mutable "current rate FK" on the Asset row (Pitfall 2).

### Pattern 4: Per-source idempotent Celery refresh task (D-08/Pitfall 6)

```python
# apps/assets/tasks.py — Source: mirrors apps/recurring/tasks.py + apps/notifications/tasks.py

from celery import shared_task

@shared_task(bind=True, max_retries=5, retry_backoff=True, retry_jitter=True)
def refresh_fx_rates(self):
    """ONE task per source (D-08) — never a monolith looping all sources. Idempotent
    upsert (Pitfall 6). A source being down degrades to stale (Pitfall 5), it does not
    retry forever: capped max_retries, then the health row's last_attempt_ok=False makes
    is_stale True. Routed to the 'pricing' queue (CELERY_TASK_ROUTES already maps
    apps.assets.tasks.* → pricing)."""
    adapter = FreeMarketFxAdapter()
    bucket = _round_to_interval(timezone.now())   # fetched_at natural-key bucket
    try:
        results = adapter.fetch()
    except httpx.HTTPError as exc:
        _record_failed_attempt(adapter.slug)      # sets last_attempt_ok=False ⇒ is_stale
        raise self.retry(exc=exc)                 # backoff+jitter; caps at max_retries then gives up
    for r in results:
        upsert_rate(slug=adapter.slug, symbol=r.symbol, rate=r.rate,
                    fetched_at=bucket, ok=True)    # bumps last_successful_fetch_at
```

**Beat entry** (add to `CELERY_BEAT_SCHEDULE` in `config/settings/base.py`, STABLE name — Pitfall 8):
```python
"refresh-fx-rates": {
    "task": "apps.assets.tasks.refresh_fx_rates",
    "schedule": crontab(minute=0),   # ~hourly; free-market rate moves intraday, 24h threshold gives headroom
},
```

### Anti-Patterns to Avoid

- **External fetch in the request path.** DRF serializers/viewsets must only READ the catalog; the beat task WRITES it (D-08, locked).
- **Monolithic "fetch all prices" task.** One source's 403/timeout must not delay/block others (Pitfall 6). One task per source.
- **Blind insert of price rows.** Non-idempotent inserts create duplicate history under retry (Pitfall 6). Upsert on the bucketed natural key.
- **Mutable "current rate" FK on the Asset/holding row.** Breaks historical reports (Pitfall 2). Derive from the append-only log.
- **Blank/zero/crash on stale.** ASSET-06: always show last-known value + badge.
- **`OwnedModel` for the catalog.** Prices are global; scoping them per-user is wrong and would break the shared-catalog design.
- **Routing the task to `pricing` without the worker consuming it.** See Runtime State — silent no-op.
- **`Decimal(float_from_json)`.** Always `Decimal(str(x))` at the ingestion boundary.
- **`DateTimeField` for `as_of_date`.** It's a calendar day → `DateField`, Gregorian on the wire (Pitfall 3/4).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Multi-tenant scoping | `.filter(owner=request.user)` in each view | `OwnedModel` + `OwnedModelViewSet` + `OwnedPrimaryKeyRelatedField` | Structural enforcement; "forgot to filter" becomes impossible (Pitfall 7). |
| Admin cross-owner leak | Bare `admin.ModelAdmin` for `Asset` | `OwnedModelAdmin` + `owner_scoped_fk_fields` | Scopes FK dropdowns + save-time owner check (Pitfall 7). Catalog admin is intentionally unscoped. |
| Money display/formatting | New JS number formatting | `formatMoney` + `amountPatternFor` + `CURRENCY_DECIMAL_PLACES` | Decimal-string-safe, per-currency places, Persian digits, RTL — already solved. |
| Jalali as-of date entry | Manual Jalali math | `react-multi-date-picker` + `useCalendarConfig` + `apiToDateObject`/`dateObjectToApi` | Gregorian-on-wire, leap-year-safe (Pitfall 3/4). |
| External HTTP client | New requests/bot lib | `httpx.Client` with `MockTransport` test seam (Telegram precedent) | Sync-fits Celery; testable off-network; no new dependency. |
| FX scraper | `bonbast`/`tgju_api` PyPI dependency | Thin in-house `FreeMarketFxAdapter` | You own the fragility either way; a dependency in the worker adds supply-chain + maintenance risk (Pitfall 5). |
| Relative-time "rate from N ago" | New date lib | Phase-5/6 relative-time bucket util (extended with hours) | 08-UI-SPEC.md mandates reuse. |
| Idempotent upsert | Blind insert + dedupe cron | `get_or_create`/`update_or_create` on the natural key | Existing `Occurrence`/`NotificationEvent` `get_or_create` dedupe precedent. |

**Key insight:** Phase 8 is ~90% assembly of proven repo patterns. The only net-new engineering is the FX adapter + catalog, and even those mirror the Telegram-client and append-only-snapshot patterns already in the codebase.

## Runtime State Inventory

> Phase 8 is a greenfield additive phase (new `apps.assets`), not a rename/migration. Included because it introduces **live-service scheduler state** that a file-only view misses.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None — all-new tables (`assets_*`). No existing rows reference asset concepts. | New migration only. |
| Live service config | **`CELERY_BEAT_SCHEDULE` → DatabaseScheduler PeriodicTask rows.** Adding `refresh-fx-rates` syncs a new PeriodicTask row into the DB on beat startup (django-celery-beat). Entry name is STABLE (Pitfall 8) — renaming later orphans the DB row. | Add beat entry; use a stable name; document that removal needs an explicit admin/migration cleanup. |
| OS-registered state | **Celery worker `-Q` flag.** `docker-compose.yml` line 96: worker runs `-Q celery,notifications`. The `pricing` queue IS routed (`CELERY_TASK_ROUTES: apps.assets.tasks.* → pricing`) but **NOT consumed**. A task on `pricing` would sit unrun forever with no error. | **BLOCKING:** add `pricing` to the worker's `-Q` (`-Q celery,notifications,pricing`) OR route the task to an already-consumed queue. Verify live: `celery -A config inspect active_queues`. |
| Secrets/env vars | FX source needs no secret for bonbast/tgju/priceto.day (public). If a keyed API is chosen later, add an env var with a graceful empty-string default (Telegram-token precedent). | None for the recommended sources; note the env pattern if a keyed source is picked. |
| Build artifacts | New `apps.assets` must be added to `INSTALLED_APPS`; `makemigrations assets` + `migrate` run in the backend container. No stale artifacts. | Register app; generate + apply migration. |

**The canonical question — after every file is updated, what runtime systems still need attention?** (1) the worker `-Q` must include `pricing`; (2) beat must sync the new PeriodicTask row; (3) migrations must be applied. All three are deploy-time, not code-only.

## Common Pitfalls

### Pitfall 1: The `pricing` queue is routed but not consumed
**What goes wrong:** `refresh_fx_rates` is enqueued to `pricing`, the worker only consumes `celery,notifications`, the task never runs, rates never refresh, and there is NO error — just silent permanent staleness.
**Why it happens:** `CELERY_TASK_ROUTES` pre-declares `apps.assets.tasks.* → pricing` (Phase 1 skeleton), but the worker command was never updated.
**How to avoid:** Add `pricing` to `-Q` in `docker-compose.yml` (and prod compose). Add a test/verification that the task actually executes end-to-end.
**Warning signs:** `last_successful_fetch_at` never advances despite beat running; `celery inspect active_queues` omits `pricing`.

### Pitfall 2: Live rate join instead of snapshot (Pitfall 2 in project research)
**What goes wrong:** A mutable "current rate" FK on the holding makes past valuations silently rewrite with today's rate.
**How to avoid:** Append-only `FxRateSnapshot` + `ValuationSnapshot`; derive current value from the latest snapshot; never store a joinable mutable rate on the row (D-03/D-11).
**Warning signs:** Phase-10 historical net worth changes when re-viewed with no new data.

### Pitfall 3: Non-idempotent price writes under retry (project Pitfall 6)
**What goes wrong:** A retried task appends duplicate snapshots, corrupting "latest rate" and history.
**How to avoid:** `update_or_create` on `(source, symbol, fetched_at_bucket)`; `retry_backoff=True, retry_jitter=True`; capped `max_retries`.
**Warning signs:** Multiple snapshots with the same bucket timestamp; retry-count spikes correlated with source downtime.

### Pitfall 4: Float contamination from JSON (project Pitfall 1)
**What goes wrong:** External JSON numbers → `float` → `Decimal(float)` bakes in binary rounding error.
**How to avoid:** `Decimal(str(x))` at the adapter boundary; `DecimalField` everywhere; money as strings on the wire and in React.
**Warning signs:** Any `float()`/`Decimal(x)` on a non-string near a rate/quantity.

### Pitfall 5: Cross-owner leak via Celery task or admin (project Pitfall 7)
**What goes wrong:** A task taking a bare `object_id`, or an admin FK dropdown, exposes another user's holding.
**How to avoid:** The refresh task touches ONLY the unscoped catalog (no `user_id` needed — correct here). Any *owned-asset* task added later must pass `user_id` and re-derive ownership (`OwnedModel` docstring convention). Register `Asset` under `OwnedModelAdmin`; catalog stays unscoped-by-design.
**Warning signs:** A task signature with only an asset id + owner-touching DB access; admin dropdown showing all owners' rows.

### Pitfall 6: Treating the scraper as a stable API (project Pitfall 5)
**What goes wrong:** Parsing an undocumented HTML/JSON shape with no failure handling; a markup change kills the feature.
**How to avoid:** Defensive parse → raise on shape mismatch → task degrades to stale; per-source health; manual override (D-07) keeps the app working if the source is permanently down. Flag ToS/legality as an open item (LOW confidence).
**Warning signs:** No schema/shape validation; a parse error propagating past the task.

## Code Examples

### Two-user isolation test (mandatory per Pitfall 7 — mirrors existing `alice`/`bob` fixtures)
```python
# apps/assets/tests/test_isolation.py — Source: backend/conftest.py fixtures
def test_asset_list_is_owner_scoped(api_client, alice, bob):
    Asset.objects.create(owner=bob, kind="currency", symbol="USD", quantity="5000", name="Bob USD")
    api_client.force_authenticate(alice)
    resp = api_client.get("/api/assets/")
    assert resp.status_code == 200
    assert resp.data["results"] == []   # alice never sees bob's holding
```

### Staleness computation (D-09) — model/helper property
```python
# apps/assets/catalog.py
from django.utils import timezone
from datetime import timedelta
STALE_THRESHOLD = timedelta(hours=24)   # configurable default (D-09)

def catalog_is_stale(*, slug, symbol):
    src = PriceSource.objects.filter(slug=slug, symbol=symbol).first()
    if src is None or src.last_successful_fetch_at is None:
        return True                                   # never fetched ⇒ stale
    if not src.last_attempt_ok:
        return True                                   # last attempt failed ⇒ stale (D-09)
    return timezone.now() - src.last_successful_fetch_at > STALE_THRESHOLD
```

### Frontend hook (mirror `useCheques.ts`)
```typescript
// frontend/src/lib/api/useAssets.ts — Source: frontend/src/lib/api/useCheques.ts
export type Asset = {
  id: number;
  kind: "currency" | "manual";
  subtype: "" | "real_estate" | "vehicle" | "other";
  name: string;
  symbol: string;              // "USD"/"EUR" or ""
  quantity: string | null;     // Decimal as STRING — never parse to Number
  value: string | null;        // in default_currency, decimal string
  gain: string | null;         // signed decimal string or null (no cost basis)
  is_stale: boolean;
  last_successful_fetch_at: string | null;  // ISO — feeds StalePriceBadge
  valuations?: ValuationSnapshot[];
};
export function useAssetsQuery(filters: AssetFilters = {}) { /* follow `next` pagination, queryKey ["assets","list",filters] */ }
export function useCreateAsset() { /* onSuccess: invalidate ["assets"] */ }
export function useUpdateValuation() { /* POST /api/assets/{id}/valuations/ ; invalidate ["assets"] */ }
```
`StalePriceBadge` takes `{ lastSuccessfulFetchAt, isStale }` and renders a neutral outlined `Chip` (clock glyph, "Rate from N ago") — generic per 08-UI-SPEC.md §4, so Phase-9 sources reuse it unchanged. The value is ALWAYS rendered alongside.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Redis (broker/cache) | Valkey (BSD-3) | Redis Ltd. relicense | Already in place; broker for `pricing` queue is Valkey. |
| Scraper PyPI lib as "API" | Thin in-house adapter behind an interface + per-source health | This phase's design | Aligns with PITFALLS Pitfall 5; no worker dependency. |
| CBI official rate | Free-market rate (tgju/bonbast) | Locked D-05 | Valuations match the user's real transacting context. |

**Deprecated/outdated:**
- Relying on any single reverse-engineered endpoint as permanently stable — treat as fragile; the adapter interface + manual override are the mitigation.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Rate precision `Decimal(30,8)` covers USD/EUR→IRR now and Phase-9 crypto/gold; quantity `30/8`; money/value `20/3` | Standard Stack / Pattern 1 | Too-small precision requires a data migration later; confirm at plan time (D-13 explicitly defers this). |
| A2 | Staleness threshold default ~24h and refresh cadence ~hourly are sensible defaults | Pattern 4 / Code Examples | Wrong cadence = over-polling (block risk) or too-stale; tunable in settings, low blast radius. |
| A3 | A free-market source (bonbast/tgju/priceto.day) is reachable from the deploy environment and returns USD & EUR sell rates | Standard Stack / Environment | If blocked (Iran network/Cloudflare) the pipeline degrades to manual override (D-07) — designed-for, not fatal. |
| A4 | Scraping tgju/bonbast for single-user personal use is acceptable ToS/legally | Security / Open Questions | LOW confidence — flagged as an open item; personal single-user use has different exposure than multi-tenant service. |
| A5 | `pricing` queue must be added to the worker `-Q` (task routing already declares it) | Runtime State / Pitfall 1 | If not addressed, the refresh task silently never runs — hence flagged BLOCKING. |
| A6 | gain/loss is most meaningful as `value_irr − cost_basis_in_IRR` with `cost_currency` defaulting to IRR | Pattern 3 / Open Q1 | If the user expects foreign-cost FX-gain semantics, needs a purchase-rate snapshot — see Open Question 1. |

## Open Questions (RESOLVED)

*All three resolved during planning; resolutions are encoded in the 08-*-PLAN.md frontmatter and cited below.*

1. **gain/loss semantics when `cost_currency` ≠ IRR.**
   - What we know: 08-UI-SPEC renders gain only when a cost basis exists; the user's mental model (CONTEXT specifics) is rial appreciation ("my $5,000 is now worth X, up Y").
   - What's unclear: if a USD holding stores a USD cost basis, converting cost→IRR at the *current* rate makes FX gain ~invisible; showing real rial appreciation needs the *purchase-time* rate.
   - Recommendation: default `cost_currency` to IRR (the rial actually spent) → `gain = value_irr − cost_basis`, clean and snapshot-safe, no purchase-rate needed. Treat foreign-cost-currency FX-gain (needing a purchase-rate snapshot) as a deferred nuance; confirm with the planner.
   - **RESOLVED:** 08-04 defaults `cost_currency` to IRR (truth: "cost_currency defaults to IRR (Open Q1 resolution)"); foreign-cost-currency FX-gain via a purchase-rate snapshot is deferred as a future refinement.

2. **Specific FX source + parse shape.**
   - What we know: bonbast (token-then-`/json` POST), tgju (embedded JSON/HTML), and api.priceto.day (`/v1/latest/irr/usd`, JSON) are the live candidates.
   - What's unclear: which is most stable/legal long-term; exact response keys for USD/EUR *free-market* sell rate.
   - Recommendation: implement the adapter interface first; pick the source at plan/implementation time and keep it swappable in one file. priceto.day is the least brittle (real JSON) but daily-granularity; bonbast/tgju are the truest free-market intraday numbers. Manual override de-risks whichever is chosen.
   - **RESOLVED:** 08-03 implements a single-file swappable `FreeMarketFxAdapter` behind the source-adapter interface; the concrete source is selected at implementation time and the manual-override path de-risks it.

3. **Manual-asset value in a non-IRR currency + stale FX.**
   - What we know: 08-UI-SPEC says a manual asset valued in IRR and shown in IRR is never stale; but a manual asset valued in USD shown in an IRR default needs an FX rate to display-convert → could be stale.
   - Recommendation: apply the same `is_stale` flag when a manual asset's display conversion depends on a stale catalog rate (UI-SPEC §2b already anticipates this). Confirm the serializer surfaces it.
   - **RESOLVED:** 08-04 `get_is_stale` surfaces the stale flag when a manual asset's display conversion depends on a stale catalog rate.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Celery worker + beat containers | Refresh task | ✓ (healthy) | celery 5.6.3 | — |
| Valkey (broker) | `pricing` queue | ✓ | 5.2.1 client | — |
| httpx | FX adapter | ✓ | 0.28.1 | — |
| `pricing` queue consumption | Task actually running | ✗ (routed, not in worker `-Q`) | — | Add to `-Q` OR route to `celery` queue |
| Free-market FX source reachable | ASSET-02 live rate | ? (unverified from deploy env) | — | Manual admin override (D-07) seeds/keeps the catalog usable |

**Missing dependencies with no fallback:** None that block — but the `pricing`-queue consumption gap is a BLOCKING config change (not a missing tool).
**Missing dependencies with fallback:** FX source reachability → manual override (D-07) is a first-class, always-available fallback by design.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Backend: pytest + pytest-django (existing `backend/conftest.py`, per-app `tests/`). Frontend: Vitest (existing `*.test.ts` beside hooks). |
| Config file | `backend/pyproject.toml` (pytest); frontend Vitest config (existing). |
| Quick run command | `docker compose exec backend pytest apps/assets -x -q` |
| Full suite command | `docker compose exec backend pytest -q` + `npm --prefix frontend test` |

### Phase Requirements → Test Map
| Req ID | Behavior (load-bearing truth) | Test Type | Automated Command | File Exists? |
|--------|-------------------------------|-----------|-------------------|--------------|
| ASSET-02 | A currency holding's value = quantity × latest catalog rate, pivoted to IRR then default_currency | unit | `pytest apps/assets/tests/test_assets_api.py::test_currency_value_resolves -x` | ❌ Wave 0 |
| ASSET-02 | `refresh_fx_rates` idempotently upserts a snapshot + bumps `last_successful_fetch_at` (re-run twice ⇒ no dup) | integration | `pytest apps/assets/tests/test_refresh_task.py::test_refresh_idempotent -x` | ❌ Wave 0 |
| ASSET-02 | Task uses backoff/jitter + capped retries; a source failure sets `last_attempt_ok=False` and does not crash | unit | `pytest apps/assets/tests/test_refresh_task.py::test_failure_degrades_not_crash -x` | ❌ Wave 0 |
| ASSET-02 | Task runs on the `pricing` queue that the worker actually consumes (route ↔ `-Q` match) | integration/live | `pytest apps/assets/tests/test_refresh_task.py::test_task_executes_end_to_end -x` | ❌ Wave 0 |
| ASSET-05 | "Update valuation" APPENDS a dated snapshot; current value = latest by as_of_date; prior snapshots immutable | unit | `pytest apps/assets/tests/test_valuation.py::test_update_appends_snapshot -x` | ❌ Wave 0 |
| ASSET-05 | Manual asset created with its first valuation snapshot atomically | unit | `pytest apps/assets/tests/test_valuation.py::test_manual_create_seeds_first_snapshot -x` | ❌ Wave 0 |
| ASSET-06 | When rate age > 24h OR last attempt failed ⇒ `is_stale=True`, and value is STILL returned (last-known, never null/zero) | unit | `pytest apps/assets/tests/test_staleness.py::test_stale_still_returns_last_value -x` | ❌ Wave 0 |
| ASSET-06 | A never-fetched source ⇒ `is_stale=True` and value degrades to last snapshot/manual override, no crash | unit | `pytest apps/assets/tests/test_staleness.py::test_never_fetched_is_stale -x` | ❌ Wave 0 |
| ASSET-06 (D-07) | An admin manual override writes a snapshot the catalog treats identically to a fetched one | unit | `pytest apps/assets/tests/test_catalog.py::test_manual_override_snapshot -x` | ❌ Wave 0 |
| Cross-cutting (Pitfall 7) | Two-user isolation: alice never sees bob's assets/valuations via API or admin | integration | `pytest apps/assets/tests/test_isolation.py -x` | ❌ Wave 0 |
| Cross-cutting (Pitfall 1) | No `FloatField` in `apps.assets`; rates/quantities/values round-trip as Decimal strings | unit | `pytest apps/assets/tests/test_models.py::test_no_float_fields -x` | ❌ Wave 0 |
| Cross-cutting (Pitfall 2) | Historical valuation reconstructable from append-only log; latest-rate change does not rewrite a past snapshot's stored value | unit | `pytest apps/assets/tests/test_valuation.py::test_history_immutable -x` | ❌ Wave 0 |
| Frontend (ASSET-06) | `StalePriceBadge` renders neutral chip + relative time from `lastSuccessfulFetchAt`; value shown alongside | unit | `npm --prefix frontend test src/features/assets/StalePriceBadge.test.tsx` | ❌ Wave 0 |
| Frontend (ASSET-02/05) | `useAssets` hooks invalidate `["assets"]` on create/update-valuation; money stays a string | unit | `npm --prefix frontend test src/lib/api/useAssets.test.ts` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `pytest apps/assets -x -q` (+ the relevant frontend `*.test.ts`).
- **Per wave merge:** full backend `pytest -q` + `npm --prefix frontend test`.
- **Phase gate:** full suite green before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `apps/assets/tests/conftest.py` — shared fixtures (a seeded `PriceSource`/`FxRateSnapshot`, a currency `Asset`, a manual `Asset`+`ValuationSnapshot`); reuse root `alice`/`bob`.
- [ ] `apps/assets/tests/test_refresh_task.py` — idempotency, failure-degradation, queue end-to-end (mock adapter via `httpx.MockTransport` or monkeypatch, mirroring `test_polling.py`).
- [ ] `apps/assets/tests/test_staleness.py` — age-based + failure-based + never-fetched.
- [ ] `apps/assets/tests/test_valuation.py` — append-only, immutability, seed-on-create.
- [ ] `apps/assets/tests/test_assets_api.py` — value resolution + gain/loss + default-currency pivot.
- [ ] `apps/assets/tests/test_isolation.py` — two-user API + admin scoping.
- [ ] `apps/assets/tests/test_catalog.py` — manual override path.
- [ ] `frontend/src/lib/api/useAssets.test.ts` + `frontend/src/features/assets/StalePriceBadge.test.tsx`.
- [ ] Framework install: none — pytest/Vitest already present.

## Security Domain

ASVS L1 enforced. This phase adds a **new external-input surface** (the FX scraper) and a **new owner-scoped resource** (assets/valuations) plus an **unscoped shared catalog** — each with distinct threats.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Existing JWT (`IsAuthenticated`) on `AssetViewSet`; no change. |
| V3 Session Management | no | No new session surface. |
| V4 Access Control | yes | `OwnedModelViewSet` + `OwnedPrimaryKeyRelatedField` (cross-owner id → 404); `OwnedModelAdmin` for `Asset`; catalog intentionally unscoped/shared (read-only to users, admin-writable). |
| V5 Input Validation | yes | DRF serializer validation (positive quantity/value, valid currency/kind); **defensive parsing of the external FX response** (treat as untrusted — validate shape, `Decimal(str(x))`, reject on mismatch). |
| V6 Cryptography | no | No new crypto; no secrets required for the recommended public sources. |
| V7 Error Handling & Logging | yes | Log only exception TYPE + source slug on fetch failure — never the full upstream URL/response (mirrors the Telegram token-confinement logging discipline). |
| V12 Files/Resources (SSRF) | yes | The adapter URL is a **fixed constant**, never user-controlled → no SSRF vector. Keep it that way; if a source URL ever becomes configurable, allowlist it. |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Missing owner filter on assets/valuations viewset | Information Disclosure | `OwnedModelViewSet.get_queryset().for_user()`; two-user isolation test (mandatory). |
| Celery task acting on the wrong tenant's object via a bare `object_id` | Elevation / Info Disclosure | The refresh task touches ONLY the unscoped catalog (no owner) — correct. Any future owned-asset task MUST pass `user_id` and re-derive ownership (`OwnedModel` docstring convention). |
| Admin FK dropdown / list leaking cross-owner holdings | Information Disclosure | `OwnedModelAdmin` + `owner_scoped_fk_fields` + `SuperuserAdminSite`; catalog admin unscoped by design (no owner data). |
| Malicious/malformed FX response injecting a bogus rate | Tampering | Defensive parse + range sanity (reject non-positive / absurd rates); a bad fetch degrades to stale, never poisons the "latest" silently; manual override lets an admin correct. |
| SSRF via a source URL | Tampering / Info Disclosure | Fixed constant URL, not user input; no request-path fetch (D-08). |
| Upstream request/response detail leaking into shared logs | Information Disclosure | Log exception type + slug only; never the URL/response body (existing logging discipline + `httpx`/`httpcore` pinned to WARNING in `LOGGING`). |
| Aggressive polling ⇒ IP block (availability of the feature) | Denial of Service (self-inflicted) | Conservative cadence (~hourly), jittered backoff, capped retries; degrade to stale (Pitfall 5/6). |
| ToS/legal exposure of scraping Iranian financial sites | (Non-STRIDE, compliance) | Flagged LOW-confidence open item (A4/Open Q2); personal single-user scope; manual override means the app doesn't *depend* on scraping. |

## Sources

### Primary (HIGH confidence — this codebase)
- `backend/apps/core/models.py`, `viewsets.py`, `admin.py`, `serializer_fields.py` — `OwnedModel`/`OwnedModelViewSet`/`OwnedModelAdmin`/`OwnedPrimaryKeyRelatedField` scoping conventions + the explicit "shared price catalog is unscoped by design" exception.
- `backend/apps/accounting/models.py` + `serializers.py` + `viewsets.py` — `DecimalField(20,3)` money ceiling, `str(Decimal)` serialization, snapshot-at-write (`opening_balance`), `get_queryset` override shape.
- `backend/apps/recurring/tasks.py` + `apps/notifications/tasks.py` — `@shared_task` + `get_or_create` idempotency + `retry_backoff` + `httpx.MockTransport` test seam + per-source isolation precedent.
- `backend/config/settings/base.py` — `CELERY_BEAT_SCHEDULE`, `CELERY_TASK_ROUTES` (`apps.assets.tasks.* → pricing`), `LOGGING` token-confinement.
- `docker-compose.yml` line 96 — worker `-Q celery,notifications` (the `pricing`-queue gap).
- `backend/apps/users/models.py` — `CURRENCY_CHOICES`, `UserSettings.default_currency`.
- `frontend/src/lib/api/useCheques.ts`, `frontend/src/lib/money/formatMoney.ts` — hook + Decimal-string display patterns.
- `.planning/research/PITFALLS.md` — Pitfalls 1/2/5/6/7 (directly load-bearing).
- `.planning/phases/08-.../08-CONTEXT.md`, `08-UI-SPEC.md` — locked decisions + approved UI contract.

### Secondary (MEDIUM confidence)
- `backend/requirements/base.txt` — pinned versions (httpx 0.28.1, celery 5.6.3, etc.), verified directly.

### Tertiary (LOW confidence — external, needs plan-time verification)
- [SamadiPour/bonbast (GitHub)](https://github.com/SamadiPour/bonbast) — token-then-`/json` free-market rate mechanism; MIT; reverse-engineered.
- [amirh0ss3in/tgju_api (GitHub)](https://github.com/amirh0ss3in/tgju_api) — tgju.org currency/gold scraper.
- [margani/pricedb → api.priceto.day](https://github.com/margani/pricedb) — daily-updated IRR JSON API (`/v1/latest/irr/usd`); MIT.
- ToS/legality of scraping tgju/bonbast — UNVERIFIED; flagged open item.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all versions read from pinned manifests in a running stack.
- Architecture / data model: HIGH — every pattern mirrors an existing, proven repo model/serializer/task.
- FX source specifics + ToS/legality: LOW — reverse-engineered sources, unverified reachability/legality; de-risked by the adapter interface + manual override.
- Pitfalls / security: HIGH — grounded in the project's own PITFALLS.md and existing scoping/logging conventions.

**Research date:** 2026-07-17
**Valid until:** ~2026-08-16 for the codebase-grounded findings (stable); ~2026-07-24 for the FX-source specifics (fast-moving / fragile — re-verify the chosen endpoint at implementation time).
