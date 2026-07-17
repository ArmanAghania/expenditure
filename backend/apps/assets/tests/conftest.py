"""Shared Phase-8 backend fixtures.

Every later Phase-8 backend test reuses these. Reuses the root `alice`/`bob`/
`api_client` fixtures (backend/conftest.py). The catalog fixtures (`price_source`/
`fx_snapshot`) are unscoped/shared; the holdings (`currency_asset`/`manual_asset`)
are owner-scoped to `alice`.
"""
from datetime import date
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.assets.models import Asset, FxRateSnapshot, PriceSource, ValuationSnapshot


@pytest.fixture
def price_source(db):
    """A seeded, healthy FX catalog health row (freemarket USD -> IRR)."""
    return PriceSource.objects.create(
        slug="freemarket_fx",
        symbol="USD",
        quote_currency="IRR",
        last_price=Decimal("900000"),
        last_successful_fetch_at=timezone.now(),
        last_attempt_at=timezone.now(),
        last_attempt_ok=True,
    )


@pytest.fixture
def fx_snapshot(price_source):
    """A matching append-only snapshot for `price_source`."""
    return FxRateSnapshot.objects.create(
        source=price_source,
        symbol="USD",
        rate=Decimal("900000"),
        fetched_at=timezone.now(),
    )


@pytest.fixture
def currency_asset(alice):
    """A currency holding owned by alice (5000 USD)."""
    return Asset.objects.create(
        owner=alice,
        kind="currency",
        symbol="USD",
        quantity=Decimal("5000"),
        name="US Dollar",
    )


@pytest.fixture
def manual_asset(alice):
    """A manually-valued asset (real estate) owned by alice + its first
    dated valuation snapshot."""
    asset = Asset.objects.create(
        owner=alice,
        kind="manual",
        subtype="real_estate",
        name="Apartment — Tehran",
    )
    ValuationSnapshot.objects.create(
        owner=alice,
        asset=asset,
        value=Decimal("1000000000"),
        currency="IRR",
        as_of_date=date.today(),
    )
    return asset
