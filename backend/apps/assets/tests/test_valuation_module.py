"""Parity + as-of proof for the extracted apps/assets/valuation.py module (10-01).

The extraction MUST be byte-for-byte behavior-preserving: valuation.value_irr(asset)
with as_of=None equals what AssetSerializer serializes today for every asset kind.
The as_of=D path is the Pitfall-2 load-bearing rule — a past date resolves its rate
from FxRateSnapshot.fetched_at__date__lte=D (newest first), NEVER today's rate for a
past point. A missing rate degrades to None (ASSET-06), never a raise.
"""
from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.assets import catalog, valuation
from apps.assets.models import Asset, FxRateSnapshot, PriceSource
from apps.assets.serializers import AssetSerializer


def _serialized_value_irr(asset):
    """What the LIVE serializer returns today — the parity baseline."""
    return AssetSerializer(asset).data["value_irr"]


def _seed_rate(slug, symbol, rate):
    catalog.upsert_rate(
        slug=slug, symbol=symbol, rate=Decimal(rate), fetched_at=timezone.now()
    )


@pytest.mark.django_db
class TestValueIrrParity:
    def test_value_irr_parity_currency(self, alice):
        _seed_rate("freemarket_fx", "USD", "900000")
        asset = Asset.objects.create(
            owner=alice, kind="currency", symbol="USD", quantity=Decimal("5000"), name="USD"
        )
        assert valuation.value_irr(asset) == Decimal("5000") * Decimal("900000")
        assert valuation.money_str(valuation.value_irr(asset)) == _serialized_value_irr(asset)

    def test_value_irr_parity_gold(self, alice):
        _seed_rate("gold", "gold18k", "70000000")
        asset = Asset.objects.create(
            owner=alice, kind="gold", symbol="gold18k", quantity=Decimal("10"), name="gold18k"
        )
        assert valuation.money_str(valuation.value_irr(asset)) == _serialized_value_irr(asset)

    def test_value_irr_parity_crypto(self, alice):
        _seed_rate("crypto", "BTC", "60000000000")
        asset = Asset.objects.create(
            owner=alice, kind="crypto", symbol="BTC", quantity=Decimal("0.5"), name="BTC"
        )
        assert valuation.money_str(valuation.value_irr(asset)) == _serialized_value_irr(asset)

    def test_value_irr_parity_tse(self, alice):
        _seed_rate("tse", "35425587644337450", "8000")
        asset = Asset.objects.create(
            owner=alice, kind="tse", symbol="35425587644337450", quantity=Decimal("100"), name="فولاد"
        )
        assert valuation.money_str(valuation.value_irr(asset)) == _serialized_value_irr(asset)

    def test_value_irr_parity_manual(self, alice, manual_asset):
        # manual_asset ships with an IRR snapshot; IRR needs no catalog rate (identity).
        assert valuation.money_str(valuation.value_irr(manual_asset)) == _serialized_value_irr(manual_asset)

    def test_missing_rate_returns_none_not_raise(self, alice):
        # No catalog rate for EUR — value degrades to None, never raises (ASSET-06).
        asset = Asset.objects.create(
            owner=alice, kind="currency", symbol="EUR", quantity=Decimal("10"), name="EUR"
        )
        assert valuation.value_irr(asset) is None
        assert valuation.money_str(None) is None


@pytest.mark.django_db
class TestPivotParity:
    def test_pivot_parity_usd(self, alice):
        _seed_rate("freemarket_fx", "USD", "900000")
        v = Decimal("9000000")
        assert valuation.pivot_irr_to(v, "USD") == v / Decimal("900000")

    def test_pivot_irr_identity(self):
        v = Decimal("12345.678")
        assert valuation.pivot_irr_to(v, "IRR") == v

    def test_pivot_none_passthrough(self):
        assert valuation.pivot_irr_to(None, "USD") is None


@pytest.mark.django_db
class TestRateAsOf:
    """The Pitfall-2 load-bearing rule: a past point reads THAT date's rate."""

    def _two_snapshots(self):
        source = PriceSource.objects.create(
            slug="freemarket_fx", symbol="USD", quote_currency="IRR"
        )
        FxRateSnapshot.objects.create(
            source=source, symbol="USD", rate=Decimal("100"),
            fetched_at=timezone.now() - timedelta(days=5),
        )
        FxRateSnapshot.objects.create(
            source=source, symbol="USD", rate=Decimal("200"),
            fetched_at=timezone.now() - timedelta(days=1),
        )
        return source

    def test_rate_as_of_reads_that_dates_rate(self, alice):
        self._two_snapshots()
        today = date.today()
        # A point BETWEEN the two snapshots reads the OLDER rate (100), never 200.
        assert valuation.rate_as_of("USD", "freemarket_fx", today - timedelta(days=3)) == Decimal("100")
        # A point at/after the newer snapshot reads 200.
        assert valuation.rate_as_of("USD", "freemarket_fx", today) == Decimal("200")

    def test_rate_as_of_irr_identity(self):
        assert valuation.rate_as_of("IRR", "freemarket_fx", date.today()) == Decimal(1)
        assert valuation.rate_as_of("", "freemarket_fx", date.today()) == Decimal(1)

    def test_rate_as_of_none_before_first_snapshot(self, alice):
        self._two_snapshots()
        # Before ANY snapshot exists there is no rate -> None (never today's).
        assert valuation.rate_as_of("USD", "freemarket_fx", date.today() - timedelta(days=10)) is None

    def test_value_irr_as_of_uses_that_dates_rate(self, alice):
        self._two_snapshots()
        asset = Asset.objects.create(
            owner=alice, kind="currency", symbol="USD", quantity=Decimal("2"), name="USD"
        )
        # D-3 uses rate 100 -> 2*100=200; today uses rate 200 -> 2*200=400.
        assert valuation.value_irr(asset, as_of=date.today() - timedelta(days=3)) == Decimal("200")
        assert valuation.value_irr(asset, as_of=date.today()) == Decimal("400")
