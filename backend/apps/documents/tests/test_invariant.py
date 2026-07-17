"""DB-level invariants for Attachment (D-02 exactly-one-target, D-12 cascade).

These are structural table-level guarantees -- they do not need real SeaweedFS,
so STORAGES default is swapped to InMemoryStorage for the duration (the file
bytes are irrelevant to the CheckConstraint / cascade behavior).
"""
from django.core.files.base import ContentFile
from django.db import IntegrityError, transaction

import pytest

from apps.documents.models import Attachment

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _in_memory_storage(settings):
    """Swap SeaweedFS for InMemoryStorage -- these DB-level invariants do not
    need real object storage, and this keeps the table-level test hermetic."""
    settings.STORAGES = {
        "default": {"BACKEND": "django.core.files.storage.InMemoryStorage"},
        "staticfiles": {
            "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"
        },
    }


def _new_attachment(owner, **targets):
    att = Attachment(
        owner=owner,
        original_filename="receipt.jpg",
        content_type="image/jpeg",
        size_bytes=3,
        **targets,
    )
    att.file.save("original", ContentFile(b"abc"), save=False)
    return att


def test_attachment_to_transaction_ok(owner, owner_transaction):
    att = _new_attachment(owner, transaction=owner_transaction)
    att.save()
    assert Attachment.objects.count() == 1
    assert att.transaction_id == owner_transaction.id
    assert att.cheque_id is None


def test_attachment_to_cheque_ok(owner, owner_cheque):
    att = _new_attachment(owner, cheque=owner_cheque)
    att.save()
    assert Attachment.objects.count() == 1
    assert att.cheque_id == owner_cheque.id
    assert att.transaction_id is None


def test_both_targets_rejected(owner, owner_transaction, owner_cheque):
    att = _new_attachment(owner, transaction=owner_transaction, cheque=owner_cheque)
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            att.save()


def test_neither_target_rejected(owner):
    att = _new_attachment(owner)  # no transaction, no cheque
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            att.save()


def test_cascade_delete_removes_rows_transaction(owner, owner_transaction):
    _new_attachment(owner, transaction=owner_transaction).save()
    assert Attachment.objects.count() == 1
    owner_transaction.delete()
    assert Attachment.objects.count() == 0


def test_cascade_delete_removes_rows_cheque(owner, owner_cheque):
    _new_attachment(owner, cheque=owner_cheque).save()
    assert Attachment.objects.count() == 1
    owner_cheque.delete()
    assert Attachment.objects.count() == 0


def test_s3_key_never_contains_client_filename(owner, owner_transaction):
    att = _new_attachment(owner, transaction=owner_transaction)
    att.save()
    # The stored key is under attachments/{owner_id}/{uuid}/... and must not
    # carry the client-supplied "receipt.jpg".
    assert att.file.name.startswith(f"attachments/{owner.id}/")
    assert "receipt" not in att.file.name
