"""Server-side notification copy registry (05-RESEARCH.md Assumption A5).

One channel-agnostic template per event type (title + body + optional deep link) —
NOT per (event type × channel), per the locked ARCHITECTURE.md pattern and CONTEXT
discretion resolution. Copy is rendered at dispatch time in the *owner's*
``UserSettings.locale`` (05-UI-SPEC.md Numeral & Locale rules), so a Persian-locale user
receives Persian emails and Telegram messages regardless of the browser language.

Source of truth for every string here: 05-UI-SPEC.md's Copywriting Contract, the rows
marked ``[backend]``. They are product copy, not developer strings — copied VERBATIM.
The fa body deliberately contains U+200C ZWNJ inside Persian compound words
(کانال‌های / به‌درستی / می‌کنند) exactly as the UI-SPEC specifies; that is correct
Persian typography, not an encoding artifact.

A5: this Python-dict registry is the right weight for 1–2 event types this phase. It can
be swapped for gettext later WITHOUT changing the dispatcher contract — the dispatcher
only ever calls ``render_message(event, locale) -> RenderedMessage``.
"""
from dataclasses import dataclass

DEFAULT_LOCALE = "en"


@dataclass(frozen=True)
class RenderedMessage:
    """The channel-agnostic rendered payload the dispatcher fans out over every enabled
    channel. ``link`` is an optional client-route string (null for the test event, which
    has no navigation target — UI-SPEC §3); it is never an external URL."""

    title: str
    body: str
    link: str | None = None


# event_type -> locale -> {"title", "body"}. Verbatim from 05-UI-SPEC.md [backend] rows.
MESSAGES: dict[str, dict[str, dict[str, str]]] = {
    "test": {
        "en": {
            "title": "Test notification",
            "body": (
                "Your notification channels are working. "
                "This test was sent from your Expenditure settings."
            ),
        },
        "fa": {
            "title": "اعلان آزمایشی",
            "body": (
                "کانال‌های اعلان شما به‌درستی کار می‌کنند. "
                "این پیام آزمایشی از تنظیمات Expenditure شما ارسال شده است."
            ),
        },
    },
}

# Optional per-event deep link. The test event has none (UI-SPEC §3); Phase 6 event
# types will populate this with client-route strings.
LINKS: dict[str, str | None] = {
    "test": None,
}


def render_message(event, locale: str) -> RenderedMessage:
    """Render ``event``'s copy in ``locale``.

    Unknown ``event_type`` raises ``ValueError`` naming the type — a producer created an
    event this phase has no template for, which is a bug worth surfacing loudly (the
    signal-created event_id is always server-side, never client input). Unknown/unsupported
    ``locale`` falls back to English rather than crashing a dispatch (a missing locale must
    never silently drop a user's notification).
    """
    per_locale = MESSAGES.get(event.event_type)
    if per_locale is None:
        raise ValueError(
            f"No message template for event_type {event.event_type!r}"
        )
    strings = per_locale.get(locale) or per_locale[DEFAULT_LOCALE]
    return RenderedMessage(
        title=strings["title"],
        body=strings["body"],
        link=LINKS.get(event.event_type),
    )
