"""Admin registrations for the Phase-5 notification models.

All registered against the superuser-gated `admin_site` (SuperuserAdminSite), never
the default global admin registry (Plan 01-05 mandate). OwnedModel subclasses inherit
OwnedModelAdmin (which surfaces the owner column and scopes owner-scoped FK dropdowns);
the 1:1 NotificationPreference and singleton TelegramBotState are plain admin.ModelAdmin
(UserSettings precedent -- no owner FK to scope).
"""
from django.contrib import admin

from apps.core.admin import OwnedModelAdmin, admin_site

from .models import (
    Notification,
    NotificationDeliveryLog,
    NotificationEvent,
    NotificationPreference,
    TelegramBotState,
    TelegramLinkCode,
)


class NotificationEventAdmin(OwnedModelAdmin):
    list_display = ("event_type", "dedupe_key", "created_at")
    list_filter = ("event_type",)


class NotificationAdmin(OwnedModelAdmin):
    list_display = ("title", "read_at", "created_at")


class NotificationDeliveryLogAdmin(OwnedModelAdmin):
    list_display = ("event", "channel", "status", "created_at")
    list_filter = ("channel", "status")
    # `event` is an owner-scoped FK -- scope the edit dropdown and reject cross-owner
    # assignment at save time (TransactionAdmin precedent).
    owner_scoped_fk_fields = ("event",)


class TelegramLinkCodeAdmin(OwnedModelAdmin):
    list_display = ("code", "expires_at", "used_at")


class NotificationPreferenceAdmin(admin.ModelAdmin):
    # Plain ModelAdmin: NotificationPreference is a 1:1 (user OneToOne), not an
    # OwnedModel -- the OneToOne IS the ownership link (UserSettings precedent).
    list_display = (
        "user",
        "in_app_enabled",
        "email_enabled",
        "telegram_enabled",
        "lead_time_days",
    )
    search_fields = ("user__email",)


class TelegramBotStateAdmin(admin.ModelAdmin):
    # Singleton poll-offset row -- admin-visible so the getUpdates offset can be
    # inspected/reset operationally.
    list_display = ("last_update_id",)


admin_site.register(NotificationEvent, NotificationEventAdmin)
admin_site.register(Notification, NotificationAdmin)
admin_site.register(NotificationDeliveryLog, NotificationDeliveryLogAdmin)
admin_site.register(TelegramLinkCode, TelegramLinkCodeAdmin)
admin_site.register(NotificationPreference, NotificationPreferenceAdmin)
admin_site.register(TelegramBotState, TelegramBotStateAdmin)
