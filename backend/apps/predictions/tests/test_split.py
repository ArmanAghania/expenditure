"""The load-bearing recurring/variable split (T-11-doublecount).

Proves a recurring-originated expense (one whose `Occurrence.transaction`
OneToOne is set) is EXCLUDED from the rolling average — so recurring spend is
counted exactly once (from the schedule), never doubly (once from history + once
from the schedule). If the split used the wrong reverse path
(``transaction__occurrence__isnull`` on a Transaction qs, which matches nothing)
the recurring row would leak into the average and this test would fail."""
from decimal import Decimal

import pytest

from apps.predictions.services import rolling_average

from ._builders import (
    REFERENCE_TODAY,
    expense_account,
    expense_category,
    jmonth_date,
    recurring_originated_expense,
    variable_expense,
)


@pytest.mark.django_db
def test_recurring_originated_expense_excluded_from_average(alice):
    account = expense_account(alice)
    category = expense_category(alice)

    # Pure-variable history: one -100 IRR expense in each of the last 3 Jalali
    # months → baseline average = 300 / 3 = 100.
    for k in (1, 2, 3):
        variable_expense(
            alice, account, category, Decimal("-100"), jmonth_date(REFERENCE_TODAY, -k)
        )
    baseline = rolling_average(alice, category, "IRR", today=REFERENCE_TODAY)
    assert baseline == Decimal("100")

    # A recurring-originated expense (5x larger) in the SAME month + category.
    # Its Occurrence.transaction OneToOne is set → it is recurring, not variable.
    recurring_originated_expense(
        alice, account, category, Decimal("-500"), jmonth_date(REFERENCE_TODAY, -1)
    )

    after = rolling_average(alice, category, "IRR", today=REFERENCE_TODAY)
    # Excluded → the average is UNCHANGED (no double-count). Were it wrongly
    # included the average would jump to (300 + 500) / 3 ≈ 266.67.
    assert after == baseline == Decimal("100")
