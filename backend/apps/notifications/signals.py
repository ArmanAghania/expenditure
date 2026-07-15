"""Auto-creates a NotificationPreference row for every new User.

Verbatim adaptation of apps/users/signals.py (RESEARCH Pattern 5 / Plan 02-02
precedent). Required because NotificationPreferenceView.get_object() (Plan 05-03)
resolves `request.user.notification_preference` directly with no get_or_create
fallback -- a missing row is a data-integrity bug, not a normal case. Migration 0002
backfills users created before this signal existed (Phases 1-4).

The NotificationEvent -> dispatch signal (transaction.on_commit -> dispatch task) is
Plan 05-05's job and is deliberately NOT registered here yet -- apps/notifications/
tasks.py does not exist until then.
"""
from django.db.models.signals import post_save
from django.dispatch import receiver

from apps.users.models import User

from .models import NotificationPreference


@receiver(post_save, sender=User)
def create_notification_preference(sender, instance, created, **kwargs):
    if created:
        NotificationPreference.objects.get_or_create(user=instance)
