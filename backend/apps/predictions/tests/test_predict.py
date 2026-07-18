"""Formula, sparse-history, expense-only and multi-currency truths (PRED-01).

predicted[category] = rolling_avg(last 3 months variable, in default_currency)
                      + Σ(recurring due next Jalali month, in default_currency)
"""
from decimal import Decimal

import pytest

from apps.predictions.services import (
    predict_category,
    recurring_next_month,
    rolling_average,
)

from ._builders import (
    REFERENCE_TODAY,
    expense_account,
    expense_category,
    income_category,
    income_txn,
    jmonth_date,
    scheduled_recurring,
    variable_expense,
)


@pytest.mark.django_db
def test_formula(alice):
    """rolling_avg(variable) + Σ(recurring next month), hand-computed."""
    account = expense_account(alice)
    category = expense_category(alice)

    # Variable history: -120, -90, -60 over the last 3 Jalali months → avg 90.
    for k, amt in zip((1, 2, 3), (Decimal("-120"), Decimal("-90"), Decimal("-60"))):
        variable_expense(alice, account, category, amt, jmonth_date(REFERENCE_TODAY, -k))
    # One recurring bill due NEXT Jalali month, expected 200.
    scheduled_recurring(
        alice, account, category, Decimal("200"), jmonth_date(REFERENCE_TODAY, 1)
    )

    assert rolling_average(alice, category, "IRR", today=REFERENCE_TODAY) == Decimal("90")
    assert recurring_next_month(alice, category, "IRR", today=REFERENCE_TODAY) == Decimal(
        "200"
    )
    # predicted = 90 + 200 = 290.
    assert predict_category(alice, category, "IRR", today=REFERENCE_TODAY) == Decimal("290")


@pytest.mark.django_db
def test_short_history(alice):
    """<3 months of history divides by the months that exist — no ZeroDivisionError."""
    account = expense_account(alice)
    category = expense_category(alice)

    # Only ONE month of history: -50 → average = 50 / 1 (not / 3).
    variable_expense(
        alice, account, category, Decimal("-50"), jmonth_date(REFERENCE_TODAY, -1)
    )
    assert rolling_average(alice, category, "IRR", today=REFERENCE_TODAY) == Decimal("50")

    # A category with NO history returns 0, never raises (divide-by-zero guard).
    empty = expense_category(alice, name="Untouched")
    assert rolling_average(alice, empty, "IRR", today=REFERENCE_TODAY) == Decimal("0")


@pytest.mark.django_db
def test_expense_only(alice):
    """Income-category transactions never enter the forecast (expense-only, D-03)."""
    account = expense_account(alice)
    exp_cat = expense_category(alice)
    inc_cat = income_category(alice)

    variable_expense(
        alice, account, exp_cat, Decimal("-100"), jmonth_date(REFERENCE_TODAY, -1)
    )
    # A large income row in an income category over the same window.
    income_txn(alice, account, inc_cat, Decimal("9999"), jmonth_date(REFERENCE_TODAY, -1))

    # The expense category is unaffected by the income row.
    assert rolling_average(alice, exp_cat, "IRR", today=REFERENCE_TODAY) == Decimal("100")
    # The income category yields nothing — its income rows are filtered out by kind.
    assert rolling_average(alice, inc_cat, "IRR", today=REFERENCE_TODAY) == Decimal("0")
    assert predict_category(alice, inc_cat, "IRR", today=REFERENCE_TODAY) == Decimal("0")


@pytest.mark.django_db
def test_prediction_multicurrency(multicurrency_user):
    """Mixed-currency variable + recurring legs are each converted to
    default_currency (USD) before summing — raw per-currency sums are never
    blended (Pitfall 3). Rate: 1 USD = 500,000 IRR."""
    user = multicurrency_user  # default_currency = USD, irr_account + usd_account
    category = expense_category(user)

    # ONE month of variable history, two currency legs:
    #   IRR leg: -500,000 IRR  →  500,000 IRR
    #   USD leg: -1 USD        →  500,000 IRR
    #   total 1,000,000 IRR / 1 month = 1,000,000 IRR → pivot to USD = 2.
    last_month = jmonth_date(REFERENCE_TODAY, -1)
    variable_expense(user, user.irr_account, category, Decimal("-500000"), last_month)
    variable_expense(user, user.usd_account, category, Decimal("-1"), last_month)
    assert rolling_average(user, category, "USD", today=REFERENCE_TODAY) == Decimal("2")

    # A USD recurring bill due next month, expected 3 USD → converts to 3 USD.
    scheduled_recurring(
        user,
        user.usd_account,
        category,
        Decimal("3"),
        jmonth_date(REFERENCE_TODAY, 1),
        currency="USD",
    )
    assert recurring_next_month(user, category, "USD", today=REFERENCE_TODAY) == Decimal(
        "3"
    )
    # predicted = 2 (variable) + 3 (recurring) = 5 USD.
    assert predict_category(user, category, "USD", today=REFERENCE_TODAY) == Decimal("5")
