"""post_delete S3 cleanup for Attachment (D-12).

Mirrors apps/notifications/signals.py's transaction.on_commit discipline: the S3
object delete runs only AFTER the DB delete commits, so a rolled-back delete
never touches storage (and pytest's wrapping transaction simply never fires it).
The cleanup is idempotent -- deleting an already-gone key is swallowed -- and it
must NEVER surface an error after the row is already gone.

Cascade coverage: deleting a parent Transaction/Cheque cascades (FK CASCADE) and
Django's deletion collector fires post_delete per cascaded Attachment, so
parent-delete also cleans S3.
"""
from django.db import transaction as db_tx
from django.db.models.signals import post_delete
from django.dispatch import receiver

from .models import Attachment


@receiver(post_delete, sender=Attachment)
def _delete_s3_objects(sender, instance, **kwargs):
    file_name = instance.file.name
    thumb_name = instance.thumbnail.name if instance.thumbnail else None

    def _cleanup():
        for name in (file_name, thumb_name):
            if not name:
                continue
            try:
                # Idempotent: deleting a gone key does not raise. The try/except
                # is belt-and-suspenders so no storage hiccup surfaces after the
                # row is already committed-deleted.
                instance.file.storage.delete(name)
            except Exception:
                pass

    db_tx.on_commit(_cleanup)
