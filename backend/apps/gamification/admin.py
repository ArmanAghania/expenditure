"""Gamification admin registration.

`EarnedBadge` is an OwnedModel, so it MUST register through `OwnedModelAdmin` on
the shared superuser-gated `admin_site` (core/admin.py mandate — never a bare
`admin.ModelAdmin` over an owned model, T-01-04 / threat T-12-tenant). It carries
no owner-scoped FK, so `owner_scoped_fk_fields` is left empty.
"""
from apps.core.admin import OwnedModelAdmin, admin_site

from .models import EarnedBadge


class EarnedBadgeAdmin(OwnedModelAdmin):
    list_display = ("badge_slug", "period", "points", "owner")
    list_filter = ("badge_slug", "period")


admin_site.register(EarnedBadge, EarnedBadgeAdmin)
