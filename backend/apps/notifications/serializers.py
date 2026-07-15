"""DRF serializers for the Phase-5 notification HTTP surface.

House style (apps/users/serializers.py, apps/accounting/serializers.py): explicit
field allowlists, no `user`/`owner` exposed on singleton/self-scoped resources, and a
security note on every deliberate omission (RESEARCH Pattern 5 — the chat_id invariant).
"""
from rest_framework import serializers

from .models import Notification, NotificationPreference


class NotificationSerializer(serializers.ModelSerializer):
    """Read-only in-app notification row (NOTIF-01). Rows are created ONLY by
    InAppChannel during dispatch, never by a client, and mutated ONLY via the
    NotificationViewSet.mark-read action — so every field is read-only here."""

    class Meta:
        model = Notification
        fields = ["id", "title", "body", "link", "read_at", "created_at"]
        read_only_fields = fields  # mutation only via the mark-read action


class NotificationPreferenceSerializer(serializers.ModelSerializer):
    """Per-user channel toggles + one global lead time (NOTIF-04, D-05).

    No `user`/`id` field -- this is always "my own preferences" (see
    NotificationPreferenceView.get_object()), never addressable by another user's ID
    (UserSettingsSerializer precedent). `telegram_chat_id` is deliberately NOT here and
    NOT on any writable serializer: a client-writable chat_id would let a user point
    notifications at an arbitrary chat without proof of control (RESEARCH Pattern 5 /
    threat T-05-10). lead_time_days validation (0-30) comes from the model's
    PositiveSmallIntegerField + MaxValueValidator(30), surfaced as 400 by ModelSerializer.
    """

    class Meta:
        model = NotificationPreference
        fields = ["in_app_enabled", "email_enabled", "telegram_enabled", "lead_time_days"]
