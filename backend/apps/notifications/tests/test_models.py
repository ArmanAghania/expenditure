"""Model / signal / backfill / constraint coverage for the Phase-5 notification
tables (Plan 05-01).

Mirrors apps/users/tests/test_settings.py's signal-test shape
(test_new_user_has_settings_row_via_signal) and apps/accounting's isolation
convention (.for_user() exclusion). Per-file unique emails avoid collisions with
other test modules; the IntegrityError case is wrapped in transaction.atomic() so the
broken transaction does not poison later assertions.
"""
import re

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.notifications.models import (
    LINK_CODE_TTL_MINUTES,
    Notification,
    NotificationEvent,
    NotificationPreference,
    TelegramBotState,
    TelegramLinkCode,
)

User = get_user_model()


def _make_user(email):
    return User.objects.create_user(email=email, password="notif-pw-1", is_active=True)


@pytest.mark.django_db
class TestPreferenceSignalAndBackfill:
    def test_new_user_has_notification_preference_via_signal(self):
        user = _make_user("notifmodels-signal@example.com")
        pref = user.notification_preference
        assert pref is not None
        assert pref.in_app_enabled is True
        assert pref.email_enabled is True
        assert pref.telegram_enabled is True
        assert pref.lead_time_days == 3

    def test_existing_users_backfilled(self):
        # Every user in the DB must have a preference row -- the backfill migration
        # 0002 covers users created in Phases 1-4 (predating the signal); alice/bob
        # created here post-migration are covered by the signal itself.
        _make_user("notifmodels-backfill-a@example.com")
        _make_user("notifmodels-backfill-b@example.com")
        users_without_pref = User.objects.filter(
            notification_preference__isnull=True
        ).count()
        assert users_without_pref == 0

    def test_preference_channel_enabled_helper(self):
        user = _make_user("notifmodels-helper@example.com")
        pref = user.notification_preference
        pref.in_app_enabled = True
        pref.email_enabled = False
        pref.telegram_enabled = True
        pref.save()
        assert pref.channel_enabled("in_app") is True
        assert pref.channel_enabled("email") is False
        assert pref.channel_enabled("telegram") is True


@pytest.mark.django_db
class TestNotificationEventConstraints:
    def test_dedupe_key_unique_per_owner_when_set(self):
        owner = _make_user("notifmodels-dedupe@example.com")
        NotificationEvent.objects.create(owner=owner, event_type="test", dedupe_key="x")
        with pytest.raises(IntegrityError):
            with transaction.atomic():
                NotificationEvent.objects.create(
                    owner=owner, event_type="test", dedupe_key="x"
                )

    def test_null_dedupe_keys_do_not_collide(self):
        owner = _make_user("notifmodels-nulldedupe@example.com")
        # The D-07 test button always passes null so every click fires -- two null
        # dedupe_key rows for the same owner must both succeed.
        NotificationEvent.objects.create(owner=owner, event_type="test")
        NotificationEvent.objects.create(owner=owner, event_type="test")
        assert NotificationEvent.objects.filter(owner=owner).count() == 2


@pytest.mark.django_db
class TestNotification:
    def test_notification_default_unread(self):
        owner = _make_user("notifmodels-unread@example.com")
        notif = Notification.objects.create(owner=owner, title="Hi", body="Body")
        assert notif.read_at is None

    def test_for_user_excludes_other_users_rows(self):
        alice = _make_user("notifmodels-alice@example.com")
        bob = _make_user("notifmodels-bob@example.com")
        alice_notif = Notification.objects.create(owner=alice, title="A", body="a")
        Notification.objects.create(owner=bob, title="B", body="b")
        visible_to_alice = Notification.objects.for_user(alice)
        assert list(visible_to_alice.values_list("id", flat=True)) == [alice_notif.id]


@pytest.mark.django_db
class TestTelegramLinkCode:
    def test_link_code_issue(self):
        alice = _make_user("notifmodels-linkcode@example.com")
        before = timezone.now()
        code = TelegramLinkCode.issue(alice)
        assert len(code.code) == 32
        assert re.fullmatch(r"[A-Za-z0-9_-]+", code.code)
        assert code.used_at is None
        # expires ~15 min out (allow generous slack for clock/DB round-trip)
        delta_minutes = (code.expires_at - before).total_seconds() / 60
        assert LINK_CODE_TTL_MINUTES - 1 <= delta_minutes <= LINK_CODE_TTL_MINUTES + 1


@pytest.mark.django_db
class TestTelegramBotState:
    def test_bot_state_singleton(self):
        a = TelegramBotState.load()
        b = TelegramBotState.load()
        assert a.pk == 1
        assert b.pk == 1
        assert TelegramBotState.objects.count() == 1
        assert a.next_offset() is None
        a.set_last_update_id(42)
        assert TelegramBotState.load().next_offset() == 43
