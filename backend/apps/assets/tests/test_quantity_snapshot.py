"""Append-only quantity log (D-04 / D-05).

AssetQuantitySnapshot mirrors ValuationSnapshot: creating a price-kind holding and
every subsequent quantity edit APPEND a dated snapshot (a prior snapshot is never
mutated). quantity_as_of(asset, D) reads the latest snapshot as_of_date<=D, falling
back to the current Asset.quantity when there is no log (pre-boundary approximation).
"""
from datetime import date, timedelta
from decimal import Decimal

import pytest

from apps.assets import valuation
from apps.assets.models import Asset, AssetQuantitySnapshot

LIST_URL = "/api/assets/"


def asset_url(pk):
    return f"/api/assets/{pk}/"


@pytest.mark.django_db
class TestQuantitySnapshotWrite:
    def test_create_appends_snapshot(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {"kind": "currency", "symbol": "USD", "quantity": "5000"},
            format="json",
        )
        assert resp.status_code == 201
        asset = Asset.objects.get(pk=resp.data["id"])
        snaps = AssetQuantitySnapshot.objects.filter(asset=asset)
        assert snaps.count() == 1
        snap = snaps.get()
        assert snap.quantity == Decimal("5000")
        assert snap.as_of_date == date.today()
        assert snap.owner == alice

    def test_quantity_edit_appends_snapshot(self, api_client, alice):
        api_client.force_authenticate(alice)
        created = api_client.post(
            LIST_URL, {"kind": "gold", "symbol": "gold18k", "quantity": "10"}, format="json"
        )
        asset = Asset.objects.get(pk=created.data["id"])
        first = AssetQuantitySnapshot.objects.get(asset=asset)  # exactly one from create
        resp = api_client.patch(asset_url(asset.id), {"quantity": "15"}, format="json")
        assert resp.status_code == 200
        # A NEW row was appended (append-only) — count grows, the first is untouched.
        assert AssetQuantitySnapshot.objects.filter(asset=asset).count() == 2
        first.refresh_from_db()
        assert first.quantity == Decimal("10")
        latest = AssetQuantitySnapshot.objects.filter(asset=asset).order_by("-as_of_date", "-id").first()
        assert latest.quantity == Decimal("15")

    def test_patch_without_quantity_appends_nothing(self, api_client, alice):
        api_client.force_authenticate(alice)
        created = api_client.post(
            LIST_URL, {"kind": "currency", "symbol": "USD", "quantity": "100"}, format="json"
        )
        asset = Asset.objects.get(pk=created.data["id"])
        resp = api_client.patch(asset_url(asset.id), {"name": "Renamed"}, format="json")
        assert resp.status_code == 200
        # A PATCH that omits quantity appends no snapshot.
        assert AssetQuantitySnapshot.objects.filter(asset=asset).count() == 1

    def test_manual_asset_create_appends_no_quantity_snapshot(self, api_client, alice):
        # A manual asset has no quantity — it must NOT get a quantity snapshot.
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "manual",
                "subtype": "vehicle",
                "name": "Car",
                "initial_value": "500000000",
                "initial_currency": "IRR",
                "initial_as_of_date": date.today().isoformat(),
            },
            format="json",
        )
        assert resp.status_code == 201
        asset = Asset.objects.get(pk=resp.data["id"])
        assert AssetQuantitySnapshot.objects.filter(asset=asset).count() == 0


@pytest.mark.django_db
class TestQuantityAsOf:
    def test_quantity_as_of_reads_that_dates_quantity(self, alice):
        asset = Asset.objects.create(
            owner=alice, kind="crypto", symbol="BTC", quantity=Decimal("8"), name="BTC"
        )
        today = date.today()
        AssetQuantitySnapshot.objects.create(
            owner=alice, asset=asset, quantity=Decimal("5"), as_of_date=today - timedelta(days=10)
        )
        AssetQuantitySnapshot.objects.create(
            owner=alice, asset=asset, quantity=Decimal("8"), as_of_date=today - timedelta(days=2)
        )
        # D-5 falls between the two snapshots -> the older quantity (5).
        assert valuation.quantity_as_of(asset, today - timedelta(days=5)) == Decimal("5")
        # Today reads the newest snapshot (8).
        assert valuation.quantity_as_of(asset, today) == Decimal("8")

    def test_quantity_as_of_falls_back_to_current_when_no_log(self, alice):
        asset = Asset.objects.create(
            owner=alice, kind="currency", symbol="USD", quantity=Decimal("42"), name="USD"
        )
        # No snapshot log -> approximate with the CURRENT quantity (D-05).
        assert valuation.quantity_as_of(asset, date.today() - timedelta(days=100)) == Decimal("42")
        assert valuation.quantity_as_of(asset, None) == Decimal("42")

    def test_quantity_as_of_before_first_snapshot_falls_back(self, alice):
        asset = Asset.objects.create(
            owner=alice, kind="gold", symbol="gold18k", quantity=Decimal("3"), name="gold18k"
        )
        AssetQuantitySnapshot.objects.create(
            owner=alice, asset=asset, quantity=Decimal("9"), as_of_date=date.today()
        )
        # A date BEFORE the first snapshot has no log point -> current fallback.
        assert valuation.quantity_as_of(asset, date.today() - timedelta(days=5)) == Decimal("3")
