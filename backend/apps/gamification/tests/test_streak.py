"""GAME-01 / D-02 / D-03 — streak derive-on-read behaviour (RED→GREEN).

The streak is DERIVED on read from `Transaction.created_at`, collapsed to the
**Asia/Tehran** calendar day (NEVER the editable `date`, NEVER a UTC boundary).
These tests pin the exact semantics the 12-VALIDATION truth→test rows demand:

- advance over consecutive Tehran days,
- the today-OR-yesterday grace rule (a user who hasn't logged *yet today* is not
  shown as broken — D-03 non-punitive),
- a real gap pauses CURRENT to 0 while preserving `longest` + `total` (D-03),
- back-dating (`date` far in the past, `created_at` today) does NOT fill old
  streak days (D-02 / Pitfall 1 — streak is un-farmable),
- the day boundary is Asia/Tehran, not UTC (a 01:00 Tehran log — ~21:30 UTC the
  previous calendar day — buckets to the Tehran day).

`today` is injected into `compute_streak` for determinism (mirrors
predictions.services._today's injectable anchor). `make_txn` (conftest) forces
`created_at` via a post-create `.update()`, decoupled from `date`.
"""
from datetime import date, datetime
from zoneinfo import ZoneInfo

import pytest

pytestmark = pytest.mark.django_db

TEHRAN = ZoneInfo("Asia/Tehran")


def _at(y, m, d, hour=12):
    """A `created_at` instant at `hour:00` Asia/Tehran on the given calendar day —
    so the transaction's Tehran-day bucket is unambiguously (y, m, d)."""
    return datetime(y, m, d, hour, 0, tzinfo=TEHRAN)


def test_advances(user, make_txn):
    """Txns created on 3 consecutive Tehran days ending at `today` → current == 3."""
    from apps.gamification import services

    today = date(2026, 3, 20)
    for d in (18, 19, 20):
        make_txn(user, created_at=_at(2026, 3, d))

    streak = services.compute_streak(user, today)
    assert streak["current"] == 3
    assert streak["longest"] == 3
    assert streak["total"] == 3
    assert streak["paused"] is False


def test_active_when_logged_yesterday_not_today(user, make_txn):
    """Last logged day == today−1 (nothing yet today): the run through yesterday
    still counts and the streak is NOT paused (grace: active if last-logged is
    today OR yesterday — D-03 non-punitive)."""
    from apps.gamification import services

    today = date(2026, 3, 20)
    for d in (18, 19):  # up to yesterday only
        make_txn(user, created_at=_at(2026, 3, d))

    streak = services.compute_streak(user, today)
    assert streak["current"] == 2
    assert streak["paused"] is False


def test_pause_preserves_longest_total(user, make_txn):
    """A real gap (last logged strictly before yesterday) → current == 0 and
    paused is True, while `longest` == the best historical run and `total` ==
    distinct-day count (D-03 — progress is preserved, never erased)."""
    from apps.gamification import services

    today = date(2026, 3, 20)
    # best historical run of 3 (Mar 8-9-10) plus one isolated earlier day (Mar 5).
    for d in (8, 9, 10):
        make_txn(user, created_at=_at(2026, 3, d))
    make_txn(user, created_at=_at(2026, 3, 5))

    streak = services.compute_streak(user, today)
    assert streak["current"] == 0
    assert streak["paused"] is True
    assert streak["longest"] == 3  # progress foregrounded
    assert streak["total"] == 4  # distinct logged days preserved


def test_no_backdate_farming(user, make_txn):
    """A txn whose `date` is far in the past but whose `created_at` is today logs
    exactly ONE streak day (today) — back-dating cannot fill old days (D-02)."""
    from apps.gamification import services

    today = date(2026, 3, 20)
    make_txn(user, created_at=_at(2026, 3, 20), date=date(2024, 1, 1))

    assert services._logged_days(user) == {date(2026, 3, 20)}
    streak = services.compute_streak(user, today)
    assert streak["current"] == 1
    assert streak["total"] == 1


def test_tehran_boundary(user, make_txn):
    """A txn created 01:00 Asia/Tehran (i.e. ~21:30 UTC the PREVIOUS calendar day)
    buckets to the Tehran calendar day, not the UTC day."""
    from apps.gamification import services

    # 2026-03-20 01:00 Tehran == 2026-03-19 21:30 UTC.
    make_txn(user, created_at=datetime(2026, 3, 20, 1, 0, tzinfo=TEHRAN))

    # Direct proof of Tehran bucketing: UTC bucketing would yield {2026-03-19}.
    assert services._logged_days(user) == {date(2026, 3, 20)}
    streak = services.compute_streak(user, date(2026, 3, 20))
    assert streak["current"] == 1
    assert streak["paused"] is False
