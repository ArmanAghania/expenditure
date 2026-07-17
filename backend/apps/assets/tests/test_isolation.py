"""Cross-user data-isolation tests for /api/assets/ (T-08-tenant).

Follows the canonical isolation template: list is owner-scoped, and every
cross-owner id (asset detail routes AND the nested valuations write) resolves
to 404-not-403 — alice can never see or touch bob's assets/valuations.
"""
from datetime import date
from decimal import Decimal

import pytest

from apps.assets.models import Asset, ValuationSnapshot

LIST_URL = "/api/assets/"


def detail_url(pk):
    return f"/api/assets/{pk}/"


def valuations_url(pk):
    return f"/api/assets/{pk}/valuations/"


@pytest.fixture
def bob_asset(bob):
    """A manual asset owned by bob, with one valuation snapshot."""
    asset = Asset.objects.create(
        owner=bob, kind="manual", subtype="other", name="Bob's asset"
    )
    ValuationSnapshot.objects.create(
        owner=bob, asset=asset, value=Decimal("777"), currency="IRR", as_of_date=date.today()
    )
    return asset


@pytest.mark.django_db
class TestAssetIsolation:
    def test_asset_list_is_owner_scoped(self, api_client, alice, currency_asset, bob_asset):
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL)
        assert resp.status_code == 200
        returned_ids = {row["id"] for row in resp.data["results"]}
        assert returned_ids == {currency_asset.id}
        assert bob_asset.id not in returned_ids

    def test_cross_owner_asset_404(self, api_client, alice, bob_asset):
        api_client.force_authenticate(alice)
        # Retrieve / update / delete a guessed cross-owner id -> 404, not 403.
        assert api_client.get(detail_url(bob_asset.id)).status_code == 404
        assert api_client.patch(
            detail_url(bob_asset.id), {"name": "hijacked"}, format="json"
        ).status_code == 404
        assert api_client.delete(detail_url(bob_asset.id)).status_code == 404
        bob_asset.refresh_from_db()
        assert bob_asset.name == "Bob's asset"  # untouched

    def test_cross_owner_valuation_404(self, api_client, alice, bob_asset):
        # Appending a valuation to bob's asset via its id -> 404 (owner-scoped @action).
        api_client.force_authenticate(alice)
        resp = api_client.post(
            valuations_url(bob_asset.id),
            {"value": "1", "currency": "IRR", "as_of_date": date.today().isoformat()},
            format="json",
        )
        assert resp.status_code == 404
        assert bob_asset.valuations.count() == 1  # no snapshot appended
