"""Shared row builders for the predictions compute tests.

Every helper is Jalali-aware: the rolling-average window is defined in Jalali
months (11-04 services), so history is placed by Jalali month offset from a
fixed reference `today` — never by a raw Gregorian delta (which would drift into
the wrong Jalali month). Money is Decimal-only (CLAUDE.md); expenses are stored
NEGATIVE (signed-amount convention, D-01)."""
from datetime import date
from decimal import Decimal

import jdatetime

from apps.accounting.models import Account, Category, Transaction
from apps.recurring.models import Occurrence, RecurringItem

# A stable reference day the tests reason against (matches the project's "today").
REFERENCE_TODAY = date(2026, 7, 18)


def jmonth_date(today, offset, day=15):
    """A Gregorian date inside the Jalali month `offset` months from `today`'s
    Jalali month (offset<0 = past, >0 = future). Day 15 is safely inside every
    Jalali month (all are >= 29 days)."""
    j = jdatetime.date.fromgregorian(date=today)
    total = j.year * 12 + (j.month - 1) + offset
    y, m = total // 12, total % 12 + 1
    return jdatetime.date(y, m, day).togregorian()


def jperiod(greg):
    return jdatetime.date.fromgregorian(date=greg).strftime("%Y-%m")


def expense_account(owner, currency="IRR", name="Acct"):
    return Account.objects.create(
        owner=owner, name=name, currency=currency, opening_balance=Decimal("0")
    )


def expense_category(owner, name="Groceries"):
    return Category.objects.create(owner=owner, name=name, category_type="expense")


def income_category(owner, name="Salary"):
    return Category.objects.create(owner=owner, name=name, category_type="income")


def variable_expense(owner, account, category, amount, when):
    """A NON-recurring (variable) expense — negative amount, no linked Occurrence."""
    return Transaction.objects.create(
        owner=owner,
        kind="expense",
        account=account,
        category=category,
        amount=amount,  # negative (signed storage)
        date=when,
    )


def income_txn(owner, account, category, amount, when, source=None):
    return Transaction.objects.create(
        owner=owner,
        kind="income",
        account=account,
        category=category,
        income_source=source,
        amount=amount,  # positive
        date=when,
    )


def recurring_originated_expense(owner, account, category, amount, when, currency="IRR"):
    """A recurring bill's MATERIALIZED ledger row: an Occurrence whose
    `transaction` OneToOne points at a real expense Transaction. This is the row
    the rolling average MUST exclude (it is counted once from the schedule, not
    from history)."""
    item = RecurringItem.objects.create(
        owner=owner,
        kind="bill",
        name="Recurring bill",
        amount=abs(amount),
        currency=currency,
        linked_account=account,
        category=category,
        start_date=when,
        next_due_date=when,
    )
    txn = Transaction.objects.create(
        owner=owner,
        kind="expense",
        account=account,
        category=category,
        amount=amount,
        date=when,
    )
    Occurrence.objects.create(
        owner=owner,
        recurring_item=item,
        period=jperiod(when),
        due_date=when,
        expected_amount=abs(amount),
        status="paid",
        transaction=txn,  # the OneToOne back-link — the exact split discriminator
    )
    return txn


def scheduled_recurring(owner, account, category, expected, when, currency="IRR"):
    """An UNPAID scheduled Occurrence due on `when` (no linked Transaction yet) —
    the next-month recurring leg the forecast adds from the schedule."""
    item = RecurringItem.objects.create(
        owner=owner,
        kind="bill",
        name="Scheduled bill",
        amount=expected,
        currency=currency,
        linked_account=account,
        category=category,
        start_date=when,
        next_due_date=when,
    )
    return Occurrence.objects.create(
        owner=owner,
        recurring_item=item,
        period=jperiod(when),
        due_date=when,
        expected_amount=expected,
        status="unpaid",
    )
