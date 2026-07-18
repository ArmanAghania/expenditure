"""SpendForecastView predicted-vs-actual (PRED-02) — delta sign, empty state, auth.

The endpoint derives the current Jalali period SERVER-SIDE from an Asia/Tehran
`today` (no untrusted param), so these tests build data against the real server
clock rather than a fixed one. ``delta = actual − locked predicted`` (over-budget
is positive). Before the first monthly beat there is no snapshot for the period →
an explicit empty list, HTTP 200 (never 500). The read requires auth.
"""
from decimal import Decimal
from zoneinfo import ZoneInfo

import jdatetime
import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.predictions.models import PredictionSnapshot

from ._builders import expense_account, expense_category, variable_expense

TEHRAN = ZoneInfo("Asia/Tehran")


def _current_period():
    today = timezone.now().astimezone(TEHRAN).date()
    return today, jdatetime.date.fromgregorian(date=today).strftime("%Y-%m")


@pytest.mark.django_db
def test_delta_sign(alice):
    """delta = actual − predicted with the correct sign for both an over-budget
    (positive) and an under-budget (negative) category."""
    today, period = _current_period()
    account = expense_account(alice)

    over = expense_category(alice, name="Over budget")
    PredictionSnapshot.objects.create(
        owner=alice, period=period, category=over,
        predicted_amount=Decimal("100"), currency="IRR",
    )
    variable_expense(alice, account, over, Decimal("-150"), today)  # actual 150

    under = expense_category(alice, name="Under budget")
    PredictionSnapshot.objects.create(
        owner=alice, period=period, category=under,
        predicted_amount=Decimal("200"), currency="IRR",
    )
    variable_expense(alice, account, under, Decimal("-50"), today)  # actual 50

    client = APIClient()
    client.force_authenticate(alice)
    resp = client.get(reverse("spend-forecast"))
    assert resp.status_code == 200

    rows = {r["category"]: r for r in resp.json()}
    assert set(rows) == {over.id, under.id}
    # over-budget: 150 − 100 = +50.
    assert rows[over.id]["predicted"] == "100"
    assert rows[over.id]["actual"] == "150"
    assert rows[over.id]["delta"] == "50"
    # under-budget: 50 − 200 = −150 (negative, correct sign).
    assert rows[under.id]["predicted"] == "200"
    assert rows[under.id]["actual"] == "50"
    assert rows[under.id]["delta"] == "-150"


@pytest.mark.django_db
def test_no_snapshot(alice):
    """Before any beat run there is no snapshot for the period → explicit empty
    list, HTTP 200 (never 500 — T-11-500)."""
    client = APIClient()
    client.force_authenticate(alice)
    resp = client.get(reverse("spend-forecast"))
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.django_db
def test_requires_auth():
    """Unauthenticated read is rejected (IsAuthenticated — T-11-auth)."""
    resp = APIClient().get(reverse("spend-forecast"))
    assert resp.status_code in (401, 403)
