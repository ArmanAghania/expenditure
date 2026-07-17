"""Model-level Wave-0 tests: no-float discipline, owner scoping, and the
append-only bucket idempotency constraint."""
from datetime import date
from decimal import Decimal

import pytest
from django.db import IntegrityError, models, transaction
from django.utils import timezone

from apps.assets.models import (
    Asset,
    FxRateSnapshot,
    PriceSource,
    TseInstrument,
    ValuationSnapshot,
)
from apps.core.models import OwnedModel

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


@pytest.mark.parametrize("kind", ["gold", "crypto", "tse"])
def test_new_kinds_accepted(alice, kind):
    """Phase 9 (D-01/D-03/D-05): gold/crypto/tse validate against
    ASSET_KIND_CHOICES exactly like currency/manual."""
    asset = Asset(
        owner=alice, kind=kind, symbol="gold18k", quantity=Decimal("1"), name=kind
    )
    asset.full_clean(exclude=["owner"])  # choice validation must not raise
    asset.save()
    assert Asset.objects.for_user(alice).filter(kind=kind).exists()


def test_inscode_fits_widened_symbol(alice):
    """RESEARCH Pitfall 2 / T-09-inscode: a 17-digit TSETMC insCode fits the
    widened symbol column (12 -> 32) and round-trips byte-identical — no
    truncation, no DataError — on both PriceSource and Asset."""
    ins_code = "35425587644337450"  # 17 digits
    assert len(ins_code) == 17
    source = PriceSource.objects.create(slug="tse", symbol=ins_code)
    source.refresh_from_db()
    assert source.symbol == ins_code

    asset = Asset.objects.create(
        owner=alice, kind="tse", symbol=ins_code, quantity=Decimal("10"), name="فولاد"
    )
    asset.refresh_from_db()
    assert asset.symbol == ins_code
    assert len(asset.symbol) == 17


def test_tse_instrument_create_and_lookup():
    """T-09-tenant: TseInstrument is a plain UNSCOPED index (no owner) — a row
    can be created and looked up by its Persian ticker (D-11)."""
    assert not issubclass(TseInstrument, OwnedModel)
    TseInstrument.objects.create(
        ins_code="35425587644337450",
        ticker_l18="فولاد",
        name_l30="فولاد مبارکه اصفهان",
    )
    hit = TseInstrument.objects.filter(ticker_l18="فولاد").first()
    assert hit is not None
    assert hit.ins_code == "35425587644337450"
    assert hit.name_l30 == "فولاد مبارکه اصفهان"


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
