"""GAME-02 / D-01 — under-budget award tiering (RED→GREEN).

The under-budget badge is evaluated for the JUST-CLOSED Jalali month only, off
the LOCKED PredictionSnapshot's `predicted_amount` and a full-month actual:

- tier1 (`under_budget_t1`): the category's closed-month actual < locked predicted.
- tier2 (`under_budget_t2`): additionally the actual < the 3-month rolling average
  (reusing `predictions.services.rolling_average`).
- period-scoped per category: the award `period` is `"{jalali}:{category_id}"`, so
  a user can earn it once per category per month.

The load-bearing correctness trap (Pitfall 3 / T-12-window): the evaluator reads
ONLY the closed `[month_start, month_end)` window via the new sibling
`predictions.services.period_actual` — the existing `current_month_actual` is a
PARTIAL current-month figure and must never drive an award. `test_closed_month_only`
pins this: a transaction dated in the CURRENT partial month cannot flip a closed
month's badge.

Multi-currency is exercised too: two `account__currency` legs are each converted
to the owner's default_currency BEFORE the comparison — raw per-currency amounts
are never blended (Pitfall 3).
"""
from datetime import datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

import jdatetime
import pytest
from django.utils import timezone

pytestmark = pytest.mark.django_db

TEHRAN = ZoneInfo("Asia/Tehran")

# A closed Jalali period the tests reason against, and its expense category key.
CLOSED = "1404-10"
CLOSED_Y, CLOSED_M = 1404, 10


def _greg(jy, jm, day=15):
    """A Gregorian date safely inside Jalali (jy, jm) — day 15 fits every month."""
    return jdatetime.date(jy, jm, day).togregorian()


def _spend(make_txn, owner, category, account, amount, jy, jm, day=15):
    """A variable expense (negative `amount`) dated inside Jalali (jy, jm)."""
    g = _greg(jy, jm, day)
    return make_txn(
        owner,
        created_at=datetime(g.year, g.month, g.day, 12, 0, tzinfo=TEHRAN),
        date=g,
        kind="expense",
        category=category,
        account=account,
        amount=amount,
    )


def _slugs(user, category_id):
    from apps.gamification.models import EarnedBadge

    return set(
        EarnedBadge.objects.for_user(user)
        .filter(period=f"{CLOSED}:{category_id}")
        .values_list("badge_slug", flat=True)
    )


def test_tier1_only(user, make_account, make_category, make_snapshot, make_txn):
    """actual < locked predicted but >= the 3-mo average → ONLY tier1."""
    from apps.gamification import services

    account = make_account(user)
    category = make_category(user)
    make_snapshot(user, period=CLOSED, category=category, predicted_amount="1000")
    # Prior 3 months of variable history → 3-mo average = 1500/3 = 500.
    for jm in (7, 8, 9):
        _spend(make_txn, user, category, account, Decimal("-500"), CLOSED_Y, jm)
    # Closed-month actual = 800: under predicted (1000) but ABOVE the avg (500).
    _spend(make_txn, user, category, account, Decimal("-800"), CLOSED_Y, CLOSED_M)

    services.award_under_budget(user, CLOSED)

    assert _slugs(user, category.id) == {"under_budget_t1"}


def test_tier2(user, make_account, make_category, make_snapshot, make_txn):
    """actual < predicted AND < the 3-mo average → BOTH tiers."""
    from apps.gamification import services

    account = make_account(user)
    category = make_category(user)
    make_snapshot(user, period=CLOSED, category=category, predicted_amount="1000")
    for jm in (7, 8, 9):
        _spend(make_txn, user, category, account, Decimal("-500"), CLOSED_Y, jm)
    # Closed-month actual = 300: under BOTH predicted (1000) and the avg (500).
    _spend(make_txn, user, category, account, Decimal("-300"), CLOSED_Y, CLOSED_M)

    services.award_under_budget(user, CLOSED)

    assert _slugs(user, category.id) == {"under_budget_t1", "under_budget_t2"}


def test_over_budget_no_award(user, make_account, make_category, make_snapshot, make_txn):
    """actual >= locked predicted → no under-budget badge at all."""
    from apps.gamification import services

    account = make_account(user)
    category = make_category(user)
    make_snapshot(user, period=CLOSED, category=category, predicted_amount="1000")
    _spend(make_txn, user, category, account, Decimal("-1200"), CLOSED_Y, CLOSED_M)

    services.award_under_budget(user, CLOSED)

    assert _slugs(user, category.id) == set()


def test_closed_month_only(user, make_account, make_category, make_snapshot, make_txn):
    """A CURRENT (partial) month txn must NOT affect the closed-period award.

    The closed month is under budget (500 < 1000) so tier1 SHOULD award. A large
    spend dated in the NEXT (current, partial) Jalali month would, if the window
    leaked, push the actual over budget and suppress the award — asserting tier1
    is still granted proves the evaluator reads only `[month_start, month_end)`
    (Pitfall 3 / T-12-window)."""
    from apps.gamification import services

    account = make_account(user)
    category = make_category(user)
    make_snapshot(user, period=CLOSED, category=category, predicted_amount="1000")
    _spend(make_txn, user, category, account, Decimal("-500"), CLOSED_Y, CLOSED_M)
    # A big spend in the CURRENT partial month (the month AFTER the closed one).
    _spend(make_txn, user, category, account, Decimal("-5000"), CLOSED_Y, CLOSED_M + 1)

    services.award_under_budget(user, CLOSED)

    assert "under_budget_t1" in _slugs(user, category.id)


def test_multicurrency_converts_before_compare(
    user, make_account, make_category, make_snapshot, make_txn
):
    """Two currency legs are converted to default_currency BEFORE comparison —
    raw per-currency sums are never blended (Pitfall 3).

    Legs: IRR -100,000 → 100,000 IRR; USD -1 → 500,000 IRR (1 USD = 500,000 IRR),
    correct actual = 600,000 IRR. predicted = 200,000 IRR → over budget → NO award.
    A WRONG raw blend (100,000 + 1 = 100,001) would fall UNDER 200,000 and award,
    so 'no award' proves the per-leg conversion happened."""
    from apps.assets import catalog
    from apps.assets.valuation import FX_SLUG
    from apps.gamification import services

    catalog.upsert_rate(
        slug=FX_SLUG, symbol="USD", rate=Decimal("500000"),
        fetched_at=timezone.now(), ok=True,
    )
    irr_account = make_account(user, currency="IRR", name="IRR acct")
    usd_account = make_account(user, currency="USD", name="USD acct")
    category = make_category(user)
    make_snapshot(user, period=CLOSED, category=category, predicted_amount="200000")
    _spend(make_txn, user, category, irr_account, Decimal("-100000"), CLOSED_Y, CLOSED_M)
    _spend(make_txn, user, category, usd_account, Decimal("-1"), CLOSED_Y, CLOSED_M)

    services.award_under_budget(user, CLOSED)

    assert _slugs(user, category.id) == set()


def test_owner_scoped(user, other_user, make_account, make_category, make_snapshot, make_txn):
    """User A's under-budget spend never awards user B (T-12-tenant / AUTH-05)."""
    from apps.gamification import services
    from apps.gamification.models import EarnedBadge

    account = make_account(user)
    category = make_category(user)
    make_snapshot(user, period=CLOSED, category=category, predicted_amount="1000")
    _spend(make_txn, user, category, account, Decimal("-100"), CLOSED_Y, CLOSED_M)

    services.award_under_budget(other_user, CLOSED)

    assert not EarnedBadge.objects.for_user(other_user).exists()
