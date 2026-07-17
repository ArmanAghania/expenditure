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


def test_tse_ignore_age_old_close_not_stale():
    """D-06: a tse source whose last success is OLD (weekend/evening) but whose
    last in-hours attempt succeeded is NOT stale under ignore_age=True — a
    legitimate last-close must not show a false stale badge all weekend."""
    PriceSource.objects.create(
        slug="tse",
        symbol="35425587644337450",
        last_successful_fetch_at=timezone.now() - timedelta(hours=60),
        last_attempt_ok=True,
    )
    assert (
        catalog.catalog_is_stale(
            slug="tse", symbol="35425587644337450", ignore_age=True
        )
        is False
    )


def test_tse_ignore_age_in_hours_failure_stale():
    """D-06: an in-hours refresh that FAILED still marks the tse source stale
    even with ignore_age=True — only the age axis is dropped, not the failure
    axis."""
    PriceSource.objects.create(
        slug="tse",
        symbol="35425587644337450",
        last_successful_fetch_at=timezone.now() - timedelta(hours=1),
        last_attempt_ok=False,
    )
    assert (
        catalog.catalog_is_stale(
            slug="tse", symbol="35425587644337450", ignore_age=True
        )
        is True
    )


def test_tse_ignore_age_never_fetched_stale():
    """A tse source that has never recorded a successful close is stale even
    under ignore_age=True (no close ever existed)."""
    assert (
        catalog.catalog_is_stale(slug="tse", symbol="NONE", ignore_age=True) is True
    )


def test_ignore_age_false_still_age_based():
    """No regression: the default ignore_age=False path is byte-for-byte the
    existing age-based behavior (an aged FX source is still stale)."""
    PriceSource.objects.create(
        slug="freemarket_fx",
        symbol="USD",
        last_successful_fetch_at=timezone.now() - timedelta(hours=25),
        last_attempt_ok=True,
    )
    assert (
        catalog.catalog_is_stale(slug="freemarket_fx", symbol="USD", ignore_age=False)
        is True
    )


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
