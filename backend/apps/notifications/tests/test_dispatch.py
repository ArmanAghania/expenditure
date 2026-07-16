"""Dispatcher + on_commit signal — Plan 05-05 Task 1.

Proves the phase's core contract: creating a NotificationEvent queues
``dispatch_notification`` on the notifications queue *after commit* (RESEARCH
Pitfall 1), and the task fans out over enabled channels while a bounded retry NEVER
re-sends a channel that already succeeded (RESEARCH Pitfall 2).

Test seams (established by 05-03):
- Telegram: monkeypatch the module-level ``telegram_client`` factory imported into
  ``apps.notifications.channels`` (never real network).
- Email: locally re-override ``settings.EMAIL_BACKEND`` to locmem to defeat conftest's
  autouse real-SMTP fixture so ``mail.outbox`` is populated.
- on_commit: pytest-django wraps each test in an uncommitted transaction, so the
  dispatch signal's ``transaction.on_commit`` callback never auto-fires — tests call
  the bound task directly (``dispatch_notification(pk)``; shared_task instances are
  callable and bind ``self``). ``self.retry()`` raises ``Retry`` under a direct call
  (``request.called_directly``) without touching the broker.
"""
import httpx
import pytest
from celery.exceptions import Retry
from django.core import mail

from apps.notifications import channels as channels_module
from apps.notifications.models import (
    Notification,
    NotificationDeliveryLog,
    NotificationEvent,
)
from apps.notifications.tasks import dispatch_notification

LOCMEM = "django.core.mail.backends.locmem.EmailBackend"


class _FakeClient:
    """Records ``send_message`` calls; returns a canned envelope or raises ``exc``."""

    def __init__(self, response=None, exc=None):
        self._response = response
        self._exc = exc
        self.calls = []

    def send_message(self, chat_id, text):
        self.calls.append((chat_id, text))
        if self._exc is not None:
            raise self._exc
        return self._response


def _link_telegram(alice, chat_id="123"):
    alice.settings.telegram_chat_id = chat_id
    alice.settings.save(update_fields=["telegram_chat_id"])


@pytest.mark.django_db
class TestOnCommitSignal:
    def test_event_creation_queues_dispatch_on_commit(
        self, alice, monkeypatch, django_capture_on_commit_callbacks
    ):
        calls = []
        # The signal's lambda calls dispatch_notification.delay(pk); patch .delay on the
        # shared task object (same object the signal captured at import).
        monkeypatch.setattr(dispatch_notification, "delay", lambda pk: calls.append(pk))

        with django_capture_on_commit_callbacks(execute=False) as callbacks:
            event = NotificationEvent.objects.create(owner=alice, event_type="test")
        # Exactly one on_commit callback registered by the post_save receiver.
        assert len(callbacks) == 1
        # Nothing queued until the transaction actually commits.
        assert calls == []

        for cb in callbacks:
            cb()
        assert calls == [event.pk]

        # Saving (updating) an existing event queues nothing.
        with django_capture_on_commit_callbacks(execute=False) as callbacks2:
            event.context = {"touched": True}
            event.save(update_fields=["context"])
        assert callbacks2 == []

    def test_full_fanout_all_channels(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "TESTTOKEN"
        settings.EMAIL_BACKEND = LOCMEM
        _link_telegram(alice)
        fake = _FakeClient(response={"ok": True, "result": {"message_id": 1}})
        monkeypatch.setattr(channels_module, "telegram_client", lambda: fake)

        event = NotificationEvent.objects.create(owner=alice, event_type="test")
        dispatch_notification(event.pk)

        note = Notification.objects.get(owner=alice)
        assert note.owner_id == alice.id
        assert len(mail.outbox) == 1
        assert len(fake.calls) == 1

        logs = NotificationDeliveryLog.objects.filter(event=event)
        assert logs.count() == 3
        assert {log.status for log in logs} == {"sent"}
        assert all(log.owner_id == alice.id for log in logs)

    def test_disabled_channel_skipped(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "TESTTOKEN"
        settings.EMAIL_BACKEND = LOCMEM
        _link_telegram(alice)
        prefs = alice.notification_preference
        prefs.email_enabled = False
        prefs.save(update_fields=["email_enabled"])
        fake = _FakeClient(response={"ok": True})
        monkeypatch.setattr(channels_module, "telegram_client", lambda: fake)

        event = NotificationEvent.objects.create(owner=alice, event_type="test")
        dispatch_notification(event.pk)

        email_log = NotificationDeliveryLog.objects.get(event=event, channel="email")
        assert email_log.status == "skipped"
        assert len(mail.outbox) == 0
        assert (
            NotificationDeliveryLog.objects.get(event=event, channel="in_app").status
            == "sent"
        )
        assert (
            NotificationDeliveryLog.objects.get(event=event, channel="telegram").status
            == "sent"
        )

    def test_retry_never_double_sends(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "TESTTOKEN"
        settings.EMAIL_BACKEND = LOCMEM
        _link_telegram(alice)
        event = NotificationEvent.objects.create(owner=alice, event_type="test")

        # First attempt: telegram unreachable → channel returns failed → task retries.
        fake_fail = _FakeClient(exc=httpx.ConnectError("boom"))
        monkeypatch.setattr(channels_module, "telegram_client", lambda: fake_fail)
        with pytest.raises(Retry):
            dispatch_notification(event.pk)

        assert Notification.objects.filter(owner=alice).count() == 1
        assert len(mail.outbox) == 1
        assert NotificationDeliveryLog.objects.filter(
            event=event, channel="telegram", status="failed"
        ).exists()

        # Second attempt: telegram now OK. in_app + email already sent → skipped by the
        # idempotency gate; telegram sends. No duplicate rows/emails/notifications.
        fake_ok = _FakeClient(response={"ok": True})
        monkeypatch.setattr(channels_module, "telegram_client", lambda: fake_ok)
        dispatch_notification(event.pk)  # must NOT raise

        assert len(mail.outbox) == 1
        assert Notification.objects.filter(owner=alice).count() == 1
        assert len(fake_ok.calls) == 1
        assert NotificationDeliveryLog.objects.filter(
            event=event, channel="telegram", status="sent"
        ).exists()
        # in_app / email each have exactly one (sent) log — never re-created on retry.
        assert (
            NotificationDeliveryLog.objects.filter(event=event, channel="in_app").count()
            == 1
        )
        assert (
            NotificationDeliveryLog.objects.filter(event=event, channel="email").count()
            == 1
        )

    def test_403_is_permanent_no_retry(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = "TESTTOKEN"
        settings.EMAIL_BACKEND = LOCMEM
        _link_telegram(alice)
        fake = _FakeClient(response={"ok": False, "error_code": 403})
        monkeypatch.setattr(channels_module, "telegram_client", lambda: fake)

        event = NotificationEvent.objects.create(owner=alice, event_type="test")
        # A blocked bot (403) is permanent — the task returns normally, no Retry.
        dispatch_notification(event.pk)

        log = NotificationDeliveryLog.objects.get(event=event, channel="telegram")
        assert log.status == "failed_permanent"

    def test_failed_permanent_channel_not_resent_on_retry(
        self, alice, settings, monkeypatch
    ):
        """REVIEW WR-02: a channel that already recorded a terminal ``failed_permanent``
        (Telegram 403 blocked bot) must NOT be re-invoked when a DIFFERENT channel's
        transient failure triggers a task retry. Telegram returns 403 (permanent) and
        email fails transiently → the task retries; on the retry telegram must be
        skipped by the idempotency gate, not sent again."""
        settings.TELEGRAM_BOT_TOKEN = "TESTTOKEN"
        # A broken SMTP host makes the real (autouse) SMTP backend raise → email `failed`
        # (transient), which is what triggers the retry alongside telegram's 403.
        settings.EMAIL_HOST = "127.0.0.1"
        settings.EMAIL_PORT = 1  # nothing listening → send_mail raises → transient failed
        _link_telegram(alice)
        fake = _FakeClient(response={"ok": False, "error_code": 403})
        monkeypatch.setattr(channels_module, "telegram_client", lambda: fake)

        event = NotificationEvent.objects.create(owner=alice, event_type="test")

        # First attempt: telegram → failed_permanent (403), email → failed (transient).
        with pytest.raises(Retry):
            dispatch_notification(event.pk)

        assert len(fake.calls) == 1
        assert (
            NotificationDeliveryLog.objects.get(
                event=event, channel="telegram"
            ).status
            == "failed_permanent"
        )

        # Retry attempt: telegram is terminal → must be skipped (no second sendMessage,
        # no duplicate failed_permanent row). Email still transiently fails → retries.
        with pytest.raises(Retry):
            dispatch_notification(event.pk)

        assert len(fake.calls) == 1  # telegram NOT re-invoked
        assert (
            NotificationDeliveryLog.objects.filter(
                event=event, channel="telegram"
            ).count()
            == 1  # no duplicate failed_permanent row
        )

    def test_locale_respected(self, alice, settings, monkeypatch):
        settings.TELEGRAM_BOT_TOKEN = ""  # telegram → not_configured, no client built
        settings.EMAIL_BACKEND = LOCMEM
        alice.settings.locale = "fa"
        alice.settings.save(update_fields=["locale"])

        event = NotificationEvent.objects.create(owner=alice, event_type="test")
        dispatch_notification(event.pk)

        note = Notification.objects.get(owner=alice)
        assert note.title == "اعلان آزمایشی"
