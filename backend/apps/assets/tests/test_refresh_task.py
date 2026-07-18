"""refresh_fx_rates — 08-03 Task 2.

Proves the per-source refresh task off-network via a monkeypatched ``fx_adapter``:

- idempotency (Pitfall 6): two runs in the same hourly bucket write ONE snapshot per
  symbol and bump ``last_successful_fetch_at``;
- degrade-to-stale (Pitfall 5): a source failure records a failed attempt
  (``last_attempt_ok=False`` => ``catalog_is_stale`` True), preserves the last-known
  price, and raises ``Retry`` — the worker never crashes;
- end-to-end: ``.apply()`` runs the task body and a snapshot lands (proving the task
  actually executes, complementing the live ``inspect active_queues`` check).

Seam: monkeypatch ``apps.assets.tasks.fx_adapter`` with a stub returning canned
``RateResult``s / raising — mirrors the notifications ``telegram_client`` monkeypatch.
"""
from decimal import Decimal

import httpx
import pytest

from django.utils import timezone

from apps.assets import catalog, tasks as tasks_module
from apps.assets.adapters import RateResult
from apps.assets.models import Asset, FxRateSnapshot, PriceSource, TseInstrument
from apps.assets.tasks import (
    refresh_crypto_rates,
    refresh_fx_rates,
    refresh_gold_rates,
    refresh_tse_rates,
    sync_tse_instruments,
)

pytestmark = pytest.mark.django_db


class _StubAdapter:
    """A fake FreeMarketFxAdapter: returns canned rates, or raises ``exc`` if given."""

    slug = "freemarket_fx"

    def __init__(self, results=None, exc=None):
        self._results = results or []
        self._exc = exc

    def fetch(self):
        if self._exc is not None:
            raise self._exc
        return self._results


_RATES = [
    RateResult("USD", Decimal("920000")),
    RateResult("EUR", Decimal("990000")),
]


def _patch_adapter(monkeypatch, stub):
    monkeypatch.setattr(tasks_module, "fx_adapter", lambda: stub)


def test_refresh_upserts_usd_and_eur(monkeypatch):
    _patch_adapter(monkeypatch, _StubAdapter(results=_RATES))

    result = refresh_fx_rates()

    assert result == "refreshed:2"
    assert catalog.latest_rate(slug="freemarket_fx", symbol="USD") == Decimal("920000")
    assert catalog.latest_rate(slug="freemarket_fx", symbol="EUR") == Decimal("990000")
    usd = PriceSource.objects.get(slug="freemarket_fx", symbol="USD")
    assert usd.last_successful_fetch_at is not None
    assert usd.last_attempt_ok is True
    assert catalog.catalog_is_stale(slug="freemarket_fx", symbol="USD") is False


def test_refresh_idempotent_same_bucket(monkeypatch):
    _patch_adapter(monkeypatch, _StubAdapter(results=_RATES))

    # Two runs in the same hour share the floored `fetched_at` bucket -> no dup snapshot.
    refresh_fx_rates()
    first_fetch_at = PriceSource.objects.get(
        slug="freemarket_fx", symbol="USD"
    ).last_successful_fetch_at
    refresh_fx_rates()

    assert FxRateSnapshot.objects.filter(symbol="USD").count() == 1
    assert FxRateSnapshot.objects.filter(symbol="EUR").count() == 1
    usd = PriceSource.objects.get(slug="freemarket_fx", symbol="USD")
    assert usd.last_successful_fetch_at == first_fetch_at  # same hourly bucket


def test_failure_degrades_not_crash(price_source, monkeypatch):
    # `price_source` fixture: healthy USD with last_price=900000, last_attempt_ok=True.
    # A transport error takes the retry branch: catalog degrades to stale + the task
    # invokes self.retry(exc=exc). Under a DIRECT call (not a worker) Celery re-raises the
    # original exc from the retry branch — proving the retry path ran (never a silent
    # success), while in production the worker schedules the capped backoff+jitter retry.
    _patch_adapter(
        monkeypatch, _StubAdapter(exc=httpx.ConnectError("source unreachable"))
    )

    with pytest.raises(httpx.ConnectError):
        refresh_fx_rates()

    usd = PriceSource.objects.get(slug="freemarket_fx", symbol="USD")
    assert usd.last_attempt_ok is False  # degraded to stale
    assert usd.last_price == Decimal("900000")  # last-known value preserved (ASSET-06)
    assert catalog.catalog_is_stale(slug="freemarket_fx", symbol="USD") is True


def test_malformed_parse_also_degrades(price_source, monkeypatch):
    # A defensive-parse rejection (ValueError) degrades to stale exactly like a transport
    # failure — never poisons the catalog, never crashes the worker.
    _patch_adapter(monkeypatch, _StubAdapter(exc=ValueError("bad shape")))

    with pytest.raises(ValueError):
        refresh_fx_rates()

    usd = PriceSource.objects.get(slug="freemarket_fx", symbol="USD")
    assert usd.last_attempt_ok is False
    assert usd.last_price == Decimal("900000")


def test_task_executes_end_to_end(monkeypatch):
    # .apply() runs the task body eagerly in-process — proving the task actually executes
    # (complements the live `inspect active_queues` route<->-Q check).
    _patch_adapter(monkeypatch, _StubAdapter(results=_RATES))

    outcome = refresh_fx_rates.apply()

    assert outcome.successful()
    assert outcome.result == "refreshed:2"
    assert FxRateSnapshot.objects.filter(symbol="USD").exists()
    assert FxRateSnapshot.objects.filter(symbol="EUR").exists()


# ---------------------------------------------------------------------------
# Phase 9 (09-05): the three INDEPENDENT per-source refresh tasks. Each clones
# refresh_fx_rates but fetches ONLY its own class via its own adapter factory and
# degrades only its own symbols. Same monkeypatch-the-factory seam.
# ---------------------------------------------------------------------------


class _StubGoldAdapter:
    """A fake GoldAdapter: canned gold RateResults, or raises ``exc`` if given."""

    slug = "gold"

    def __init__(self, results=None, exc=None):
        self._results = results or []
        self._exc = exc

    def fetch(self):
        if self._exc is not None:
            raise self._exc
        return self._results


class _StubCryptoAdapter:
    """A fake CryptoAdapter: canned crypto RateResults, or raises ``exc``."""

    slug = "crypto"

    def __init__(self, results=None, exc=None):
        self._results = results or []
        self._exc = exc

    def fetch(self):
        if self._exc is not None:
            raise self._exc
        return self._results


class _StubTseAdapter:
    """A fake TseAdapter: ``fetch(ins_codes=...)`` returns canned RateResults (or
    raises); ``search(q)`` returns a canned instrument list (or raises)."""

    slug = "tse"

    def __init__(self, results=None, exc=None, search_items=None, search_exc=None):
        self._results = results or []
        self._exc = exc
        self._search_items = search_items or []
        self._search_exc = search_exc
        self.fetched_ins_codes = None

    def fetch(self, ins_codes=None):
        self.fetched_ins_codes = list(ins_codes or [])
        if self._exc is not None:
            raise self._exc
        return self._results

    def search(self, q):
        if self._search_exc is not None:
            raise self._search_exc
        return self._search_items


_GOLD_RATES = [
    RateResult("gold18k", Decimal("70000000")),
    RateResult("coin_emami", Decimal("7000000000")),
]
_CRYPTO_RATES = [
    RateResult("BTC", Decimal("60000000000")),
    RateResult("USDT", Decimal("920000")),
]


def _patch_gold(monkeypatch, stub):
    monkeypatch.setattr(tasks_module, "gold_adapter", lambda: stub)


def _patch_crypto(monkeypatch, stub):
    monkeypatch.setattr(tasks_module, "crypto_adapter", lambda: stub)


def _patch_tse(monkeypatch, stub):
    monkeypatch.setattr(tasks_module, "tse_adapter", lambda: stub)


def _patch_now(monkeypatch, when):
    monkeypatch.setattr(tasks_module.timezone, "now", lambda: when)


# --- gold: hourly bucket, self-seeds from gold_symbols() -------------------


def test_gold_refresh_upserts_and_self_seeds(monkeypatch):
    _patch_gold(monkeypatch, _StubGoldAdapter(results=_GOLD_RATES))

    result = refresh_gold_rates()

    assert result == "refreshed:2"
    # The fixed gold_symbols() constant self-seeds its PriceSource rows on first upsert.
    assert catalog.latest_rate(slug="gold", symbol="gold18k") == Decimal("70000000")
    gold18k = PriceSource.objects.get(slug="gold", symbol="gold18k")
    assert gold18k.last_successful_fetch_at is not None
    assert gold18k.last_attempt_ok is True
    assert catalog.catalog_is_stale(slug="gold", symbol="gold18k") is False


def test_gold_refresh_idempotent_same_bucket(monkeypatch):
    _patch_gold(monkeypatch, _StubGoldAdapter(results=_GOLD_RATES))

    refresh_gold_rates()
    refresh_gold_rates()

    assert FxRateSnapshot.objects.filter(source__slug="gold", symbol="gold18k").count() == 1


def test_gold_failure_degrades_not_crash(gold_source, monkeypatch):
    _patch_gold(
        monkeypatch, _StubGoldAdapter(exc=httpx.ConnectError("gold source unreachable"))
    )

    with pytest.raises(httpx.ConnectError):
        refresh_gold_rates()

    gold18k = PriceSource.objects.get(slug="gold", symbol="gold18k")
    assert gold18k.last_attempt_ok is False  # degraded to stale
    assert gold18k.last_price == Decimal("70000000")  # last-known preserved (ASSET-06)
    assert catalog.catalog_is_stale(slug="gold", symbol="gold18k") is True


# --- crypto: ~10-min bucket (distinct from the FX/gold hourly floor) -------


def test_crypto_refresh_upserts(monkeypatch):
    _patch_crypto(monkeypatch, _StubCryptoAdapter(results=_CRYPTO_RATES))

    result = refresh_crypto_rates()

    assert result == "refreshed:2"
    assert catalog.latest_rate(slug="crypto", symbol="BTC") == Decimal("60000000000")


def test_crypto_idempotent_same_10min_window(monkeypatch):
    _patch_crypto(monkeypatch, _StubCryptoAdapter(results=_CRYPTO_RATES))
    base = timezone.now().replace(minute=3, second=0, microsecond=0)
    _patch_now(monkeypatch, base)

    refresh_crypto_rates()
    # Second run 4 minutes later — still inside the same 10-min bucket -> no dup.
    _patch_now(monkeypatch, base.replace(minute=7))
    refresh_crypto_rates()

    assert FxRateSnapshot.objects.filter(source__slug="crypto", symbol="BTC").count() == 1


def test_crypto_distinct_across_10min_windows(monkeypatch):
    _patch_crypto(monkeypatch, _StubCryptoAdapter(results=_CRYPTO_RATES))
    base = timezone.now().replace(minute=1, second=0, microsecond=0)
    _patch_now(monkeypatch, base)
    refresh_crypto_rates()
    # 10 minutes later -> a DISTINCT 10-min bucket -> a second appended snapshot.
    _patch_now(monkeypatch, base.replace(minute=11))
    refresh_crypto_rates()

    assert FxRateSnapshot.objects.filter(source__slug="crypto", symbol="BTC").count() == 2


# --- tse: fetch set derived from the tse HOLDINGS, not from PriceSource -----


def _tse_holding(owner, ins_code="35425587644337450"):
    return Asset.objects.create(
        owner=owner, kind="tse", symbol=ins_code, name="فولاد", quantity=Decimal("100")
    )


def test_tse_refresh_prices_holdings_and_seeds_source(alice, monkeypatch):
    # A REAL tse holding drives the fetch set — nothing pre-seeds a PriceSource(slug="tse").
    _tse_holding(alice)
    stub = _StubTseAdapter(results=[RateResult("35425587644337450", Decimal("8000"))])
    _patch_tse(monkeypatch, stub)

    result = refresh_tse_rates()

    assert result == "refreshed:1"
    # The fetch set came from the holding, not a pre-existing PriceSource row.
    assert stub.fetched_ins_codes == ["35425587644337450"]
    # The first successful fetch CREATED the tse PriceSource health row (ASSET-04).
    src = PriceSource.objects.get(slug="tse", symbol="35425587644337450")
    assert src.last_attempt_ok is True
    assert catalog.latest_rate(slug="tse", symbol="35425587644337450") == Decimal("8000")


def test_tse_refresh_no_holdings_is_clean_noop(monkeypatch):
    # No tse holding -> empty fetch set -> a clean no-op, NOT a failure.
    stub = _StubTseAdapter(results=[])
    _patch_tse(monkeypatch, stub)

    result = refresh_tse_rates()

    assert result == "refreshed:0"
    assert PriceSource.objects.filter(slug="tse").count() == 0  # nothing seeded


def test_tse_refresh_degrades_over_holding_symbols(alice, monkeypatch):
    _tse_holding(alice)
    # Seed the health row via one successful run first (so there is a row to degrade).
    good = _StubTseAdapter(results=[RateResult("35425587644337450", Decimal("8000"))])
    _patch_tse(monkeypatch, good)
    refresh_tse_rates()
    # Now a failing fetch degrades the SAME holding-derived symbol set.
    _patch_tse(monkeypatch, _StubTseAdapter(exc=httpx.ConnectError("tse 403")))

    with pytest.raises(httpx.ConnectError):
        refresh_tse_rates()

    src = PriceSource.objects.get(slug="tse", symbol="35425587644337450")
    assert src.last_attempt_ok is False  # degraded to stale
    assert src.last_price == Decimal("8000")  # last-known preserved (ASSET-06)


# ---------------------------------------------------------------------------
# sync_tse_instruments (09-05 Task 2): the daily local-index sync. It does NOT
# call catalog.upsert_rate — it update_or_create's TseInstrument rows the
# request-path resolve @action (09-04) queries (D-11). Degrade-not-crash.
# ---------------------------------------------------------------------------

_SEARCH_ITEMS = [
    {"ins_code": "35425587644337450", "ticker": "فولاد", "name": "فولاد مبارکه اصفهان"},
    {"ins_code": "65883838195688438", "ticker": "خودرو", "name": "ایران خودرو"},
]


def test_tse_sync_queries_resolves_held_inscode_to_ticker(alice, tse_instrument):
    # WR-02: a held tse holding stores the 17-digit insCode as its symbol. The daily
    # sync must resolve it to the LOCAL index ticker and search by TICKER — never feed
    # the raw insCode to the ticker-search endpoint.
    _tse_holding(alice, ins_code=tse_instrument.ins_code)

    queries = tasks_module._tse_sync_queries()

    assert tse_instrument.ticker_l18 in queries  # the held company's ticker is synced
    assert tse_instrument.ins_code not in queries  # the raw insCode is NEVER a search term


def test_tse_sync_queries_skips_unresolvable_inscode(alice):
    # WR-02: a held insCode not present in the local index contributes NO query (it
    # can't supply a valid search term) — only the curated seed remains, so no numeric
    # string is searched to inject unrelated hits into the shared index.
    _tse_holding(alice, ins_code="99999999999999999")  # not in the TseInstrument index

    queries = tasks_module._tse_sync_queries()

    assert "99999999999999999" not in queries
    assert queries == list(tasks_module._TSE_SYNC_SEED)


def test_tse_sync_queries_matches_refresh_holdings_set(alice, tse_instrument):
    # IN-03: refresh_tse_rates and the sync draw the held-insCode set from ONE helper so
    # the two call sites can't drift.
    _tse_holding(alice, ins_code=tse_instrument.ins_code)
    assert tasks_module.held_tse_ins_codes() == [tse_instrument.ins_code]


def test_sync_tse_instruments_idempotent(monkeypatch):
    _patch_tse(monkeypatch, _StubTseAdapter(search_items=_SEARCH_ITEMS))

    sync_tse_instruments()
    sync_tse_instruments()  # a second run over the same list must not duplicate.

    # One row per ins_code regardless of how many seed queries returned it.
    assert TseInstrument.objects.filter(ins_code="35425587644337450").count() == 1
    assert TseInstrument.objects.filter(ins_code="65883838195688438").count() == 1
    row = TseInstrument.objects.get(ins_code="35425587644337450")
    assert row.ticker_l18 == "فولاد"


def test_sync_tse_instruments_updates_changed_name(monkeypatch):
    _patch_tse(monkeypatch, _StubTseAdapter(search_items=_SEARCH_ITEMS))
    sync_tse_instruments()
    # The company name changed upstream — update_or_create updates in place, no dup.
    changed = [{"ins_code": "35425587644337450", "ticker": "فولاد", "name": "فولاد مبارکه (جدید)"}]
    _patch_tse(monkeypatch, _StubTseAdapter(search_items=changed))
    sync_tse_instruments()

    row = TseInstrument.objects.get(ins_code="35425587644337450")
    assert row.name_l30 == "فولاد مبارکه (جدید)"


def test_sync_tse_does_not_call_upsert_rate(monkeypatch):
    # The sync feeds the local index ONLY — it must never write the price catalog.
    _patch_tse(monkeypatch, _StubTseAdapter(search_items=_SEARCH_ITEMS))

    sync_tse_instruments()

    assert PriceSource.objects.filter(slug="tse").count() == 0
    assert FxRateSnapshot.objects.filter(source__slug="tse").count() == 0


def test_sync_tse_degrades_not_crash(tse_instrument, monkeypatch):
    # search() failing must NOT crash the worker and must leave the existing index intact
    # (the resolve endpoint stays serviceable). self.retry re-raises under a direct call.
    _patch_tse(monkeypatch, _StubTseAdapter(search_exc=httpx.ConnectError("tse 403")))

    with pytest.raises(httpx.ConnectError):
        sync_tse_instruments()

    # The pre-existing index row is untouched.
    assert TseInstrument.objects.filter(ins_code="35425587644337450").exists()
