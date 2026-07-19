"""Owner isolation for the achievements read (T-12-tenant / AUTH-05).

User A's payload derives ONLY from A's own owner-scoped rows — it must never
reflect B's badges, points, or streak. The endpoint exposes no addressable-by-id
resource, so there is no IDOR surface to probe; isolation is proven by two
fully-populated users whose reads never cross. (The endpoint is deliberately NOT
opt-out gated — D-05 — but being owner-scoped means "served while hidden" is not a
cross-tenant leak, Pitfall 5.)
"""
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.gamification import catalog, services

TEHRAN = ZoneInfo("Asia/Tehran")


def _tehran_noon(days_ago=0):
    ref = timezone.now().astimezone(TEHRAN).date() - timedelta(days=days_ago)
    return datetime.combine(ref, time(12, 0), tzinfo=TEHRAN)


@pytest.mark.django_db
def test_owner_isolation(user, other_user, make_txn):
    """A's payload never contains B's earned slugs, points, or streak length."""
    # User A: one logged day + streak7 (10 pts).
    make_txn(user, created_at=_tehran_noon(0))
    services.award(user, "streak7")

    # User B: three logged days + goal_reached (50) + feature_txn (5) = 55 pts.
    make_txn(other_user, created_at=_tehran_noon(0))
    make_txn(other_user, created_at=_tehran_noon(1))
    make_txn(other_user, created_at=_tehran_noon(2))
    services.award(other_user, "goal_reached")
    services.award(other_user, "feature_txn")

    client = APIClient()
    client.force_authenticate(user)
    body = client.get(reverse("achievements")).json()

    # A sees ONLY A's award/points/streak — never B's.
    assert body["points"] == catalog.BADGES["streak7"]["points"]  # 10, not 55/65
    earned = {b["slug"] for b in body["badges"] if b["earned"]}
    assert earned == {"streak7"}
    assert "goal_reached" not in earned
    assert "feature_txn" not in earned
    assert body["streak"]["total"] == 1  # A's single day, not B's three
