"""RecurringItem + Occurrence model tests (RECUR-01/RECUR-02, D-05/D-11).

Proves the four load-bearing model behaviors:
  1. An open-ended item (installment_count AND end_date both null) is valid and
     defaults is_active=True.
  2. Occurrence.status defaults to "unpaid".
  3. The Occurrence.transaction back-link is nullable (set only on pay).
  4. The uniq_recurring_period constraint makes a duplicate (recurring_item,
     period) raise IntegrityError -- the idempotency key the materialize task
     (06-05) relies on.

Uses the shared `alice` fixture from backend/conftest.py.
"""
import pytest
from django.db import IntegrityError, transaction

from apps.recurring.tests.conftest import OccurrenceFactory, RecurringItemFactory


@pytest.mark.django_db
class TestRecurringItemModel:
    def test_open_ended_create_defaults_active(self, alice):
        item = RecurringItemFactory(
            owner=alice, kind="bill", installment_count=None, end_date=None
        )
        assert item.installment_count is None
        assert item.end_date is None
        assert item.is_active is True  # server-managed default


@pytest.mark.django_db
class TestOccurrenceModel:
    def test_status_defaults_to_unpaid(self, alice):
        occ = OccurrenceFactory(owner=alice)
        assert occ.status == "unpaid"

    def test_transaction_backlink_is_nullable(self, alice):
        occ = OccurrenceFactory(owner=alice)
        assert occ.transaction is None
        assert occ.transaction_id is None

    def test_duplicate_period_raises_integrity_error(self, alice):
        # uniq_recurring_period: a second occurrence for the same
        # (recurring_item, period) violates the DB constraint -- this is the
        # idempotent-materialization guarantee 06-05 depends on.
        item = RecurringItemFactory(owner=alice)
        OccurrenceFactory(owner=alice, recurring_item=item, period="1405-07")
        with pytest.raises(IntegrityError):
            with transaction.atomic():
                OccurrenceFactory(
                    owner=alice, recurring_item=item, period="1405-07"
                )
