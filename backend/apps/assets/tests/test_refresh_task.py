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

from apps.assets import catalog, tasks as tasks_module
from apps.assets.adapters import RateResult
from apps.assets.models import FxRateSnapshot, PriceSource
from apps.assets.tasks import refresh_fx_rates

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
