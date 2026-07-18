"""Two-user data-isolation suite for the reporting endpoints (T-10-tenant).

Proves the phase's highest-risk property: one user's owned data NEVER leaks into
another's aggregate, historical series, or export. Every reporting surface is a
cross-app APIView (owner scoping is NOT automatic — it is enforced by the
`.for_user(user)` calls inside services.net_worth / reconstruct_trend / export),
so this suite is the structural guard that those calls are all present and correct
across ALL THREE endpoints:

  - GET /api/reporting/net-worth/         (the current total + breakdown)
  - GET /api/reporting/net-worth/trend/   (the reconstructed series)
  - GET /api/reporting/export/            (the CSV ZIP contents)

The shared price catalog (PriceSource/FxRateSnapshot) is deliberately unscoped —
it holds no user data — so it is NOT part of what must be isolated.
"""
import io
import zipfile
from datetime import date
from decimal import Decimal

import pytest

from apps.accounting.models import Account, Category, Transaction
from apps.assets.models import Asset, ValuationSnapshot
from apps.cheques.models import Cheque

NET_WORTH_URL = "/api/reporting/net-worth/"
TREND_URL = "/api/reporting/net-worth/trend/"
EXPORT_URL = "/api/reporting/export/"


def _zip_members(data):
    zf = zipfile.ZipFile(io.BytesIO(data))
    return {name: zf.read(name) for name in zf.namelist()}


@pytest.fixture
def alice_portfolio(alice):
    """Alice's owned data: a single IRR account (opening 1000, no txns => total 1000)."""
    Account.objects.create(
        owner=alice, name="Alice Only Account", currency="IRR",
        opening_balance=Decimal("1000.000"),
    )


@pytest.fixture
def bob_portfolio(bob):
    """Bob's DISJOINT owned data across all four exported entities."""
    acct = Account.objects.create(
        owner=bob, name="Bob Isolated Account", currency="IRR",
        opening_balance=Decimal("5000.000"),
    )
    cat = Category.objects.create(owner=bob, name="BobCat", category_type="expense")
    Transaction.objects.create(
        owner=bob, kind="expense", account=acct, category=cat,
        amount=Decimal("-42.000"), date=date(2024, 2, 2), note="bob-secret",
    )
    Cheque.objects.create(
        owner=bob, direction="issued", counterparty="BobVendor",
        amount=Decimal("300.000"), currency="IRR", due_date=date(2024, 5, 5),
    )
    asset = Asset.objects.create(
        owner=bob, kind="manual", subtype="other", name="Bob Villa",
    )
    ValuationSnapshot.objects.create(
        owner=bob, asset=asset, value=Decimal("8888.000"), currency="IRR",
        as_of_date=date(2024, 1, 1),
    )
    return acct


@pytest.mark.django_db
class TestReportingIsolation:
    def test_net_worth_owner_scoped(
        self, api_client, alice, alice_portfolio, bob_portfolio
    ):
        api_client.force_authenticate(alice)
        resp = api_client.get(NET_WORTH_URL)
        assert resp.status_code == 200
        # alice sees ONLY her own account (1000) — bob's 5000/asset/cheque absent.
        assert resp.data["total"] == "1000"

    def test_trend_owner_scoped(
        self, api_client, alice, alice_portfolio, bob_portfolio
    ):
        api_client.force_authenticate(alice)
        resp = api_client.get(TREND_URL)
        assert resp.status_code == 200
        # every reconstructed point reflects only alice's 1000 total.
        assert resp.data["points"], "expected at least the current point"
        assert all(p["value"] == "1000" for p in resp.data["points"])

    def test_export_owner_scoped(
        self, api_client, alice, alice_portfolio, bob_portfolio
    ):
        api_client.force_authenticate(alice)
        resp = api_client.get(EXPORT_URL)
        assert resp.status_code == 200
        # Decompress the ZIP and search the CSV text (the raw blob is DEFLATE-
        # compressed — a substring search on it is meaningless).
        text = "".join(
            raw.decode("utf-8-sig") for raw in _zip_members(resp.content).values()
        )
        # NONE of bob's row data appears anywhere in alice's export.
        for needle in ("Bob Isolated Account", "bob-secret", "BobVendor", "Bob Villa"):
            assert needle not in text
        # alice's own account IS present.
        assert "Alice Only Account" in text

    def test_bob_data_does_not_affect_alice(
        self, api_client, alice, bob, alice_portfolio
    ):
        """Snapshot alice's total / trend / export, then add fresh data to bob and
        prove NONE of alice's three reporting surfaces change."""
        api_client.force_authenticate(alice)
        total_before = api_client.get(NET_WORTH_URL).data["total"]
        trend_before = api_client.get(TREND_URL).data["points"]
        export_before = _zip_members(api_client.get(EXPORT_URL).content)

        # Add a brand-new account + asset to BOB (a different owner).
        b_acct = Account.objects.create(
            owner=bob, name="Bob New Account", currency="IRR",
            opening_balance=Decimal("77777.000"),
        )
        Asset.objects.create(
            owner=bob, kind="manual", subtype="other", name="Bob New Asset",
        )
        Cheque.objects.create(
            owner=bob, direction="received", counterparty="X",
            amount=Decimal("999.000"), currency="IRR", due_date=date(2024, 6, 6),
            linked_account=b_acct,
        )

        # Alice's total / trend / export are byte-for-byte unchanged.
        assert api_client.get(NET_WORTH_URL).data["total"] == total_before == "1000"
        assert api_client.get(TREND_URL).data["points"] == trend_before
        assert _zip_members(api_client.get(EXPORT_URL).content) == export_before

    def test_shared_catalog_not_isolated(self, api_client, alice, alice_portfolio):
        """Sanity: the endpoints still resolve for alice (the shared price catalog
        is unscoped and carries no user data — nothing about it is per-user)."""
        api_client.force_authenticate(alice)
        assert api_client.get(NET_WORTH_URL).status_code == 200
        assert api_client.get(TREND_URL).status_code == 200
        assert api_client.get(EXPORT_URL).status_code == 200
