"""Security + behavior tests for the Telegram link-code/status/unlink endpoints
(NOTIF-03, D-01) and the D-07 test-notification endpoint.

Load-bearing invariants proven here:
- telegram_chat_id is NEVER client-writable through ANY endpoint (T-05-10): the
  settings PATCH silently ignores it; unlink only ever NULLs it.
- The test endpoint creates a NotificationEvent and RETURNS — it never calls channel
  code inline (RESEARCH anti-pattern): zero Notification rows, zero emails result from
  the POST itself (dispatch is the 05-05 signal's job).
- The test endpoint is per-user rate limited (T-05-12): a second immediate POST → 429.

conftest facts: the autouse _use_real_email_backend forces real SMTP, so the
email-silence assertion re-overrides EMAIL_BACKEND to locmem; the autouse _clear_cache
isolates the rate-limit key per test.
"""
import re

import pytest
from django.core import mail

from apps.notifications.models import NotificationEvent, Notification, TelegramLinkCode

STATUS_URL = "/api/notifications/telegram/"
LINK_CODE_URL = "/api/notifications/telegram/link-code/"
UNLINK_URL = "/api/notifications/telegram/unlink/"
TEST_URL = "/api/notifications/test/"
SETTINGS_URL = "/api/users/me/settings/"

BASE64URL_RE = re.compile(r"^[A-Za-z0-9_-]+$")


@pytest.mark.django_db
class TestTelegramLinking:
    def _configure(self, settings, token="x", username="TestBot"):
        settings.TELEGRAM_BOT_TOKEN = token
        settings.TELEGRAM_BOT_USERNAME = username

    def test_link_code_returns_code_and_deep_link(self, api_client, alice, settings):
        self._configure(settings)
        api_client.force_authenticate(alice)
        resp = api_client.post(LINK_CODE_URL)
        assert resp.status_code == 201
        code = resp.data["code"]
        assert len(code) == 32  # secrets.token_urlsafe(24)
        assert BASE64URL_RE.match(code)
        assert resp.data["deep_link"] == f"https://t.me/TestBot?start={code}"
        assert "expires_at" in resp.data
        row = TelegramLinkCode.objects.get(code=code)
        assert row.owner_id == alice.id

    def test_link_code_requires_configured(self, api_client, alice, settings):
        self._configure(settings, token="", username="TestBot")
        api_client.force_authenticate(alice)
        resp = api_client.post(LINK_CODE_URL)
        assert resp.status_code == 409
        assert resp.data == {"code": "not_configured"}
        assert not TelegramLinkCode.objects.filter(owner=alice).exists()

    def test_status_shape(self, api_client, alice, settings):
        self._configure(settings)
        api_client.force_authenticate(alice)
        resp = api_client.get(STATUS_URL)
        assert resp.status_code == 200
        assert set(resp.data.keys()) == {"configured", "linked", "bot_username"}
        assert resp.data["configured"] is True
        assert resp.data["linked"] is False
        assert resp.data["bot_username"] == "TestBot"

    def test_status_not_configured_when_username_empty(
        self, api_client, alice, settings
    ):
        self._configure(settings, token="x", username="")
        api_client.force_authenticate(alice)
        resp = api_client.get(STATUS_URL)
        assert resp.data["configured"] is False

    def test_status_linked_when_chat_id_set(self, api_client, alice, settings):
        self._configure(settings)
        alice.settings.telegram_chat_id = "12345"
        alice.settings.save(update_fields=["telegram_chat_id"])
        api_client.force_authenticate(alice)
        resp = api_client.get(STATUS_URL)
        assert resp.data["linked"] is True

    def test_unlink_clears_chat_id(self, api_client, alice, settings):
        self._configure(settings)
        alice.settings.telegram_chat_id = "12345"
        alice.settings.save(update_fields=["telegram_chat_id"])
        api_client.force_authenticate(alice)
        resp = api_client.post(UNLINK_URL)
        assert resp.status_code == 200
        assert resp.data == {"linked": False}
        alice.settings.refresh_from_db()
        assert alice.settings.telegram_chat_id is None
        # Status now reports unlinked.
        assert api_client.get(STATUS_URL).data["linked"] is False

    def test_chat_id_not_writable_via_settings_patch(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.patch(
            SETTINGS_URL, {"telegram_chat_id": "666"}, format="json"
        )
        assert resp.status_code == 200
        alice.settings.refresh_from_db()
        # Silently ignored — proof-of-chat-control invariant (T-05-10).
        assert alice.settings.telegram_chat_id != "666"

    def test_test_endpoint_creates_event_only(self, api_client, alice, settings):
        # Re-override the conftest real-SMTP backend so mail.outbox works.
        settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
        api_client.force_authenticate(alice)
        resp = api_client.post(TEST_URL)
        assert resp.status_code == 202
        events = NotificationEvent.objects.filter(owner=alice)
        assert events.count() == 1
        event = events.get()
        assert event.event_type == "test"
        assert event.dedupe_key is None
        # No inline channel calls: zero Notification rows, zero emails from the POST.
        assert Notification.objects.filter(owner=alice).count() == 0
        assert len(mail.outbox) == 0

    def test_test_endpoint_rate_limited(self, api_client, alice):
        api_client.force_authenticate(alice)
        assert api_client.post(TEST_URL).status_code == 202
        resp = api_client.post(TEST_URL)
        assert resp.status_code == 429
        assert resp.data == {"code": "rate_limited"}

    def test_all_endpoints_401_unauthenticated(self, api_client):
        assert api_client.get(STATUS_URL).status_code == 401
        assert api_client.post(LINK_CODE_URL).status_code == 401
        assert api_client.post(UNLINK_URL).status_code == 401
        assert api_client.post(TEST_URL).status_code == 401
