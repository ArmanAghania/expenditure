"""Telegram linking poller — Plan 05-05 Task 2.

Proves ``poll_telegram_updates`` (RESEARCH Pattern 3): graceful no-token degradation, a
single-poller cache lock (Pitfall 4), atomic single-use link-code claim with expiry
(threat T-05-14), the three bilingual/localised bot replies (UI-SPEC copy contract),
offset-persisted-AFTER-processing (Pitfall 6), clean API-error handling, and lock
release in ``finally``.

Seam: the poll task calls the module-level ``telegram_client`` factory, so tests
monkeypatch ``apps.notifications.tasks.telegram_client`` with a stub that records
``send_message`` calls and the ``get_updates`` offsets and returns canned payloads —
never the real network. conftest's autouse ``_clear_cache`` isolates the poll lock.
"""
from datetime import timedelta

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.notifications import tasks as tasks_module
from apps.notifications.messages import BOT_REPLIES
from apps.notifications.models import TelegramBotState, TelegramLinkCode
from apps.notifications.tasks import (
    LOCK_KEY,
    claim_link_code,
    poll_telegram_updates,
)


class _StubClient:
    def __init__(self, updates_payload=None, send_exc=None, me_payload=None):
        self._updates = updates_payload or {"ok": True, "result": []}
        self._send_exc = send_exc
        self._me = me_payload or {"ok": True, "result": {"username": ""}}
        self.sent = []
        self.offsets = []

    def get_updates(self, offset):
        self.offsets.append(offset)
        return self._updates

    def send_message(self, chat_id, text):
        self.sent.append((chat_id, text))
        if self._send_exc is not None:
            raise self._send_exc
        return {"ok": True}

    def get_me(self):
        return self._me


def _boom():
    raise AssertionError("telegram_client() must not be constructed on this path")


def _start_update(update_id, chat_id, payload=None, chat_type="private"):
    text = "/start" if payload is None else f"/start {payload}"
    return {
        "update_id": update_id,
        "message": {
            "message_id": 1,
            "chat": {"id": chat_id, "type": chat_type},
            "text": text,
        },
    }


def _patch_client(monkeypatch, stub):
    monkeypatch.setattr(tasks_module, "telegram_client", lambda: stub)


class TestPollGuards:
    def test_no_token_returns_immediately(self, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = ""
        monkeypatch.setattr(tasks_module, "telegram_client", _boom)
        assert poll_telegram_updates() == "not_configured"

    def test_lock_prevents_overlap(self, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "T"
        cache.add(LOCK_KEY, "1", timeout=60)
        monkeypatch.setattr(tasks_module, "telegram_client", _boom)
        assert poll_telegram_updates() == "locked"


@pytest.mark.django_db
class TestLinking:
    def test_start_with_valid_code_links_account(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "T"
        alice.settings.locale = "en"
        alice.settings.save(update_fields=["locale"])
        code = TelegramLinkCode.issue(alice)
        stub = _StubClient(
            updates_payload={"ok": True, "result": [_start_update(500, 123, code.code)]}
        )
        _patch_client(monkeypatch, stub)

        result = poll_telegram_updates()

        code.refresh_from_db()
        assert code.used_at is not None
        assert code.claimed_chat_id == "123"
        alice.settings.refresh_from_db()
        assert alice.settings.telegram_chat_id == "123"
        assert stub.sent == [("123", BOT_REPLIES["link_success"]["en"])]
        state = TelegramBotState.load()
        assert state.last_update_id == 500
        assert state.next_offset() == 501
        assert result == "processed:1"

    def test_link_success_uses_owner_locale_fa(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "T"
        alice.settings.locale = "fa"
        alice.settings.save(update_fields=["locale"])
        code = TelegramLinkCode.issue(alice)
        stub = _StubClient(
            updates_payload={"ok": True, "result": [_start_update(3, 55, code.code)]}
        )
        _patch_client(monkeypatch, stub)

        poll_telegram_updates()

        assert stub.sent == [("55", BOT_REPLIES["link_success"]["fa"])]

    def test_code_single_use(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "T"
        code = TelegramLinkCode.issue(alice)
        # First claim consumes the code.
        assert claim_link_code(code.code, "123") is not None

        stub = _StubClient(
            updates_payload={"ok": True, "result": [_start_update(9, 456, code.code)]}
        )
        _patch_client(monkeypatch, stub)

        poll_telegram_updates()

        assert stub.sent == [("456", BOT_REPLIES["invalid_code"])]
        alice.settings.refresh_from_db()
        assert alice.settings.telegram_chat_id != "456"

    def test_expired_code_rejected(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "T"
        code = TelegramLinkCode.issue(alice)
        code.expires_at = timezone.now() - timedelta(minutes=1)
        code.save(update_fields=["expires_at"])
        stub = _StubClient(
            updates_payload={"ok": True, "result": [_start_update(7, 789, code.code)]}
        )
        _patch_client(monkeypatch, stub)

        poll_telegram_updates()

        assert stub.sent == [("789", BOT_REPLIES["invalid_code"])]
        alice.settings.refresh_from_db()
        assert alice.settings.telegram_chat_id != "789"
        code.refresh_from_db()
        assert code.used_at is None  # expired code is never marked used

    def test_bare_start_gets_help_reply(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "T"
        stub = _StubClient(
            updates_payload={"ok": True, "result": [_start_update(2, 111, None)]}
        )
        _patch_client(monkeypatch, stub)

        poll_telegram_updates()

        assert stub.sent == [("111", BOT_REPLIES["bare_start"])]
        assert not TelegramLinkCode.objects.filter(used_at__isnull=False).exists()


@pytest.mark.django_db
class TestOffsetAndErrors:
    def test_offset_persisted_after_processing(self, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "T"
        stub = _StubClient(
            updates_payload={
                "ok": True,
                "result": [_start_update(20, 111, None), _start_update(25, 222, None)],
            }
        )
        _patch_client(monkeypatch, stub)

        poll_telegram_updates()

        state = TelegramBotState.load()
        assert state.last_update_id == 25
        assert state.next_offset() == 26

        # The next run must request updates with offset = max + 1.
        stub2 = _StubClient(updates_payload={"ok": True, "result": []})
        _patch_client(monkeypatch, stub2)
        poll_telegram_updates()
        assert stub2.offsets == [26]

    def test_api_error_skips_cleanly(self, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "T"
        stub = _StubClient(updates_payload={"ok": False, "error_code": 409})
        _patch_client(monkeypatch, stub)

        result = poll_telegram_updates()

        assert result == "error:409"
        assert cache.get(LOCK_KEY) is None  # released in finally

    def test_lock_released_on_exception(self, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "T"
        stub = _StubClient(
            updates_payload={"ok": True, "result": [_start_update(1, 1, None)]},
            send_exc=RuntimeError("boom"),
        )
        _patch_client(monkeypatch, stub)

        with pytest.raises(RuntimeError):
            poll_telegram_updates()

        assert cache.get(LOCK_KEY) is None
