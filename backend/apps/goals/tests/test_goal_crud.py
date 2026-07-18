"""GOAL-01: Goal CRUD + target validation.

A goal with target > 0, a deadline, and >=1 link creates (201); a non-positive
target is rejected (400, T-11-input). Money is Decimal only.
"""
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from apps.accounting.models import Account
from apps.goals.models import Goal

pytestmark = pytest.mark.django_db


def _account(user, currency="IRR", opening="1000000"):
    return Account.objects.create(
        owner=user, name=f"{currency} acct", currency=currency,
        opening_balance=Decimal(opening),
    )


def _payload(account_ids, target="5000000"):
    return {
        "name": "Emergency fund",
        "target": target,
        "currency": "IRR",
        "deadline": "2027-01-01",
        "accounts": account_ids,
        "assets": [],
    }


def test_create_goal_succeeds(alice):
    account = _account(alice)
    client = APIClient()
    client.force_authenticate(alice)

    res = client.post("/api/goals/", _payload([account.id]), format="json")

    assert res.status_code == 201, res.data
    goal = Goal.objects.for_user(alice).get()
    assert goal.owner == alice
    assert goal.target == Decimal("5000000")
    assert list(goal.accounts.all()) == [account]


def test_create_goal_negative_target_rejected(alice):
    account = _account(alice)
    client = APIClient()
    client.force_authenticate(alice)

    res = client.post("/api/goals/", _payload([account.id], target="-1"), format="json")

    assert res.status_code == 400
    assert "target" in res.data
    assert not Goal.objects.for_user(alice).exists()


def test_create_goal_zero_target_rejected(alice):
    account = _account(alice)
    client = APIClient()
    client.force_authenticate(alice)

    res = client.post("/api/goals/", _payload([account.id], target="0"), format="json")

    assert res.status_code == 400
    assert "target" in res.data
    assert not Goal.objects.for_user(alice).exists()
