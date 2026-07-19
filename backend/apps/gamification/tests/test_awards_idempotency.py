"""GAME-03 / D-05 / Pitfall 2 — the daily `reconcile_gamification` beat is the
SINGLE, idempotent, backfill-safe award engine (RED→GREEN).

The task body is called DIRECTLY (never the live beat) so the test controls the
data. Two load-bearing properties are pinned here:

- **Backfill-once** (`test_backfill_once`): the FIRST reconcile over a user with
  qualifying history awards each one-time badge exactly once — historical badges
  are backfilled the first time the engine ever runs.
- **Idempotent** (`test_rerun_no_duplicates`): a SECOND reconcile creates zero new
  rows and leaves `points_for(user)` unchanged — every award is a `get_or_create`
  no-op (guards Pitfall 2 / T-12-tamper, the double-award trap).

Under-budget is intentionally NOT exercised here (it needs a PredictionSnapshot in
the run's just-closed Jalali period, which is derived from the real Tehran clock);
its award path is covered deterministically in test_underbudget.py.
"""
from datetime import date, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest

pytestmark = pytest.mark.django_db

TEHRAN = ZoneInfo("Asia/Tehran")

# The one-time badges a user with the history built below qualifies for. Under-budget
# tiers are excluded (no snapshot in the run's derived period), streak tiers are
# excluded (all history lands on a single Tehran day → longest run = 1 < 7).
EXPECTED_BACKFILL = {
    "feature_txn",
    "feature_asset",
    "feature_cheque",
    "volume_50",
    "goal_reached",
    "on_time",
}


def _slugs(user):
    from apps.gamification.models import EarnedBadge

    return set(
        EarnedBadge.objects.for_user(user).values_list("badge_slug", flat=True)
    )


def _seed_qualifying_history(user, make_account, make_category, make_cheque):
    """Build owned rows that qualify `user` for every badge in EXPECTED_BACKFILL."""
    from apps.accounting.models import Transaction
    from apps.assets.models import Asset
    from apps.goals.models import Goal

    # 50 owned txns on ONE past Tehran day → volume_50 + feature_txn (no streak tier).
    account = make_account(user)
    category = make_category(user)
    Transaction.objects.bulk_create(
        [
            Transaction(
                owner=user,
                kind="expense",
                account=account,
                category=category,
                amount=Decimal("-100"),
                date=date(2026, 5, 1),
            )
            for _ in range(50)
        ]
    )

    # First asset → feature_asset.
    Asset.objects.create(owner=user, kind="manual", name="Car")

    # An on-time cheque → on_time + feature_cheque.
    make_cheque(
        user,
        due_date=date(2026, 6, 30),
        resolved_on=date(2026, 6, 25),
        status="cashed",
    )

    # A goal funded to 100% → goal_reached.
    goal_account = make_account(user, opening_balance=Decimal("1000"), name="Goal acct")
    goal = Goal.objects.create(
        owner=user,
        name="Emergency fund",
        target=Decimal("1000"),
        currency="IRR",
        deadline=date(2026, 12, 31),
    )
    goal.accounts.add(goal_account)


def test_backfill_once(user, make_account, make_category, make_cheque):
    """The FIRST reconcile backfills every historical one-time badge exactly once."""
    from apps.gamification.models import EarnedBadge
    from apps.gamification.tasks import reconcile_gamification

    _seed_qualifying_history(user, make_account, make_category, make_cheque)

    reconcile_gamification()

    assert _slugs(user) == EXPECTED_BACKFILL
    # Exactly-once: no duplicate rows for any backfilled slug.
    assert EarnedBadge.objects.for_user(user).count() == len(EXPECTED_BACKFILL)


def test_rerun_no_duplicates(user, make_account, make_category, make_cheque):
    """A second reconcile creates ZERO new rows and points are unchanged (Pitfall 2)."""
    from apps.gamification import services
    from apps.gamification.models import EarnedBadge
    from apps.gamification.tasks import reconcile_gamification

    _seed_qualifying_history(user, make_account, make_category, make_cheque)

    reconcile_gamification()
    first_count = EarnedBadge.objects.for_user(user).count()
    first_points = services.points_for(user)

    reconcile_gamification()  # idempotent — must be a pure no-op

    assert EarnedBadge.objects.for_user(user).count() == first_count
    assert services.points_for(user) == first_points
