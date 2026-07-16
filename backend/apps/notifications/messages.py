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
    # --- Phase 6 reminder + bounce event types (06-UI-SPEC.md §6 [backend] rows) ---
    # Copy is VERBATIM from the UI-SPEC, with ONE required, deliberate conversion: the
    # UI-SPEC writes placeholders in i18next double-brace form for the frontend, but the
    # STORED backend templates MUST use single-brace str.format form ({amount}) so
    # render_message's format_map substitutes them. Storing the double-brace form would,
    # under str.format, escape to the literal text {amount} and NEVER substitute — the
    # exact silent-content defect this registry closes. Titles are STATIC (no placeholders).
    # Copy is DIRECTION-NEUTRAL for cheques (one set serves issued + received).
    "cheque_due_soon": {
        "en": {
            "title": "Cheque due soon",
            "body": "A cheque of {amount} ({counterparty}) is due on {due}.",
        },
        "fa": {
            "title": "چک نزدیک به سررسید",
            "body": "چکی به مبلغ {amount} ({counterparty}) در تاریخ {due} سررسید می‌شود.",
        },
    },
    "cheque_due_today": {
        "en": {
            "title": "Cheque due today",
            "body": "A cheque of {amount} ({counterparty}) is due today.",
        },
        "fa": {
            "title": "چک سررسید امروز",
            "body": "چکی به مبلغ {amount} ({counterparty}) امروز سررسید می‌شود.",
        },
    },
    "cheque_overdue": {
        "en": {
            "title": "Cheque overdue",
            "body": "A cheque of {amount} ({counterparty}) was due on {due} and is still pending.",
        },
        "fa": {
            "title": "چک معوق",
            "body": "چکی به مبلغ {amount} ({counterparty}) در تاریخ {due} سررسید شده و هنوز تعیین‌تکلیف نشده است.",
        },
    },
    "cheque_bounced": {
        "en": {
            "title": "Cheque bounced",
            "body": "The cheque of {amount} ({counterparty}) bounced. Follow up to resolve it.",
        },
        "fa": {
            "title": "چک برگشت خورد",
            "body": "چک به مبلغ {amount} ({counterparty}) برگشت خورد. برای رفع آن پیگیری کنید.",
        },
    },
    "occurrence_due_soon": {
        "en": {
            "title": "Payment due soon",
            "body": "{name} — {amount} is due on {due}.",
        },
        "fa": {
            "title": "پرداخت نزدیک به سررسید",
            "body": "{name} — {amount} در تاریخ {due} سررسید می‌شود.",
        },
    },
    "occurrence_due_today": {
        "en": {
            "title": "Payment due today",
            "body": "{name} — {amount} is due today.",
        },
        "fa": {
            "title": "پرداخت سررسید امروز",
            "body": "{name} — {amount} امروز سررسید می‌شود.",
        },
    },
    "occurrence_overdue": {
        "en": {
            "title": "Payment overdue",
            "body": "{name} — {amount} was due on {due} and is still unpaid.",
        },
        "fa": {
            "title": "پرداخت معوق",
            "body": "{name} — {amount} در تاریخ {due} سررسید شده و هنوز پرداخت نشده است.",
        },
    },
}

# Optional per-event deep link. The test event has none (UI-SPEC §3). Phase 6 cheque
# events deep-link to /cheques, occurrence events to /recurring (06-UI-SPEC.md §6 table).
LINKS: dict[str, str | None] = {
    "test": None,
    "cheque_due_soon": "/cheques",
    "cheque_due_today": "/cheques",
    "cheque_overdue": "/cheques",
    "cheque_bounced": "/cheques",
    "occurrence_due_soon": "/recurring",
    "occurrence_due_today": "/recurring",
    "occurrence_overdue": "/recurring",
}

# Telegram bot replies (Plan 05-05 poll task), VERBATIM from 05-UI-SPEC.md's Copywriting
# Contract [backend] bot-reply rows. `link_success` is sent in the linked owner's locale
# (we now know who they are). `bare_start` and `invalid_code` fire before any account is
# linked (locale unknown), so per the UI-SPEC they are BILINGUAL: the English line then
# the Persian line joined in one message.
BOT_REPLIES: dict[str, object] = {
    "link_success": {
        "en": (
            "Your Telegram is now linked to Expenditure. "
            "You'll receive your notifications here."
        ),
        "fa": (
            "تلگرام شما به Expenditure متصل شد. "
            "اعلان‌های خود را اینجا دریافت خواهید کرد."
        ),
    },
    "bare_start": (
        "To link your account, open Settings in Expenditure and tap Connect Telegram.\n"
        "برای اتصال حساب خود، در Expenditure به تنظیمات بروید و روی «اتصال تلگرام» بزنید."
    ),
    "invalid_code": (
        "This link has expired or was already used. Open Settings in Expenditure and "
        "tap Connect Telegram to get a new one.\n"
        "این پیوند منقضی شده یا قبلاً استفاده شده است. در Expenditure به تنظیمات بروید و "
        "روی «اتصال تلگرام» بزنید تا پیوند جدیدی دریافت کنید."
    ),
}


class _SafeFormatDict(dict):
    """A ``str.format_map`` mapping whose ``__missing__`` returns the literal ``{key}``
    instead of raising ``KeyError``. A template referencing a context key the producer
    did not supply therefore degrades to a visible token (e.g. a literal ``{due}``) rather
    than crashing the dispatch worker mid-fan-out (threat T-06-01b). Keys the template
    never references (e.g. the ignored ``stage``) are simply unused — harmless."""

    def __missing__(self, key):
        return "{" + key + "}"


def render_message(event, locale: str) -> RenderedMessage:
    """Render ``event``'s copy in ``locale``, interpolating the body from ``event.context``.

    Unknown ``event_type`` raises ``ValueError`` naming the type — a producer created an
    event this phase has no template for, which is a bug worth surfacing loudly (the
    signal-created event_id is always server-side, never client input). Unknown/unsupported
    ``locale`` falls back to English rather than crashing a dispatch (a missing locale must
    never silently drop a user's notification).

    The BODY is substituted from ``event.context`` via a missing-key-safe single-brace
    ``str.format`` map, so Phase-6 reminder bodies render their real amount/counterparty/
    name/due — never a literal ``{amount}`` — and a template/context key mismatch can never
    KeyError-crash the worker. The context-key contract the producer (06-05) satisfies:
    cheque_* supply ``amount`` (str)/``counterparty``/``due``; occurrence_* supply
    ``name``/``amount`` (str)/``due``; extra keys (e.g. ``stage``) are ignored. The TITLE
    stays static (Phase-6 titles carry no placeholders). The interpolation lands here —
    not in the channels — so all three channels receive the already-substituted body.
    """
    per_locale = MESSAGES.get(event.event_type)
    if per_locale is None:
        raise ValueError(
            f"No message template for event_type {event.event_type!r}"
        )
    strings = per_locale.get(locale) or per_locale[DEFAULT_LOCALE]
    context = getattr(event, "context", None) or {}
    body = strings["body"].format_map(_SafeFormatDict(context))
    return RenderedMessage(
        title=strings["title"],
        body=body,
        link=LINKS.get(event.event_type),
    )
