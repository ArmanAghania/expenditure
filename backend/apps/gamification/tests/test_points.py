"""GAME-04 / D-07 — points are a monotonic derived SUM (RED→GREEN).

Points are DERIVED as `SUM(EarnedBadge.points)` over the owner's rows — NOT a
stored counter — so by construction they only ever increase as badges are
awarded and can never regress (12-VALIDATION: "Points regress / non-cumulative").
`award()` is the single idempotent write path (get_or_create on the unique
(owner, slug, period) key), so re-awarding the same badge leaves points
unchanged.
"""
import pytest

pytestmark = pytest.mark.django_db


def test_monotonic(user):
    from apps.gamification import catalog, services

    # No awards yet → zero (never raises, never a stored counter).
    assert services.points_for(user) == 0

    services.award(user, "streak7")
    assert services.points_for(user) == catalog.BADGES["streak7"]["points"]

    # Awarding another badge only ever INCREASES the tally.
    before = services.points_for(user)
    services.award(user, "volume_50")
    after = services.points_for(user)
    assert after > before
    assert after == before + catalog.BADGES["volume_50"]["points"]

    # It equals the SUM of the awarded badges' catalog points (derived, not stored).
    assert after == (
        catalog.BADGES["streak7"]["points"] + catalog.BADGES["volume_50"]["points"]
    )

    # Idempotent: a second award of the same (slug, period) does NOT change points.
    services.award(user, "streak7")
    assert services.points_for(user) == after


def test_points_are_owner_scoped(user, other_user):
    """One owner's points never reflect another owner's awards (AUTH-05 /
    T-12-tenant) — every read is `.for_user`."""
    from apps.gamification import catalog, services

    services.award(other_user, "streak30")
    assert services.points_for(user) == 0

    services.award(user, "streak7")
    assert services.points_for(user) == catalog.BADGES["streak7"]["points"]
    # other_user's tally is independent and unaffected.
    assert services.points_for(other_user) == catalog.BADGES["streak30"]["points"]
