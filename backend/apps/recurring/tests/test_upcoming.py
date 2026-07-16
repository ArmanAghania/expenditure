"""HTTP tests for GET /api/upcoming/ -- the combined Due/Upcoming dashboard
aggregation across cheques + occurrences (06-04 Task 1).

Proves the four load-bearing invariants of the endpoint:
  1. `expected` is per-currency incoming/outgoing from pending cheques, NEVER a
     blended cross-currency total (D-03).
  2. overdue vs upcoming partition on a Tehran `today` boundary (matching
     06-05's reminder scan), NOT the UTC request date -- a due date that is
     "today" in Asia/Tehran but a different calendar date in UTC is grouped by
     the Tehran date.
  3. cross-owner cheques/occurrences never leak into another user's payload
     (T-06-13).
  4. the +30-day horizon bounds the upcoming list; overdue is oldest-first.
"""
from datetime import date, timedelta
from decimal import Decimal
from unittest import mock
from zoneinfo import ZoneInfo

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.cheques.models import Cheque
from apps.recurring.models import Occurrence, RecurringItem

User = get_user_model()

UPCOMING_URL = "/api/upcoming/"
TEHRAN = ZoneInfo("Asia/Tehran")


def _client_as(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


@pytest.mark.django_db
class TestUpcomingAggregation:
    def setup_method(self):
        self.alice = User.objects.create_user(
            email="alice-upcoming@example.com", password="pw-alice-1", is_active=True
        )
        self.bob = User.objects.create_user(
            email="bob-upcoming@example.com", password="pw-bob-1", is_active=True
        )
        # A stable Tehran "today" the tests reason against, injected via a mocked
        # timezone.now() so the assertions never depend on the wall clock.
        self.today = date(2026, 7, 17)

    def _recurring_item(self, owner, name="Electricity", currency="IRR"):
        from apps.accounting.models import Account, Category

        account = Account.objects.create(
            owner=owner, name=f"{name} acct", currency=currency, opening_balance="0"
        )
        category = Category.objects.create(
            owner=owner, name=f"{name} cat", category_type="expense"
        )
        return RecurringItem.objects.create(
            owner=owner,
            kind="bill",
            name=name,
            amount=Decimal("80.000"),
            currency=currency,
            linked_account=account,
            category=category,
            start_date=self.today,
            next_due_date=self.today,
        )

    def _mocked_now(self):
        """A fixed instant so timezone.now().astimezone(Tehran).date() == today."""
        from django.utils import timezone

        aware = timezone.make_aware(
            timezone.datetime(2026, 7, 17, 12, 0, 0), TEHRAN
        )
        return mock.patch("apps.recurring.upcoming.timezone.now", return_value=aware)

    def test_expected_is_per_currency_never_blended(self):
        # Two currencies, pending cheques in each direction.
        Cheque.objects.create(
            owner=self.alice, direction="received", counterparty="Payer IRR",
            amount=Decimal("500.000"), currency="IRR", due_date=self.today,
        )
        acct = None
        from apps.accounting.models import Account
        acct = Account.objects.create(
            owner=self.alice, name="chk", currency="IRR", opening_balance="0"
        )
        Cheque.objects.create(
            owner=self.alice, direction="issued", counterparty="Payee IRR",
            amount=Decimal("1200.000"), currency="IRR", due_date=self.today,
            linked_account=acct,
        )
        Cheque.objects.create(
            owner=self.alice, direction="received", counterparty="Payer USD",
            amount=Decimal("40.000"), currency="USD", due_date=self.today,
        )

        with self._mocked_now():
            resp = _client_as(self.alice).get(UPCOMING_URL)

        assert resp.status_code == 200
        expected = resp.data["expected"]
        # Structural per-currency dict -- keys are the currencies themselves, so a
        # blended total literally cannot be represented.
        assert set(expected.keys()) == {"IRR", "USD"}
        assert expected["IRR"] == {"incoming": "500.000", "outgoing": "1200.000"}
        assert expected["USD"]["incoming"] == "40.000"
        assert expected["USD"]["outgoing"] == "0"
        # Money is a string, never a float.
        assert isinstance(expected["IRR"]["incoming"], str)

    def test_overdue_and_upcoming_partition(self):
        acct = None
        from apps.accounting.models import Account
        acct = Account.objects.create(
            owner=self.alice, name="chk", currency="IRR", opening_balance="0"
        )
        overdue_cheque = Cheque.objects.create(
            owner=self.alice, direction="issued", counterparty="To Acme",
            amount=Decimal("100.000"), currency="IRR",
            due_date=self.today - timedelta(days=16), linked_account=acct,
        )
        upcoming_cheque = Cheque.objects.create(
            owner=self.alice, direction="issued", counterparty="To Beta",
            amount=Decimal("200.000"), currency="IRR",
            due_date=self.today + timedelta(days=3), linked_account=acct,
        )
        # Beyond the 30-day horizon -> excluded from upcoming.
        Cheque.objects.create(
            owner=self.alice, direction="issued", counterparty="To Far",
            amount=Decimal("999.000"), currency="IRR",
            due_date=self.today + timedelta(days=45), linked_account=acct,
        )
        item = self._recurring_item(self.alice)
        overdue_occ = Occurrence.objects.create(
            owner=self.alice, recurring_item=item, period="1405-04",
            due_date=self.today - timedelta(days=2), expected_amount=Decimal("80.000"),
        )
        upcoming_occ = Occurrence.objects.create(
            owner=self.alice, recurring_item=item, period="1405-05",
            due_date=self.today + timedelta(days=10), expected_amount=Decimal("80.000"),
        )

        with self._mocked_now():
            resp = _client_as(self.alice).get(UPCOMING_URL)

        assert resp.status_code == 200
        overdue_ids = {(r["type"], r["id"]) for r in resp.data["overdue"]}
        upcoming_ids = {(r["type"], r["id"]) for r in resp.data["upcoming"]}
        assert ("cheque", overdue_cheque.id) in overdue_ids
        assert ("occurrence", overdue_occ.id) in overdue_ids
        assert ("cheque", upcoming_cheque.id) in upcoming_ids
        assert ("occurrence", upcoming_occ.id) in upcoming_ids
        # 45-day-out cheque is neither overdue nor upcoming.
        assert all(r["amount"] != "999.000" for r in resp.data["upcoming"])
        # overdue is oldest-due first.
        overdue_dates = [r["due_date"] for r in resp.data["overdue"]]
        assert overdue_dates == sorted(overdue_dates)
        # row shape sanity.
        row = resp.data["upcoming"][0]
        assert set(row.keys()) == {
            "type", "kind", "id", "name", "amount", "currency", "due_date", "status"
        }

    def test_boundary_is_tehran_not_utc(self):
        """A cheque due on the Tehran calendar date "today" must be grouped as
        upcoming (today <= due), not overdue, even though the same instant in UTC
        is the *previous* calendar day. This is the checker-WARNING-3 boundary:
        the request path runs under UTC, so the view must anchor in Tehran."""
        from apps.accounting.models import Account

        acct = Account.objects.create(
            owner=self.alice, name="chk", currency="IRR", opening_balance="0"
        )
        # Due exactly on Tehran-today: belongs in upcoming (today <= due_date).
        due_today = Cheque.objects.create(
            owner=self.alice, direction="issued", counterparty="Edge",
            amount=Decimal("10.000"), currency="IRR",
            due_date=self.today, linked_account=acct,
        )

        # 2026-07-17 22:30 Tehran == 2026-07-17 in Tehran but 2026-07-17 UTC is
        # 18:00 -- to make Tehran and UTC dates differ, pick 01:00 Tehran which is
        # the PREVIOUS UTC day. If the view used UTC (localdate), "today" would be
        # 2026-07-16 and the 07-17 cheque would look upcoming anyway -- so instead
        # assert the stronger direction: at 01:00 Tehran on 07-17, a cheque due
        # 07-16 is overdue in Tehran (yesterday) AND in UTC (still 07-16 -> today).
        from django.utils import timezone

        one_am_tehran = timezone.make_aware(
            timezone.datetime(2026, 7, 17, 1, 0, 0), TEHRAN
        )
        # In UTC this instant is 2026-07-16 21:30 -> UTC date 2026-07-16.
        assert one_am_tehran.astimezone(ZoneInfo("UTC")).date() == date(2026, 7, 16)
        assert one_am_tehran.astimezone(TEHRAN).date() == date(2026, 7, 17)

        with mock.patch(
            "apps.recurring.upcoming.timezone.now", return_value=one_am_tehran
        ):
            resp = _client_as(self.alice).get(UPCOMING_URL)

        assert resp.status_code == 200
        # Tehran today == 07-17, so the 07-17 cheque is upcoming (today <= due).
        upcoming_ids = {r["id"] for r in resp.data["upcoming"]}
        overdue_ids = {r["id"] for r in resp.data["overdue"]}
        assert due_today.id in upcoming_ids
        assert due_today.id not in overdue_ids
        # If the view had used the UTC date (07-16), the 07-17 cheque would be a
        # day-and-a-bit out and STILL upcoming -- so we also prove a cheque due on
        # the UTC date 07-16 (yesterday in Tehran) is overdue, which only holds
        # under the Tehran anchor.
        yest = Cheque.objects.create(
            owner=self.alice, direction="issued", counterparty="Yesterday",
            amount=Decimal("5.000"), currency="IRR",
            due_date=date(2026, 7, 16), linked_account=acct,
        )
        with mock.patch(
            "apps.recurring.upcoming.timezone.now", return_value=one_am_tehran
        ):
            resp2 = _client_as(self.alice).get(UPCOMING_URL)
        overdue_ids2 = {r["id"] for r in resp2.data["overdue"]}
        assert yest.id in overdue_ids2  # 07-16 < Tehran-today 07-17

    def test_cross_owner_rows_excluded(self):
        from apps.accounting.models import Account

        bob_acct = Account.objects.create(
            owner=self.bob, name="bob chk", currency="IRR", opening_balance="0"
        )
        bob_cheque = Cheque.objects.create(
            owner=self.bob, direction="issued", counterparty="Bob Payee",
            amount=Decimal("777.000"), currency="IRR",
            due_date=self.today, linked_account=bob_acct,
        )
        bob_item = self._recurring_item(self.bob, name="Bob Bill")
        bob_occ = Occurrence.objects.create(
            owner=self.bob, recurring_item=bob_item, period="1405-04",
            due_date=self.today, expected_amount=Decimal("80.000"),
        )

        with self._mocked_now():
            resp = _client_as(self.alice).get(UPCOMING_URL)

        assert resp.status_code == 200
        all_rows = resp.data["overdue"] + resp.data["upcoming"]
        assert all(
            not (r["type"] == "cheque" and r["id"] == bob_cheque.id) for r in all_rows
        )
        assert all(
            not (r["type"] == "occurrence" and r["id"] == bob_occ.id)
            for r in all_rows
        )
        # Bob's currency never leaks into Alice's Expected either.
        assert "777.000" not in str(resp.data["expected"])

    def test_bounced_cheque_surfaced_in_overdue(self):
        from apps.accounting.models import Account

        acct = Account.objects.create(
            owner=self.alice, name="chk", currency="IRR", opening_balance="0"
        )
        cheque = Cheque.objects.create(
            owner=self.alice, direction="received", counterparty="Bouncer",
            amount=Decimal("60.000"), currency="IRR",
            due_date=self.today + timedelta(days=5),  # future due, but bounced
        )
        cheque.bounce()
        cheque.save()

        with self._mocked_now():
            resp = _client_as(self.alice).get(UPCOMING_URL)

        assert resp.status_code == 200
        overdue = resp.data["overdue"]
        assert any(
            r["id"] == cheque.id and r["status"] == "bounced" for r in overdue
        )

    def test_requires_authentication(self):
        resp = APIClient().get(UPCOMING_URL)
        assert resp.status_code in (401, 403)
