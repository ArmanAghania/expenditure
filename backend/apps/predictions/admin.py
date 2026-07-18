"""Predictions admin registration.

`PredictionSnapshot` is an OwnedModel, so it MUST register through
`OwnedModelAdmin` on the shared superuser-gated `admin_site` (core/admin.py
mandate — never a bare `admin.ModelAdmin` over an owned model, T-01-04). The
category FK dropdown is owner-scoped so an edit view never offers a cross-owner
category."""
from apps.core.admin import OwnedModelAdmin, admin_site

from .models import PredictionSnapshot


class PredictionSnapshotAdmin(OwnedModelAdmin):
    list_display = ("period", "category", "predicted_amount", "currency")
    list_filter = ("period", "currency")
    owner_scoped_fk_fields = ("category",)


admin_site.register(PredictionSnapshot, PredictionSnapshotAdmin)
