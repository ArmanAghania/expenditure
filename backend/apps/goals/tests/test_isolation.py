"""GOAL-02 (T-11-tenant) + T-11-auth: owner-scoped M2M + auth-required.

The top threat this phase: linking ANOTHER user's Account/Asset via a forged PK
must be rejected (400) by the owner-scoped `OwnedPrimaryKeyRelatedField` — a
cross-owner PK resolves to "does not exist". And every goals route requires
authentication (401/403 unauthenticated).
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


def _payload(account_ids, asset_ids):
    return {
        "name": "Attack goal",
        "target": "5000000",
        "currency": "IRR",
        "deadline": "2027-01-01",
        "accounts": account_ids,
        "assets": asset_ids,
    }


def test_link_foreign_account_rejected(alice, bob):
    """Owner (alice) submits attacker (bob)'s account PK -> 400 (owner-scoped M2M)."""
    bob_account = _account(bob)
    client = APIClient()
    client.force_authenticate(alice)

    res = client.post("/api/goals/", _payload([bob_account.id], []), format="json")

    assert res.status_code == 400
    assert "accounts" in res.data
    assert not Goal.objects.for_user(alice).exists()


def test_link_foreign_asset_rejected(alice, bob):
    """Owner (alice) submits attacker (bob)'s asset PK -> 400 (owner-scoped M2M)."""
    alice_account = _account(alice)
    bob_asset = _asset(bob)
    client = APIClient()
    client.force_authenticate(alice)

    res = client.post(
        "/api/goals/", _payload([alice_account.id], [bob_asset.id]), format="json"
    )

    assert res.status_code == 400
    assert "assets" in res.data
    assert not Goal.objects.for_user(alice).exists()


def test_list_is_owner_scoped(alice, bob):
    """bob's goals never leak into alice's list."""
    Goal.objects.create(
        owner=bob, name="Bob goal", target=Decimal("1"), currency="IRR",
        deadline="2027-01-01",
    )
    client = APIClient()
    client.force_authenticate(alice)

    res = client.get("/api/goals/")

    assert res.status_code == 200
    results = res.data["results"] if isinstance(res.data, dict) else res.data
    assert results == []


def test_requires_auth():
    """An unauthenticated request to the goals endpoint is rejected (401/403)."""
    client = APIClient()

    res = client.get("/api/goals/")

    assert res.status_code in (401, 403)
