"""Logging-hardening regression tests — Plan 05 REVIEW CR-01.

The Telegram bot token lives in the Bot API URL PATH (``/bot<token>/...``). ``httpx``
logs the full request URL at INFO on every call, so without a LOGGING config that pins
the ``httpx`` logger above INFO, the live token is written into ``docker compose logs``
on every poll and every send (the celery worker runs at ``-l info``).

These are BEHAVIORAL tests (not source greps): they exercise the real ``httpx`` logger
and assert the token never reaches an emitted record, and that Django settings pin the
logger's effective level to WARNING.
"""
import logging

import httpx

from apps.notifications.telegram import TelegramClient

_TOKEN = "123456:THIS-IS-A-FAKE-BOT-TOKEN-abcDEF"


def test_httpx_logger_effective_level_is_at_least_warning():
    """After Django settings load, the ``httpx`` logger must be pinned >= WARNING so its
    INFO "HTTP Request: ... <url with token> ..." line is never emitted."""
    assert logging.getLogger("httpx").getEffectiveLevel() >= logging.WARNING
    assert logging.getLogger("httpcore").getEffectiveLevel() >= logging.WARNING


class _RecordingHandler(logging.Handler):
    """Captures every record the ``httpx`` logger actually EMITS (i.e. records that pass
    the logger's effective-level gate). Its own level is 0 so it never filters — the only
    gate is the logger's WARNING pin, which is exactly what we are testing."""

    def __init__(self):
        super().__init__(level=logging.NOTSET)
        self.records = []

    def emit(self, record):
        self.records.append(record)


def test_token_never_appears_in_httpx_log_records():
    """Make real (mock-transport) requests through TelegramClient and assert the token
    never reaches an emitted ``httpx`` log record. The WARNING pin from settings.LOGGING
    means httpx's INFO "HTTP Request: <url-with-token>" line is suppressed at the source
    and produces NO record — so the handler below captures nothing carrying the token.
    Deliberately does NOT lower the logger to INFO: forcing INFO would make httpx emit the
    token and prove the leak, not the fix."""
    transport = httpx.MockTransport(
        lambda request: httpx.Response(200, json={"ok": True, "result": {"message_id": 1}})
    )
    client = TelegramClient(_TOKEN, transport=transport)

    httpx_logger = logging.getLogger("httpx")
    handler = _RecordingHandler()
    httpx_logger.addHandler(handler)
    try:
        client.send_message("123", "hi")
        client.get_updates(offset=None)
        client.get_me()
    finally:
        httpx_logger.removeHandler(handler)

    for record in handler.records:
        rendered = record.getMessage() + " " + str(record.args or "")
        assert _TOKEN not in rendered
