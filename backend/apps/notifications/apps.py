from django.apps import AppConfig


class NotificationsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    # LOAD-BEARING app name: config/settings/base.py's CELERY_TASK_ROUTES already
    # routes "apps.notifications.tasks.*" -> the "notifications" queue (Phase 1
    # established the topology ahead of any consumer; RESEARCH Pitfall 3). Renaming
    # this app would silently un-route every dispatch task.
    name = "apps.notifications"

    def ready(self):
        # Mirrors apps/users/apps.py: registering the post_save(User) preference
        # auto-create receiver (Plan 05-01 Task 2) at app-ready time. The event->
        # dispatch signal is Plan 05-05's job and is NOT imported here yet.
        from . import signals  # noqa: F401
