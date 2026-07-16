from apps.core.admin import OwnedModelAdmin, admin_site

from .models import Occurrence, RecurringItem


class RecurringItemAdmin(OwnedModelAdmin):
    list_display = (
        "kind",
        "name",
        "amount",
        "currency",
        "next_due_date",
        "is_active",
    )
    list_filter = ("kind", "is_active", "currency")
    # Scope edit-view FK dropdowns to the row's owner AND reject any cross-owner
    # FK assignment at save time (OwnedModelAdmin contract).
    owner_scoped_fk_fields = ("linked_account", "category")


class OccurrenceAdmin(OwnedModelAdmin):
    list_display = (
        "recurring_item",
        "period",
        "due_date",
        "expected_amount",
        "status",
    )
    list_filter = ("status",)
    owner_scoped_fk_fields = ("recurring_item", "transaction")


admin_site.register(RecurringItem, RecurringItemAdmin)
admin_site.register(Occurrence, OccurrenceAdmin)
