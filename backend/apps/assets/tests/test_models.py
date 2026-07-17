"""Model-level Wave-0 tests: no-float discipline, owner scoping, and the
append-only bucket idempotency constraint."""
from datetime import date
from decimal import Decimal

import pytest
from django.db import IntegrityError, models, transaction
from django.utils import timezone

from apps.assets.models import Asset, FxRateSnapshot, PriceSource, ValuationSnapshot

pytestmark = pytest.mark.django_db


def test_no_float_fields():
    """D-13/Pitfall 1: not a single column in apps.assets is a FloatField."""
    for model in (PriceSource, FxRateSnapshot, Asset, ValuationSnapshot):
        for field in model._meta.get_fields():
            assert not isinstance(
                field, models.FloatField
            ), f"{model.__name__}.{field.name} is a FloatField — must be DecimalField"


def test_asset_create_and_retrieve(alice):
    Asset.objects.create(
        owner=alice, kind="currency", symbol="USD", quantity="5000", name="US Dollar"
    )
    assert Asset.objects.for_user(alice).filter(symbol="USD").exists()


def test_valuation_snapshot_create(alice):
    asset = Asset.objects.create(owner=alice, kind="manual", name="Apartment")
    snap = ValuationSnapshot.objects.create(
        owner=alice,
        asset=asset,
        value="1000000000",
        currency="IRR",
        as_of_date=date.today(),
    )
    assert snap.pk is not None


def test_asset_owner_scoped(alice, bob):
    """An asset created for bob is invisible to alice (T-08-tenant)."""
    Asset.objects.create(owner=bob, kind="currency", symbol="USD", quantity="5000", name="Bob USD")
    assert not Asset.objects.for_user(alice).exists()
    assert Asset.objects.for_user(bob).count() == 1


def test_snapshot_bucket_unique(price_source):
    """A second FxRateSnapshot with the SAME (source, symbol, fetched_at)
    raises IntegrityError (uniq_snapshot_bucket) — append-only history is
    idempotent per bucket (Pitfall 6)."""
    bucket = timezone.now()
    FxRateSnapshot.objects.create(
        source=price_source, symbol="USD", rate=Decimal("900000"), fetched_at=bucket
    )
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            FxRateSnapshot.objects.create(
                source=price_source, symbol="USD", rate=Decimal("905000"), fetched_at=bucket
            )
