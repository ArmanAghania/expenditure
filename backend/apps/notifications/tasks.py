"""Celery tasks — the async spine of the notification pipeline (Plan 05-05).

Two tasks make the Event -> Dispatcher -> Channel architecture real:

- ``dispatch_notification`` (Task 1) — fans one NotificationEvent out over the enabled
  channels (RESEARCH Pattern 1), idempotent per channel via NotificationDeliveryLog so a
  bounded retry NEVER re-sends a channel that already succeeded (RESEARCH Pitfall 2). Its
  ``event_id`` argument always originates server-side from the post_save signal, never
  client input; ownership is re-derived from the row (the OwnedModel task convention —
  "a Celery task must re-derive ownership from the row, never trust a passed-in owner").

- ``poll_telegram_updates`` (Task 2) — the single beat-scheduled getUpdates consumer.

Both route to the ``notifications`` queue via CELERY_TASK_ROUTES (the app name is
load-bearing). SECURITY logging discipline (RESEARCH Pitfall 5 / T-05-17): only
exception TYPE names and Bot API error codes are ever logged here — never a URL, never
the token, never a client repr.
"""
import logging

from celery import shared_task

from .channels import CHANNELS
from .messages import render_message
from .models import NotificationDeliveryLog, NotificationEvent

logger = logging.getLogger(__name__)


def _log_once(event, channel, status, detail=""):
    """Create a DeliveryLog(owner=event.owner) for (event, channel, status) only if no
    such row exists yet — prevents duplicate ``skipped`` rows across task retries
    (RESEARCH Pitfall 2). ``owner`` is denormalized from ``event.owner`` at create time
    so .for_user()/OwnedModelAdmin scoping work directly on the log."""
    NotificationDeliveryLog.objects.get_or_create(
        event=event,
        channel=channel,
        status=status,
        defaults={"owner": event.owner, "detail": detail},
    )


@shared_task(bind=True, max_retries=3, retry_backoff=True)
def dispatch_notification(self, event_id):
    """Fan out one NotificationEvent over enabled channels (RESEARCH Pattern 1).

    ``event_id`` originates server-side from the post_save signal — never client input;
    ownership is re-derived from the event row (OwnedModel task convention). Idempotent
    per channel via NotificationDeliveryLog: a retry only re-attempts channels that have
    not already recorded a ``sent`` log, so one transient Telegram failure never
    re-sends the email or re-creates the in-app row (RESEARCH Pitfall 2). A 403
    (blocked bot) is ``failed_permanent`` and does NOT count toward the retry.
    """
    event = NotificationEvent.objects.select_related("owner__settings").get(pk=event_id)
    prefs = event.owner.notification_preference
    message = render_message(event, locale=event.owner.settings.locale)

    any_transient_failure = False
    for name, channel in CHANNELS.items():
        if not prefs.channel_enabled(name):
            _log_once(event, name, status="skipped")
            continue
        if NotificationDeliveryLog.objects.filter(
            event=event, channel=name, status="sent"
        ).exists():
            continue  # idempotency: never re-send a succeeded channel (Pitfall 2)
        result = channel.send(event.owner, message, event)
        NotificationDeliveryLog.objects.create(
            event=event,
            owner=event.owner,
            channel=name,
            status=result.status,
            detail=result.detail,
        )
        # Only transient `failed` triggers retry; failed_permanent / not_configured
        # / skipped / sent never do.
        any_transient_failure |= result.status == "failed"

    if any_transient_failure:
        raise self.retry()
