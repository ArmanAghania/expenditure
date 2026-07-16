"""Celery tasks — the async spine of the notification pipeline (Plan 05-05).

Two tasks make the Event -> Dispatcher -> Channel architecture real:

- ``dispatch_notification`` (Task 1) — fans one NotificationEvent out over the enabled
  channels (RESEARCH Pattern 1), idempotent per channel via NotificationDeliveryLog so a
  bounded retry NEVER re-sends a channel that already succeeded (RESEARCH Pitfall 2). Its
  ``event_id`` argument always originates server-side from the post_save signal, never
  client input; ownership is re-derived from the row (the OwnedModel task convention —
  "a Celery task must re-derive ownership from the row, never trust a passed-in owner").

- ``poll_telegram_updates`` (Task 2) — the single beat-scheduled getUpdates consumer
  that links ``/start <code>`` messages to accounts (RESEARCH Pattern 3). Never add a
  second poller.

Both route to the ``notifications`` queue via CELERY_TASK_ROUTES (the app name is
load-bearing). SECURITY logging discipline (RESEARCH Pitfall 5 / T-05-17): only
exception TYPE names and Bot API error codes are ever logged here — never a URL, never
the token, never a client repr.
"""
import logging

import httpx
from celery import shared_task
from django.conf import settings
from django.core.cache import cache
from django.utils import timezone

from .channels import CHANNELS
from .messages import BOT_REPLIES, render_message
from .models import (
    NotificationDeliveryLog,
    NotificationEvent,
    TelegramBotState,
    TelegramLinkCode,
)
from .telegram import telegram_client

logger = logging.getLogger(__name__)

# One-poller cache lock (RESEARCH Pattern 3 / Pitfall 4): a concurrent getUpdates would
# make Telegram return 409 and silently steal updates. cache.add is an atomic SETNX on
# the existing Valkey cache.
LOCK_KEY = "notifications:telegram-poll-lock"
_BOTNAME_CHECK_KEY = "notifications:botname-checked"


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
            event=event,
            channel=name,
            status__in=("sent", "failed_permanent", "not_configured"),
        ).exists():
            # Idempotency (Pitfall 2 / REVIEW WR-02): never re-invoke a channel that
            # already reached a TERMINAL outcome for this event. `sent` succeeded;
            # `failed_permanent` (e.g. Telegram 403 blocked bot) and `not_configured`
            # (no token / no linked chat) cannot flip to success on a retry — re-sending
            # would just burn a Bot API round-trip against a known-dead chat and pile up
            # duplicate log rows each time ANOTHER channel's transient failure retries.
            continue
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


def claim_link_code(code: str, chat_id: str):
    """Atomic single-use claim (RESEARCH Don't-Hand-Roll row 2 / threat T-05-14).

    One conditional UPDATE claims an unused, unexpired code; ``queryset.update()``
    returns the row count, so a race between two ``/start <code>`` messages resolves to
    exactly one winner without ``select_for_update`` ceremony. Returns the claimed
    TelegramLinkCode, or None when the code is invalid / expired / already used.
    """
    claimed = TelegramLinkCode.objects.filter(
        code=code, used_at__isnull=True, expires_at__gt=timezone.now()
    ).update(used_at=timezone.now(), claimed_chat_id=chat_id)
    return TelegramLinkCode.objects.get(code=code) if claimed == 1 else None


def handle_update(update: dict, client) -> None:
    """Process one getUpdates result. Only private-chat ``/start`` messages matter
    (RESEARCH Pattern 3): a bare ``/start`` gets the help reply; ``/start <code>``
    atomically claims the link code and, on success, sets ``UserSettings.telegram_chat_id``
    and replies with the link-success copy in the owner's locale. chat_id is set ONLY
    after a successful claim (threat T-05-15). Bilingual replies are used for the two
    locale-unknown cases (no linked account yet to read a locale from)."""
    message = update.get("message") or {}
    chat = message.get("chat") or {}
    text = (message.get("text") or "").strip()
    if chat.get("type") != "private" or not text.startswith("/start"):
        return

    chat_id = str(chat["id"])
    parts = text.split(maxsplit=1)
    payload = parts[1].strip() if len(parts) > 1 else ""
    if not payload:
        client.send_message(chat_id, BOT_REPLIES["bare_start"])
        return

    link_code = claim_link_code(payload, chat_id)
    if link_code is None:
        client.send_message(chat_id, BOT_REPLIES["invalid_code"])
        return

    settings_row = link_code.owner.settings
    settings_row.telegram_chat_id = chat_id
    settings_row.save(update_fields=["telegram_chat_id"])
    locale = settings_row.locale if settings_row.locale in ("en", "fa") else "en"
    client.send_message(chat_id, BOT_REPLIES["link_success"][locale])


def _check_bot_username_once(client) -> None:
    """Cheap once-a-day getMe sanity check (RESEARCH Pattern 6): warn — never fail the
    poll — if the running bot's username differs from the configured deep-link username.
    Logs only the mismatch, never the token/URL."""
    if not settings.TELEGRAM_BOT_USERNAME:
        return
    if not cache.add(_BOTNAME_CHECK_KEY, 1, timeout=86400):
        return
    try:
        payload = client.get_me()
    except httpx.HTTPError as exc:
        logger.warning("telegram getMe unreachable: %s", type(exc).__name__)
        return
    actual = (payload.get("result") or {}).get("username")
    if actual and actual != settings.TELEGRAM_BOT_USERNAME:
        logger.warning(
            "telegram bot username mismatch: configured=%s actual=%s",
            settings.TELEGRAM_BOT_USERNAME,
            actual,
        )


@shared_task
def poll_telegram_updates():
    """D-02 beat-scheduled short poll (RESEARCH Pattern 3). The ONLY getUpdates consumer
    in the system — never add a second poller (Pitfall 4). Degrades gracefully with no
    token; a cache lock prevents overlap (409); the offset is persisted AFTER processing
    (Pitfall 6) and the lock is always released in ``finally``."""
    if not settings.TELEGRAM_BOT_TOKEN:
        return "not_configured"
    if not cache.add(LOCK_KEY, "1", timeout=60):
        return "locked"  # another poll in flight — prevents Telegram 409 (Pitfall 4)
    try:
        state = TelegramBotState.load()
        client = telegram_client()
        try:
            payload = client.get_updates(offset=state.next_offset())
        except httpx.HTTPError as exc:
            logger.warning("telegram poll unreachable: %s", type(exc).__name__)
            return "unreachable"
        if not payload.get("ok"):
            logger.warning("telegram poll error_code=%s", payload.get("error_code"))
            return f"error:{payload.get('error_code')}"
        _check_bot_username_once(client)
        max_id = None
        for update in payload["result"]:
            # Per-update isolation (Pitfall 6 / REVIEW WR-01): a failing reply or a
            # malformed update must NOT abort the batch or drop the offset — otherwise the
            # whole batch is re-polled and already-answered /start messages get a DUPLICATE
            # reply (the two stateless replies are not idempotent). Advance max_id even on
            # failure: re-sending a failed reply on the next beat is the very duplication
            # being avoided (the single-use link-code claim already protects link_success).
            try:
                handle_update(update, client)
            except httpx.HTTPError as exc:
                logger.warning("telegram reply unreachable: %s", type(exc).__name__)
            except Exception as exc:  # noqa: BLE001 — one bad update must not drop the batch
                logger.warning("telegram update skipped: %s", type(exc).__name__)
            max_id = update["update_id"]
        if max_id is not None:
            state.set_last_update_id(max_id)  # persist AFTER processing (Pitfall 6)
        return f"processed:{len(payload['result'])}"
    finally:
        cache.delete(LOCK_KEY)
