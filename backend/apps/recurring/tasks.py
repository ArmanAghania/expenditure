"""Daily Celery beat tasks that make recurring items + cheques self-tracking.

Two @shared_task producers, both scheduled by the Asia/Tehran beat entries wired
in 06-01 (CELERY_TIMEZONE governs the SCHEDULER only):

- ``materialize_recurring_occurrences`` -- walks each active RecurringItem's
  Jalali-month cadence up to a today+45 horizon, get_or_create-ing one Occurrence
  per period (idempotent via the uniq_recurring_period constraint), auto-completes
  installments at their fixed count / hard end_date, advances next_due_date, and
  flips unpaid past-due occurrences to "overdue" (D-05/D-06/D-11).

- ``dispatch_due_reminders`` -- the escalating lead -> due -> overdue reminder
  PRODUCER (D-07/D-08, CHEQ-04): per user, per pending cheque / unpaid occurrence,
  emits at most one per-stage NotificationEvent (deduped by
  {domain}:{pk}:{period}:{stage}), reading each user's lead_time_days window. It
  creates NotificationEvents ONLY -- never imports a channel adapter (locked
  producer boundary).

DAY-BOUNDARY RULE (mirrors 06-04's UpcomingView exactly): both tasks compute
``today = timezone.now().astimezone(ZoneInfo("Asia/Tehran")).date()``. Django's
TIME_ZONE is "UTC", so the worker's default day boundary resolves to the UTC
date and would disagree with the dashboard by up to a day (Tehran is UTC+3:30);
that UTC-date helper is deliberately never used here -- only the Tehran boundary.
"""
from datetime import timedelta
from zoneinfo import ZoneInfo

import jdatetime
from celery import shared_task
from django.utils import timezone

from apps.cheques.models import Cheque
from apps.notifications.models import NotificationEvent, NotificationPreference

from .cadence import next_jalali_month
from .models import Occurrence, RecurringItem

# Materialize occurrences through today + this many days, so the reminder scan's
# lead-time window (default 3, max 30) always has the next occurrence present.
MATERIALIZE_AHEAD_DAYS = 45

# stage -> event-type suffix. Reconciles RESEARCH's generic f"{domain}_reminder"
# to the 7 per-stage event types 06-01 registered in messages.py.
_STAGE_SUFFIX = {"lead": "due_soon", "due": "due_today", "overdue": "overdue"}


def _reached_termination(item):
    """D-05: has this item materialized its full fixed installment count? True
    once the number of existing occurrences reaches installment_count (open-ended
    items have installment_count None and never terminate on count)."""
    return (
        item.installment_count is not None
        and item.occurrences.count() >= item.installment_count
    )


@shared_task
def materialize_recurring_occurrences():
    """Daily. Ensure per-period Occurrences exist up to the horizon for every
    active RecurringItem (idempotently), auto-complete finished installments, and
    flip unpaid past-due occurrences to overdue -- all against an Asia/Tehran
    `today` identical to 06-04's dashboard."""
    today = timezone.now().astimezone(ZoneInfo("Asia/Tehran")).date()
    horizon = today + timedelta(days=MATERIALIZE_AHEAD_DAYS)

    for item in RecurringItem.objects.filter(is_active=True):
        due = item.next_due_date
        while due <= horizon:
            # D-05: never materialize a period past a hard end_date.
            if item.end_date is not None and due > item.end_date:
                item.is_active = False
                item.save(update_fields=["is_active"])
                break
            period = jdatetime.date.fromgregorian(date=due).strftime("%Y-%m")
            Occurrence.objects.get_or_create(  # uniq (item, period) => no dup
                recurring_item=item,
                period=period,
                defaults={
                    "owner": item.owner,
                    "due_date": due,
                    "expected_amount": item.amount,
                    "status": "unpaid",
                },
            )
            # D-05: an installment auto-completes once its fixed count exists.
            if _reached_termination(item):
                item.is_active = False
                item.save(update_fields=["is_active"])
                break
            due = next_jalali_month(due)
        item.next_due_date = due
        item.save(update_fields=["next_due_date"])

    # D-06: persist the overdue flip against the SAME Tehran `today`. Derive-at-
    # read (UpcomingView) is the safety net; this gives a real "went overdue"
    # moment for the reminder scan/history.
    Occurrence.objects.filter(status="unpaid", due_date__lt=today).update(
        status="overdue"
    )
