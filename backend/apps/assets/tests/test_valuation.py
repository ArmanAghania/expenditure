"""Append-only valuation tests (ASSET-05 / D-11 / Pitfall 2).

Proves the atomic manual-create seed, the append-only `valuations` @action
(current value = latest by as_of_date; prior rows untouched), and snapshot
immutability under a catalog-rate change.
"""
from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.assets import catalog
from apps.assets.models import Asset, ValuationSnapshot

LIST_URL = "/api/assets/"


def valuations_url(pk):
    return f"/api/assets/{pk}/valuations/"


@pytest.mark.django_db
class TestValuation:
    def test_update_appends_snapshot(self, api_client, alice, manual_asset):
        # manual_asset ships with one snapshot (IRR 1000000000 @ today).
        original = manual_asset.valuations.get()
        original_value_str = str(original.value)
        tomorrow = date.today() + timedelta(days=1)
        api_client.force_authenticate(alice)
        resp = api_client.post(
            valuations_url(manual_asset.id),
            {"value": "1200000000", "currency": "IRR", "as_of_date": tomorrow.isoformat()},
            format="json",
        )
        assert resp.status_code == 201
        # A NEW row was appended — not an in-place edit.
        assert manual_asset.valuations.count() == 2
        # Current value is now the latest by as_of_date.
        assert resp.data["value_irr"] == "1200000000"
        # The prior snapshot row is byte-for-byte unchanged (append-only, D-11).
        original.refresh_from_db()
        assert str(original.value) == original_value_str

    def test_manual_create_seeds_first_snapshot(self, api_client, alice):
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
        # Exactly one snapshot was seeded atomically with the asset (ASSET-05).
        assert asset.valuations.count() == 1
        assert resp.data["value_irr"] == "500000000"

    def test_manual_create_requires_initial_valuation(self, api_client, alice):
        # ASSET-05: a manual asset cannot be created without its first valuation.
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL, {"kind": "manual", "name": "No value"}, format="json"
        )
        assert resp.status_code == 400
        assert not Asset.objects.filter(name="No value").exists()

    def test_valuation_rejected_on_currency_asset(self, api_client, alice, currency_asset):
        # IN-01: a currency holding's value is quantity x rate, never a snapshot.
        # Appending a valuation to one must be rejected (no dead audit rows).
        api_client.force_authenticate(alice)
        resp = api_client.post(
            valuations_url(currency_asset.id),
            {"value": "1000", "currency": "USD", "as_of_date": date.today().isoformat()},
            format="json",
        )
        assert resp.status_code == 400
        assert currency_asset.valuations.count() == 0

    def test_history_immutable(self, api_client, alice, manual_asset):
        # A latest-rate change must NEVER rewrite a stored ValuationSnapshot value.
        snapshot = manual_asset.valuations.get()
        stored_value_str = str(snapshot.value)
        catalog.upsert_rate(
            slug="freemarket_fx",
            symbol="USD",
            rate=Decimal("950000"),
            fetched_at=timezone.now(),
        )
        snapshot.refresh_from_db()
        assert str(snapshot.value) == stored_value_str  # Pitfall 2 — untouched

    def test_snapshot_read_only_append_only(self, api_client, alice, manual_asset):
        # There is no edit path: two POSTs create two distinct rows, the first
        # remaining intact — the @action only ever appends.
        first = manual_asset.valuations.get()
        api_client.force_authenticate(alice)
        for i, day_offset in enumerate((1, 2), start=1):
            when = date.today() + timedelta(days=day_offset)
            resp = api_client.post(
                valuations_url(manual_asset.id),
                {"value": f"{(i + 1) * 100000000}", "currency": "IRR", "as_of_date": when.isoformat()},
                format="json",
            )
            assert resp.status_code == 201
        assert manual_asset.valuations.count() == 3
        assert ValuationSnapshot.objects.filter(pk=first.pk).exists()
