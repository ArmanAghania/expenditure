"""GOAL-03: auto-derived goal progress (the numerator half of D-01/D-02).

Every figure below is HAND-COMPUTED leg-by-leg against the conftest fixtures'
known rates (1 USD = 500,000 IRR; 1 gold18k = 60,000,000,000 IRR) so a regression
that blends per-currency sums, calls net_worth() and slices, or blanks a stale
leg is caught by an exact string assertion (Decimal-only — never a float).

Load-bearing truths proven here:
- test_full_formula: each leg (IRR account + USD account + USD asset) is converted
  to default_currency (USD) BEFORE summing — never blended (Pitfall 3).
- test_multicurrency_legs_not_blended: an IRR + USD account goal totals the
  converted legs, not their raw per-currency sum.
- test_stale_asset_counts: a stale gold asset STILL contributes its last-known
  value AND flips is_stale — the total is never blanked (Pitfall 4 / D-02).
- test_query_count: listing goals with several linked assets stays under a
  bounded query count (the viewset prefetch defeats N+1, T-11-perf).
"""
from datetime import date
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from apps.assets.models import Asset
from apps.goals.models import Goal
from apps.goals.services import goal_progress

pytestmark = pytest.mark.django_db


def _goal(user, target, currency="USD", accounts=(), assets=()):
    goal = Goal.objects.create(
        owner=user,
        name="Test goal",
        target=Decimal(target),
        currency=currency,
        deadline=date(2027, 1, 1),
    )
    if accounts:
        goal.accounts.set(accounts)
    if assets:
        goal.assets.set(assets)
    return goal


def test_full_formula(multicurrency_user):
    """IRR account + USD account + a USD price asset → each leg converted to USD,
    summed, and reported as an exact hand-computed figure."""
    user = multicurrency_user
    # A fresh USD price-kind asset (uses the fixture's fresh freemarket_fx rate):
    # 3 × 500,000 = 1,500,000 IRR.
    usd_asset = Asset.objects.create(
        owner=user, kind="currency", symbol="USD", quantity=Decimal("3"), name="USD cash"
    )
    # Legs (all → IRR, then pivot to USD):
    #   IRR account opening 1,000,000                         = 1,000,000 IRR
    #   USD account opening 2 × 500,000                       = 1,000,000 IRR
    #   USD asset 3 × 500,000                                 = 1,500,000 IRR
    #   total_irr = 3,500,000 → /500,000                      = 7 USD
    goal = _goal(
        user,
        target="14",
        accounts=[user.irr_account, user.usd_account],
        assets=[usd_asset],
    )

    result = goal_progress(goal, user, "USD")

    assert result["current"] == "7"
    assert isinstance(result["current"], str)  # never a float on the wire
    assert result["target"] == "14"
    assert result["progress_pct"] == "50"  # 7 / 14 × 100
    assert result["is_stale"] is False  # every source is fresh


def test_multicurrency_legs_not_blended(multicurrency_user):
    """A mixed IRR + USD account goal converts EACH leg before summing — a raw
    blended sum (1,000,000 + 2 = 1,000,002) would be nonsense."""
    user = multicurrency_user
    # IRR 1,000,000 + USD 2×500,000 = 2,000,000 IRR → /500,000 = 4 USD.
    goal = _goal(
        user, target="8", accounts=[user.irr_account, user.usd_account]
    )

    result = goal_progress(goal, user, "USD")

    assert result["current"] == "4"  # converted, not the blended 1,000,002
    assert result["progress_pct"] == "50"  # 4 / 8 × 100
    assert result["is_stale"] is False


def test_stale_asset_counts(multicurrency_user, stale_priced_asset):
    """A stale linked gold asset keeps its last-known value in the numerator AND
    flips is_stale — the total is never blanked (D-02 / Pitfall 4)."""
    user = multicurrency_user  # alice, default_currency USD, fresh USD FX pivot
    # gold 10 × 60,000,000,000 = 600,000,000,000 IRR → /500,000 = 1,200,000 USD.
    goal = _goal(user, target="2400000", assets=[stale_priced_asset])

    result = goal_progress(goal, user, "USD")

    assert result["is_stale"] is True  # the gold source is aged past threshold
    # total NEVER blanked: the stale asset's last-known value still counts.
    assert result["current"] == "1200000"
    assert result["progress_pct"] == "50"  # 1,200,000 / 2,400,000 × 100
    assert result["last_successful_fetch_at"] is not None


def test_over_funded_reports_honestly(multicurrency_user):
    """An over-funded goal reports progress_pct > 100 — never clamped in the data."""
    user = multicurrency_user
    # 4 USD current against a 2 USD target → 200%.
    goal = _goal(
        user, target="2", accounts=[user.irr_account, user.usd_account]
    )

    result = goal_progress(goal, user, "USD")

    assert result["current"] == "4"
    assert result["progress_pct"] == "200"


def test_query_count(multicurrency_user, django_assert_max_num_queries):
    """Listing goals with several linked assets stays bounded — the GoalViewSet
    prefetch defeats N+1 across the linked legs (T-11-perf)."""
    user = multicurrency_user
    assets = [
        Asset.objects.create(
            owner=user, kind="currency", symbol="USD",
            quantity=Decimal(str(n + 1)), name=f"USD cash {n}",
        )
        for n in range(4)
    ]
    _goal(user, target="100", accounts=[user.irr_account], assets=assets)

    client = APIClient()
    client.force_authenticate(user)
    # Generous but FIXED bound: auth/session + goal list + prefetch (accounts,
    # assets, valuations) + per-asset catalog rate/staleness reads. The bound does
    # NOT scale with the number of goals (prefetch is the load-bearing guarantee).
    with django_assert_max_num_queries(30):
        res = client.get("/api/goals/")

    assert res.status_code == 200
    body = res.data[0] if isinstance(res.data, list) else res.data["results"][0]
    assert "progress" in body
    assert body["progress"]["current"] is not None
