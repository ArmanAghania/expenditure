"""FxRateSnapshotAdmin manual-override path (D-07 / WR-03).

The admin routes a hand-entered rate through the SAME `catalog.upsert_rate`
write path the fetch task uses, and must bind the canonical (bucketed) snapshot
back onto the object so the admin's own bookkeeping (LogEntry object_id +
post-save redirect) resolves to a real row rather than pk None.
"""
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.assets.admin import FxRateSnapshotAdmin
from apps.assets.models import FxRateSnapshot, PriceSource
from apps.core.admin import admin_site

pytestmark = pytest.mark.django_db


def test_save_model_persists_a_real_pk():
    source = PriceSource.objects.create(
        slug="freemarket_fx", symbol="USD", quote_currency="IRR"
    )
    obj = FxRateSnapshot(
        source=source, symbol="USD", rate=Decimal("920000"), fetched_at=timezone.now()
    )
    model_admin = FxRateSnapshotAdmin(FxRateSnapshot, admin_site)

    model_admin.save_model(request=None, obj=obj, form=None, change=False)

    # WR-03: obj now carries a real pk (was None), so the admin LogEntry/redirect work.
    assert obj.pk is not None
    persisted = FxRateSnapshot.objects.get(pk=obj.pk)
    assert persisted.rate == Decimal("920000")
    assert persisted.is_manual is True  # routed through upsert with is_manual=True
    # The bumped health row proves the override took the canonical write path.
    source.refresh_from_db()
    assert source.last_price == Decimal("920000")


def test_save_model_defaults_fetched_at_when_missing():
    source = PriceSource.objects.create(
        slug="freemarket_fx", symbol="EUR", quote_currency="IRR"
    )
    obj = FxRateSnapshot(source=source, symbol="EUR", rate=Decimal("1000000"), fetched_at=None)
    model_admin = FxRateSnapshotAdmin(FxRateSnapshot, admin_site)

    model_admin.save_model(request=None, obj=obj, form=None, change=False)

    assert obj.pk is not None
    assert obj.fetched_at is not None  # defaulted to now() and synced back onto obj
