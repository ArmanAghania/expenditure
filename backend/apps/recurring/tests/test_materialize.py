"""materialize_recurring_occurrences tests (RECUR-02, D-05/D-06/D-11).

The task walks each active RecurringItem's Jalali-month cadence up to a today+45
horizon, get_or_create-ing one Occurrence per period (idempotent by the
uniq_recurring_period constraint), auto-completes installments at their fixed
count, and advances next_due_date past the horizon.

`timezone.now` is patched to a fixed UTC instant so `today` (computed in
Asia/Tehran inside the task) is deterministic -- no freezegun dependency.
"""
import datetime as dt
from decimal import Decimal
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest

from apps.recurring.cadence import next_jalali_month
from apps.recurring.models import Occurrence
from apps.recurring.tasks import (
    MATERIALIZE_AHEAD_DAYS,
    materialize_recurring_occurrences,
)
from apps.recurring.tests.conftest import RecurringItemFactory

UTC = ZoneInfo("UTC")


def _now_utc(year, month, day, hour=12, minute=0):
    return dt.datetime(year, month, day, hour, minute, tzinfo=UTC)


@pytest.mark.django_db
def test_creates_one_occurrence_per_jalali_period_up_to_horizon():
    item = RecurringItemFactory(
        next_due_date=dt.date(2026, 7, 17),
        amount=Decimal("1500.000"),
        installment_count=None,
        end_date=None,
    )
    with patch(
        "apps.recurring.tasks.timezone.now",
        return_value=_now_utc(2026, 7, 17),
    ):
        materialize_recurring_occurrences()

    today = dt.date(2026, 7, 17)
    horizon = today + dt.timedelta(days=MATERIALIZE_AHEAD_DAYS)

    occs = list(item.occurrences.order_by("due_date"))
    assert occs, "expected at least one occurrence materialized"
    # Every occurrence is unpaid, owner-scoped, and carries the item's amount.
    for occ in occs:
        assert occ.status == "unpaid"
        assert occ.owner_id == item.owner_id
        assert occ.expected_amount == item.amount
        assert occ.due_date <= horizon
    # Periods are the distinct Jalali "YYYY-MM" natural keys.
    periods = [o.period for o in occs]
    assert len(periods) == len(set(periods))
    # The walk stops once the next due passes the horizon.
    item.refresh_from_db()
    assert item.next_due_date > horizon


@pytest.mark.django_db
def test_rerun_creates_no_duplicate_occurrences():
    item = RecurringItemFactory(
        next_due_date=dt.date(2026, 7, 17), installment_count=None, end_date=None
    )
    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        materialize_recurring_occurrences()
        first_count = item.occurrences.count()
        # Re-run the SAME day: get_or_create on (item, period) yields zero dups.
        materialize_recurring_occurrences()
        second_count = item.occurrences.count()

    assert first_count >= 1
    assert second_count == first_count


@pytest.mark.django_db
def test_installment_auto_completes_at_fixed_count():
    item = RecurringItemFactory(
        kind="installment",
        next_due_date=dt.date(2026, 7, 17),
        installment_count=2,
        end_date=None,
    )
    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        materialize_recurring_occurrences()

    item.refresh_from_db()
    assert item.occurrences.count() == 2
    assert item.is_active is False


@pytest.mark.django_db
def test_end_date_terminates_and_stops_materializing():
    # end_date one Jalali month out: only the first period materializes.
    start = dt.date(2026, 7, 17)
    end = next_jalali_month(start) - dt.timedelta(days=1)
    # start_date must share next_due_date's day-of-month: the materialize task
    # derives the cadence anchor from start_date (CR-01), and the serializer
    # always seeds next_due_date == start_date on create, so the fixture mirrors
    # that here rather than relying on the factory's unrelated default start_date.
    item = RecurringItemFactory(
        start_date=start, next_due_date=start, installment_count=None, end_date=end
    )
    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        materialize_recurring_occurrences()

    item.refresh_from_db()
    assert item.occurrences.count() == 1
    assert item.is_active is False
