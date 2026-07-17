"""Delete + cascade S3-cleanup proofs (07-04 Task 2, D-12 / A1).

  - DELETE /api/attachments/{id}/ -> 204; the row is gone AND both S3 objects
    (file + thumbnail) are gone; deleting the same key again does not raise
    (idempotent);
  - deleting the PARENT Transaction (ORM cascade) removes its Attachment rows
    AND their S3 objects — this converts research assumption A1 (Django's
    deletion collector fires post_delete per cascaded row) into a proven fact.

ALL tests here use transaction=True so `transaction.on_commit` actually fires
(a rolled-back test never runs on_commit) and hit live SeaweedFS.
"""
import pytest
from django.core.files.storage import default_storage
from rest_framework.test import APIClient

from apps.accounting.models import Transaction
from apps.documents.models import Attachment
from apps.documents.services import process_upload

LIST_URL = "/api/attachments/"


def detail_url(pk):
    return f"/api/attachments/{pk}/"


@pytest.fixture(autouse=True)
def _cleanup_attachments():
    yield
    for att in Attachment.objects.all():
        att.delete()


def _client(user):
    api = APIClient()
    api.force_authenticate(user)
    return api


@pytest.mark.django_db(transaction=True)
def test_delete_removes_s3(owner, owner_transaction, sample_upload):
    att = process_upload(
        owner=owner, upload=sample_upload("jpeg"), transaction=owner_transaction
    )
    file_name = att.file.name
    thumb_name = att.thumbnail.name
    assert default_storage.exists(file_name)
    assert default_storage.exists(thumb_name)

    resp = _client(owner).delete(detail_url(att.id))
    assert resp.status_code == 204
    assert not Attachment.objects.filter(id=att.id).exists()

    # post_delete -> on_commit removed the objects.
    assert not default_storage.exists(file_name)
    assert not default_storage.exists(thumb_name)

    # Idempotent: deleting an already-gone key does not raise.
    default_storage.delete(file_name)
    default_storage.delete(thumb_name)


@pytest.mark.django_db(transaction=True)
def test_cascade_removes_s3(owner, owner_transaction, sample_upload):
    att = process_upload(
        owner=owner, upload=sample_upload("jpeg"), transaction=owner_transaction
    )
    file_name = att.file.name
    thumb_name = att.thumbnail.name
    assert default_storage.exists(file_name)

    # Delete the PARENT transaction -> FK CASCADE deletes the attachment row and
    # Django's collector fires post_delete -> on_commit S3 cleanup (proves A1).
    Transaction.objects.get(id=owner_transaction.id).delete()

    assert not Attachment.objects.filter(id=att.id).exists()
    assert not default_storage.exists(file_name)
    assert not default_storage.exists(thumb_name)
