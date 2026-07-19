"""Shared test factories for the whole gamification phase (Wave 0 scaffold).

Every later backend plan (12-03 streaks / 12-04 under-budget+goal /
12-05 feature+volume+on-time / 12-06 reconcile beat) consumes these fixtures, so
they live here in the app-level conftest rather than being duplicated per test
module.

Model imports are LAZY (inside the fixture/closure bodies): conftest.py is
imported at collection time, potentially before Django's app registry is ready,
so a module-top-level app-model import would raise AppRegistryNotReady. This
mirrors the root conftest.py convention.

Money is Decimal-only (CLAUDE.md); expenses are stored NEGATIVE (signed-amount
convention, D-01). Dates are Gregorian at rest; Jalali "YYYY-MM" only at the
period-bucket boundary.

THE load-bearing helper is `make_txn`: `Transaction.created_at` is
`auto_now_add`, so it cannot be set on `create()`. The streak logic keys off the
Tehran-day of `created_at` INDEPENDENTLY of the freely-editable `date` field
(D-02 / Pitfall 1), so a streak test must be able to place a transaction on an
arbitrary wall-clock day. `make_txn` therefore creates the row, then FORCES
`created_at` with a post-create `.update()` (which bypasses `auto_now_add`) and
re-fetches.
"""
from datetime import date as _date
from decimal import Decimal

import pytest


@pytest.fixture
def user(django_user_model):
    """Primary owner for the badge/award tests."""
    return django_user_model.objects.create_user(
        email="gamer@example.com", password="gamer-pw-1", is_active=True
    )


@pytest.fixture
def other_user(django_user_model):
    """A second, distinct owner — owner-isolation tests need two users so a read
    for `user` can assert it never sees `other_user`'s rows."""
    return django_user_model.objects.create_user(
        email="rival@example.com", password="rival-pw-1", is_active=True
    )


@pytest.fixture
def make_account():
    """Factory: an owned Account (default IRR, opening 0)."""

    def _make(owner, *, currency="IRR", name="Test account", opening_balance=Decimal("0")):
        from apps.accounting.models import Account

        return Account.objects.create(
            owner=owner, name=name, currency=currency, opening_balance=opening_balance
        )

    return _make


@pytest.fixture
def make_category():
    """Factory: an owned Category (default expense)."""

    def _make(owner, *, name="Groceries", category_type="expense"):
        from apps.accounting.models import Category

        return Category.objects.create(
            owner=owner, name=name, category_type=category_type
        )

    return _make


@pytest.fixture
def make_txn(make_account, make_category):
    """Factory: a Transaction whose `created_at` is FORCED to a caller-supplied
    wall-clock instant.

    `created_at` is `auto_now_add`, so `create()` ignores any value passed for it;
    we therefore create the row and then `.update(created_at=...)` (which does not
    run auto_now_add) and re-fetch. This is what lets a streak test control the
    Tehran-day of a transaction independently of its editable `date`.

    A missing `account`/`category` is auto-created (owner-scoped). Non-transfer
    kinds leave `transfer_group=None` (respecting the `transfer_group_iff_transfer`
    check constraint). `amount` defaults to a negative (expense) Decimal;
    `amount != 0` respects the `amount_nonzero` constraint.
    """

    def _make(
        owner,
        *,
        created_at,
        date=None,
        kind="expense",
        category=None,
        amount=Decimal("-100"),
        account=None,
        income_source=None,
    ):
        from apps.accounting.models import Transaction

        if account is None:
            account = make_account(owner)
        # Transfers carry no category; every other kind gets a default one.
        if category is None and kind != "transfer":
            category = make_category(owner)
        if date is None:
            date = created_at.date() if hasattr(created_at, "date") else _date.today()

        txn = Transaction.objects.create(
            owner=owner,
            kind=kind,
            account=account,
            category=category,
            income_source=income_source,
            amount=amount,
            date=date,
        )
        # auto_now_add ignores a passed value on create() → force it after the fact.
        Transaction.objects.filter(pk=txn.pk).update(created_at=created_at)
        txn.refresh_from_db()
        return txn

    return _make


@pytest.fixture
def make_snapshot(make_category):
    """Factory: a PredictionSnapshot (the locked per-month forecast the
    under-budget badge compares actual spend against)."""

    def _make(owner, *, period, category=None, predicted_amount, currency="IRR"):
        from apps.predictions.models import PredictionSnapshot

        if category is None:
            category = make_category(owner)
        return PredictionSnapshot.objects.create(
            owner=owner,
            period=period,
            category=category,
            predicted_amount=Decimal(predicted_amount),
            currency=currency,
        )

    return _make


@pytest.fixture
def make_goal():
    """Factory: a Goal (savings target) for the goal-reached badge tests."""

    def _make(
        owner,
        *,
        target,
        currency="IRR",
        deadline=None,
        name="Emergency fund",
    ):
        from apps.goals.models import Goal

        if deadline is None:
            deadline = _date(2026, 12, 31)
        return Goal.objects.create(
            owner=owner,
            name=name,
            target=Decimal(target),
            currency=currency,
            deadline=deadline,
        )

    return _make


@pytest.fixture
def make_cheque():
    """Factory: a Cheque for the on-time / engagement badge tests.

    `status` is an FSMField(protected=True): direct reassignment on a loaded
    instance is blocked, but setting the INITIAL value at construction time is
    allowed — so a test that needs a terminal cheque can pass e.g.
    `status="cashed"` here. `resolved_on` (server-set in production on the
    pending→terminal transition) is a plain field the factory can set directly."""

    def _make(
        owner,
        *,
        due_date,
        resolved_on=None,
        status="pending",
        direction="issued",
        amount=Decimal("1500.000"),
        currency="IRR",
        counterparty="Counterparty",
    ):
        from apps.cheques.models import Cheque

        return Cheque.objects.create(
            owner=owner,
            direction=direction,
            counterparty=counterparty,
            amount=amount,
            currency=currency,
            due_date=due_date,
            resolved_on=resolved_on,
            status=status,
        )

    return _make


@pytest.fixture
def make_occurrence(make_account, make_category):
    """Factory: a recurring Occurrence (with its parent RecurringItem) for the
    on-time / engagement badge tests.

    `status` defaults to "paid"; `transaction` is the optional OneToOne back-link
    to a ledger row. `period` is the Jalali "YYYY-MM" dedupe key — derived from
    `due_date` when not supplied."""

    def _make(
        owner,
        *,
        due_date,
        status="paid",
        transaction=None,
        period=None,
        expected_amount=Decimal("100.000"),
        currency="IRR",
        account=None,
        category=None,
    ):
        import jdatetime

        from apps.recurring.models import Occurrence, RecurringItem

        if account is None:
            account = make_account(owner)
        if category is None:
            category = make_category(owner)
        if period is None:
            period = jdatetime.date.fromgregorian(date=due_date).strftime("%Y-%m")

        item = RecurringItem.objects.create(
            owner=owner,
            kind="bill",
            name="Recurring bill",
            amount=expected_amount,
            currency=currency,
            linked_account=account,
            category=category,
            start_date=due_date,
            next_due_date=due_date,
        )
        return Occurrence.objects.create(
            owner=owner,
            recurring_item=item,
            period=period,
            due_date=due_date,
            expected_amount=expected_amount,
            status=status,
            transaction=transaction,
        )

    return _make
