from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from apps.core.admin import admin_site

from .models import User, UserSettings


class UserAdmin(DjangoUserAdmin):
    """Registered against the custom `admin_site` (SuperuserAdminSite), never the default
    django.contrib.admin.site — access is already superuser-gated at the site level.

    Overrides DjangoUserAdmin's default fieldsets/add_fieldsets/ordering because this
    project's User model has `username = None` and uses `email` as USERNAME_FIELD
    (see apps/users/models.py) — the stock UserAdmin references a `username` field that
    no longer exists on this model and would raise a FieldError otherwise.
    """

    ordering = ("email",)
    list_display = ("email", "is_staff", "is_superuser", "is_active")
    search_fields = ("email",)
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Permissions", {
            "fields": (
                "is_active",
                "is_staff",
                "is_superuser",
                "groups",
                "user_permissions",
            ),
        }),
        ("Important dates", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (None, {
            "classes": ("wide",),
            "fields": ("email", "password1", "password2", "is_staff", "is_superuser"),
        }),
    )


class UserSettingsAdmin(admin.ModelAdmin):
    """UserSettings is NOT an OwnedModel subclass — it has a `user` OneToOneField, not an
    `owner` ForeignKey, so it does not use OwnedModelAdmin's owner_scoped_fk_fields
    mechanism (there is no owner-scoped FK to scope here; the OneToOne IS the ownership
    link itself, one row per user, so there is no cross-owner FK dropdown that could leak
    another user's data through this model). Registered as a plain admin.ModelAdmin
    subclass, not OwnedModelAdmin, by deliberate design — do not mistake this for a missed
    inheritance.

    get_queryset is overridden only as belt-and-suspenders documentation of intent: access
    to this admin at all is already fully gated to superusers by SuperuserAdminSite, so
    this override does not change behavior, it just makes the "superusers see everything"
    invariant explicit and easy to find during a future security review.
    """

    list_display = ("user", "default_currency", "locale", "calendar_pref")
    search_fields = ("user__email",)

    def get_queryset(self, request):
        # Belt-and-suspenders: SuperuserAdminSite.has_permission already guarantees only
        # superusers ever reach this point, so no further filtering is applied here.
        return super().get_queryset(request)


admin_site.register(User, UserAdmin)
admin_site.register(UserSettings, UserSettingsAdmin)
