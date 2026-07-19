"""GAME-03 / D-08 — engagement award families (RED→GREEN).

Each evaluator derives WHICH badges a user qualifies for over existing owned
rows and writes only through the idempotent `award()` helper (12-03). None
re-implements a write or reads client input:

- goal-milestone: `goals.services.goal_progress >= 100%` → `goal_reached` (once).
- volume: cumulative owned `Transaction` count crossing a catalog threshold
  (50 / 250 / 1000) → the matching `volume_*` badge.
- on-time: a `Cheque` resolved on-or-before its `due_date`, OR a paid `Occurrence`
  whose linked transaction date <= its `due_date` → `on_time`.
- feature-adoption: the first Transaction / Asset / Cheque → `feature_txn` /
  `feature_asset` / `feature_cheque` (NO `feature_export` — dropped, Open-Q3).
- streak-milestone: a run reaching a catalog streak threshold → `streak7/30/100`.

Every read is owner-scoped (`.for_user`) and every award is idempotent — a
re-run is a no-op (T-12-tenant / T-12-tamper).
"""
from datetime import date, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest

pytestmark = pytest.mark.django_db

TEHRAN = ZoneInfo("Asia/Tehran")


def _slugs(user):
    from apps.gamification.models import EarnedBadge

    return set(
        EarnedBadge.objects.for_user(user).values_list("badge_slug", flat=True)
    )


def _bulk_txns(owner, n, make_account, make_category):
    """`n` cheap owned expense rows (count-only — dates/created_at irrelevant)."""
    from apps.accounting.models import Transaction

    account = make_account(owner)
    category = make_category(owner)
    Transaction.objects.bulk_create(
        [
            Transaction(
                owner=owner,
                kind="expense",
                account=account,
                category=category,
                amount=Decimal("-100"),
                date=date(2026, 7, 1),
            )
            for _ in range(n)
        ]
    )


# --------------------------------------------------------------------------- #
# goal-milestone
# --------------------------------------------------------------------------- #
def test_goal_reached(user, make_account, make_goal):
    """A goal funded to >= 100% (via goal_progress) → `goal_reached`, once."""
    from apps.gamification import services
    from apps.gamification.models import EarnedBadge

    account = make_account(user, opening_balance=Decimal("1000"))
    goal = make_goal(user, target="1000")
    goal.accounts.add(account)  # current = 1000 → progress_pct = 100

    services.award_goal_milestones(user)
    services.award_goal_milestones(user)  # re-run must be a no-op

    assert EarnedBadge.objects.for_user(user).filter(badge_slug="goal_reached").count() == 1


def test_goal_under_target_no_award(user, make_account, make_goal):
    """A goal below 100% earns nothing."""
    from apps.gamification import services

    account = make_account(user, opening_balance=Decimal("500"))
    goal = make_goal(user, target="1000")
    goal.accounts.add(account)  # 50%

    services.award_goal_milestones(user)

    assert "goal_reached" not in _slugs(user)


# --------------------------------------------------------------------------- #
# volume
# --------------------------------------------------------------------------- #
def test_volume_50(user, make_account, make_category):
    """Exactly 50 txns → `volume_50`; 49 would not."""
    from apps.gamification import services

    _bulk_txns(user, 50, make_account, make_category)
    services.award_volume(user)

    assert "volume_50" in _slugs(user)
    assert "volume_250" not in _slugs(user)


def test_volume_below_threshold(user, make_account, make_category):
    """49 txns → no volume badge."""
    from apps.gamification import services

    _bulk_txns(user, 49, make_account, make_category)
    services.award_volume(user)

    assert "volume_50" not in _slugs(user)


def test_volume_higher_boundaries(user, make_account, make_category):
    """250 crosses volume_50 + volume_250 (not 1000); 1000 crosses all three."""
    from apps.gamification import services

    _bulk_txns(user, 250, make_account, make_category)
    services.award_volume(user)
    got = _slugs(user)
    assert {"volume_50", "volume_250"} <= got
    assert "volume_1000" not in got

    _bulk_txns(user, 750, make_account, make_category)  # now 1000 total
    services.award_volume(user)
    assert "volume_1000" in _slugs(user)


# --------------------------------------------------------------------------- #
# on-time
# --------------------------------------------------------------------------- #
def test_on_time_cheque(user, make_cheque):
    """A cheque resolved on-or-before its due date → `on_time`."""
    from apps.gamification import services

    make_cheque(
        user,
        due_date=date(2026, 6, 30),
        resolved_on=date(2026, 6, 25),
        status="cashed",
    )
    services.award_on_time(user)

    assert "on_time" in _slugs(user)


def test_on_time_late_no_award(user, make_cheque):
    """A cheque resolved AFTER its due date alone earns nothing."""
    from apps.gamification import services

    make_cheque(
        user,
        due_date=date(2026, 6, 20),
        resolved_on=date(2026, 6, 30),
        status="cashed",
    )
    services.award_on_time(user)

    assert "on_time" not in _slugs(user)


def test_on_time_occurrence(user, make_account, make_category, make_occurrence, make_txn):
    """A paid Occurrence whose linked txn date <= due_date → `on_time`."""
    from apps.gamification import services

    account = make_account(user)
    category = make_category(user)
    paid_txn = make_txn(
        user,
        created_at=datetime(2026, 6, 10, 12, 0, tzinfo=TEHRAN),
        date=date(2026, 6, 10),
        account=account,
        category=category,
    )
    make_occurrence(
        user,
        due_date=date(2026, 6, 15),
        status="paid",
        transaction=paid_txn,
        account=account,
        category=category,
    )
    services.award_on_time(user)

    assert "on_time" in _slugs(user)


# --------------------------------------------------------------------------- #
# feature-adoption
# --------------------------------------------------------------------------- #
def test_feature_adoption(user, make_account, make_category, make_txn, make_cheque):
    """First Transaction / Asset / Cheque → the matching feature badge."""
    from apps.assets.models import Asset
    from apps.gamification import services

    make_txn(
        user,
        created_at=datetime(2026, 6, 1, 12, 0, tzinfo=TEHRAN),
        date=date(2026, 6, 1),
        account=make_account(user),
        category=make_category(user),
    )
    Asset.objects.create(owner=user, kind="manual", name="Car")
    make_cheque(user, due_date=date(2026, 7, 1))

    services.award_feature_adoption(user)

    assert {"feature_txn", "feature_asset", "feature_cheque"} <= _slugs(user)


def test_feature_adoption_partial(user, make_account, make_category, make_txn):
    """Only a transaction exists → only `feature_txn` (no asset/cheque badge)."""
    from apps.gamification import services

    make_txn(
        user,
        created_at=datetime(2026, 6, 1, 12, 0, tzinfo=TEHRAN),
        date=date(2026, 6, 1),
        account=make_account(user),
        category=make_category(user),
    )
    services.award_feature_adoption(user)

    got = _slugs(user)
    assert "feature_txn" in got
    assert "feature_asset" not in got
    assert "feature_cheque" not in got


# --------------------------------------------------------------------------- #
# streak-milestone
# --------------------------------------------------------------------------- #
def test_streak_milestone(user, make_txn):
    """A 7-day run → `streak7` (not yet streak30/100)."""
    from apps.gamification import services

    today = date(2026, 3, 20)
    for i in range(7):  # 7 consecutive Tehran days ending at `today`
        d = today - timedelta(days=i)
        make_txn(
            user,
            created_at=datetime(d.year, d.month, d.day, 12, 0, tzinfo=TEHRAN),
            date=d,
        )
    services.award_streak_milestones(user, today)

    got = _slugs(user)
    assert "streak7" in got
    assert "streak30" not in got
    assert "streak100" not in got
