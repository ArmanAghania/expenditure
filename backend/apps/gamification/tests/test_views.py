"""AchievementsView (GAME-01/03) — the owner-scoped, auth-gated achievements read.

Mirrors SpendForecastView's test style (APIClient + force_authenticate; empty
state → HTTP 200 not 500; unauth → 401/403). The payload lists EVERY catalog slug
with an `earned` flag so the gallery can render locked cards too, and points/streak
are PLAIN INTS — never money strings (this phase renders no money).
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
    """A wall-clock instant at ~noon Asia/Tehran `days_ago` days before today —
    unambiguously inside its Tehran calendar day (no midnight-boundary flake), so
    the derived streak buckets deterministically."""
    ref = timezone.now().astimezone(TEHRAN).date() - timedelta(days=days_ago)
    return datetime.combine(ref, time(12, 0), tzinfo=TEHRAN)


@pytest.mark.django_db
def test_requires_auth():
    """Unauthenticated GET → 401/403 (IsAuthenticated — T-12-auth)."""
    resp = APIClient().get(reverse("achievements"))
    assert resp.status_code in (401, 403)


@pytest.mark.django_db
def test_empty_payload_200(user):
    """A fresh user (no txns, no badges) → 200 with a zeroed streak, 0 points, and
    every catalog slug listed as LOCKED (earned False / earned_at None). Never 500
    (T-12-500)."""
    client = APIClient()
    client.force_authenticate(user)
    resp = client.get(reverse("achievements"))

    assert resp.status_code == 200
    body = resp.json()
    # A never-logged user has no run ending today/yesterday, so the locked 12-03
    # compute_streak reports paused=True (non-punitive: longest/total stay 0 too).
    assert body["streak"] == {"current": 0, "longest": 0, "total": 0, "paused": True}
    assert body["points"] == 0
    slugs = {b["slug"] for b in body["badges"]}
    assert slugs == set(catalog.BADGES)  # every catalog slug present (locked gallery)
    assert all(b["earned"] is False and b["earned_at"] is None for b in body["badges"])


@pytest.mark.django_db
def test_payload_shape(user, make_txn):
    """After an award + streak txns the payload reflects the earned badge
    (earned True, non-null earned_at, correct family) and non-zero streak/points;
    `points` is an int and streak counts are ints (never money strings)."""
    make_txn(user, created_at=_tehran_noon(0))
    make_txn(user, created_at=_tehran_noon(1))
    services.award(user, "streak7")

    client = APIClient()
    client.force_authenticate(user)
    body = client.get(reverse("achievements")).json()

    assert isinstance(body["points"], int)
    assert body["points"] == catalog.BADGES["streak7"]["points"]
    assert isinstance(body["streak"]["current"], int)
    assert body["streak"]["current"] >= 1
    assert body["streak"]["total"] == 2

    by_slug = {b["slug"]: b for b in body["badges"]}
    earned = by_slug["streak7"]
    assert earned["earned"] is True
    assert earned["earned_at"] is not None
    assert earned["family"] == "streak"
    # a badge the user has NOT earned stays locked.
    assert by_slug["goal_reached"]["earned"] is False
    assert by_slug["goal_reached"]["earned_at"] is None


@pytest.mark.django_db
def test_no_query_params(user, make_txn):
    """`?user=/?period=` are IGNORED — user & period are derived server-side, so a
    spoofed param cannot change the payload (T-12-param / V5)."""
    make_txn(user, created_at=_tehran_noon(0))
    client = APIClient()
    client.force_authenticate(user)

    baseline = client.get(reverse("achievements")).json()
    spoofed = client.get(
        reverse("achievements"), {"user": 999999, "period": "1400-01"}
    ).json()
    assert spoofed == baseline
