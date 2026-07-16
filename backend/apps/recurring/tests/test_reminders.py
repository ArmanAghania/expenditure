"""dispatch_due_reminders escalating-producer tests (D-07/D-08, CHEQ-04).

The scan emits per-stage NotificationEvents (lead -> _due_soon, due ->
_due_today, overdue -> _overdue) for pending cheques and unpaid/overdue
occurrences, each (item x period x stage) firing at most once across daily
re-scans (get_or_create keyed {domain}:{pk}:{period}:{stage}), reading each
user's lead_time_days window, on an Asia/Tehran `today` matching 06-04.

The load-bearing assertions: (a) escalation fires one distinct event per stage
and dedupes across same-day re-scans; (b) render_message resolves every emitted
event_type; (c) the interpolated body has NO residual `{`/`}` (the emitted
context keys amount/counterparty|name/due exactly satisfy the 06-01 templates);
(d) the module imports no channel code (producer boundary).
"""
import datetime as dt
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest

from apps.cheques.tests.conftest import ChequeFactory
from apps.notifications.messages import render_message
from apps.notifications.models import NotificationEvent
from apps.recurring.models import Occurrence
from apps.recurring.tasks import dispatch_due_reminders
from apps.recurring.tests.conftest import OccurrenceFactory, RecurringItemFactory
from apps.users.tests.factories import UserFactory

UTC = ZoneInfo("UTC")
TODAY = dt.date(2026, 7, 17)


def _now_utc(year, month, day, hour=12, minute=0):
    return dt.datetime(year, month, day, hour, minute, tzinfo=UTC)


def _set_lead(user, days):
    pref = user.notification_preference
    pref.lead_time_days = days
    pref.save(update_fields=["lead_time_days"])
    return pref


@pytest.mark.django_db
def test_lead_window_emits_due_soon_and_dedupes_across_same_day_rescans():
    user = UserFactory()
    _set_lead(user, 5)
    # due in 3 days -> inside the 5-day lead window -> "lead" stage.
    ChequeFactory(owner=user, due_date=TODAY + dt.timedelta(days=3))

    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        dispatch_due_reminders()
        dispatch_due_reminders()  # same-day re-scan must NOT double-fire

    events = NotificationEvent.objects.filter(owner=user)
    assert events.count() == 1
    assert events.first().event_type == "cheque_due_soon"


@pytest.mark.django_db
def test_distinct_stage_due_dates_fire_distinct_cheque_events():
    user = UserFactory()
    _set_lead(user, 5)
    ChequeFactory(owner=user, due_date=TODAY + dt.timedelta(days=3))  # lead
    ChequeFactory(owner=user, due_date=TODAY)  # due today
    ChequeFactory(owner=user, due_date=TODAY - dt.timedelta(days=4))  # overdue

    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        dispatch_due_reminders()

    types = set(
        NotificationEvent.objects.filter(owner=user).values_list(
            "event_type", flat=True
        )
    )
    assert types == {"cheque_due_soon", "cheque_due_today", "cheque_overdue"}


@pytest.mark.django_db
def test_single_cheque_escalates_one_event_per_stage_across_days():
    user = UserFactory()
    _set_lead(user, 5)
    # Fixed cheque; scan on three different Tehran "today"s so it crosses stages.
    ChequeFactory(owner=user, due_date=TODAY)

    # lead: today = due - 3
    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 14)
    ):
        dispatch_due_reminders()
    # due: today == due
    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        dispatch_due_reminders()
    # overdue: today = due + 2
    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 19)
    ):
        dispatch_due_reminders()

    types = sorted(
        NotificationEvent.objects.filter(owner=user).values_list(
            "event_type", flat=True
        )
    )
    assert types == ["cheque_due_soon", "cheque_due_today", "cheque_overdue"]


@pytest.mark.django_db
def test_occurrence_emits_occurrence_types_and_flips_overdue():
    user = UserFactory()
    _set_lead(user, 3)
    item = RecurringItemFactory(owner=user, is_active=False, name="Rent A")
    occ = OccurrenceFactory(
        owner=user,
        recurring_item=item,
        due_date=TODAY - dt.timedelta(days=2),  # overdue
        status="unpaid",
    )

    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        dispatch_due_reminders()

    occ.refresh_from_db()
    assert occ.status == "overdue"
    ev = NotificationEvent.objects.get(owner=user)
    assert ev.event_type == "occurrence_overdue"
    assert ev.context["name"] == "Rent A"


@pytest.mark.django_db
def test_every_emitted_event_renders_with_no_residual_placeholder():
    user = UserFactory()
    _set_lead(user, 5)
    # Cheques covering all three stages.
    ChequeFactory(owner=user, counterparty="Acme", due_date=TODAY + dt.timedelta(days=2))
    ChequeFactory(owner=user, counterparty="Beta", due_date=TODAY)
    ChequeFactory(owner=user, counterparty="Gamma", due_date=TODAY - dt.timedelta(days=3))
    # Occurrences covering all three stages.
    for delta, name in [(2, "Bill L"), (0, "Bill D"), (-3, "Bill O")]:
        item = RecurringItemFactory(owner=user, is_active=False, name=name)
        OccurrenceFactory(
            owner=user,
            recurring_item=item,
            due_date=TODAY + dt.timedelta(days=delta),
            status="unpaid",
        )

    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        dispatch_due_reminders()

    events = list(NotificationEvent.objects.filter(owner=user))
    assert len(events) == 6
    for event in events:
        for locale in ("en", "fa"):
            rendered = render_message(event, locale)  # no ValueError
            assert "{" not in rendered.body and "}" not in rendered.body, (
                f"{event.event_type} ({locale}) leaked a placeholder: {rendered.body}"
            )


@pytest.mark.django_db
def test_amount_and_due_context_keys_are_strings():
    user = UserFactory()
    _set_lead(user, 5)
    ChequeFactory(owner=user, amount=Decimal("1234.500"), due_date=TODAY)
    with patch(
        "apps.recurring.tasks.timezone.now", return_value=_now_utc(2026, 7, 17)
    ):
        dispatch_due_reminders()
    ev = NotificationEvent.objects.get(owner=user)
    # Money serialized as str (JSONField coerces float); due key is `due`, ISO str.
    assert ev.context["amount"] == "1234.500"
    assert isinstance(ev.context["amount"], str)
    assert ev.context["due"] == TODAY.isoformat()
    assert "due_date" not in ev.context


def test_module_imports_no_channel_code():
    source = Path("apps/recurring/tasks.py").read_text()
    assert "EmailChannel" not in source
    assert "TelegramChannel" not in source
    assert "from .channels" not in source
    assert "notifications.channels" not in source
