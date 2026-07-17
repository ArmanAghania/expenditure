"""Value-resolution integration tests for /api/assets/ (AssetSerializer, D-12).

Proves the server-side value pivot (ASSET-02), the last-known-value-when-stale
guarantee (ASSET-06 — value is NEVER null-because-crash / 500), the
never-fetched degradation, gain-only-with-a-cost-basis (Open Q1), and the
default_currency display pivot. Reuses the shared Phase-8 conftest fixtures
(price_source/fx_snapshot/currency_asset) + the root alice fixture.
"""
from decimal import Decimal

import pytest

from apps.assets import catalog
from apps.assets.models import Asset

LIST_URL = "/api/assets/"


def detail_url(pk):
    return f"/api/assets/{pk}/"


@pytest.mark.django_db
class TestAssetValueResolution:
    def test_currency_value_resolves(self, api_client, alice, currency_asset, fx_snapshot):
        # 5000 USD x 900000 (latest USD->IRR) = 4500000000, resolved server-side.
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(currency_asset.id))
        assert resp.status_code == 200
        assert resp.data["value_irr"] == "4500000000"
        # alice's default_currency is IRR, so value == value_irr (identity pivot).
        assert resp.data["value"] == "4500000000"
        assert resp.data["is_stale"] is False
        assert resp.data["gain"] is None  # no cost_basis recorded

    def test_stale_still_returns_last_value(self, api_client, alice, currency_asset, fx_snapshot):
        # A failed fetch degrades the source to stale WITHOUT blanking the rate.
        catalog.record_failed_attempt(slug="freemarket_fx", symbol="USD")
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(currency_asset.id))
        assert resp.status_code == 200
        # Last-known value is STILL returned (ASSET-06) — never null / never zero.
        assert resp.data["value_irr"] == "4500000000"
        assert resp.data["is_stale"] is True

    def test_never_fetched_is_stale(self, api_client, alice):
        # A currency holding whose symbol has NO catalog row at all.
        asset = Asset.objects.create(
            owner=alice, kind="currency", symbol="EUR", quantity=Decimal("100"), name="Euro"
        )
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(asset.id))
        # Degrades to null, no 500 (T-08-availability) and is flagged stale.
        assert resp.status_code == 200
        assert resp.data["value_irr"] is None
        assert resp.data["value"] is None
        assert resp.data["is_stale"] is True

    def test_gain_only_with_cost_basis(self, api_client, alice, fx_snapshot):
        # Without a cost basis: gain is None.
        no_cost = Asset.objects.create(
            owner=alice, kind="currency", symbol="USD", quantity=Decimal("5000"), name="USD plain"
        )
        # With an IRR cost basis: gain = value_irr - cost_basis.
        with_cost = Asset.objects.create(
            owner=alice,
            kind="currency",
            symbol="USD",
            quantity=Decimal("5000"),
            name="USD with cost",
            cost_basis=Decimal("4000000000"),
            cost_currency="IRR",
        )
        api_client.force_authenticate(alice)
        assert api_client.get(detail_url(no_cost.id)).data["gain"] is None
        resp = api_client.get(detail_url(with_cost.id))
        # 4500000000 - 4000000000 = 500000000 (signed decimal string).
        assert resp.data["gain"] == "500000000"

    def test_default_currency_pivot(self, api_client, alice, currency_asset, fx_snapshot):
        # A USD-default user gets `value` display-converted; `value_irr` stays canonical.
        alice.settings.default_currency = "USD"
        alice.settings.save()
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(currency_asset.id))
        assert resp.status_code == 200
        assert resp.data["value_irr"] == "4500000000"  # canonical IRR figure
        # 4500000000 IRR / 900000 (USD->IRR) = 5000 USD display value.
        assert resp.data["value"] == "5000"
