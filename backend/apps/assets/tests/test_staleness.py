"""Staleness tests (D-09/ASSET-06): age-based + failure-based + never-fetched,
and the guarantee that a stale source still returns its last-known value."""
from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.assets import catalog
from apps.assets.models import FxRateSnapshot, PriceSource

pytestmark = pytest.mark.django_db


def test_missing_source_is_stale():
    assert catalog.catalog_is_stale(slug="nope", symbol="USD") is True


def test_never_fetched_is_stale():
    PriceSource.objects.create(
        slug="freemarket_fx", symbol="USD", last_successful_fetch_at=None
    )
    assert catalog.catalog_is_stale(slug="freemarket_fx", symbol="USD") is True


def test_failed_attempt_is_stale():
    """A fresh success but a failed last attempt is still stale (D-09)."""
    PriceSource.objects.create(
        slug="freemarket_fx",
        symbol="USD",
        last_successful_fetch_at=timezone.now(),
        last_attempt_ok=False,
    )
    assert catalog.catalog_is_stale(slug="freemarket_fx", symbol="USD") is True


def test_recent_success_not_stale():
    PriceSource.objects.create(
        slug="freemarket_fx",
        symbol="USD",
        last_successful_fetch_at=timezone.now(),
        last_attempt_ok=True,
    )
    assert catalog.catalog_is_stale(slug="freemarket_fx", symbol="USD") is False


def test_aged_success_is_stale():
    PriceSource.objects.create(
        slug="freemarket_fx",
        symbol="USD",
        last_successful_fetch_at=timezone.now() - timedelta(hours=25),
        last_attempt_ok=True,
    )
    assert catalog.catalog_is_stale(slug="freemarket_fx", symbol="USD") is True


def test_stale_still_has_last_value():
    """A stale source still returns latest_rate() != None — the value is never
    blanked (ASSET-06)."""
    source = PriceSource.objects.create(
        slug="freemarket_fx",
        symbol="USD",
        last_successful_fetch_at=timezone.now() - timedelta(hours=30),
        last_attempt_ok=True,
        last_price=Decimal("900000"),
    )
    FxRateSnapshot.objects.create(
        source=source,
        symbol="USD",
        rate=Decimal("900000"),
        fetched_at=timezone.now() - timedelta(hours=30),
    )
    assert catalog.catalog_is_stale(slug="freemarket_fx", symbol="USD") is True
    assert catalog.latest_rate(slug="freemarket_fx", symbol="USD") == Decimal("900000")
