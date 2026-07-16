from apps.core.admin import OwnedModelAdmin, admin_site

from .models import Cheque


class ChequeAdmin(OwnedModelAdmin):
    list_display = (
        "direction",
        "counterparty",
        "amount",
        "currency",
        "due_date",
        "status",
    )
    list_filter = ("direction", "status", "currency")
    # Mandated by OwnedModelAdmin's docstring: scope edit-view FK dropdowns to
    # the row's owner AND reject any cross-owner FK assignment at save time.
    owner_scoped_fk_fields = ("linked_account", "transaction")


admin_site.register(Cheque, ChequeAdmin)
