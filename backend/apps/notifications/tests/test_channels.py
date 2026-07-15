"""Message registry (Task 2) + channel adapters (Task 3) — Plan 05-03.

The render tests assert the test-event copy is byte-identical to 05-UI-SPEC.md's
Copywriting Contract ``[backend]`` rows in both locales (the fa body legitimately
contains U+200C ZWNJ in the Persian compound words — that is per the UI-SPEC, not an
encoding error). The adapter tests prove the three-channel fan-out contract with per-
channel graceful degradation and redacted error details.
"""
from types import SimpleNamespace

import httpx
import pytest
from django.core import mail

from apps.notifications import channels as channels_module
from apps.notifications.channels import (
    CHANNELS,
    DeliveryResult,
    EmailChannel,
    InAppChannel,
    TelegramChannel,
)
from apps.notifications.messages import RenderedMessage, render_message
from apps.notifications.models import Notification

# --- Expected test-event copy, verbatim from 05-UI-SPEC.md [backend] rows ---
TEST_TITLE_EN = "Test notification"
TEST_BODY_EN = (
    "Your notification channels are working. "
    "This test was sent from your Expenditure settings."
)
TEST_TITLE_FA = "اعلان آزمایشی"
TEST_BODY_FA = (
    "کانال‌های اعلان شما به‌درستی کار می‌کنند. "
    "این پیام آزمایشی از تنظیمات Expenditure شما ارسال شده است."
)


def _event(event_type: str):
    """render_message only reads ``event.event_type`` — a stub avoids a DB round-trip."""
    return SimpleNamespace(event_type=event_type)


class TestRenderMessage:
    def test_render_test_event_en(self):
        msg = render_message(_event("test"), "en")
        assert isinstance(msg, RenderedMessage)
        assert msg.title == TEST_TITLE_EN
        assert msg.body == TEST_BODY_EN
        assert msg.link is None

    def test_render_test_event_fa(self):
        msg = render_message(_event("test"), "fa")
        assert msg.title == TEST_TITLE_FA
        assert msg.body == TEST_BODY_FA
        assert msg.link is None

    def test_unknown_event_type_raises_naming_the_type(self):
        with pytest.raises(ValueError) as exc:
            render_message(_event("bogus"), "en")
        assert "bogus" in str(exc.value)

    def test_unknown_locale_falls_back_to_en(self):
        msg = render_message(_event("test"), "de")
        assert msg.title == TEST_TITLE_EN
        assert msg.body == TEST_BODY_EN


# --- Task 3: channel adapters -------------------------------------------------

MSG = RenderedMessage(title="Hello", body="A test body", link=None)


class _FakeClient:
    """Stand-in for TelegramClient injected via the ``telegram_client`` factory seam.
    Records every ``send_message`` call so tests can assert the exact wire text."""

    def __init__(self, response=None, exc=None):
        self._response = response
        self._exc = exc
        self.calls = []

    def send_message(self, chat_id, text):
        self.calls.append((chat_id, text))
        if self._exc is not None:
            raise self._exc
        return self._response


def _boom_factory():
    raise AssertionError("telegram_client() must not be constructed when not configured")


@pytest.mark.django_db
class TestInAppChannel:
    def test_in_app_creates_owner_scoped_unread_row(self, alice):
        result = InAppChannel().send(alice, MSG, _event("test"))

        assert isinstance(result, DeliveryResult)
        assert result.status == "sent"
        row = Notification.objects.get(owner=alice)
        assert row.title == "Hello"
        assert row.body == "A test body"
        assert row.link is None
        assert row.read_at is None


@pytest.mark.django_db
class TestEmailChannel:
    def test_email_sends_via_django_mail(self, alice, settings):
        # The autouse conftest fixture forces the REAL SMTP backend; re-override to
        # locmem so mail.outbox works (05-PATTERNS.md §tests note 1).
        settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

        result = EmailChannel().send(alice, MSG, _event("test"))

        assert result.status == "sent"
        assert len(mail.outbox) == 1
        sent = mail.outbox[0]
        assert sent.subject == "Expenditure: Hello"
        assert sent.body == "A test body"
        assert sent.to == [alice.email]

    def test_email_failure_returns_failed_with_redacted_detail(
        self, alice, settings, monkeypatch
    ):
        settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

        def _raise(*args, **kwargs):
            raise ConnectionRefusedError("smtp down at 10.0.0.1:25")

        monkeypatch.setattr(channels_module, "send_mail", _raise)

        result = EmailChannel().send(alice, MSG, _event("test"))

        assert result.status == "failed"
        # detail is the exception TYPE name only — never the message text / host:port.
        assert result.detail == "ConnectionRefusedError"
        assert "10.0.0.1" not in result.detail


@pytest.mark.django_db
class TestTelegramChannel:
    def test_not_configured_without_token(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = ""
        # The factory must never be constructed when there is no token.
        monkeypatch.setattr(channels_module, "telegram_client", _boom_factory)

        result = TelegramChannel().send(alice, MSG, _event("test"))

        assert result.status == "not_configured"

    def test_not_configured_without_chat_id(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "TESTTOKEN"
        alice.settings.telegram_chat_id = None
        alice.settings.save()
        monkeypatch.setattr(channels_module, "telegram_client", _boom_factory)

        result = TelegramChannel().send(alice, MSG, _event("test"))

        assert result.status == "not_configured"

    def test_sent_posts_title_blank_line_body(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "TESTTOKEN"
        alice.settings.telegram_chat_id = "999"
        alice.settings.save()
        fake = _FakeClient(response={"ok": True, "result": {"message_id": 1}})
        monkeypatch.setattr(channels_module, "telegram_client", lambda: fake)

        result = TelegramChannel().send(alice, MSG, _event("test"))

        assert result.status == "sent"
        assert fake.calls == [("999", "Hello\n\nA test body")]

    def test_403_maps_to_failed_permanent(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "TESTTOKEN"
        alice.settings.telegram_chat_id = "999"
        alice.settings.save()
        fake = _FakeClient(
            response={
                "ok": False,
                "error_code": 403,
                "description": "Forbidden: bot was blocked by the user",
            }
        )
        monkeypatch.setattr(channels_module, "telegram_client", lambda: fake)

        result = TelegramChannel().send(alice, MSG, _event("test"))

        assert result.status == "failed_permanent"

    def test_network_error_maps_to_failed_with_type_name(
        self, alice, settings, monkeypatch
    ):
        settings.TELEGRAM_BOT_TOKEN = "TESTTOKEN"
        alice.settings.telegram_chat_id = "999"
        alice.settings.save()
        fake = _FakeClient(exc=httpx.ConnectError("connection to api.telegram.org failed"))
        monkeypatch.setattr(channels_module, "telegram_client", lambda: fake)

        result = TelegramChannel().send(alice, MSG, _event("test"))

        assert result.status == "failed"
        # detail is the exception type name only — never the URL/host/token.
        assert result.detail == "ConnectError"
        assert "telegram.org" not in result.detail


def test_channels_registry_order_is_in_app_email_telegram():
    # Dict order IS the dispatch/UI order (in_app first as the zero-setup channel).
    assert list(CHANNELS.keys()) == ["in_app", "email", "telegram"]
    assert isinstance(CHANNELS["in_app"], InAppChannel)
    assert isinstance(CHANNELS["email"], EmailChannel)
    assert isinstance(CHANNELS["telegram"], TelegramChannel)
