# Phase 9: Live Market Pricing — Gold, Crypto & TSE - Research

**Researched:** 2026-07-17
**Domain:** Iranian market-data ingestion (free-market gold, Toman-direct crypto, TSETMC بورس) plugged into the Phase-8 generic asset-pricing pipeline
**Confidence:** HIGH on the extension seams (grounded in actual Phase-8 code) · MEDIUM on the concrete source shapes (verified against community wrappers + one live source already in production) · LOW on source ToS/legality (flagged, not assumed)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01 (gold):** Curated constant set of Iranian gold instruments, each its own symbol priced directly in IRR: 18k gram (طلای ۱۸ عیار), Emami coin (سکه امامی), Bahar Azadi (بهار آزادی), ½ coin (نیم‌سکه), ¼ coin (ربع‌سکه). Bilingual display name + unit per symbol. A Python constant like `CURRENCY_CHOICES`, not a table.
- **D-02 (gold):** User picks the instrument type when adding; `quantity` is in the instrument's natural unit (grams for gram-gold, count for coins). Each gold symbol carries bilingual name + unit label. `quantity` stays `DecimalField` (fractional grams allowed).
- **D-03 (crypto):** Priced directly in Toman/IRR from an Iranian exchange (Nobitex-style) → one symbol→IRR catalog row per coin, single staleness axis. Rejected: USD-global + FX-convert.
- **D-04 (crypto):** Curated coin list (BTC, ETH, USDT + a few majors — final list confirmed here). USDT doubles as a dollar proxy. User picks coin; `quantity` is coin amount (`DecimalField`, fractional to 8dp).
- **D-05 (tse):** A TSE holding is identified by its Persian ticker (فولاد, خودرو); the adapter resolves/validates ticker → TSETMC instrument id at add-time and stores both. Not a hardcoded watchlist, not free-form.
- **D-06 (tse):** بورس staleness is **market-hours-aware**: "no fresh price outside trading hours" is NORMAL, not a failure. A بورس holding is stale only when a refresh scheduled during open trading hours failed — not merely because the market is closed (Sat–Wed ~9:00–12:30 Tehran).
- **D-07:** Independent per-source Celery tasks (one per class, never a monolith), per-class cadence: crypto ~5–15 min 24/7, gold ~hourly, بورس only during market hours. Each records its own health so one source failing only stales its own assets.
- **D-08:** The existing per-holding `StalePriceBadge` is the staleness surface (reused verbatim). No new app-level per-source health surface. Isolation is structural.
- **D-09:** Value resolution generalizes Phase-8: gold/crypto/tse value = `quantity × latest_rate(class_slug, symbol)` (already IRR) → display-convert to `default_currency`. Serializer kind→slug branch extends; stale/last-known logic extends the same way. A stale price still yields last-known value, never blanked.
- **D-10:** Optional `cost_basis` (defaulting to IRR) → gain/loss delta, exactly as currency holdings.
- **D-11:** External fetches happen ONLY in Celery (locked). Adapters are fragile scrapers behind the interface (fixed constant URLs / no SSRF, defensive `Decimal(str(x))` parse + rate-sanity band, no logging of upstream bodies, backoff/jitter + capped retries, degrade-to-stale). Decimal everywhere.
- **D-12 (CRITICAL landmine):** Toman vs Rial (×10). App stores IRR (Rial); Iranian sources commonly quote Toman. Every adapter MUST normalize to Rial before storing symbol→IRR, asserted explicitly in tests. Confirm each source's actual unit. **This research resolves the unit per source — and finds the landmine cuts BOTH ways (see Pitfall 1).**

### Claude's Discretion

- Exact source endpoints/libraries per class and their parse shapes — research picks the least-fragile current option; ToS/legality flagged LOW.
- Final curated coin + gold-instrument lists, exact cadence numbers, TSE market-hours schedule representation, ticker-resolve mechanism — sensible defaults, confirm at planning.
- Whether the new kinds warrant a UI-SPEC pass — **already done: `09-UI-SPEC.md` is APPROVED.**

### Deferred Ideas (OUT OF SCOPE)

- App-level per-source health surface ("gold price source unavailable" banner).
- USD-global crypto pricing path (Coingecko/Binance + FX convert).
- Additional gold instruments / coins beyond the curated sets.
- Net-worth aggregation + historical trend → Phase 10 (NETW-01/02).
- بورس intraday/last-trade vs closing-price granularity nuances, dividend/adjustment handling — one current reference price per instrument only.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ASSET-01 | Track gold holdings with periodically-refreshed reference pricing | Gold adapter mirrors `FreeMarketFxAdapter` against the **same bonbast.com `/json`** source already in production (gold/coin keys), Toman→Rial ×10, own `gold` slug + task + hourly beat; curated instrument constant (§Standard Stack, §Extension Seams) |
| ASSET-03 | Track crypto holdings with periodically-refreshed pricing | Nobitex `market/stats` (`-rls` pairs, **already Rial — no ×10**, unauthenticated), own `crypto` slug + task + ~10-min beat; curated coin constant (§Standard Stack, Pitfall 1) |
| ASSET-04 | Track Iran stock market (بورس) holdings with periodically-refreshed pricing | TSETMC `cdn.tsetmc.com` search (add-time resolve) + `GetClosingPriceInfo` (refresh), market-hours-aware staleness, locally-synced instrument index to honor the Celery-only rule (§Extension Seams, Pitfall 4, Open Q1) |
| ASSET-06 | (done Phase 8) visible stale indicator | Reused verbatim; extended per-class + market-hours-aware for tse (§Validation Architecture) |
</phase_requirements>

## Summary

Phase 8 already built the **entire** pricing pipeline this phase needs: the generic `Asset(kind, symbol, quantity, cost_basis)` model, the `PriceAdapter.fetch() -> list[RateResult]` interface with a proven fragile-scraper reference implementation (`FreeMarketFxAdapter` against `bonbast.com`), the append-only per-`(slug,symbol)` catalog (`upsert_rate`/`latest_rate`/`catalog_is_stale`/`record_failed_attempt`), the idempotent per-source Celery task + `pricing` queue (already consumed), the `StalePriceBadge`, and the serializer that resolves `quantity × latest_rate → IRR → default_currency` as decimal strings. Phase 9 is **~85% assembly**: three new `PriceAdapter` subclasses, three new source slugs, three per-source tasks + beat entries, a serializer generalization from one hardcoded slug to a kind→slug map, and three add-dialog branches. The net-new engineering is (a) three source parse shapes, (b) the market-hours-aware `tse` staleness rule, and (c) TSE ticker→insCode resolution.

Three concrete source findings drive the plan. **(1) Gold:** the least-fragile option is to reuse the **same `bonbast.com/json` source already proven in production** — it returns gold/coin keys (`gol18`, `emami1`, `azadi1`, `azadi1_2`, `azadi1_4`) alongside the FX keys, in **Toman** (×10 to Rial, identical to the FX adapter). This makes the gold adapter a near-clone of `FreeMarketFxAdapter`. **(2) Crypto:** Nobitex `market/stats` with `dstCurrency=rls` returns prices **already in Rial** — so the crypto adapter must **NOT** multiply by ten; doing so is the inverse of the D-12 landmine and would make every crypto valuation 10× too high. Unauthenticated, public, JSON, 429 on rate-limit. **(3) TSE:** `cdn.tsetmc.com` exposes `GetInstrumentSearch/{q}` (ticker→insCode + company name) and `GetClosingPriceInfo/{insCode}` (`pClosing`/`pDrCotVal`, in Rial); it is 403-prone and needs a browser-like `User-Agent` + retry.

Two findings require the planner's attention and likely a **small schema migration** — contradicting the CONTEXT's optimistic "no schema change" for TSE: TSETMC `insCode` is a 17-digit string (e.g. `35425587644337450`) that does **not** fit the current `symbol` `max_length=12`; and the D-11 "external fetch only in Celery" rule means the add-time ticker-resolve affordance **cannot** call TSETMC synchronously in the request path — it needs a locally-synced instrument index (a new small unscoped table + a daily sync task) that the resolve endpoint queries locally.

**Primary recommendation:** Build three `PriceAdapter` subclasses (gold→bonbast/json ×10; crypto→Nobitex `-rls` **×1**; tse→TSETMC cdn, in Rial, ×1), each with its own slug + idempotent Celery task + beat entry; generalize the serializer's single `FX_SLUG` into a `KIND_SLUG` map and make `catalog_is_stale` accept a per-slug policy so `tse` drops the age-based axis (market-hours-aware); widen `symbol` to hold the TSE insCode; add a locally-synced `TseInstrument` index + resolve endpoint to keep ticker resolution out of the request path. Pin every source's Rial normalization in a test (the single highest-value assertion in the phase).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Fetch gold/crypto/tse prices | Celery worker (`pricing` queue) | External source (bonbast/Nobitex/TSETMC) | D-11 locks external fetch to Celery only — never the request/response path |
| Toman/Rial normalization + rate-sanity | API/Backend (adapter boundary) | — | `Decimal(str(x))` at ingestion; per-source unit is a per-adapter constant |
| Shared price catalog (symbol→IRR) | Database (unscoped `PriceSource`/`FxRateSnapshot`) | — | Prices identical for all users; the deliberate unscoped exception |
| Value resolution (quantity × rate → IRR → default_currency) | API/Backend (`AssetSerializer`) | — | All conversion math server-side (D-09/D-12); frontend does zero arithmetic |
| Market-hours-aware staleness (tse) | API/Backend (catalog + serializer) | Celery beat schedule | Read-time policy per slug; beat cadence enforces "only fetch in-hours" |
| Owner-scoped holdings CRUD | API/Backend (`AssetViewSet`, `OwnedModel`) | Database (row-level `owner` FK) | Tenant scoping structural; catalog stays unscoped |
| TSE ticker → insCode resolve | API/Backend (local index query) | Celery (daily instrument-list sync) | Request-path lookup must be local (D-11); index refreshed off-band |
| Add-dialog branches / row rendering / stale badge | Browser (React/MUI) | — | Pure display; reuses Phase-8 components (`09-UI-SPEC.md` APPROVED) |

## Standard Stack

No new runtime dependencies. Everything below is already installed and used by Phase 8.

### Core (backend — already present)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `httpx` | installed (Phase 5/8) | Sync client behind `PriceAdapter`; `MockTransport` test seam | Exact pattern of `FreeMarketFxAdapter` + `TelegramClient` |
| `celery` + Valkey | installed | Per-source beat-scheduled refresh tasks on the `pricing` queue | `refresh_fx_rates` is the template; queue already consumed |
| Django `DecimalField` (30/8 rate/qty, 20/3 money) | installed | Decimal-only money/quantity/rate (Pitfall 1) | Fields already sized 30/8 "Phase-9-ready for crypto/gram fractions" |

### Core (frontend — already present)
| Library | Version | Purpose |
|---------|---------|---------|
| `@mui/material` + `@mui/icons-material` | 9.x | Three add-dialog branches, kind badges, ticker-resolve affordance — all stock components (`09-UI-SPEC.md`) |
| `react-i18next` (`assets` ns) | installed | New kind/instrument/coin/ticker strings (both locales) |

### External sources (per class — the net-new "stack")
| Class | Source (recommended) | Endpoint | Unit | Auth | Verified? |
|-------|----------------------|----------|------|------|-----------|
| Gold (ASSET-01) | **bonbast.com** (same host as the FX source, already in prod) | `POST /json` (token from `GET /` first, same as FX) | **Toman → ×10 to Rial** | session token (already handled) | `[VERIFIED: FreeMarketFxAdapter in prod]` host + flow; `[ASSUMED]` exact gold key strings — verify live |
| Crypto (ASSET-03) | **Nobitex** `market/stats` | `GET https://api.nobitex.ir/market/stats?srcCurrency=btc&dstCurrency=rls` (repeat/join per coin) | **Rial (`-rls`) → ×1, NO ×10** | none (public); 429 on rate-limit | `[CITED: apidocs.nobitex.ir]` + `[VERIFIED: multiple wrappers]` |
| بورس (ASSET-04) | **TSETMC** `cdn.tsetmc.com` | resolve: `GET /api/Instrument/GetInstrumentSearch/{q}`; price: `GET /api/ClosingPrice/GetClosingPriceInfo/{insCode}` | **Rial → ×1** | none; **403-prone**, needs browser-like `User-Agent` + retry | `[VERIFIED: tse-client/tsetmc wrappers]` endpoints + fields |

**Curated lists (defaults — confirm at planning):**
- Gold instruments (D-01) → bonbast `/json` keys `[ASSUMED — verify live]`:
  - `gold18k` → bonbast `gol18` — طلای ۱۸ عیار — unit: gram
  - `coin_emami` → `emami1` — سکه امامی — unit: coin
  - `coin_bahar` → `azadi1` — سکه بهار آزادی — unit: coin
  - `coin_half` → `azadi1_2` — نیم‌سکه — unit: coin
  - `coin_quarter` → `azadi1_4` — ربع‌سکه — unit: coin
- Crypto coins (D-04) → Nobitex `-rls` pairs: `btc-rls` (Bitcoin/بیت‌کوین), `eth-rls` (Ethereum/اتریوم), `usdt-rls` (Tether/تتر). Suggested majors to round out: `bnb-rls`, `xrp-rls`, `sol-rls` — confirm final set at planning.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| bonbast gold keys | tgju.org `/profile/geram18` scrape or `en.tgju.org/api` | tgju has an *official* API (needs key/ToS review — LOW confidence) and a richer instrument set, but adds a **new** source/parse shape; bonbast is already proven in prod and returns all five instruments in one payload. Keep bonbast; keep tgju as the documented swap-in behind the one-file adapter seam. |
| Nobitex crypto | Wallex / Bitpin (other Iranian exchanges) or CCXT-ir | Nobitex is the largest, has the clearest public market-data endpoint, no auth for stats. CCXT-ir wraps several but is a heavier dep — not needed for one endpoint. |
| Raw TSETMC scrape | `pytse-client` / `tsetmc` / `finpy-tse` PyPI libs | A library hides the 403/markup fragility but couples you to its release cadence and pulls a dependency into the fragile path. The repo pattern is a **hand-rolled adapter** (like `FreeMarketFxAdapter`) — mirror it; borrow the libs' *endpoint knowledge* (URLs/fields), not the dependency. |
| Sync ticker resolve in request path | Local instrument index + daily Celery sync | D-11 forbids request-path external fetch. Local index is the only compliant option (Open Q1). |

**Installation:** none — `npm install` / `pip install` add nothing this phase.

## Architecture Patterns

### System Architecture Diagram

```
                         ┌───────────────────── Celery beat (pricing queue) ─────────────────────┐
                         │  refresh_gold_rates   refresh_crypto_rates   refresh_tse_rates        │
                         │  (~hourly, min=30)    (~every 10 min, 24/7)  (Sat–Wed 9–12:30 Tehran) │
                         │        │                     │                      │  + sync_tse_instruments (daily) │
                         └────────┼─────────────────────┼──────────────────────┼───────────────────┘
                                  ▼                      ▼                      ▼
                         GoldAdapter.fetch()   CryptoAdapter.fetch()   TseAdapter.fetch()      TseAdapter.search()
                         bonbast.com/json      api.nobitex.ir          cdn.tsetmc.com          cdn.tsetmc.com
                         Toman  ── ×10 ──▶      /market/stats           GetClosingPriceInfo     GetInstrumentSearch
                         (fixed URL)           Rial ── ×1 ──▶           Rial ── ×1 ──▶          (→ TseInstrument index)
                                  │                      │                      │                      │
                                  ▼                      ▼                      ▼                      ▼
                    ┌──────────────────────────── catalog.upsert_rate (idempotent per bucket) ─────────────┐
                    │  PriceSource(slug, symbol) health row  +  FxRateSnapshot(append-only, symbol→IRR)     │
                    │  slugs: "gold" | "crypto" | "tse"   (freemarket_fx already present)                   │
                    └───────────────────────────────────────┬──────────────────────────────────────────────┘
                                                             │  latest_rate / catalog_is_stale(policy)
                                                             ▼
   HTTP request path (NO external fetch — D-11):   AssetSerializer
     GET /api/assets/  ───────────────────────────▶  KIND_SLUG[kind] → latest_rate → value_irr
     GET /api/assets/tse/resolve?q=فولاد ──────────▶  (queries LOCAL TseInstrument index only)   → default_currency
                                                             │
                                                             ▼
                                              React AssetsPage row + StalePriceBadge
                                              AddAssetDialog: gold / crypto / tse branches
```

### Recommended Extension Structure (no new app; extend `backend/apps/assets/`)
```
backend/apps/assets/
├── models.py        # + ASSET_KIND_CHOICES gold/crypto/tse; WIDEN symbol max_length (insCode);
│                    #   + TseInstrument(ins_code, ticker_l18, name_l30) unscoped index
├── instruments.py   # NEW constant: GOLD_INSTRUMENTS + CRYPTO_COINS (bilingual name + unit + source key)
├── adapters.py      # + GoldAdapter, CryptoAdapter, TseAdapter (+ gold_adapter()/crypto_adapter()/tse_adapter() factories)
├── catalog.py       # catalog_is_stale gains a per-slug policy (tse drops age-based axis)
├── tasks.py         # + refresh_gold_rates, refresh_crypto_rates, refresh_tse_rates, sync_tse_instruments
├── serializers.py   # FX_SLUG → KIND_SLUG map; _rate_to_irr(symbol, slug); staleness per (slug, symbol, policy);
│                    #   + display_name/unit read-only fields from instruments.py / TseInstrument
├── viewsets.py      # + @action resolve (detail=False) → queries TseInstrument locally (no external call)
├── admin.py         # + TseInstrument admin (unscoped); PriceSource already covers new slugs
└── config/settings/base.py  # + 3 (or 4) STABLE-name beat entries; pricing queue already consumed
```

### Pattern 1: Gold adapter = near-clone of `FreeMarketFxAdapter`
**What:** Same host, same token flow, same Toman×10, different keys → different symbols.
**When:** ASSET-01.
```python
# Source: backend/apps/assets/adapters.py (mirror FreeMarketFxAdapter lines 74-146)
_BONBAST_BASE_URL = "https://bonbast.com"          # FIXED constant — no SSRF (T-08-ssrf)
_TOMAN_TO_RIAL = Decimal("10")                      # bonbast quotes Toman → Rial catalog
# (symbol, bonbast /json key)  — key strings [ASSUMED]: verify against a live payload
_GOLD_KEYS = (("gold18k","gol18"),("coin_emami","emami1"),("coin_bahar","azadi1"),
              ("coin_half","azadi1_2"),("coin_quarter","azadi1_4"))
_MIN_GOLD_IRR = Decimal("1000000")                  # per-instrument sanity band (gram ≫ 1e6 IRR)
_MAX_GOLD_IRR = Decimal("100000000000")             # a coin can be ~1e10 IRR — band per family, tune

class GoldAdapter(PriceAdapter):
    slug = "gold"
    def fetch(self) -> list[RateResult]:
        # identical shape to FreeMarketFxAdapter.fetch: GET / for token, POST /json,
        # Decimal(str(raw)) * _TOMAN_TO_RIAL, sanity-band per instrument, raise on any miss.
        ...
```
> Isolation note: gold and FX hit the *same host* but are **separate adapters + slugs + tasks** (D-07). A bonbast outage legitimately stales both (the source really is down); a gold *parse* failure or markup change stales only `gold`. This satisfies success criterion 4 for parse/health isolation.

### Pattern 2: Crypto adapter — the inverse-landmine (NO ×10)
**What:** Nobitex `-rls` pairs are already Rial; store `×1`.
**When:** ASSET-03.
```python
# Source: api.nobitex.ir/market/stats  [CITED: apidocs.nobitex.ir]
_NOBITEX_BASE_URL = "https://api.nobitex.ir"        # FIXED constant — no SSRF
# response: {"status":"ok","stats":{"btc-rls":{"latest":"...","bestSell":"...","isClosed":false}, ...}}
class CryptoAdapter(PriceAdapter):
    slug = "crypto"
    def fetch(self) -> list[RateResult]:
        # GET /market/stats?srcCurrency=btc,eth,usdt&dstCurrency=rls (single request, comma-joined)
        # rate = Decimal(str(stats[f"{coin}-rls"]["latest"]))   # ALREADY RIAL — DO NOT ×10
        # sanity-band per coin; isClosed is informational only (24/7 market, not a staleness input)
        ...
```

### Pattern 3: TSE — resolve (add-time, local) vs. refresh (Celery), market-hours staleness
**What:** insCode is the stable machine key; Persian ticker is human-facing. Resolution must be local (D-11).
**When:** ASSET-04.
```python
# Refresh (Celery only): cdn.tsetmc.com/api/ClosingPrice/GetClosingPriceInfo/{insCode}
#   → pClosing (closing) / pDrCotVal (last trade); pick pDrCotVal in-hours else pClosing. RIAL → ×1.
#   Needs a browser-like User-Agent + retry-on-403 (already have backoff/jitter+capped retries).
# Resolve (request path, LOCAL ONLY): query TseInstrument index synced by a daily Celery task from
#   cdn.tsetmc.com/api/Instrument/GetInstrumentSearch/{q}  (LVal18AFC=ticker, LVal30=company, InsCode).
```

### Pattern 4: Market-hours-aware staleness for `tse` (D-06)
**What:** The whole trick: because the `tse` beat schedule only fires **during trading hours**, the failure-based staleness axis alone already yields market-hours-aware behavior — you only need to **drop the age-based axis** for `tse`.
**Why it works:** Outside hours the task doesn't run, so `last_attempt_ok` retains its last in-hours value (True after a good close) → not stale all evening/weekend. An in-hours failure flips `last_attempt_ok=False` → stale. On an Iranian public holiday the task may still fire; the fetch succeeds against TSETMC's last close (`last_attempt_ok=True`) → not stale — so a holiday calendar is **not required for staleness correctness**, only as an optional "don't bother fetching" optimization.
```python
# Source: backend/apps/assets/catalog.py — generalize catalog_is_stale
def catalog_is_stale(*, slug, symbol, ignore_age: bool = False) -> bool:
    source = PriceSource.objects.filter(slug=slug, symbol=symbol).first()
    if source is None or source.last_successful_fetch_at is None:
        return True
    if not source.last_attempt_ok:
        return True
    if ignore_age:                    # tse: weekend/evening last-close is legitimate
        return False
    return timezone.now() - source.last_successful_fetch_at > STALE_THRESHOLD()
# serializer calls with ignore_age=(slug == TSE_SLUG) for the asset's own symbol.
# The default_currency display-pivot check stays FX + age-based (unchanged).
```

### Anti-Patterns to Avoid
- **Applying ×10 to Nobitex `-rls` or TSETMC prices.** They are already Rial. ×10 makes valuations 10× too high — the inverse of the classic Toman bug and just as silent.
- **A single "refresh all prices" task.** Violates D-07/Pitfall 6; one source's 403 would stale everything. One task per slug.
- **Synchronous TSETMC call in the resolve endpoint.** Violates D-11; blocks the request path on a 403-prone source. Use the local index.
- **Keying the tse catalog by Persian ticker to dodge the migration.** Tickers can change/collide; every TSE library keys by insCode. Widen `symbol` and key by insCode.
- **Age-based staleness for `tse`.** A 3-day weekend/holiday exceeds any sane threshold and would show a false stale badge on every بورس row (breaks D-06).
- **Reusing the FX `_round_to_interval` (hourly floor) for the ~10-min crypto task.** Crypto needs a ~10-min bucket so retries within the window stay idempotent but distinct fetches append. Give each task its own bucket granularity.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| HTTP client + test seam | New httpx wrapper | Copy `FreeMarketFxAdapter` client shell + `transport` kwarg | Proven, 10s timeout, pool-per-fetch (WR-02) |
| Idempotent price write | Blind `.create()` | `catalog.upsert_rate` (`update_or_create` on `(source,symbol,bucket)`) | Pitfall 6 handled; also the manual-override path |
| Staleness + last-known fallback | New freshness logic | Extend `catalog_is_stale` with `ignore_age` | Keeps ASSET-06 (never blank) intact |
| Retry/backoff | Manual loop | `@shared_task(bind=True, max_retries=5, retry_backoff=True, retry_jitter=True)` + `self.retry(exc=...)` | Same as `refresh_fx_rates` |
| Money/decimal display | JS number math | `formatMoney` (value) / plain-decimal localizer (quantity, per UI-SPEC §Numeral) | Pitfall 1; crypto 8dp never truncated |
| TSE instrument identity | Re-resolve ticker every fetch | Daily-synced `TseInstrument` index keyed by insCode | Fewer fragile requests; stable key |
| Beat cadence timezone | UTC crontab math | `CELERY_TIMEZONE="Asia/Tehran"` (already set) + `crontab(day_of_week="sat-wed", hour="9-12", minute="*/15")` | Tehran-local market hours already the beat zone |

**Key insight:** The only genuinely new code is three `fetch()` parse bodies + the resolve/sync for TSE. Everything structural already exists and must be *reused*, not re-derived.

## Runtime State Inventory

> This is an *extension* phase (not a rename), but it mutates shared runtime state via `DatabaseScheduler` and the catalog. Relevant categories:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | Existing `PriceSource`/`FxRateSnapshot` rows under `freemarket_fx`. New slugs `gold`/`crypto`/`tse` create new rows via `get_or_create` — no conflict. **`Asset.symbol max_length=12` cannot hold a 17-digit TSE insCode** (`[VERIFIED: InsCode e.g. 35425587644337450]`). | **Migration: widen `Asset.symbol` and `PriceSource.symbol` to ≥32** (see Open Q2). New `TseInstrument` model + migration. |
| Live service config | `CELERY_BEAT_SCHEDULE` is synced into `django_celery_beat` `PeriodicTask` DB rows by `DatabaseScheduler` on beat startup. New STABLE-named entries add rows; **removing/renaming an entry orphans its DB row** (Pitfall 8, already flagged in `base.py`). | Add STABLE-named beat entries; never rename. No manual DB step. |
| OS-registered state | None — no OS scheduler; Celery beat only. | None — verified (single beat process in compose). |
| Secrets/env vars | None new. All three sources are unauthenticated for market data (no API key). `TELEGRAM_*` unrelated. | None. |
| Build artifacts | `docker-compose.yml` worker already consumes `-Q celery,notifications,pricing` (fixed in Phase 8, 08-03). **No compose change this phase** — verify live with `celery -A config inspect active_queues`. | Verify only. |

## Common Pitfalls

### Pitfall 1: The Toman/Rial landmine cuts BOTH ways (D-12)
**What goes wrong:** Sources disagree on unit. bonbast/tgju quote **Toman** (need ×10); Nobitex `-rls` and TSETMC quote **Rial** (need ×1). A blanket "always ×10 because Iranian source" makes crypto and بورس 10× too high; forgetting ×10 on gold makes it 10× too low.
**Why it happens:** The Phase-8 precedent (`_TOMAN_TO_RIAL = Decimal("10")`) invites copy-paste onto every adapter.
**How to avoid:** The multiplier is a **per-adapter constant** decided by the source's actual unit: gold ×10, crypto ×1, tse ×1. Confirm each against a live payload during implementation. Pin the stored Rial value against a known input in each adapter test (§Validation Architecture) — this is the single highest-value assertion in the phase.
**Warning signs:** A crypto holding worth ~10× the real Toman price; a gold gram worth ~1/10.

### Pitfall 2: TSE insCode overflows `symbol`
**What goes wrong:** `Asset.symbol`/`PriceSource.symbol` are `max_length=12`; a TSETMC insCode is up to 17 digits → silent truncation or `DataError`.
**How to avoid:** Widen both to ≥32 (single migration) and key the tse catalog by insCode. Store the Persian ticker in `Asset.name` (the row's primary display per UI-SPEC).
**Warning signs:** insCode-keyed lookups miss; DB `value too long` on TSE create.

### Pitfall 3: TSETMC 403 / anti-scraping
**What goes wrong:** `cdn.tsetmc.com` intermittently returns 403 to non-browser clients.
**How to avoid:** Send a realistic `User-Agent` header from the tse adapter; treat 403 as **retryable** (it already flows through the capped backoff+jitter retry → degrade-to-stale). Fixed constant base URL (no SSRF). Never log the URL/body.
**Warning signs:** `tse` source perpetually stale; 403 in worker logs.

### Pitfall 4: Ticker resolve leaks an external call into the request path
**What goes wrong:** A naive `resolve` endpoint calls `GetInstrumentSearch` synchronously → violates D-11, blocks the request on a 403-prone host, and can hang the web worker.
**How to avoid:** A daily Celery task syncs the TSETMC instrument list into a local `TseInstrument` index; the resolve `@action` queries **only** that local table. The add flow validates against local data instantly (no network).
**Warning signs:** Add-dialog "Checking…" spinner stalls; web worker latency spikes when TSETMC is slow.

### Pitfall 5 (inherited): scraping fragility / ToS unknown
**What goes wrong:** Any of the three shapes can drift; ToS/legality is unverified.
**How to avoid:** Defensive parse (raise → degrade to stale), per-source health, one-file adapter swap seam, manual-override snapshot as the always-available fallback (Phase-8 `is_manual` path). **Flag ToS/legality as a LOW-confidence open item for the user** — do not assume legality (Open Q3).

## Code Examples

### Beat entries (STABLE names — Pitfall 8)
```python
# Source: backend/config/settings/base.py — add to CELERY_BEAT_SCHEDULE (crontab already imported)
"refresh-gold-rates":    {"task": "apps.assets.tasks.refresh_gold_rates",
                          "schedule": crontab(minute=30)},                       # ~hourly, offset from FX
"refresh-crypto-rates":  {"task": "apps.assets.tasks.refresh_crypto_rates",
                          "schedule": crontab(minute="*/10")},                   # every 10 min, 24/7
"refresh-tse-rates":     {"task": "apps.assets.tasks.refresh_tse_rates",
                          "schedule": crontab(day_of_week="sat-wed", hour="9-12", minute="*/15")},  # Tehran-local (CELERY_TIMEZONE)
"sync-tse-instruments":  {"task": "apps.assets.tasks.sync_tse_instruments",
                          "schedule": crontab(hour=6, minute=0)},                # daily local-index refresh
```

### Serializer generalization (kind → slug)
```python
# Source: backend/apps/assets/serializers.py — replace the single FX_SLUG branch
KIND_SLUG = {"currency": "freemarket_fx", "gold": "gold", "crypto": "crypto", "tse": "tse"}

def _rate_to_irr(self, symbol, slug):                 # was hardcoded FX_SLUG
    if not symbol or symbol == "IRR":
        return Decimal(1)
    return catalog.latest_rate(slug=slug, symbol=symbol)

def _value_irr(self, obj):
    if obj.kind in ("currency", "gold", "crypto", "tse"):
        if obj.quantity is None: return None
        rate = self._rate_to_irr(obj.symbol, KIND_SLUG[obj.kind])   # already IRR
        return None if rate is None else obj.quantity * rate
    # manual: latest ValuationSnapshot → IRR (unchanged)
    ...
# get_is_stale iterates (slug, symbol) pairs: the asset's own (KIND_SLUG[kind], symbol,
# ignore_age=kind=="tse") PLUS the default_currency FX pivot (age-based). Both must be fresh.
```

### Adapter test seam (mock the source — mirrors 08-03)
```python
# Source: backend/apps/assets/tests/test_adapter.py pattern (httpx.MockTransport)
def test_crypto_stored_in_rial_not_toman():
    adapter = CryptoAdapter(transport=_stats_transport({"btc-rls": {"latest": "60000000000"}}))
    (r,) = [x for x in adapter.fetch() if x.symbol == "btc-rls"]
    assert r.rate == Decimal("60000000000")   # ×1 — NOT 600000000000 (the inverse-×10 bug)

def test_gold_toman_normalized_to_rial():
    adapter = GoldAdapter(transport=_json_transport({"gol18": 7000000}))   # Toman
    (g,) = [x for x in adapter.fetch() if x.symbol == "gold18k"]
    assert g.rate == Decimal("70000000")       # ×10
```

## State of the Art

| Old Approach | Current Approach | When | Impact |
|--------------|------------------|------|--------|
| Scrape TSETMC `Loader.aspx`/`tsev2` HTML | `cdn.tsetmc.com/api/*` JSON endpoints (`GetInstrumentSearch`, `GetClosingPriceInfo`) | ~2021+ | Cleaner JSON, but still 403-prone; UA + retry required |
| Nobitex per-pair `v2/orderbook/{PAIR}` | `market/stats` (all requested pairs in one call, `dstCurrency=rls`) | current | One request for the whole coin set; fewer rate-limit hits |
| Toman-global crypto + FX convert | Toman-direct Iranian-exchange price (D-03) | this project | Single staleness axis; matches what users transact at |

**Deprecated/outdated:** `www.tsetmc.com/tsev2/data/...` legacy endpoints still work but the `cdn.tsetmc.com/api/*` JSON is the current shape the maintained wrappers target.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | bonbast `/json` gold key strings are `gol18`/`emami1`/`azadi1`/`azadi1_2`/`azadi1_4` | Standard Stack, Pattern 1 | Adapter raises → gold degrades to stale until keys corrected. Low risk (defensive parse + manual-override fallback); verify against a live payload first. |
| A2 | Nobitex `-rls` `latest`/`bestSell` are in **Rial** | Pattern 2, Pitfall 1 | If actually Toman, crypto is 10× low. Verify against a live BTC price before locking the ×1. |
| A3 | TSETMC `pClosing`/`pDrCotVal` are in **Rial** | Pattern 3 | If Toman, بورس 10× off. Verify against a known stock's board price. |
| A4 | TSETMC/Nobitex/bonbast market-data access is legally acceptable for single-user personal use | Open Q3 | ToS/legal exposure — **user must confirm**; do not assume. |
| A5 | Nobitex `market/stats` needs no auth and one request covers all coins | Standard Stack | If auth/paging needed, per-coin fallback; minor task change. |
| A6 | A 17-digit insCode is the max width; `max_length=32` is ample | Pitfall 2, Open Q2 | If longer exists, widen further. Very low risk. |

## Open Questions (RESOLVED)

*All five resolved and traced into the plans: Q1 local `TseInstrument` index → 09-01/04/05; Q2 widen `symbol` + `PriceSource.display_name` → 09-01; Q3 source ToS → dispositioned "accept" in the 09-08 threat model; Q4 per-family gold sanity band → 09-03; Q5 per-task crypto bucket granularity → 09-05.*

1. **TSE ticker-resolve mechanism (D-05 vs D-11).**
   - Known: D-11 forbids request-path external fetch; the add-dialog needs an instant resolve/validate affordance.
   - Unclear: local-index vs. async-task-resolve.
   - **Recommendation:** Local `TseInstrument` index synced by a daily Celery task; resolve `@action` queries it locally. Add a `sync-tse-instruments` beat entry. This is the only D-11-compliant design that keeps the affordance instant.

2. **TSE insCode storage — a small migration is warranted (contradicts CONTEXT "no schema change").**
   - Known: insCode is 17 digits; `symbol max_length=12` can't hold it.
   - **Recommendation:** Widen `Asset.symbol` + `PriceSource.symbol` to `max_length=32`; store insCode in `symbol`, Persian ticker in `name`. The resolved **company name** (LVal30) is *optional* per UI-SPEC — home it on `PriceSource` (add a nullable `display_name`, also reusable for other slugs) OR drop it for v1 (ticker-only row). Flag both to the planner; default = widen symbol + optional `PriceSource.display_name`.

3. **Source ToS / legality (LOW confidence — do not assume).**
   - Known: widespread community scraping of all three; no authoritative ToS reviewed.
   - **Recommendation:** Surface to the user as an explicit accept/decline before relying on scraping beyond single-user personal use. Manual-override path already provides a legal-safe fallback.

4. **Gold sanity-band per family.** A gram (~1e7 IRR) and a full coin (~1e10 IRR) differ by 3 orders of magnitude → a single band is loose. Recommendation: per-symbol (or per-family: gram vs coin) min/max bands so a garbled coin price can't pass as a plausible gram and vice versa.

5. **Crypto bucket granularity.** The FX task floors to the hour. A ~10-min crypto cadence needs a ~10-min `fetched_at` bucket so idempotency holds within the window without collapsing distinct fetches. Recommendation: per-task `_round_to_interval` granularity.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Outbound HTTPS from Celery worker → bonbast.com | Gold fetch | ✓ (FX already fetches it in prod) | — | manual-override snapshot |
| Outbound HTTPS → api.nobitex.ir | Crypto fetch | assumed ✓ (same egress) | — | manual-override snapshot |
| Outbound HTTPS → cdn.tsetmc.com | TSE fetch + instrument sync | assumed ✓ | — | manual-override snapshot; 403 → retry/stale |
| `pricing` queue consumed by worker | All three tasks | ✓ (fixed Phase-8, `-Q ...,pricing`) | — | — |
| `CELERY_TIMEZONE=Asia/Tehran` | tse market-hours beat | ✓ (set in base.py:253) | — | — |
| `django_celery_beat` DatabaseScheduler | new beat entries | ✓ (Phase 5/6) | — | — |

**Missing dependencies with no fallback:** none identified — all three sources are already reachable or share the FX egress; the manual-override snapshot is a universal fallback (Phase-8 `is_manual`).
**Missing dependencies with fallback:** TSETMC 403 → capped-retry then degrade-to-stale (last close preserved).

## Validation Architecture

> `workflow.nyquist_validation: true` — this section is REQUIRED and a VALIDATION.md is generated from it. Every adapter test mocks the external source via `httpx.MockTransport` / monkeypatch, mirroring 08-03 `test_adapter.py` / `test_refresh_task.py`.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | pytest + pytest-django (`pytestmark = pytest.mark.django_db`) |
| Config file | `backend/pytest.ini` / `backend/conftest.py` (`alice`/`bob`/`api_client` fixtures) + `apps/assets/tests/conftest.py` (`price_source` fixture) |
| Quick run command | `docker compose exec backend pytest apps/assets/tests/test_adapter.py apps/assets/tests/test_refresh_task.py -x` |
| Full suite command | `docker compose exec backend pytest apps/assets -q` |

### Load-Bearing Truth → Test Map
| Truth (failure mode it catches) | Test Type | Automated Command | File Exists? |
|--------------------------------|-----------|-------------------|-------------|
| Gold Toman→Rial ×10 correct (10× low valuations) | unit (mock transport) | `pytest apps/assets/tests/test_gold_adapter.py::test_gold_toman_normalized_to_rial -x` | ❌ Wave 0 |
| Crypto `-rls` stored ×1 not ×10 (10× high valuations) | unit (mock transport) | `pytest apps/assets/tests/test_crypto_adapter.py::test_crypto_stored_in_rial_not_toman -x` | ❌ Wave 0 |
| TSE `pClosing`/`pDrCotVal` parsed in Rial (10× off) | unit (mock transport) | `pytest apps/assets/tests/test_tse_adapter.py::test_tse_price_rial -x` | ❌ Wave 0 |
| Malformed/absurd payload raises → degrade-to-stale (catalog poisoning) | unit | `pytest apps/assets/tests/test_*_adapter.py -k "raises or absurd" -x` | ❌ Wave 0 |
| Per-source isolation: gold fails, crypto/tse untouched (success crit. 4) | integration | `pytest apps/assets/tests/test_source_isolation.py -x` | ❌ Wave 0 |
| Idempotent per bucket per source (dup snapshots) | integration | `pytest apps/assets/tests/test_refresh_task.py -k idempotent -x` | extend existing |
| tse market-hours staleness: in-hours fail→stale; weekend last-close→NOT stale (false badge) | unit | `pytest apps/assets/tests/test_staleness.py -k "tse or ignore_age" -x` | extend existing |
| Serializer value for gold/crypto/tse = quantity×rate→IRR→default_currency (wrong value) | api | `pytest apps/assets/tests/test_assets_api.py -k "gold or crypto or tse" -x` | extend existing |
| `is_stale` attribution covers own symbol + FX pivot (stale shown fresh) | api | `pytest apps/assets/tests/test_assets_api.py -k stale -x` | extend existing |
| TSE resolve endpoint: local-only, hit→insCode+company, miss→400 (request-path fetch leak) | api | `pytest apps/assets/tests/test_tse_resolve.py -x` | ❌ Wave 0 |
| Tenant scoping: alice's gold/crypto/tse invisible to bob; catalog shared (data leak) | integration | `pytest apps/assets/tests/test_isolation.py -k "gold or crypto or tse" -x` | extend existing |
| Fixed constant URL per adapter (SSRF) | unit | `pytest apps/assets/tests/test_*_adapter.py -k base_url -x` | ❌ Wave 0 |
| insCode fits widened symbol (truncation/DataError) | model | `pytest apps/assets/tests/test_models.py -k inscode -x` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** the relevant adapter/task test (`-x`, < 30s).
- **Per wave merge:** `pytest apps/assets -q`.
- **Phase gate:** full `apps/assets` suite green + a live `celery -A config inspect active_queues` showing `pricing` before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `tests/test_gold_adapter.py` — covers ASSET-01 (×10, raises, base_url)
- [ ] `tests/test_crypto_adapter.py` — covers ASSET-03 (×1 inverse-landmine, raises, base_url)
- [ ] `tests/test_tse_adapter.py` — covers ASSET-04 (Rial parse, 403 retryable, base_url)
- [ ] `tests/test_source_isolation.py` — covers success criterion 4
- [ ] `tests/test_tse_resolve.py` — local-only resolve, hit/miss
- [ ] Extend `test_staleness.py` (tse `ignore_age`), `test_refresh_task.py` (3 tasks), `test_assets_api.py` (3 kinds), `test_isolation.py`, `test_models.py` (insCode width)
- [ ] `conftest.py` fixtures: `gold_source`, `crypto_source`, `tse_source`, `tse_instrument`

## Security Domain

> `security_enforcement` absent in config → treated as enabled (ASVS L1).

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V4 Access Control | yes | `OwnedModelViewSet` scopes holdings to owner; catalog + `TseInstrument` unscoped by design (shared, no owner data) |
| V5 Input Validation | yes | Upstream payload = untrusted: `Decimal(str(x))` boundary, per-symbol rate-sanity band, raise on shape mismatch; resolve query sanitized before local lookup |
| V6 Cryptography | no | No new secrets; all three sources unauthenticated for market data |
| V7 Error/Log | yes | Log only `type(exc).__name__` + slug — never URL, never upstream body (inherited discipline) |
| V12/V13 SSRF / API | yes | Every adapter base URL is a FIXED module constant, never derived from input — no SSRF surface |

### Known Threat Patterns for {Iranian scraper adapters + DRF + Celery}
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Tampered/absurd upstream price poisons "latest" | Tampering | Per-symbol sanity band + `Decimal(str(x))`; raise → degrade-to-stale, last-known preserved |
| Malicious/garbled markup drift | Tampering/DoS | Defensive parse raises; one-file adapter swap; manual-override fallback |
| SSRF via source URL | Tampering | Fixed constant base URL per adapter (no arg-derived host) |
| Upstream request pattern / body leaked to logs | Info Disclosure | No logging of URL/body; slug + exception type only |
| One source's 403/timeout stalls others | DoS | One task per slug, capped backoff+jitter, 10s timeout, per-source health |
| Cross-tenant holding read/write | Info Disclosure/Elevation | `get_object()` owner-scoping → 404; two-user isolation tests per new kind |
| Request-path external fetch (worker hang) | DoS | D-11: resolve queries local index only; all fetches in Celery |

## Sources

### Primary (HIGH confidence)
- `backend/apps/assets/{models,adapters,catalog,tasks,serializers,admin,viewsets}.py` + `tests/test_{adapter,refresh_task,staleness}.py` — the actual Phase-8 code being extended (VERIFIED by reading).
- `backend/config/settings/base.py` — `CELERY_TASK_ROUTES` (pricing routed), `CELERY_BEAT_SCHEDULE`, `CELERY_TIMEZONE=Asia/Tehran`, `FX_STALE_THRESHOLD_HOURS` (VERIFIED).
- `08-PATTERNS.md` / `08-RESEARCH.md` / `09-CONTEXT.md` / `09-UI-SPEC.md` (APPROVED) — the contract to honor.
- [apidocs.nobitex.ir](https://apidocs.nobitex.ir/en/) — Nobitex official market-data docs (market stats, `-rls` denomination, 429).

### Secondary (MEDIUM confidence)
- [nobitex/docs-api](https://github.com/nobitex/docs-api) + [nobitex-api wrapper](https://github.com/ABOLFAZLVALIKHANI/nobitex-api) — `market/stats` shape; `-rls` = Rial confirmed across wrappers.
- [BaseMax/bonbast-api](https://github.com/BaseMax/bonbast-api) — bonbast `/json` gold/coin keys (`gol18`, `emami1`, azadi variants) in Toman.
- [m-ahmadi/tse-client](https://github.com/m-ahmadi/tse-client) + [5j9/tsetmc](https://github.com/5j9/tsetmc) + [tsetmc PyPI](https://pypi.org/project/tsetmc/) — `cdn.tsetmc.com/api/Instrument/GetInstrumentSearch`, `GetClosingPriceInfo`, fields `InsCode`/`LVal18AFC`/`LVal30`/`pClosing`/`pDrCotVal`, 403 retry note.

### Tertiary (LOW confidence — flagged)
- Exact bonbast gold key strings (A1) — verify against a live payload.
- Source ToS/legality (A4) — no authoritative terms reviewed; user must confirm.

## Metadata

**Confidence breakdown:**
- Extension seams (models/serializer/tasks/catalog): HIGH — read the actual code; pattern is proven.
- Source endpoints/shapes: MEDIUM — bonbast host+flow VERIFIED in prod; Nobitex/TSETMC endpoints cross-verified across multiple maintained wrappers + official docs, exact key strings/units flagged for a live confirm.
- Toman/Rial per-source unit: MEDIUM-HIGH — gold Toman (matches FX prod), crypto/tse Rial (docs + wrappers); each pinned in a mandatory test.
- ToS/legality: LOW — deliberately not assumed.
- Schema-change finding (insCode width, resolve index): HIGH — insCode width is arithmetic; D-11 request-path rule is locked.

**Research date:** 2026-07-17
**Valid until:** ~2026-08-16 for the seams (stable); ~2026-07-24 for the source shapes (Iranian scrapers drift — treat as fragile-by-design regardless).
</content>
</invoke>
