"""HTTP-method surface guard for /api/attachments/ (07-04, CR-01).

The upload-validation/conversion pipeline (services.process_upload -> sniff +
10 MB cap + decompression-bomb guard + HEIC->JPEG + thumbnail) runs ONLY on
create(). PUT/PATCH must therefore be UNREACHABLE -- otherwise DRF's default
ModelSerializer.update would write raw client bytes to storage while
content_type/size_bytes go stale, defeating the D-04/D-06 gate. These tests pin
the method set so a future refactor cannot silently re-expose replace-in-place.
"""
import pytest
from rest_framework.test import APIClient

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
def test_put_not_allowed(owner, owner_transaction, sample_upload):
    att = process_upload(
        owner=owner, upload=sample_upload("jpeg"), transaction=owner_transaction
    )
    resp = _client(owner).put(
        detail_url(att.id),
        {"file": sample_upload("pdf"), "transaction": owner_transaction.id},
        format="multipart",
    )
    assert resp.status_code == 405
    att.refresh_from_db()
    # The stored bytes/metadata are untouched -- still the normalized JPEG.
    assert att.content_type == "image/jpeg"


@pytest.mark.django_db(transaction=True)
def test_patch_not_allowed(owner, owner_transaction, sample_upload):
    att = process_upload(
        owner=owner, upload=sample_upload("jpeg"), transaction=owner_transaction
    )
    resp = _client(owner).patch(
        detail_url(att.id),
        {"file": sample_upload("pdf")},
        format="multipart",
    )
    assert resp.status_code == 405
    att.refresh_from_db()
    assert att.content_type == "image/jpeg"
