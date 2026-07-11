"""Auto-creates a UserSettings row for every new User. Required because
UserSettingsView.get_object() resolves `request.user.settings` directly with no
get_or_create fallback (a missing row is treated as a data-integrity bug, not a
normal case, per RESEARCH.md's Code Examples). Without this signal, a real signup
(django-allauth calling User.objects.create_user()) would leave
request.user.settings unset, and the first call to /api/users/me/settings/ would
raise UserSettings.DoesNotExist -> an unhandled 500, not a normal case."""
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import User, UserSettings


@receiver(post_save, sender=User)
def create_user_settings(sender, instance, created, **kwargs):
    if created:
        UserSettings.objects.get_or_create(user=instance)
