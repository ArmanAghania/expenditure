"""Two-user cross-tenant isolation of the beat + the endpoint (T-11-tenant).

The beat iterates PER USER and every compute read is `.for_user(user)`, so one
user's locked snapshot can never reflect another's spend; the endpoint likewise
returns ONLY the requester's rows. Both halves are asserted here.
"""
import datetime as dt
from decimal import Decimal
from unittest.mock import patch
from zoneinfo import ZoneInfo

import jdatetime
import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.predictions.models import PredictionSnapshot
from apps.predictions.tasks import build_prediction_snapshots

from ._builders import (
    REFERENCE_TODAY,
    expense_account,
    expense_category,
    jmonth_date,
    jperiod,
    variable_expense,
)

UTC = ZoneInfo("UTC")
TEHRAN = ZoneInfo("Asia/Tehran")
FIXED_NOW = dt.datetime(2026, 7, 18, 12, 0, tzinfo=UTC)


@pytest.mark.django_db
def test_beat_owner_scoped(alice, bob):
    """Running the beat across two users locks each user's forecast from ONLY
    their own spend — same category name, distinct amounts, never blended."""
    a_acct = expense_account(alice)
    a_cat = expense_category(alice, name="Groceries")
    variable_expense(
        alice, a_acct, a_cat, Decimal("-120"), jmonth_date(REFERENCE_TODAY, -1)
    )

    b_acct = expense_account(bob)
    b_cat = expense_category(bob, name="Groceries")  # same name, different owner row
    variable_expense(
        bob, b_acct, b_cat, Decimal("-300"), jmonth_date(REFERENCE_TODAY, -1)
    )

    with patch("apps.predictions.tasks.timezone.now", return_value=FIXED_NOW):
        build_prediction_snapshots()

    period = jperiod(REFERENCE_TODAY)
    a_snap = PredictionSnapshot.objects.get(owner=alice, period=period)
    b_snap = PredictionSnapshot.objects.get(owner=bob, period=period)

    # Each user's locked figure reflects ONLY their own history.
    assert a_snap.category_id == a_cat.id
    assert a_snap.predicted_amount == Decimal("120")
    assert b_snap.category_id == b_cat.id
    assert b_snap.predicted_amount == Decimal("300")

    # No cross-tenant rows exist in either direction.
    assert not PredictionSnapshot.objects.filter(owner=alice, category=b_cat).exists()
    assert not PredictionSnapshot.objects.filter(owner=bob, category=a_cat).exists()


@pytest.mark.django_db
def test_endpoint_owner_scoped(alice, bob):
    """/predictions/current/ returns ONLY the requester's categories/figures —
    bob's snapshot + actual never leak into alice's response."""
    today = timezone.now().astimezone(TEHRAN).date()
    period = jdatetime.date.fromgregorian(date=today).strftime("%Y-%m")

    a_acct = expense_account(alice)
    a_cat = expense_category(alice, name="Alice cat")
    PredictionSnapshot.objects.create(
        owner=alice, period=period, category=a_cat,
        predicted_amount=Decimal("100"), currency="IRR",
    )
    variable_expense(alice, a_acct, a_cat, Decimal("-10"), today)

    b_acct = expense_account(bob)
    b_cat = expense_category(bob, name="Bob cat")
    PredictionSnapshot.objects.create(
        owner=bob, period=period, category=b_cat,
        predicted_amount=Decimal("999"), currency="IRR",
    )
    variable_expense(bob, b_acct, b_cat, Decimal("-777"), today)

    client = APIClient()
    client.force_authenticate(alice)
    body = client.get(reverse("spend-forecast")).json()

    assert {r["category"] for r in body} == {a_cat.id}
    assert all(
        r["predicted"] != "999" and r["actual"] != "777" for r in body
    )
