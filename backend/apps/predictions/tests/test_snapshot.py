"""build_prediction_snapshots immutability (PRED-01, D-04 / T-11-immutable).

The monthly beat locks ONE per-category PredictionSnapshot per Jalali period via
get_or_create — the first write wins and a re-run within the same period NEVER
overwrites the locked figure (the snapshot is the source of truth, not an
on-demand recompute). `timezone.now` is patched to a fixed UTC instant so `today`
(computed in Asia/Tehran inside the task) is deterministic — the same
no-freezegun idiom apps/recurring/tests/test_materialize.py uses.
"""
import datetime as dt
from decimal import Decimal
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest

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
# Noon UTC on the reference day → the same date on the Asia/Tehran wall clock.
FIXED_NOW = dt.datetime(2026, 7, 18, 12, 0, tzinfo=UTC)


@pytest.mark.django_db
def test_idempotent(alice):
    """A second beat run in the same period does NOT overwrite the locked
    predicted_amount, even when the underlying history has changed."""
    account = expense_account(alice)
    category = expense_category(alice)
    # One complete month of variable history → rolling average 120 (single month).
    variable_expense(
        alice, account, category, Decimal("-120"), jmonth_date(REFERENCE_TODAY, -1)
    )

    with patch("apps.predictions.tasks.timezone.now", return_value=FIXED_NOW):
        build_prediction_snapshots()

    period = jperiod(REFERENCE_TODAY)
    snap = PredictionSnapshot.objects.get(
        owner=alice, period=period, category=category
    )
    assert snap.predicted_amount == Decimal("120")
    locked, locked_pk = snap.predicted_amount, snap.pk

    # Mutate the inputs so a RECOMPUTE would differ (add a second month of
    # history), then re-run the beat for the same period.
    variable_expense(
        alice, account, category, Decimal("-999"), jmonth_date(REFERENCE_TODAY, -2)
    )
    with patch("apps.predictions.tasks.timezone.now", return_value=FIXED_NOW):
        build_prediction_snapshots()

    # Immutable: exactly one row, same pk, the ORIGINAL locked figure (get_or_create
    # only — never .update).
    snaps = PredictionSnapshot.objects.filter(
        owner=alice, period=period, category=category
    )
    assert snaps.count() == 1
    reread = snaps.get()
    assert reread.pk == locked_pk
    assert reread.predicted_amount == locked == Decimal("120")
