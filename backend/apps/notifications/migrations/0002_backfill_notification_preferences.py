"""Backfill a NotificationPreference row for every existing user.

The post_save(User) signal (apps/notifications/signals.py) only covers users created
after this app was installed. Every user created in Phases 1-4 predates the signal and
would otherwise have no notification_preference row -- breaking the no-fallback
get_object() in NotificationPreferenceView (Plan 05-03). This RunPython closes that gap
using the historical models (never the real models) per Django migration convention.
Reverse is a noop: removing preference rows on a downgrade would lose user config for no
benefit, and the table itself is dropped by reversing 0001.
"""
from django.db import migrations


def create_missing_preferences(apps, schema_editor):
    User = apps.get_model("users", "User")
    NotificationPreference = apps.get_model("notifications", "NotificationPreference")
    existing_user_ids = set(
        NotificationPreference.objects.values_list("user_id", flat=True)
    )
    to_create = [
        NotificationPreference(user_id=uid)
        for uid in User.objects.values_list("id", flat=True)
        if uid not in existing_user_ids
    ]
    NotificationPreference.objects.bulk_create(to_create)


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("notifications", "0001_initial"),
        ("users", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(create_missing_preferences, noop_reverse),
    ]
