"""Wave-0 scaffold smoke tests.

Not the phase's behavioural badge tests (those arrive in 12-03..12-06) — these
only prove the 12-01 scaffold itself holds: the catalog constant is the locked
shape, the conftest factories persist real rows, `make_txn` genuinely forces
`created_at`, and the `EarnedBadge` UniqueConstraint delivers the structural
never-award-twice guarantee via `get_or_create`.
"""
from datetime import date, datetime, timezone
from decimal import Decimal

import pytest

from apps.gamification import catalog
from apps.gamification.models import EarnedBadge

pytestmark = pytest.mark.django_db


def test_catalog_is_the_locked_code_constant():
    assert len(catalog.BADGES) == 13
    assert "feature_export" not in catalog.BADGES  # Open-Q3: dropped
    # Every value carries family + int points + (threshold or None).
    for slug, meta in catalog.BADGES.items():
        assert isinstance(meta["family"], str)
        assert isinstance(meta["points"], int)
        assert meta["threshold"] is None or isinstance(meta["threshold"], int)
    assert catalog.BADGES["streak7"] == {"family": "streak", "points": 10, "threshold": 7}


def test_make_txn_forces_created_at_independent_of_date(user, make_txn):
    forced = datetime(2026, 3, 4, 8, 30, tzinfo=timezone.utc)
    txn = make_txn(user, created_at=forced, date=date(2026, 3, 20))
    # created_at was set via post-create .update(), NOT the auto_now_add value.
    assert txn.created_at == forced
    # ...and it is decoupled from the freely-editable `date`.
    assert txn.date == date(2026, 3, 20)
    assert txn.amount == Decimal("-100")
    assert txn.owner_id == user.id


def test_award_is_idempotent_per_owner_slug_period(user):
    meta = catalog.BADGES["streak7"]
    key = dict(owner=user, badge_slug="streak7", period="")
    first, created1 = EarnedBadge.objects.get_or_create(
        **key, defaults={"points": meta["points"]}
    )
    second, created2 = EarnedBadge.objects.get_or_create(
        **key, defaults={"points": meta["points"]}
    )
    assert created1 is True and created2 is False  # second attempt = no-op
    assert first.pk == second.pk
    assert EarnedBadge.objects.filter(owner=user, badge_slug="streak7").count() == 1


def test_owner_scoping_and_period_bucket(user, other_user, make_snapshot):
    # Same slug, different owners AND a repeatable under-budget period bucket all coexist.
    EarnedBadge.objects.create(owner=user, badge_slug="under_budget_t1", period="1405-01:7")
    EarnedBadge.objects.create(owner=user, badge_slug="under_budget_t1", period="1405-02:7")
    EarnedBadge.objects.create(owner=other_user, badge_slug="under_budget_t1", period="1405-01:7")
    assert EarnedBadge.objects.for_user(user).count() == 2
    assert EarnedBadge.objects.for_user(other_user).count() == 1
    # The other factories persist owner-scoped rows too.
    snap = make_snapshot(user, period="1405-01", predicted_amount="500000")
    assert snap.owner_id == user.id


def test_engagement_factories_persist(user, make_goal, make_cheque, make_occurrence):
    goal = make_goal(user, target="1000000")
    cheque = make_cheque(user, due_date=date(2026, 8, 1), status="cashed", resolved_on=date(2026, 7, 30))
    occ = make_occurrence(user, due_date=date(2026, 7, 1), status="paid")
    assert goal.owner_id == user.id
    assert cheque.status == "cashed" and cheque.resolved_on == date(2026, 7, 30)
    assert occ.status == "paid" and occ.owner_id == user.id
