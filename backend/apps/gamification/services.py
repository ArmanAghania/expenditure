"""Gamification derive-on-read core (GAME-01 streak, GAME-04/D-07 points) plus
the single `award()` write primitive every evaluator (12-04/05) and the daily
reconcile beat (12-06) call.

Everything readable here is DERIVED, never stored (RESEARCH A2 / Anti-Patterns):

- **Streak** is computed on read from `Transaction.created_at`, collapsed to the
  **Asia/Tehran** calendar day — NEVER the freely-editable `date`, NEVER a UTC
  boundary (D-02 / Pitfall 1). Back-dating a bulk history import therefore cannot
  farm a streak: `created_at` is the server `auto_now_add` logging instant. The
  `TEHRAN`/`_today` anchor is copied verbatim from `predictions/services.py` — the
  same Asia/Tehran wall-clock "today" the cheques/recurring/predictions scans use.
- **Grace (D-03, non-punitive):** the CURRENT streak is the run of consecutive
  Tehran-days-with-a-created-txn ending at today OR yesterday — a user who simply
  hasn't logged *yet today* is not shown as broken. A gap older than that resets
  CURRENT to 0 (paused=True) BUT `longest` and `total` (distinct logged days) are
  preserved and foregrounded, so progress is never erased.
- **Points** are `SUM(EarnedBadge.points)` over the owner's rows — monotonic by
  construction (awarding more only ever increases the tally; nothing is ever a
  stored, drift-prone counter — D-07).

Owner scoping is NEVER automatic here (these are called from an APIView and a
Celery task, not an OwnedModelViewSet), so EVERY DB read is `.for_user(user)`
(T-12-tenant / AUTH-05). Points are plain ints — this phase renders no money (no
Decimal, no formatMoney).
"""
from datetime import timedelta
from zoneinfo import ZoneInfo

from django.db.models import Sum
from django.utils import timezone

from apps.accounting.models import Transaction

from . import catalog
from .models import EarnedBadge

TEHRAN = ZoneInfo("Asia/Tehran")
ONE_DAY = timedelta(days=1)


def _today(today=None):
    """The reference calendar day on the Asia/Tehran wall clock (the same anchor
    predictions/recurring use — predictions.services._today). Injectable for
    deterministic tests."""
    if today is not None:
        return today
    return timezone.now().astimezone(TEHRAN).date()


def _logged_days(user):
    """The set of distinct Asia/Tehran calendar dates on which the user CREATED a
    transaction (D-02 — keyed off `created_at`, NOT the editable `date`).

    `.for_user` is mandatory (scoping is never automatic outside an
    OwnedModelViewSet — T-12-tenant). `created_at` is stored UTC; each stamp is
    converted to the Tehran wall clock before its `.date()` is taken, so a late
    log at 01:00 Tehran (~21:30 UTC the previous day) buckets to the Tehran day."""
    stamps = Transaction.objects.for_user(user).values_list("created_at", flat=True)
    return {ts.astimezone(TEHRAN).date() for ts in stamps}


def _run_ending_at(days, end):
    """Length of the consecutive-day run ending at `end` (0 if `end` not in
    `days`)."""
    n = 0
    d = end
    while d in days:
        n += 1
        d -= ONE_DAY
    return n


def _longest_run(days):
    """The longest consecutive-day run anywhere in `days` (0 for an empty set).

    A day starts a run only if the day before it is absent, so each run is walked
    exactly once."""
    longest = 0
    for d in days:
        if (d - ONE_DAY) in days:
            continue  # not a run start — counted from its earliest day
        length = _run_ending_at(days, _run_end_from(days, d))
        longest = max(longest, length)
    return longest


def _run_end_from(days, start):
    """The last day of the consecutive run that begins at `start`."""
    d = start
    while (d + ONE_DAY) in days:
        d += ONE_DAY
    return d


def compute_streak(user, today=None):
    """Derive `{current, longest, total, paused}` for the owner (GAME-01/D-03).

    `total` = distinct Tehran-logged days; `longest` = the best historical run;
    `current` = the run ending today, or (grace) the run ending yesterday if
    nothing is logged yet today. Only when the last log is strictly before
    yesterday does `current` collapse to 0 and `paused` become True — and even
    then `longest`/`total` are preserved (non-punitive, D-03)."""
    days = _logged_days(user)
    ref = _today(today)
    total = len(days)
    longest = _longest_run(days)

    current = _run_ending_at(days, ref)
    paused = False
    if current == 0:
        current = _run_ending_at(days, ref - ONE_DAY)  # grace: yesterday still counts
        paused = current == 0  # last log strictly before yesterday → paused
    return {"current": current, "longest": longest, "total": total, "paused": paused}


def points_for(user):
    """The owner's cumulative points = SUM(EarnedBadge.points) (D-07).

    Derived on read, never a stored counter → monotonic by construction. Zero
    when the owner has no awards (never raises). `.for_user` scopes the sum to the
    owner (T-12-tenant)."""
    return EarnedBadge.objects.for_user(user).aggregate(s=Sum("points"))["s"] or 0


def award(user, slug, *, period=""):
    """The ONLY badge write path — idempotent `get_or_create` against the unique
    (owner, badge_slug, period) key (mirrors predictions/tasks.py's award
    discipline).

    `points` is snapshotted from the fixed `catalog.BADGES` at award time, never
    client-supplied (T-12-tamper), so a later re-pricing never rewrites past
    awards. Re-awarding the same (slug, period) is a no-op — the first write per
    key wins and every later reconcile run leaves the row untouched. Append-only:
    a row is never updated or deleted. Returns the `EarnedBadge`."""
    obj, _created = EarnedBadge.objects.get_or_create(
        owner=user,
        badge_slug=slug,
        period=period,
        defaults={"points": catalog.BADGES[slug]["points"]},
    )
    return obj
