"""Overdue-flip tests for materialize_recurring_occurrences (D-06).

An unpaid occurrence whose due_date is strictly before `today` flips to
"overdue" -- where `today` is the Asia/Tehran calendar date (IDENTICAL to
06-04's UpcomingView), NOT the worker's UTC localdate. The Tehran-boundary test
pins that a due date which is "yesterday in UTC but today/earlier in Tehran" is
judged by the Tehran date, so the dashboard and the reminder scan never disagree
by a day.

Parent items are created is_active=False so the overdue flip is tested in
isolation from cadence materialization creating extra rows.
"""
import datetime as dt
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest

from apps.recurring.models import Occurrence
from apps.recurring.tasks import materialize_recurring_occurrences
from apps.recurring.tests.conftest import OccurrenceFactory, RecurringItemFactory

UTC = ZoneInfo("UTC")


def _now_utc(year, month, day, hour=12, minute=0):
    return dt.datetime(year, month, day, hour, minute, tzinfo=UTC)


def _inactive_item():
    # is_active=False so materialize skips it -- isolates the overdue flip.
    return RecurringItemFactory(is_active=False)


@pytest.mark.django_db
def test_unpaid_past_due_flips_to_overdue():
    occ = OccurrenceFactory(
        recurring_item=_inactive_item(),
        due_date=dt.date(2026, 7, 10),
        status="unpaid",
    )
    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        materialize_recurring_occurrences()

    occ.refresh_from_db()
    assert occ.status == "overdue"


@pytest.mark.django_db
def test_paid_past_due_is_not_flipped():
    occ = OccurrenceFactory(
        recurring_item=_inactive_item(),
        due_date=dt.date(2026, 7, 10),
        status="paid",
    )
    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        materialize_recurring_occurrences()

    occ.refresh_from_db()
    assert occ.status == "paid"


@pytest.mark.django_db
def test_unpaid_future_is_not_flipped():
    occ = OccurrenceFactory(
        recurring_item=_inactive_item(),
        due_date=dt.date(2026, 7, 25),
        status="unpaid",
    )
    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        materialize_recurring_occurrences()

    occ.refresh_from_db()
    assert occ.status == "unpaid"


@pytest.mark.django_db
def test_tehran_boundary_flips_when_utc_would_not():
    # UTC 2026-07-17T21:00Z == 2026-07-18T00:30 Asia/Tehran.
    # An occurrence due 2026-07-17 is:
    #   - NOT past-due under the UTC date (2026-07-17 == today) -> would stay unpaid
    #   - past-due under the Tehran date (2026-07-17 < 2026-07-18) -> flips overdue
    # Asserting it flips proves the task uses the Tehran boundary (matches 06-04).
    occ = OccurrenceFactory(
        recurring_item=_inactive_item(),
        due_date=dt.date(2026, 7, 17),
        status="unpaid",
    )
    with patch(
        "apps.recurring.tasks.timezone.now",
        return_value=_now_utc(2026, 7, 17, hour=21, minute=0),
    ):
        materialize_recurring_occurrences()

    occ.refresh_from_db()
    assert occ.status == "overdue"
