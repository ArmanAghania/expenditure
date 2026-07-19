"""The daily award engine (GAME-03/GAME-04, D-05) — a structural twin of
``apps.predictions.tasks.build_prediction_snapshots``.

``reconcile_gamification`` is the SINGLE producer of ``EarnedBadge`` rows. It is
scheduled by the beat entry registered in ``config/settings/base.py`` under the
STABLE task string ``apps.gamification.tasks.reconcile_gamification`` (Pitfall 8 —
never rename; DatabaseScheduler resolves the task by that string).

Three load-bearing correctness rules (12-RESEARCH Pattern 3 / Pitfall 2, D-05):

1. **Jalali period in-task.** The beat runs DAILY and derives the just-CLOSED
   Jalali month from an Asia/Tehran ``today`` INSIDE the task — never a Gregorian
   ``crontab(day_of_month=1)`` (Gregorian month starts ≠ Jalali month starts, which
   drift ~19-21 days). Under-budget is therefore always evaluated against the month
   that actually just closed.

2. **Idempotent / backfill-once.** Every award goes through ``services.award`` /
   the evaluators' ``get_or_create`` writes. The FIRST run backfills all qualifying
   historical one-time badges exactly once; every later run is a pure no-op — points
   never grow on a re-run (D-04 award discipline / Pitfall 2 / T-12-tamper).

3. **Opt-out-independent (D-05).** The task deliberately NEVER reads the
   ``UserSettings`` opt-out flag — it always computes. That flag is a frontend-only
   surface toggle; computing silently means re-enabling later shows an uninterrupted
   history rather than a gap (T-12-optout).

Owner scoping is enforced by each evaluator (``.for_user(user)``) — a per-user loop
here plus scoped reads there means user A's rows can never award user B (T-12-tenant).
"""
from zoneinfo import ZoneInfo

from celery import shared_task
from django.contrib.auth import get_user_model

from django.utils import timezone

from apps.predictions.services import _jalali_ym, _shift_jalali_months

from . import services

TEHRAN = ZoneInfo("Asia/Tehran")


@shared_task
def reconcile_gamification():
    """Daily. Award every qualifying badge for every user, idempotently.

    Derives the Tehran ``today`` and the just-CLOSED Jalali period IN-TASK, then per
    user runs every evaluator (streak / feature-adoption / volume / goal / on-time,
    and under-budget for the closed period). The first run backfills historical
    one-time badges once; later runs no-op via ``get_or_create``. IGNORES the opt-out
    flag entirely — always computes (D-05)."""
    today = timezone.now().astimezone(TEHRAN).date()
    # The just-closed Jalali month, derived in-task (never a Gregorian day-1 crontab).
    cy, cm = _jalali_ym(today)
    py, pm = _shift_jalali_months(cy, cm, -1)
    prev_period = f"{py:04d}-{pm:02d}"

    for user in get_user_model().objects.all():
        services.award_streak_milestones(user, today)
        services.award_feature_adoption(user)
        services.award_volume(user)
        services.award_goal_milestones(user)
        services.award_on_time(user)
        services.award_under_budget(user, prev_period)
