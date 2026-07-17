from apps.core.admin import OwnedModelAdmin, admin_site

from .models import Attachment


class AttachmentAdmin(OwnedModelAdmin):
    list_display = (
        "id",
        "original_filename",
        "content_type",
        "size_bytes",
        "transaction",
        "cheque",
        "created_at",
    )
    list_filter = ("content_type",)
    # Mandated by OwnedModelAdmin: scope edit-view FK dropdowns to the row's
    # owner AND reject any cross-owner FK assignment at save time.
    owner_scoped_fk_fields = ("transaction", "cheque")


admin_site.register(Attachment, AttachmentAdmin)
