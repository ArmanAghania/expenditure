"""Catalog thin-service tests: single-write-path idempotency, the D-07 manual
override, and last-known-value preservation on a failed attempt."""
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.assets import catalog
from apps.assets.models import FxRateSnapshot, PriceSource

pytestmark = pytest.mark.django_db


def test_upsert_creates_snapshot_and_bumps_health():
    now = timezone.now()
    snap = catalog.upsert_rate(
        slug="freemarket_fx", symbol="USD", rate=Decimal("905000"), fetched_at=now
    )
    assert snap.rate == Decimal("905000")
    source = PriceSource.objects.get(slug="freemarket_fx", symbol="USD")
    assert source.last_price == Decimal("905000")
    assert source.last_successful_fetch_at == now
    assert source.last_attempt_ok is True


def test_upsert_idempotent():
    """Called twice with the SAME fetched_at => exactly one snapshot row."""
    now = timezone.now()
    catalog.upsert_rate(slug="freemarket_fx", symbol="USD", rate=Decimal("900000"), fetched_at=now)
    catalog.upsert_rate(slug="freemarket_fx", symbol="USD", rate=Decimal("905000"), fetched_at=now)
    assert FxRateSnapshot.objects.filter(source__slug="freemarket_fx", symbol="USD").count() == 1
    # The mutable value updated in place.
    assert catalog.latest_rate(slug="freemarket_fx", symbol="USD") == Decimal("905000")


def test_manual_override_snapshot():
    """A manual override writes an is_manual snapshot that latest_rate/is_stale
    treat identically to a fetched one (D-07)."""
    now = timezone.now()
    snap = catalog.upsert_rate(
        slug="freemarket_fx", symbol="USD", rate=Decimal("950000"), fetched_at=now, is_manual=True
    )
    assert snap.is_manual is True
    assert catalog.latest_rate(slug="freemarket_fx", symbol="USD") == Decimal("950000")
    assert catalog.catalog_is_stale(slug="freemarket_fx", symbol="USD") is False


def test_latest_rate_none_when_no_snapshot():
    assert catalog.latest_rate(slug="nope", symbol="USD") is None


def test_record_failed_attempt_preserves_last_known(price_source):
    """A failed attempt flips last_attempt_ok=False but never blanks the
    last-known price/success time (ASSET-06)."""
    original_price = price_source.last_price
    original_success = price_source.last_successful_fetch_at
    catalog.record_failed_attempt(slug="freemarket_fx", symbol="USD")
    price_source.refresh_from_db()
    assert price_source.last_attempt_ok is False
    assert price_source.last_price == original_price
    assert price_source.last_successful_fetch_at == original_success
