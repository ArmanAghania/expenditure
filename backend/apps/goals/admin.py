"""Goals admin registration.

`GoalAdmin` inherits `OwnedModelAdmin` (never a bare `admin.ModelAdmin` over an
OwnedModel — core/admin.py mandate / T-01-04) so the owner column is surfaced and
the M2M relations are owner-scoped in the edit UI. Registered on the shared
superuser-gated `admin_site`, mirroring `apps/assets/admin.py`.
"""
from apps.core.admin import OwnedModelAdmin, admin_site

from .models import Goal


class GoalAdmin(OwnedModelAdmin):
    list_display = ("name", "target", "currency", "deadline")
    list_filter = ("currency",)
    # Scope the account/asset M2M widgets to the row's owner (Pitfall 7 / T-01-04).
    owner_scoped_fk_fields = ("accounts", "assets")


admin_site.register(Goal, GoalAdmin)
