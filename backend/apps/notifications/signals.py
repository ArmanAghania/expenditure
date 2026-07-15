"""Auto-creates a NotificationPreference row for every new User.

Verbatim adaptation of apps/users/signals.py (RESEARCH Pattern 5 / Plan 02-02
precedent). Required because NotificationPreferenceView.get_object() (Plan 05-03)
resolves `request.user.notification_preference` directly with no get_or_create
fallback -- a missing row is a data-integrity bug, not a normal case. Migration 0002
backfills users created before this signal existed (Phases 1-4).

The NotificationEvent -> dispatch signal (Plan 05-05) is registered below: it defers
queuing ``dispatch_notification`` until the creating transaction commits so the worker
never picks up the task before the row is committed (RESEARCH Pitfall 1) — the entire
Phase-6 producer contract is literally "create a NotificationEvent row, done".
"""
from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver

from apps.users.models import User

from .models import NotificationEvent, NotificationPreference
from .tasks import dispatch_notification


@receiver(post_save, sender=User)
def create_notification_preference(sender, instance, created, **kwargs):
    if created:
        NotificationPreference.objects.get_or_create(user=instance)


@receiver(post_save, sender=NotificationEvent)
def queue_dispatch(sender, instance, created, **kwargs):
    """Queue the dispatcher AFTER the creating transaction commits (RESEARCH Pitfall 1).

    Queuing inside the still-open transaction would let the worker fetch the event
    before it is visible (DoesNotExist) or dispatch for a rolled-back write. The
    on-commit hook defers ``.delay`` until commit; on a non-committing path
    (e.g. pytest's wrapping transaction) it simply never fires."""
    if created:
        transaction.on_commit(lambda: dispatch_notification.delay(instance.pk))
