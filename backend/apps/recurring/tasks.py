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
        # CR-01: derive the cadence anchor ONCE per item from start_date's Jalali
        # day-of-month and thread it into every step, so a day-29/30/31 anchor
        # clamps from the true anchor each period instead of from the previous
        # clamped result (which permanently drifted the due date earlier once any
        # short month forced a clamp). No stored field needed -- start_date is the
        # authoritative anchor.
        anchor_day = jdatetime.date.fromgregorian(date=item.start_date).day
        due = item.next_due_date
        while due <= horizon:
            # D-05: never materialize a period past a hard end_date.
            if item.end_date is not None and due > item.end_date:
                item.is_active = False
                item.save(update_fields=["is_active"])
                break
            period = jdatetime.date.fromgregorian(date=due).strftime("%Y-%m")
            # IN-02: due_date lives in `defaults`, so the ONLY dedupe key is the
            # uniq (recurring_item, period) constraint. If a period's due_date is
            # ever recomputed differently, the lookup still matches by period and
            # get_or_create degrades gracefully instead of hitting the unique
            # constraint and raising IntegrityError.
            Occurrence.objects.get_or_create(  # uniq (item, period) => no dup
                recurring_item=item,
                period=period,
                defaults={
                    "due_date": due,
                    "owner": item.owner,
                    "expected_amount": item.amount,
                    "status": "unpaid",
                },
            )
            # D-05: an installment auto-completes once its fixed count exists.
            if _reached_termination(item):
                item.is_active = False
                item.save(update_fields=["is_active"])
                break
            due = next_jalali_month(due, anchor_day)
        item.next_due_date = due
        item.save(update_fields=["next_due_date"])

    # D-06: persist the overdue flip against the SAME Tehran `today`. Derive-at-
    # read (UpcomingView) is the safety net; this gives a real "went overdue"
    # moment for the reminder scan/history.
    Occurrence.objects.filter(status="unpaid", due_date__lt=today).update(
        status="overdue"
    )


def _stage_for(due_date, today, lead):
    """The escalation stage for `due_date` on `today` given a `lead`-day window
    (D-08): overdue (before today) -> due (today) -> lead (within the next `lead`
    days). None when the item is not yet in any window."""
    if due_date < today:
        return "overdue"
    if due_date == today:
        return "due"
    if today < due_date <= today + timedelta(days=lead):
        return "lead"
    return None


def _emit(user, *, domain, obj, period, stage):
    """Produce (at most once per {domain}:{pk}:{period}:{stage}) the per-stage
    NotificationEvent. PRODUCER BOUNDARY: creates a NotificationEvent row and
    nothing else -- never imports/invokes a channel adapter.

    The context supplies EXACTLY the keys the 06-01 templates consume so
    render_message leaves no residual placeholder: `amount` (str -- money rule,
    JSONField coerces float), `due` (the due-date ISO string; key is `due`, NOT
    `due_date`, matching the `{due}` placeholder), and `counterparty` (cheque) /
    `name` (occurrence). `stage` is internal (ignored by the templates)."""
    if domain == "cheque":
        amount = obj.amount
        context = {"amount": str(amount), "due": obj.due_date.isoformat(),
                   "counterparty": obj.counterparty, "stage": stage}
    else:  # occurrence
        amount = obj.expected_amount
        context = {"amount": str(amount), "due": obj.due_date.isoformat(),
                   "name": obj.recurring_item.name, "stage": stage}
    NotificationEvent.objects.get_or_create(  # dedupe: at most once per stage
        owner=user,
        dedupe_key=f"{domain}:{obj.pk}:{period}:{stage}",
        defaults={
            "event_type": f"{domain}_{_STAGE_SUFFIX[stage]}",
            "context": context,
        },
    )


@shared_task
def dispatch_due_reminders():
    """Daily escalating reminder scan (D-07/D-08, CHEQ-04). For each user, using
    their lead_time_days window, emits per-stage deduped NotificationEvents for
    pending cheques + unpaid/overdue occurrences against an Asia/Tehran `today`
    identical to 06-04's dashboard and the overdue flip above."""
    today = timezone.now().astimezone(ZoneInfo("Asia/Tehran")).date()
    for pref in NotificationPreference.objects.select_related("user"):
        user = pref.user
        lead = pref.lead_time_days  # Phase-5 field, first consumer
        for cheque in Cheque.objects.for_user(user).filter(status="pending"):
            stage = _stage_for(cheque.due_date, today, lead)
            if stage:
                _emit(user, domain="cheque", obj=cheque,
                      period=cheque.due_date.isoformat(), stage=stage)
        occurrences = (
            Occurrence.objects.for_user(user)
            .filter(status__in=["unpaid", "overdue"])
            .select_related("recurring_item")
        )
        for occ in occurrences:
            stage = _stage_for(occ.due_date, today, lead)
            if stage:
                if stage == "overdue" and occ.status != "overdue":
                    occ.status = "overdue"
                    occ.save(update_fields=["status"])
                _emit(user, domain="occurrence", obj=occ, period=occ.period,
                      stage=stage)
