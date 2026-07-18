"""GOAL-02: M2M linkage — many accounts AND assets, overlap allowed.

A single goal links several accounts + assets at once; the SAME account/asset may
link to a second goal (no exclusivity constraint — D-02). Owner-scoped throughout.
"""
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from apps.accounting.models import Account
from apps.assets.models import Asset
from apps.goals.models import Goal

pytestmark = pytest.mark.django_db


def _account(user, currency="IRR", opening="1000000"):
    return Account.objects.create(
        owner=user, name=f"{currency} acct", currency=currency,
        opening_balance=Decimal(opening),
    )


def _asset(user, name="Gold bar"):
    return Asset.objects.create(
        owner=user, kind="gold", symbol="gold18k", quantity=Decimal("10"), name=name
    )


def _payload(name, account_ids, asset_ids):
    return {
        "name": name,
        "target": "9000000",
        "currency": "IRR",
        "deadline": "2027-06-01",
        "accounts": account_ids,
        "assets": asset_ids,
    }


def test_goal_links_many_accounts_and_assets(alice):
    a1, a2 = _account(alice), _account(alice, currency="USD", opening="5")
    asset = _asset(alice)
    client = APIClient()
    client.force_authenticate(alice)

    res = client.post(
        "/api/goals/", _payload("Multi", [a1.id, a2.id], [asset.id]), format="json"
    )

    assert res.status_code == 201, res.data
    goal = Goal.objects.for_user(alice).get()
    assert set(goal.accounts.values_list("id", flat=True)) == {a1.id, a2.id}
    assert set(goal.assets.values_list("id", flat=True)) == {asset.id}


def test_same_account_and_asset_link_to_multiple_goals(alice):
    """Overlap is allowed — no spurious uniqueness rejection (D-02)."""
    account = _account(alice)
    asset = _asset(alice)
    client = APIClient()
    client.force_authenticate(alice)

    res1 = client.post(
        "/api/goals/", _payload("Goal one", [account.id], [asset.id]), format="json"
    )
    res2 = client.post(
        "/api/goals/", _payload("Goal two", [account.id], [asset.id]), format="json"
    )

    assert res1.status_code == 201, res1.data
    assert res2.status_code == 201, res2.data
    # The same account/asset now belong to two goals — reverse relation proves it.
    assert account.goals.count() == 2
    assert asset.goals.count() == 2
