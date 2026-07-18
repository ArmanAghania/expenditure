"""`Cheque.resolved_on` transition-date wiring, backfill, and the pending-as-of
predicate (D-04, NETW-02).

`resolved_on` is the single nullable Gregorian date a cheque left `pending`. It is
what makes the "which cheques were pending as-of date D" set reconstructable for the
net-worth trend without historically double-counting a since-resolved cheque:

    pending_as_of(D)  <=>  created_at.date() <= D
                           AND (resolved_on IS NULL OR resolved_on > D)

This module proves: (a) a fresh cheque has null resolved_on; (b) cashing sets it to
the confirmed ledger date (== transaction.date, recoverable/exact); (c) bounce/cancel
set today(); (d) the bounce path still emits exactly one cheque_bounced
NotificationEvent (no regression, resolved_on set in the same atomic block); (e) the
migration's backfill helper recovers cashed cheques from transaction.date and leaves
bounced/no-transaction cheques null; (f) the pending-as-of predicate (the exact
queryset 10-04's reconstruction will use) returns the right set at three dates.

Uses the shared `alice`/`bob` fixtures from backend/conftest.py. A protected FSMField
rejects refresh_from_db's setattr, so status is always re-read via a fresh query
(the test_cash_service.py precedent).
"""
import importlib
from datetime import date, datetime, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest
from django.utils import timezone as dj_timezone
from rest_framework.test import APIClient

from apps.accounting.models import Account, Category
from apps.cheques import services
from apps.cheques.models import Cheque
from apps.notifications.models import NotificationEvent

TEHRAN = ZoneInfo("Asia/Tehran")


def _tehran_today():
    # IN-03: bounce/cancel stamp resolved_on in Asia/Tehran (matching the trend's
    # day axis), not the UTC calendar date.
    return dj_timezone.now().astimezone(TEHRAN).date()


# The migration module name begins with a digit -> not importable via `import`;
# load the backfill helper via importlib so the test exercises the REAL migration
# function (not a copy that could drift).
backfill_resolved_on = importlib.import_module(
    "apps.cheques.migrations.0002_cheque_resolved_on"
).backfill_resolved_on

LEDGER_DATE = date(2026, 3, 5)


def _created_at(y, m, d):
    """A tz-aware datetime for overriding the auto_now_add created_at via update."""
    return datetime(y, m, d, 12, 0, tzinfo=timezone.utc)


@pytest.fixture
def alice_account(alice):
    return Account.objects.create(
        owner=alice, name="IRR Checking", currency="IRR", opening_balance="0"
    )


@pytest.fixture
def alice_expense_cat(alice):
    return Category.objects.create(owner=alice, name="Rent", category_type="expense")


def _pending_cheque(owner, **overrides):
    defaults = dict(
        owner=owner,
        direction="issued",
        counterparty="ACME Corp",
        amount=Decimal("1500.000"),
        currency="IRR",
        due_date=date(2026, 8, 1),
    )
    defaults.update(overrides)
    return Cheque.objects.create(**defaults)


@pytest.mark.django_db
class TestResolvedOnTransitionWiring:
    def test_fresh_pending_cheque_has_null_resolved_on(self, alice):
        cheque = _pending_cheque(alice)
        assert cheque.resolved_on is None
        assert Cheque.objects.get(pk=cheque.pk).resolved_on is None

    def test_cash_sets_resolved_on_to_ledger_date(
        self, alice, alice_account, alice_expense_cat
    ):
        cheque = _pending_cheque(alice, direction="issued")
        result = services.cash_cheque(
            cheque=cheque,
            owner=alice,
            account=alice_account,
            category=alice_expense_cat,
            amount=Decimal("1500.000"),
            date=LEDGER_DATE,
        )
        persisted = Cheque.objects.get(pk=result.pk)
        assert persisted.status == "cashed"
        # resolved_on == the confirmed ledger date == the created Transaction.date.
        assert persisted.resolved_on == LEDGER_DATE
        assert persisted.transaction.date == LEDGER_DATE
        assert persisted.resolved_on == persisted.transaction.date

    def test_bounce_sets_resolved_on_today(self, alice):
        cheque = _pending_cheque(alice, direction="received")
        client = APIClient()
        client.force_authenticate(alice)
        resp = client.post(f"/api/cheques/{cheque.pk}/bounce/")
        assert resp.status_code == 200, resp.data
        persisted = Cheque.objects.get(pk=cheque.pk)
        assert persisted.status == "bounced"
        assert persisted.resolved_on == _tehran_today()

    def test_cancel_sets_resolved_on_today(self, alice):
        cheque = _pending_cheque(alice, direction="issued")
        client = APIClient()
        client.force_authenticate(alice)
        resp = client.post(f"/api/cheques/{cheque.pk}/cancel/")
        assert resp.status_code == 200, resp.data
        persisted = Cheque.objects.get(pk=cheque.pk)
        assert persisted.status == "cancelled"
        assert persisted.resolved_on == _tehran_today()

    def test_bounce_still_emits_exactly_one_notification_event(self, alice):
        # T-10-notifregress: setting resolved_on inside the bounce atomic block
        # must not disturb the one-deduped-NotificationEvent commit contract.
        cheque = _pending_cheque(alice, direction="received")
        client = APIClient()
        client.force_authenticate(alice)
        resp = client.post(f"/api/cheques/{cheque.pk}/bounce/")
        assert resp.status_code == 200
        events = NotificationEvent.objects.filter(
            owner=alice,
            event_type="cheque_bounced",
            dedupe_key=f"cheque:{cheque.pk}:bounced",
        )
        assert events.count() == 1
        # and resolved_on committed alongside it
        assert Cheque.objects.get(pk=cheque.pk).resolved_on == _tehran_today()


@pytest.mark.django_db
class TestBackfill:
    def test_backfill_recovers_cashed_from_transaction_date(
        self, alice, alice_account, alice_expense_cat
    ):
        # A pre-D-04 cashed cheque: it has a linked Transaction but (simulating the
        # old rows) a null resolved_on. The migration helper recovers the date.
        cheque = _pending_cheque(alice, direction="issued")
        services.cash_cheque(
            cheque=cheque,
            owner=alice,
            account=alice_account,
            category=alice_expense_cat,
            amount=Decimal("1500.000"),
            date=LEDGER_DATE,
        )
        # Force the pre-migration state: resolved_on null despite being cashed.
        Cheque.objects.filter(pk=cheque.pk).update(resolved_on=None)
        assert Cheque.objects.get(pk=cheque.pk).resolved_on is None

        from django.apps import apps as django_apps

        backfill_resolved_on(django_apps, None)

        assert Cheque.objects.get(pk=cheque.pk).resolved_on == LEDGER_DATE

    def test_backfill_leaves_bounced_without_transaction_null(self, alice):
        # A bounced cheque has no linked Transaction -> no recoverable date -> the
        # backfill leaves it null (documented pre-boundary approximation, D-05).
        cheque = _pending_cheque(alice, direction="received")
        cheque.bounce()
        cheque.save()
        Cheque.objects.filter(pk=cheque.pk).update(resolved_on=None)

        from django.apps import apps as django_apps

        backfill_resolved_on(django_apps, None)

        persisted = Cheque.objects.get(pk=cheque.pk)
        assert persisted.status == "bounced"
        assert persisted.transaction_id is None
        assert persisted.resolved_on is None


@pytest.mark.django_db
class TestPendingAsOfPredicate:
    def _pending_as_of(self, user, d):
        """The EXACT reconstruction predicate 10-04 will use: created on/before D
        and not yet resolved as of D (resolved_on strictly AFTER D, or still open).
        Owner-scoped via .for_user() (Pitfall 7)."""
        from django.db.models import Q

        return Cheque.objects.for_user(user).filter(
            Q(created_at__date__lte=d)
            & (Q(resolved_on__isnull=True) | Q(resolved_on__gt=d))
        )

    def test_pending_as_of(self, alice):
        # A cheque created day 1, cashed day 10.
        created = date(2026, 1, 1)
        resolved = date(2026, 1, 10)
        cheque = _pending_cheque(alice, resolved_on=resolved)
        # created_at is auto_now_add; override it explicitly via update (create
        # ignores a passed value).
        Cheque.objects.filter(pk=cheque.pk).update(created_at=_created_at(2026, 1, 1))

        day5 = date(2026, 1, 5)
        day10 = date(2026, 1, 10)
        day15 = date(2026, 1, 15)

        # pending at day 5 (before resolution)
        assert self._pending_as_of(alice, day5).filter(pk=cheque.pk).exists()
        # NOT pending at day 10 (resolved ON day 10 -> excluded, no double-count)
        assert not self._pending_as_of(alice, day10).filter(pk=cheque.pk).exists()
        # NOT pending at day 15 (already resolved)
        assert not self._pending_as_of(alice, day15).filter(pk=cheque.pk).exists()
        assert created == date(2026, 1, 1)  # readability anchor

    def test_pending_as_of_excludes_pre_creation_and_includes_open(self, alice):
        # An open (never resolved) cheque created day 1 is pending at every date
        # on/after creation and absent before it.
        open_cheque = _pending_cheque(alice)  # resolved_on stays None
        Cheque.objects.filter(pk=open_cheque.pk).update(
            created_at=_created_at(2026, 2, 1)
        )

        before = date(2026, 1, 20)
        after = date(2026, 3, 1)
        assert not self._pending_as_of(alice, before).filter(
            pk=open_cheque.pk
        ).exists()
        assert self._pending_as_of(alice, after).filter(pk=open_cheque.pk).exists()

    def test_pending_as_of_is_owner_scoped(self, alice, bob):
        # bob's cheque never appears in alice's pending set (Pitfall 7).
        bob_cheque = _pending_cheque(bob)
        Cheque.objects.filter(pk=bob_cheque.pk).update(
            created_at=_created_at(2026, 1, 1)
        )
        d = date(2026, 6, 1)
        assert not self._pending_as_of(alice, d).filter(pk=bob_cheque.pk).exists()
        assert self._pending_as_of(bob, d).filter(pk=bob_cheque.pk).exists()
