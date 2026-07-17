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


@pytest.mark.django_db
class TestPriceKindIsolation:
    """Phase 9 (09-04): the new gold/crypto/tse kinds inherit the SAME owner
    scoping — alice's holdings of each are invisible to bob and a cross-owner id
    is a 404 (not 403). The shared catalog + TseInstrument index carry no owner
    data and stay visible to both (unscoped by design)."""

    @pytest.mark.parametrize(
        "kind,symbol",
        [
            ("gold", "coin_emami"),
            ("crypto", "BTC"),
            ("tse", "35425587644337450"),
        ],
    )
    def test_price_kind_list_owner_scoped(self, api_client, alice, bob, kind, symbol):
        alice_asset = Asset.objects.create(
            owner=alice, kind=kind, symbol=symbol, quantity=Decimal("1"), name=symbol
        )
        # bob can't see alice's holding in his list.
        api_client.force_authenticate(bob)
        resp = api_client.get(LIST_URL)
        assert resp.status_code == 200
        returned_ids = {row["id"] for row in resp.data["results"]}
        assert alice_asset.id not in returned_ids

    @pytest.mark.parametrize(
        "kind,symbol",
        [
            ("gold", "coin_bahar"),
            ("crypto", "ETH"),
            ("tse", "35425587644337450"),
        ],
    )
    def test_cross_owner_price_kind_404(self, api_client, alice, bob, kind, symbol):
        alice_asset = Asset.objects.create(
            owner=alice, kind=kind, symbol=symbol, quantity=Decimal("1"), name=symbol
        )
        api_client.force_authenticate(bob)
        # Retrieve / update / delete a cross-owner price-kind id -> 404, not 403.
        assert api_client.get(detail_url(alice_asset.id)).status_code == 404
        assert api_client.patch(
            detail_url(alice_asset.id), {"name": "hijacked"}, format="json"
        ).status_code == 404
        assert api_client.delete(detail_url(alice_asset.id)).status_code == 404
        alice_asset.refresh_from_db()
        assert alice_asset.name == symbol  # untouched

    def test_shared_tse_index_visible_to_both(self, api_client, alice, bob, tse_instrument):
        # The TseInstrument index is public market metadata (unscoped): both users
        # resolve the same seeded ticker -> the shared catalog carries no owner data.
        for user in (alice, bob):
            api_client.force_authenticate(user)
            resp = api_client.get("/api/assets/tse/resolve", {"q": tse_instrument.ticker_l18})
            assert resp.status_code == 200
            assert resp.data["ins_code"] == tse_instrument.ins_code
