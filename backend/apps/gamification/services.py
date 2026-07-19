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
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.db.models import F, Sum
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


def achievements_payload(user):
    """Assemble the single owner-scoped read the frontend surfaces consume
    (GAME-01/03) — `{streak, points, badges}` for `user`.

    Owner scoping is enforced HERE, not by a viewset: this runs from a plain
    `APIView` (AchievementsView), so every read is `.for_user(user)`
    (`EarnedBadge.for_user`, plus the already-scoped `compute_streak`/`points_for`),
    never leaking another owner's rows (T-12-tenant / AUTH-05).

    `badges` lists EVERY `catalog.BADGES` slug — earned rows carry `earned=True`
    and an ISO `earned_at` (the earliest `created_at` per slug, for stable gallery
    ordering); every other catalog slug is a LOCKED card (`earned=False`,
    `earned_at=None`) so the gallery renders the full set. Points/streak are plain
    ints/bools — no Decimal, no formatMoney (this phase renders no money)."""
    earned = {}
    for b in EarnedBadge.objects.for_user(user).order_by("created_at"):
        # earliest earned_at wins per slug (the gallery / last-seen toast order).
        earned.setdefault(b.badge_slug, b.created_at)
    badges = [
        {
            "slug": slug,
            "family": meta["family"],
            "earned": slug in earned,
            "earned_at": earned[slug].isoformat() if slug in earned else None,
        }
        for slug, meta in catalog.BADGES.items()
    ]
    return {
        "streak": compute_streak(user),  # {current, longest, total, paused} — ints/bool
        "points": points_for(user),      # plain int (D-07), never a money string
        "badges": badges,
    }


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


# --------------------------------------------------------------------------- #
# Award evaluators (GAME-02 under-budget / GAME-03 engagement families).
#
# Each evaluator COMPUTES which badges the owner qualifies for over existing
# owned rows and writes ONLY through the idempotent `award()` above — it never
# re-implements a write, never re-derives money math (it reuses the tested
# predictions/goal services), and takes no client-supplied slug/id (T-12-tamper).
# EVERY read is `.for_user(user)` (scoping is never automatic here — these run
# from a Celery reconcile task, T-12-tenant / AUTH-05). Called by the daily
# reconcile beat (12-06), the under-budget leg once per just-closed period.
# --------------------------------------------------------------------------- #


def _period_ym(period):
    """Split a Jalali "YYYY-MM" period into (int year, int month)."""
    year, month = period.split("-")
    return int(year), int(month)


def award_under_budget(user, period):
    """Award the under-budget tiers for a CLOSED Jalali `period` (GAME-02 / D-01).

    Per LOCKED PredictionSnapshot in `period`, compare the category's full
    closed-month actual (`predictions.services.period_actual` — the closed-month
    window, NEVER the partial current-month figure) against the snapshot's locked
    `predicted_amount`:
      - tier1 (`under_budget_t1`): actual < predicted.
      - tier2 (`under_budget_t2`): additionally actual < the 3-month rolling
        average (reusing `rolling_average`, anchored at the closed month's start
        so its window is the 3 months immediately before it).
    Each award is scoped `period=f"{period}:{category_id}"` so it is earned once
    per category per month, and is idempotent via `award()`. No new budget engine
    and no re-implemented multi-currency/Jalali math — the predictions services
    own that (T-12-window)."""
    from apps.predictions import services as pred
    from apps.predictions.models import PredictionSnapshot

    default_currency = pred._default_currency(user)
    month_start = pred._jalali_month_start(*_period_ym(period))

    snapshots = (
        PredictionSnapshot.objects.for_user(user)
        .filter(period=period)
        .select_related("category")
    )
    for snap in snapshots:
        actual = pred.period_actual(user, snap.category, period, default_currency)
        if actual < snap.predicted_amount:
            scope = f"{period}:{snap.category_id}"
            award(user, "under_budget_t1", period=scope)
            avg3 = pred.rolling_average(
                user, snap.category, default_currency, months=3, today=month_start
            )
            if actual < avg3:
                award(user, "under_budget_t2", period=scope)


def award_goal_milestones(user):
    """Award `goal_reached` when any owned Goal is funded to >= 100% (D-08).

    Reuses `goals.services.goal_progress` (its `progress_pct` is a plain money
    string → compared as `Decimal(pct) >= 100`); one-time badge (blank period),
    idempotent via `award()`. A `first_goal` badge is intentionally NOT in the
    catalog, so it is not awarded here."""
    from apps.goals.models import Goal
    from apps.goals.services import goal_progress
    from apps.predictions import services as pred

    default_currency = pred._default_currency(user)
    for goal in Goal.objects.for_user(user):
        progress = goal_progress(goal, user, default_currency)
        if Decimal(progress["progress_pct"]) >= Decimal("100"):
            award(user, "goal_reached")


def award_volume(user):
    """Award every `volume_*` threshold the owner's cumulative Transaction count
    has crossed (D-08). Count is `.for_user(user)` (T-12-tenant); each threshold
    badge is one-time (blank period), idempotent via `award()`."""
    count = Transaction.objects.for_user(user).count()
    for slug, meta in catalog.BADGES.items():
        if meta["family"] == "volume" and count >= meta["threshold"]:
            award(user, slug)


def award_feature_adoption(user):
    """Award the feature-adoption badges for the owner's first Transaction /
    Asset / Cheque (D-08 / Open-Q3 — there is deliberately no `feature_export`).
    Each `.exists()` probe is owner-scoped; awards are one-time + idempotent."""
    from apps.assets.models import Asset
    from apps.cheques.models import Cheque

    if Transaction.objects.for_user(user).exists():
        award(user, "feature_txn")
    if Asset.objects.for_user(user).exists():
        award(user, "feature_asset")
    if Cheque.objects.for_user(user).exists():
        award(user, "feature_cheque")


def award_on_time(user):
    """Award `on_time` when the owner has any on-time obligation (D-08):
    a `Cheque` resolved on-or-before its `due_date`, OR a paid `Occurrence` whose
    linked ledger transaction's date is on-or-before its `due_date`. Both probes
    are owner-scoped (`.for_user`); the badge is one-time + idempotent."""
    from apps.cheques.models import Cheque
    from apps.recurring.models import Occurrence

    on_time_cheque = (
        Cheque.objects.for_user(user)
        .filter(resolved_on__isnull=False, resolved_on__lte=F("due_date"))
        .exists()
    )
    on_time_occurrence = (
        Occurrence.objects.for_user(user)
        .filter(
            status="paid",
            transaction__isnull=False,
            transaction__date__lte=F("due_date"),
        )
        .exists()
    )
    if on_time_cheque or on_time_occurrence:
        award(user, "on_time")


def award_streak_milestones(user, today=None):
    """Award each `streak*` catalog milestone the owner's streak has reached
    (GAME-01 family / D-03). Compares `max(current, longest)` against each
    threshold so a milestone crossed and then paused still persists (D-03 —
    `longest` is preserved). One-time badges, idempotent via `award()`."""
    streak = compute_streak(user, today)
    best = max(streak["current"], streak["longest"])
    for slug, meta in catalog.BADGES.items():
        if meta["family"] == "streak" and best >= meta["threshold"]:
            award(user, slug)
