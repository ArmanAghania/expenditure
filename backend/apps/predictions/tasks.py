"""Monthly Celery beat that LOCKS the per-category spend forecast (PRED-01/PRED-02).

``build_prediction_snapshots`` is the single producer of the immutable
PredictionSnapshot rows the /spend-forecast screen reads back. It is scheduled by
the beat entry registered in 06-01/11-01 under the STABLE task string
``apps.predictions.tasks.build_prediction_snapshots`` (Pitfall 8 — never rename;
the scheduler resolves the task by that string).

Three load-bearing correctness rules (11-CONTEXT D-04, 11-RESEARCH Open-Q2 /
Pitfalls 5 & 8):

1. **Jalali period in-task.** The beat runs DAILY and derives the CURRENT Jalali
   period from an Asia/Tehran `today` INSIDE the task — it never relies on a
   Gregorian ``crontab(day_of_month=1)`` (Gregorian month starts ≠ Jalali month
   starts, which drift ~19-21 days). The first daily run inside a new Jalali month
   writes that period's snapshot; every later run that month is a no-op.

2. **Immutable / idempotent.** Writes ONLY via ``get_or_create`` against the
   ``uniq_prediction_period_category`` key — the FIRST write per (owner, period,
   category) wins and an existing row is NEVER overwritten. A locked forecast is
   the source of truth; a re-run must not re-derive and replace it (D-04 /
   T-11-immutable). (The grep gate asserts no in-place mutation call exists here.)

3. **Owner-scoped.** Iterates PER USER and reads every leg through the owner-scoped
   compute services (`.for_user(user)`), so user A's snapshot can never reflect
   user B's spend (T-11-tenant). Mirrors apps/recurring/tasks.py's per-user
   materialize discipline.
"""
from zoneinfo import ZoneInfo

import jdatetime
from celery import shared_task
from django.contrib.auth import get_user_model
from django.utils import timezone

from apps.accounting.models import Category

from . import services
from .models import PredictionSnapshot

TEHRAN = ZoneInfo("Asia/Tehran")


@shared_task
def build_prediction_snapshots():
    """Daily. Lock the current Jalali period's per-category spend forecast for every
    user (idempotently). The first run within a new Jalali month writes each
    expense category's ``PredictionSnapshot``; subsequent runs that month no-op via
    ``get_or_create`` (immutable — first write per period wins)."""
    today = timezone.now().astimezone(TEHRAN).date()
    # Derive the current Jalali period IN-TASK (not from a Gregorian crontab).
    period = jdatetime.date.fromgregorian(date=today).strftime("%Y-%m")

    for user in get_user_model().objects.all():
        default_currency = services._default_currency(user)
        # Owner-scoped expense categories only (income is excluded from the
        # forecast — D-03); every compute read below is `.for_user(user)`.
        categories = Category.objects.for_user(user).filter(category_type="expense")
        for category in categories:
            predicted = services.predict_category(
                user, category, default_currency, today=today
            )
            # IMMUTABLE: get_or_create against the unique key; an existing row is
            # never rewritten (first write per period wins — T-11-immutable).
            PredictionSnapshot.objects.get_or_create(
                owner=user,
                period=period,
                category=category,
                defaults={
                    "predicted_amount": predicted,
                    "currency": default_currency,
                },
            )
