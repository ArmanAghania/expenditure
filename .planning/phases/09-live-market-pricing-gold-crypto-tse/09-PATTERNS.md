# Phase 9: Live Market Pricing — Gold, Crypto & TSE - Pattern Map

**Mapped:** 2026-07-17
**Files analyzed:** 23 (7 new · 16 modified) — frontend `StalePriceBadge.tsx` reused verbatim (0 change)
**Analogs found:** 23 / 23 (this is an *extension* phase — every new file has a direct Phase-8 `apps/assets` analog in the same package)

> **Core finding:** Phase 9 is ~85% assembly against the Phase-8 pricing pipeline. There is **no new app**, **no new library**, and **no new component**. The genuinely net-new code is (a) three `PriceAdapter.fetch()` parse bodies, (b) a `catalog_is_stale(ignore_age=…)` axis for `tse`, (c) the TSE `insCode` symbol-width migration + local `TseInstrument` index + daily sync + local resolve `@action`, and (d) three add-dialog branches. Everything else is a copy-and-adapt of a file that already lives beside it.

---

## File Classification

### Backend

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `backend/apps/assets/adapters.py` (MOD: +GoldAdapter/CryptoAdapter/TseAdapter + factories) | adapter (fragile scraper) | request-response (HTTP fetch), transform | `FreeMarketFxAdapter` in the SAME file (adapters.py:74-153) | exact |
| `backend/apps/assets/instruments.py` (NEW: GOLD_INSTRUMENTS + CRYPTO_COINS constants) | config/constant | (static data) | `CURRENCY_CHOICES` / `ASSET_KIND_CHOICES` constant pattern (models.py:8-17); `_SYMBOL_KEYS` tuple (adapters.py:46) | role-match |
| `backend/apps/assets/tasks.py` (MOD: +refresh_gold/crypto/tse_rates + sync_tse_instruments) | task (Celery) | event-driven (beat), batch | `refresh_fx_rates` in the SAME file (tasks.py:43-72) | exact |
| `backend/apps/assets/catalog.py` (MOD: `catalog_is_stale` gains `ignore_age`) | service | CRUD (read/write model) | `catalog_is_stale` in the SAME file (catalog.py:89-97) | exact |
| `backend/apps/assets/models.py` (MOD: +3 kinds, widen `symbol`→32, +`TseInstrument`) | model + migration | CRUD | `ASSET_KIND_CHOICES` (models.py:8-11); unscoped `PriceSource` (models.py:29-54) | exact |
| `backend/apps/assets/migrations/0002_*.py` (NEW) | migration | schema | `migrations/0001_initial.py` | role-match |
| `backend/apps/assets/serializers.py` (MOD: `FX_SLUG`→`KIND_SLUG` map, `_rate_to_irr(slug)`, display metadata) | serializer | request-response, transform | `AssetSerializer` in the SAME file (serializers.py:63-317) | exact |
| `backend/apps/assets/viewsets.py` (MOD: +`resolve` @action) | controller (viewset) | request-response | `valuations` @action in the SAME file (viewsets.py:31-58) | exact |
| `backend/apps/assets/admin.py` (MOD: +`TseInstrument` admin) | config (admin) | CRUD | `PriceSourceAdmin` (unscoped, admin.py) | exact |
| `backend/config/settings/base.py` (MOD: +3-4 beat entries) | config | event-driven (beat schedule) | `refresh-fx-rates` entry (base.py:298-301) | exact |

### Backend tests (`backend/apps/assets/tests/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `test_gold_adapter.py` (NEW) | test | request-response | `test_adapter.py` (MockTransport seam) | exact |
| `test_crypto_adapter.py` (NEW) | test | request-response | `test_adapter.py` | exact |
| `test_tse_adapter.py` (NEW) | test | request-response | `test_adapter.py` | exact |
| `test_source_isolation.py` (NEW) | test (integration) | event-driven | `test_refresh_task.py` (degrade branch) | role-match |
| `test_tse_resolve.py` (NEW) | test (api) | request-response | `test_assets_api.py` | role-match |
| `conftest.py` (MOD: +`gold_source`/`crypto_source`/`tse_source`/`tse_instrument`) | test fixture | (data) | `price_source` fixture (conftest.py:17-28) | exact |
| `test_staleness.py` (MOD: +`ignore_age`/tse) | test | CRUD | this file (test_staleness.py:26-54) | exact |
| `test_refresh_task.py` (MOD: +3 tasks) | test | event-driven | this file (test_refresh_task.py:54-127) | exact |
| `test_assets_api.py` (MOD: +3 kinds) | test (api) | request-response | this file | exact |
| `test_isolation.py` (MOD: +3 kinds tenant scope) | test (integration) | CRUD | this file | exact |
| `test_models.py` (MOD: +insCode width) | test (model) | CRUD | this file (test_models.py) | exact |

### Frontend

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `frontend/src/lib/api/useAssets.ts` (MOD: `AssetKind` +gold/crypto/tse, `Asset` fields, resolve hook) | api-client + hook | request-response | this file (`Asset` type useAssets.ts:27-47; `useUpdateValuation` :171-190) | exact |
| `frontend/src/features/assets/AddAssetDialog.tsx` (MOD: kind Select + 3 branches + ticker-resolve) | component | request-response (form) | this file (currency branch AddAssetDialog.tsx:279-360) | exact |
| `frontend/src/features/assets/AssetsPage.tsx` (MOD: kindBadge/renderRow/KIND_FILTERS) | component | CRUD (list) | this file (`kindBadge` :160-172; `renderRow` :259-341; `secondaryLine` :180-213) | exact |
| `frontend/src/i18n/locales/{en,fa}/assets.json` (MOD: +new keys) | config (i18n) | (static) | this file (en/assets.json existing keys) | exact |
| `frontend/src/features/assets/StalePriceBadge.tsx` | component | display | — REUSED VERBATIM, no change (source-agnostic props) | n/a |

---

## Pattern Assignments

### `backend/apps/assets/adapters.py` — GoldAdapter / CryptoAdapter / TseAdapter (adapter, request-response + transform)

**Analog:** `FreeMarketFxAdapter` in the same file (adapters.py:74-153). All three new adapters subclass `PriceAdapter` (adapters.py:59-71) and clone the `FreeMarketFxAdapter` skeleton: fixed-constant base URL, `transport` test seam only (no persistent client), context-managed `httpx.Client` per fetch, `Decimal(str(x))` boundary parse, per-symbol sanity band, raise on any miss.

**SSRF-safe fixed base URL + per-adapter unit constant** (mirror adapters.py:27-47):
```python
# adapters.py:27-47 — the constants block to clone per adapter
_FREEMARKET_BASE_URL = "https://bonbast.com"          # FIXED — never derived from an arg (T-08-ssrf)
_TOMAN_TO_RIAL = Decimal("10")                         # bonbast quotes Toman -> IRR pivot
_MIN_RATE_IRR = Decimal("1000")
_MAX_RATE_IRR = Decimal("1000000000")
_SYMBOL_KEYS = (("USD", "usd1"), ("EUR", "eur1"))       # (catalog symbol, source key)
```
> **D-12 landmine, per-adapter:** `GoldAdapter._TOMAN_TO_RIAL = Decimal("10")` (bonbast Toman, same as FX). `CryptoAdapter` and `TseAdapter` have **NO multiplier / `×1`** — Nobitex `-rls` and TSETMC are already Rial. Copying `_TOMAN_TO_RIAL` onto crypto/tse is the inverse-×10 bug (RESEARCH Pitfall 1).

**Client lifecycle + defensive fetch** (clone adapters.py:95-122 — note the context-managed client, `raise_for_status`, JSON shape guard):
```python
# adapters.py:105-122
with httpx.Client(
    base_url=_FREEMARKET_BASE_URL,
    timeout=self._timeout,
    transport=self._transport,          # ONLY test seam (mirrors TelegramClient)
) as client:
    ...
    reply.raise_for_status()
    try:
        payload = reply.json()
    except ValueError as exc:
        raise ValueError("...: non-JSON payload") from exc
    if not isinstance(payload, dict):
        raise ValueError("...: unexpected payload shape")
    return [RateResult(symbol, self._parse_rate(payload, key)) for symbol, key in _SYMBOL_KEYS]
```

**Boundary parse + sanity band** (clone adapters.py:132-146 — reject bool/non-numeric, strip commas, `Decimal(str(raw))`, sanity range):
```python
# adapters.py:132-146
if isinstance(raw, bool) or not isinstance(raw, (str, int)):
    raise ValueError(f"...: non-numeric value for {key}")
try:
    toman = Decimal(str(raw).replace(",", "").strip())
except InvalidOperation as exc:
    raise ValueError(f"...: unparseable value for {key}") from exc
rate = toman * _TOMAN_TO_RIAL           # crypto/tse: drop this multiply (×1)
if not (_MIN_RATE_IRR <= rate <= _MAX_RATE_IRR):
    raise ValueError(f"...: rate for {key} outside sanity range")
```

**Per-adapter deltas vs. the analog:**
- **GoldAdapter** (`slug="gold"`): identical to `FreeMarketFxAdapter` (same host + token flow at adapters.py:124-130) — only `_SYMBOL_KEYS` becomes the `GOLD_INSTRUMENTS` source keys (`gol18`/`emami1`/`azadi1`/`azadi1_2`/`azadi1_4`). Per-family sanity band (gram ~1e7 vs coin ~1e10 — RESEARCH Open Q4).
- **CryptoAdapter** (`slug="crypto"`): base URL `https://api.nobitex.ir`, no token step, `GET /market/stats?srcCurrency=btc,eth,usdt&dstCurrency=rls`, read `payload["stats"][f"{coin}-rls"]["latest"]`, **`×1`**.
- **TseAdapter** (`slug="tse"`): base URL `https://cdn.tsetmc.com`, **browser-like `User-Agent` header** (RESEARCH Pitfall 3 — 403-prone; 403 already flows through the task retry), `GetClosingPriceInfo/{insCode}` → `pDrCotVal`/`pClosing`, **`×1`**. Also gets a `search(q)` method used by `sync_tse_instruments` (NOT by the request path).

**Factory seam** (one per adapter — clone `fx_adapter()` adapters.py:149-153): `gold_adapter()`, `crypto_adapter()`, `tse_adapter()`. Tasks and tests monkeypatch these.

---

### `backend/apps/assets/instruments.py` (NEW — config/constant)

**Analog:** the constant-not-a-table pattern of `ASSET_KIND_CHOICES` (models.py:8-11) + `CURRENCY_CHOICES`, and the `(symbol, source_key)` tuple shape of `_SYMBOL_KEYS` (adapters.py:46). Per D-01/D-04 the curated gold instruments and coins are a Python constant carrying bilingual display name + unit + source key — extendable without a schema change. The serializer reads this for the row's display-name/unit metadata (see below). Shape (from RESEARCH §Standard Stack lines 99-105):
```python
GOLD_INSTRUMENTS = {          # catalog symbol -> {source_key, unit, name_en, name_fa}
    "gold18k":     {"key": "gol18",    "unit": "gram", ...},
    "coin_emami":  {"key": "emami1",   "unit": "coin", ...},
    # coin_bahar / coin_half / coin_quarter ...
}
CRYPTO_COINS = {"BTC": {"pair": "btc-rls", ...}, "ETH": {...}, "USDT": {...}}
```

---

### `backend/apps/assets/tasks.py` — refresh_gold/crypto/tse_rates + sync_tse_instruments (task, event-driven/batch)

**Analog:** `refresh_fx_rates` in the same file (tasks.py:43-72). One task **per source** (never a monolith — D-07/Pitfall 6); each clones the try/fetch/degrade/upsert body verbatim, differing only in adapter factory, symbol set, and bucket granularity.

**Task decorator + idempotent bucket + degrade-to-stale** (clone tasks.py:37-72):
```python
# tasks.py:37-41 — bucket floor (per-task granularity: FX hourly; crypto ~10-min; RESEARCH Open Q5)
def _round_to_interval(when):
    return when.replace(minute=0, second=0, microsecond=0)

# tasks.py:43-72 — the per-source body to clone
@shared_task(bind=True, max_retries=5, retry_backoff=True, retry_jitter=True)
def refresh_fx_rates(self):
    adapter = fx_adapter()
    bucket = _round_to_interval(timezone.now())
    try:
        results = adapter.fetch()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("... degraded for %s: %s", adapter.slug, type(exc).__name__)  # V7: slug + exc type ONLY
        for symbol in _FX_SYMBOLS:
            catalog.record_failed_attempt(slug=adapter.slug, symbol=symbol)
        raise self.retry(exc=exc)
    for rate_result in results:
        catalog.upsert_rate(slug=adapter.slug, symbol=rate_result.symbol, rate=rate_result.rate,
                            fetched_at=bucket, source_timestamp=rate_result.source_timestamp, ok=True)
    return f"refreshed:{len(results)}"
```

**Per-task deltas:**
- Symbol list for `record_failed_attempt` loop = the class's catalog symbols (gold instrument keys / coin symbols / the owner-held tse insCodes — for tse, iterate the distinct `PriceSource.symbol` under `slug="tse"`, since instruments are dynamic).
- **Crypto** needs its own `_round_to_interval` granularity (~10-min bucket) so retries within the window stay idempotent but distinct fetches append (RESEARCH anti-pattern line 238).
- **`sync_tse_instruments`** (NEW shape, no direct clone): a daily task that calls `TseAdapter.search`/instrument-list and `update_or_create`s `TseInstrument` rows. It does NOT use `catalog.upsert_rate`. Model the write loop on `upsert_rate`'s `update_or_create` idempotency (catalog.py:43-52).

---

### `backend/apps/assets/catalog.py` — `catalog_is_stale(ignore_age=…)` (service, CRUD)

**Analog:** `catalog_is_stale` in the same file (catalog.py:89-97). Add one keyword param; the market-hours trick (D-06) is just dropping the age axis for tse (RESEARCH Pattern 4). `upsert_rate` (catalog.py:23-65), `record_failed_attempt` (catalog.py:68-74), `latest_rate` (catalog.py:77-86) are reused **unchanged** per new slug.

**Exact edit** (extend catalog.py:89-97):
```python
def catalog_is_stale(*, slug, symbol, ignore_age: bool = False) -> bool:
    source = PriceSource.objects.filter(slug=slug, symbol=symbol).first()
    if source is None or source.last_successful_fetch_at is None:
        return True
    if not source.last_attempt_ok:            # in-hours failure -> stale (works for tse too)
        return True
    if ignore_age:                            # tse: weekend/evening last-close is legitimate (D-06)
        return False
    return timezone.now() - source.last_successful_fetch_at > STALE_THRESHOLD()
```
> The default-currency FX display-pivot staleness check stays age-based (`ignore_age=False`) — unchanged.

---

### `backend/apps/assets/models.py` + migration 0002 (model, CRUD)

**Analog:** `ASSET_KIND_CHOICES` (models.py:8-11) and the unscoped `PriceSource` (models.py:29-54).

**Three edits:**
1. **Add kinds** (models.py:8-11) — append `("gold","Gold"),("crypto","Crypto"),("tse","Stocks (TSE)")`. `Asset.kind` `max_length=12` already fits (models.py:94).
2. **Widen `symbol` 12→32** on `Asset.symbol` (models.py:99), `PriceSource.symbol` (models.py:38), `FxRateSnapshot.symbol` (models.py:66) — the TSETMC insCode is 17 digits (RESEARCH Pitfall 2). Migration mirrors the `AlterField` shape of the `CharField(max_length=…)` columns in `migrations/0001_initial.py` (symbol at 0001:26,41,74). `quantity`/`rate` are already 30/8 — no change (models.py:42,67,102).
3. **New `TseInstrument`** — mirror the **unscoped `PriceSource`** pattern (models.py:29-54: plain `models.Model`, NOT `OwnedModel`; the deliberate shared-catalog exception per the docstring at models.py:20-26). Fields: `ins_code` (unique, `max_length=32`), `ticker_l18` (Persian ticker, indexed), `name_l30` (company). A `UniqueConstraint`/`db_index` like `uniq_source_symbol` (models.py:48-51).

Optionally add a nullable `PriceSource.display_name` for the tse company name / gold instrument name (RESEARCH Open Q2) — same migration.

---

### `backend/apps/assets/serializers.py` — KIND_SLUG map + display metadata (serializer, transform)

**Analog:** `AssetSerializer` in the same file (serializers.py:63-317). Generalize the single hardcoded `FX_SLUG` (serializers.py:27) into a kind→slug map; the value/staleness/last-fetch machinery already iterates symbol sets, so it extends cleanly (D-09).

**The map** (replace the constant at serializers.py:27):
```python
FX_SLUG = "freemarket_fx"   # keep (used as the display-pivot slug)
KIND_SLUG = {"currency": "freemarket_fx", "gold": "gold", "crypto": "crypto", "tse": "tse"}
```

**`_rate_to_irr` gains a slug arg** (edit serializers.py:139-145):
```python
def _rate_to_irr(self, symbol, slug=FX_SLUG):
    if not symbol or symbol == "IRR":
        return Decimal(1)
    return catalog.latest_rate(slug=slug, symbol=symbol)
```

**`_value_irr` — extend the `currency` branch to the price-kinds** (edit serializers.py:153-171):
```python
if obj.kind in ("currency", "gold", "crypto", "tse"):
    if obj.quantity is None:
        return None
    rate = self._rate_to_irr(obj.symbol, KIND_SLUG[obj.kind])   # already IRR
    return None if rate is None else obj.quantity * rate
# manual: unchanged (latest ValuationSnapshot -> IRR)
```

**`_value_source_symbols` + `get_is_stale` + `get_last_successful_fetch_at`** (serializers.py:186-248) — today they hardcode `slug=FX_SLUG`. Generalize to attribute each symbol to its own slug, and pass `ignore_age=(obj.kind == "tse")` for the asset's OWN symbol; the `default_currency` FX pivot stays `FX_SLUG` + age-based. This is where D-06/D-09 land: iterate `(slug, symbol, ignore_age)` triples and `any(catalog.catalog_is_stale(...))` (serializers.py:227-235).

**Display metadata (new read-only fields)** — per UI-SPEC §1b serializer note (lines 129) the row must NOT hardcode names. Add read-only `SerializerMethodField`s for the gold instrument display name + unit (from `instruments.GOLD_INSTRUMENTS`), the crypto coin name (`instruments.CRYPTO_COINS`), and the tse company name (from `TseInstrument`/`PriceSource.display_name`). Add them to `Meta.fields` (serializers.py:105-127) exactly like the existing computed fields (`value`/`gain`/`is_stale`).

**Create-invariants** (validate() serializers.py:251-286) — the `kind == "currency" and not symbol` guard (serializers.py:261-264) extends to require a symbol for gold/crypto/tse too; name defaulting to symbol (serializers.py:268-285) applies the same way.

---

### `backend/apps/assets/viewsets.py` — `resolve` @action (controller, request-response)

**Analog:** the `valuations` @action in the same file (viewsets.py:31-58). The new resolve action mirrors its decorator + Response shape but is **`detail=False`**, **read-only**, and **queries the local `TseInstrument` index ONLY** — never an external call (D-11/Pitfall 4).

**Skeleton** (mirror viewsets.py:31-58):
```python
@action(detail=False, methods=["get"], url_path="tse/resolve")
def resolve(self, request):
    q = request.query_params.get("q", "").strip()
    # sanitize q -> query LOCAL TseInstrument only (NO httpx here — request path is fetch-free, D-11)
    hit = TseInstrument.objects.filter(ticker_l18=q).first()   # or normalized match
    if hit is None:
        return Response({"detail": "No stock found with this ticker."},
                        status=status.HTTP_400_BAD_REQUEST)
    return Response({"ins_code": hit.ins_code, "name": hit.name_l30})
```
`filterset_fields = ["kind"]` (viewsets.py:24) already supports the new kinds' list filtering — no change needed there.

---

### `backend/apps/assets/admin.py` — TseInstrument admin

**Analog:** `PriceSourceAdmin` (unscoped, plain `admin.ModelAdmin`, `admin_site.register(...)`). Register `TseInstrument` the same way — it holds no owner data (unscoped by design). `PriceSourceAdmin`/`FxRateSnapshotAdmin` already cover the new slugs (the D-07 manual-override path at `FxRateSnapshotAdmin.save_model` works for gold/crypto/tse rows unchanged).

---

### `backend/config/settings/base.py` — beat entries (config, event-driven)

**Analog:** the `refresh-fx-rates` entry (base.py:298-301) inside `CELERY_BEAT_SCHEDULE` (base.py:275). STABLE names — never rename (Pitfall 8, flagged in-file at base.py:296-299). `crontab` already imported (base.py:5); `CELERY_TIMEZONE="Asia/Tehran"` already set (base.py:253); `pricing` queue already routed (base.py:244) and consumed by the worker (`-Q ...,pricing`) — **no compose change** this phase.

**Add** (RESEARCH lines 298-305):
```python
"refresh-gold-rates":   {"task": "apps.assets.tasks.refresh_gold_rates",   "schedule": crontab(minute=30)},
"refresh-crypto-rates": {"task": "apps.assets.tasks.refresh_crypto_rates", "schedule": crontab(minute="*/10")},
"refresh-tse-rates":    {"task": "apps.assets.tasks.refresh_tse_rates",
                         "schedule": crontab(day_of_week="sat-wed", hour="9-12", minute="*/15")},  # Tehran-local
"sync-tse-instruments": {"task": "apps.assets.tasks.sync_tse_instruments", "schedule": crontab(hour=6, minute=0)},
```

---

### Backend tests

**Adapter tests** (`test_gold_adapter.py`, `test_crypto_adapter.py`, `test_tse_adapter.py` — NEW). **Analog:** `test_adapter.py` (the whole file). Clone the `_transport()` `MockTransport` builder (test_adapter.py:26-39), the parse-happy-path assertion (test_adapter.py:42-55), the malformed/missing/absurd `pytest.raises` cases (test_adapter.py:71-98), and `test_base_url_is_constant` (test_adapter.py:110-125). **The single highest-value assertion per file** is the Rial-normalization pin (RESEARCH lines 332-341):
```python
# gold: ×10 (test_adapter.py:54 shows the FX ×10 assertion to mirror)
assert g.rate == Decimal("70000000")     # 7,000,000 Toman -> ×10
# crypto: ×1 (the inverse-landmine guard)
assert r.rate == Decimal("60000000000")  # NOT ×10
```
tse adds a 403-retryable case (return `httpx.Response(403)` → assert `httpx.HTTPError` propagates, mirroring test_adapter.py:101-107) and asserts the `User-Agent` header is sent.

**`test_source_isolation.py`** (NEW — integration, success criterion 4). **Analog:** the degrade branch of `test_refresh_task.py` (test_refresh_task.py:84-100). Assert a `gold` fetch raising leaves `crypto`/`tse` `PriceSource` rows untouched (`last_attempt_ok` unchanged) — using the per-task monkeypatch pattern (test_refresh_task.py:50-51).

**`test_tse_resolve.py`** (NEW — api). **Analog:** `test_assets_api.py`. Assert a hit returns `ins_code`+company, a miss returns 400, and (D-11) that no external call is made (no transport monkeypatched → a real fetch would fail, proving local-only).

**`conftest.py`** (MOD). **Analog:** the `price_source` fixture (conftest.py:17-28). Add `gold_source`/`crypto_source`/`tse_source` (same shape, different slug/symbol) and a `tse_instrument` fixture (a seeded `TseInstrument` row).

**`test_refresh_task.py`** (MOD) — add the 3 tasks mirroring `test_refresh_upserts_usd_and_eur` / `test_refresh_idempotent_same_bucket` / `test_failure_degrades_not_crash` (test_refresh_task.py:54-114) via a per-task `_StubAdapter` (test_refresh_task.py:29-41).

**`test_staleness.py`** (MOD) — add tse `ignore_age` cases mirroring test_staleness.py:37-54: an aged-but-in-hours-ok tse source is NOT stale with `ignore_age=True`; an in-hours failure IS stale.

**`test_assets_api.py`** / **`test_isolation.py`** / **`test_models.py`** (MOD) — extend the existing currency-kind cases to gold/crypto/tse (value math, cross-tenant 404, and an insCode-width create test mirroring test_models.py:23-27).

---

### `frontend/src/lib/api/useAssets.ts` (api-client + hook, request-response)

**Analog:** this file. Three edits:
1. **`AssetKind`** (useAssets.ts:13) — `"currency" | "gold" | "crypto" | "tse" | "manual"`. `AssetSubtype` stays (useAssets.ts:15).
2. **`Asset` type** (useAssets.ts:27-47) — add read-only display-metadata fields the serializer now serves (e.g. `display_name`, `unit`, `resolved_name`) alongside `value_irr`/`is_stale` (useAssets.ts:38,42). Everything stays a `string | null` — never `Number` (useAssets.ts:33-38 discipline).
3. **Resolve hook** — clone `useUpdateValuation` (useAssets.ts:171-190): a `useQuery`/`useMutation` hitting `GET /api/assets/tse/resolve?q=…`, throwing `apiMutationError` on non-ok. `AssetCreatePayload` (useAssets.ts:56-71) gains no new required field (gold/crypto/tse reuse `symbol`/`quantity`/`cost_basis`).

### `frontend/src/features/assets/AddAssetDialog.tsx` (component, form)

**Analog:** this file's currency branch (AddAssetDialog.tsx:279-360). Per UI-SPEC §2a-2d:
- **Kind selector → grouped `Select`** (UI-SPEC §2a, the one structural change) replacing the 4-seg `ToggleButtonGroup` (AddAssetDialog.tsx:235-256); still `disabled={isEditMode}` (AddAssetDialog.tsx:246). `KIND_SEGMENTS` (AddAssetDialog.tsx:47) becomes a grouped option list (Live-priced / Manual).
- **Gold/crypto branches** clone the currency `Select` + `quantity` `TextField` (AddAssetDialog.tsx:284-323) with a **unit/symbol adornment instead of a currency code** — reuse `amountAdornment` (AddAssetDialog.tsx:221-227) but pass the instrument unit / coin symbol. Cost-basis + note reused verbatim (AddAssetDialog.tsx:325-358, 439-451).
- **TSE branch** — a Persian-text ticker `TextField` (NOT `dir="ltr"`), with the debounced inline resolve affordance (`CircularProgress`/`CheckCircleOutlined`/error `helperText`) driving the resolve hook; `requiredValid` (AddAssetDialog.tsx:173-179) extends: primary stays disabled until ticker resolved-valid AND quantity valid.
- `onSubmit` (AddAssetDialog.tsx:181-219) gets gold/crypto/tse cases mirroring the currency `createAsset.mutateAsync({ kind, symbol, quantity, cost_basis })` shape (AddAssetDialog.tsx:184-196).

### `frontend/src/features/assets/AssetsPage.tsx` (component, list)

**Analog:** this file. Per UI-SPEC §1:
- **`kindBadge`** (AssetsPage.tsx:160-172) — add `gold`/`crypto`/`tse` cases returning neutral glyph+label (`Toll`/`CurrencyBitcoin`/`CandlestickChart` — verify export names, UI-SPEC Note #7). Import glyphs beside the existing ones (AssetsPage.tsx:22-28).
- **`renderRow`** (AssetsPage.tsx:259-341) — gold/crypto/tse render the **currency-style `Paper` row** (AssetsPage.tsx:275-340), NOT the manual accordion (AssetsPage.tsx:263-273). The end cluster (value + `StalePriceBadge` + gain/loss + edit/delete at AssetsPage.tsx:305-336) is reused verbatim.
- **`secondaryLine`** (AssetsPage.tsx:180-213) — the one net-new numeral rule (UI-SPEC §Numeral / Note #2): gold/crypto/tse quantity is a **plain localized decimal + unit token**, NOT `formatMoney` (which is for the currency `quantityHeld` at AssetsPage.tsx:184-187). Use `toPersianDigits` on the raw string (imported already, AssetsPage.tsx:39). The `default_currency` value figure stays `formatMoney` (AssetsPage.tsx:177-178, unchanged).
- **`KIND_FILTERS`** (AssetsPage.tsx:69) — `["all","currency","gold","crypto","tse","manual"]`; the `ToggleButtonGroup` (AssetsPage.tsx:407-424) is allowed to wrap (UI-SPEC §1c). The `t("assets:filter.${value}")` union type (AssetsPage.tsx:418-421) extends.

### `frontend/src/i18n/locales/{en,fa}/assets.json` (config, i18n)

**Analog:** existing keys in `en/assets.json`. Add the UI-SPEC §Copywriting keys to BOTH locales: `kind.{gold,crypto,tse}` + `filter.{gold,crypto,tse}` (extend the existing `kind`/`filter` blocks at en/assets.json:6-16), `field.{goldInstrument,coin,ticker,tickerPlaceholder}` (extend :17-26), `row.{grams,coins,coinAmount,shares}` (extend :27-35), `ticker.{checking,resolved,notFound}`, `instrument.*`, `coin.*` (new blocks), and `validation.tickerRequired` (extend :67-74). Counts use i18next `_one`/`_other` in EN (see existing `relative.hoursAgo_one/_other` at en/assets.json:49-52), single form in FA.

---

## Shared Patterns

### Fragile-scraper adapter discipline (D-11 / Pitfall 5)
**Source:** `adapters.py:1-19` (module docstring) + `FreeMarketFxAdapter` (adapters.py:74-146).
**Apply to:** all three new adapters.
- Base URL = FIXED module constant (adapters.py:28), never arg-derived (no SSRF).
- `transport` kwarg is the ONLY test seam; no persistent client — context-managed per fetch (adapters.py:84-109, WR-02).
- Untrusted upstream → `Decimal(str(x))` at boundary + reject bool/non-numeric + sanity band (adapters.py:132-146); any miss RAISES.
- NO logging in the adapter; callers log `type(exc).__name__` + slug only (V7).

### Per-source Celery isolation (D-07 / Pitfall 6)
**Source:** `tasks.py:1-20` (docstring) + `refresh_fx_rates` (tasks.py:43-72) + `CELERY_TASK_ROUTES` (base.py:239-245).
**Apply to:** all four new tasks + beat entries.
- One task per slug — never a monolith. A source's failure records `record_failed_attempt` (catalog.py:68-74) → `last_attempt_ok=False` → stale, last-known price preserved (ASSET-06), then `self.retry` with capped backoff+jitter (tasks.py:43,62).
- Idempotent per bucket via `upsert_rate` `update_or_create` (catalog.py:43-52); each task picks its own bucket granularity.

### Catalog single-write path
**Source:** `catalog.upsert_rate` (catalog.py:23-65) + `latest_rate` (catalog.py:77-86) + `record_failed_attempt` (catalog.py:68-74).
**Apply to:** all refresh tasks + the admin manual-override (`FxRateSnapshotAdmin.save_model`) — reused **unchanged** per new slug (`get_or_create` on `(slug, symbol)`, defaults `quote_currency="IRR"`).

### Server-side value/staleness resolution (D-09/D-12)
**Source:** `AssetSerializer` value chain (serializers.py:153-248).
**Apply to:** gold/crypto/tse — reuse `_value_irr`/`_pivot_to_default`/`get_is_stale`/`get_last_successful_fetch_at`; the ONLY generalization is `FX_SLUG`→`KIND_SLUG[kind]` and `ignore_age=(kind=="tse")`. Frontend does zero arithmetic; money is a decimal STRING (money_str, serializers.py:33-44).

### Owner-scoped holdings vs. unscoped catalog (Pitfall 7)
**Source:** `Asset(OwnedModel)` (models.py:89) + `OwnedModelViewSet` (viewsets.py:20) vs. unscoped `PriceSource`/`FxRateSnapshot` (models.py:20-26 docstring).
**Apply to:** new `TseInstrument` is **unscoped** (shared, like `PriceSource`); gold/crypto/tse **holdings** stay owner-scoped; the resolve `@action` reads only the unscoped index (no owner data).

### Reused-verbatim frontend component
**Source:** `StalePriceBadge.tsx` (source-agnostic props `lastSuccessfulFetchAt`+`isStale`).
**Apply to:** gold/crypto/tse rows pass the same props (AssetsPage.tsx:313-316). No change — tse market-hours staleness is entirely server-side (badge absence = "current close", UI-SPEC §3).

---

## No Analog Found

None. Every file has a direct in-package Phase-8 analog. The three lowest-analog items still have strong references:

| File/Concern | Role | Data Flow | Note |
|--------------|------|-----------|------|
| `sync_tse_instruments` task body | task | batch/external-sync | No exact "sync a remote list into a local index" precedent; model the fetch on `TseAdapter` + the write loop on `upsert_rate`'s `update_or_create` idempotency (catalog.py:43-52). |
| `TseInstrument` model | model | CRUD | New *table*, but a direct structural clone of the unscoped `PriceSource` (models.py:29-54). |
| Ticker-resolve inline affordance (dialog) | component | request-response | No inline async-validate affordance exists in Phase-8 dialogs; built from stock MUI (`CircularProgress`/`InputAdornment`/`helperText`) per UI-SPEC §2d — the resolve *hook* clones `useUpdateValuation` (useAssets.ts:171-190). |

---

## Metadata

**Analog search scope:** `backend/apps/assets/` (models, adapters, catalog, tasks, serializers, viewsets, admin, migrations, tests), `backend/config/settings/base.py`, `frontend/src/features/assets/`, `frontend/src/lib/api/useAssets.ts`, `frontend/src/i18n/locales/{en,fa}/assets.json`.
**Files scanned:** 20 (all read in full or targeted — no re-reads).
**Pattern extraction date:** 2026-07-17
</content>
</invoke>
