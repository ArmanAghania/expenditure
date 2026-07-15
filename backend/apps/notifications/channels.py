"""Channel adapters for the Event → Dispatcher → Channel fan-out (05-RESEARCH.md
Pattern 1). Three adapters share one ``send()`` contract returning a ``DeliveryResult``;
the dispatcher (Plan 05-04/05) iterates ``CHANNELS`` in order, checks preferences +
idempotency BEFORE calling, and logs each result to ``NotificationDeliveryLog``.

Design rules carried over from RESEARCH:
- Adapters are "dumb": they perform one send and report a status; they do NOT check
  preferences, idempotency, or write DeliveryLog rows (the dispatcher owns that).
- Per-channel graceful degradation (Pattern 6): a missing bot token or unlinked chat
  yields ``not_configured``, never an exception — every other channel is unaffected.
- Redacted errors (Pitfall 5 / threat T-05-07): ``DeliveryResult.detail`` NEVER contains
  a bot token, request URL, host:port, or client repr — only an exception TYPE name or a
  short static reason. All Telegram token handling stays behind ``telegram_client()``.
"""
from dataclasses import dataclass
from typing import Protocol

import httpx
from django.conf import settings
from django.core.mail import send_mail

from .messages import RenderedMessage
from .models import Notification
from .telegram import telegram_client

# Telegram send-failure error codes that are permanent for a given chat and must NEVER
# be retried (Pitfall 2 / A3): 403 = the user blocked the bot or never started a chat.
_PERMANENT_TELEGRAM_ERROR_CODES = {403}


@dataclass(frozen=True)
class DeliveryResult:
    """Outcome of one channel send. ``status`` is one of the DELIVERY_STATUS_CHOICES
    keys (sent / skipped / failed / failed_permanent / not_configured). ``detail`` is a
    short human-readable reason — SECURITY: it MUST NEVER contain token/URL/host material
    (Pitfall 5)."""

    status: str
    detail: str = ""


class NotificationChannel(Protocol):
    """The one contract every channel implements. ``user`` is the notification's owner,
    ``message`` the pre-rendered channel-agnostic copy, ``event`` the source
    NotificationEvent (available for future context-aware channels; the current three
    need only user + message)."""

    def send(
        self, user, message: RenderedMessage, event
    ) -> DeliveryResult: ...


class InAppChannel:
    """Writes an owner-scoped, unread ``Notification`` row (NOTIF-01). The dispatcher has
    already confirmed the in_app preference and idempotency, so this simply creates the
    row and reports ``sent``."""

    def send(self, user, message: RenderedMessage, event) -> DeliveryResult:
        Notification.objects.create(
            owner=user,
            title=message.title,
            body=message.body,
            link=message.link,
        )
        return DeliveryResult("sent")


class EmailChannel:
    """Sends a plain-text email via Django's ``send_mail`` over the Phase-1 Mailpit/SMTP
    wiring (NOTIF-02) — zero new email infrastructure. Subject is ``Expenditure: {title}``
    so the inbox line is self-identifying (UI-SPEC §3); ``from_email=None`` uses
    ``DEFAULT_FROM_EMAIL``. Any transport error degrades to ``failed`` with only the
    exception type name (never the SMTP host/traceback — Pitfall 5)."""

    def send(self, user, message: RenderedMessage, event) -> DeliveryResult:
        try:
            send_mail(
                subject=f"Expenditure: {message.title}",
                message=message.body,
                from_email=None,
                recipient_list=[user.email],
            )
        except Exception as exc:  # noqa: BLE001 — any transport error is a transient fail
            return DeliveryResult("failed", detail=type(exc).__name__)
        return DeliveryResult("sent")


class TelegramChannel:
    """Sends a plain-text Telegram message via the Bot API (NOTIF-03), with per-channel
    graceful degradation (Pattern 6). Guard order matters — the token/chat_id checks
    short-circuit BEFORE any client is constructed, so an unconfigured deployment never
    touches ``telegram_client()`` (which would interpolate an empty token). Message text
    is ``{title}\\n\\n{body}``, plain text (no parse_mode — no escaping pitfalls this
    phase). A 403 is permanent (blocked bot); network errors are transient ``failed``;
    all error details are exception type names or a short static code, never URLs."""

    def send(self, user, message: RenderedMessage, event) -> DeliveryResult:
        if not settings.TELEGRAM_BOT_TOKEN:
            return DeliveryResult("not_configured", detail="no bot token")

        chat_id = user.settings.telegram_chat_id
        if not chat_id:
            return DeliveryResult("not_configured", detail="telegram not linked")

        client = telegram_client()
        text = f"{message.title}\n\n{message.body}"
        try:
            payload = client.send_message(chat_id, text)
        except httpx.HTTPError as exc:
            # Pitfall 7: an unreachable Bot API host → transient failure, type name only.
            return DeliveryResult("failed", detail=type(exc).__name__)

        if payload.get("ok"):
            return DeliveryResult("sent")

        error_code = payload.get("error_code")
        if error_code in _PERMANENT_TELEGRAM_ERROR_CODES:
            # 403 = user blocked the bot / never started a chat — never retry (Pitfall 2).
            return DeliveryResult("failed_permanent", detail=f"error_code={error_code}")
        return DeliveryResult("failed", detail=f"error_code={error_code}")


# Dict order IS the dispatch/UI order (in_app first as the zero-setup channel);
# the dispatcher iterates this to fan an event out over every enabled channel.
CHANNELS: dict[str, NotificationChannel] = {
    "in_app": InAppChannel(),
    "email": EmailChannel(),
    "telegram": TelegramChannel(),
}
