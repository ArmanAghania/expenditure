"""HTTP contract tests for POST /api/attachments/ (07-04 Task 1, DOCS-01).

Proves at the wire level, against the LIVE SeaweedFS stack (no InMemoryStorage
swap — process_upload writes real bytes so the presigned url method fields have
something to sign):
  - a multipart upload attached to the owner's Transaction -> 201 with an
    Attachment row + a presigned thumbnail_url + the authoritative content_type;
  - the same to the owner's Cheque -> 201;
  - both-targets and neither-target bodies -> 400 exactly_one_target (the API
    mirror of the DB CheckConstraint), with NO row created.

These run with transaction=True so the bytes truly commit (and so the
post_delete -> on_commit S3 cleanup fires on teardown); an autouse fixture
deletes every Attachment after each test to avoid S3 residue.
"""
import pytest
from rest_framework.test import APIClient

from apps.documents.models import Attachment

LIST_URL = "/api/attachments/"


@pytest.fixture(autouse=True)
def _cleanup_attachments():
    """Delete every Attachment after the test so the post_delete signal removes
    the real S3 objects (these tests hit live SeaweedFS, not InMemoryStorage)."""
    yield
    for att in Attachment.objects.all():
        att.delete()


@pytest.fixture
def client(owner):
    api = APIClient()
    api.force_authenticate(owner)
    return api


@pytest.mark.django_db(transaction=True)
def test_upload_to_transaction(client, owner_transaction, sample_upload):
    resp = client.post(
        LIST_URL,
        {"file": sample_upload("jpeg"), "transaction": owner_transaction.id},
        format="multipart",
    )
    assert resp.status_code == 201, resp.content
    assert Attachment.objects.count() == 1
    att = Attachment.objects.get()
    assert att.transaction_id == owner_transaction.id
    assert att.cheque_id is None
    assert resp.data["content_type"] == "image/jpeg"
    # A real presigned thumbnail GET must have been minted for the image.
    assert resp.data["thumbnail_url"]
    assert "X-Amz-Signature" in resp.data["thumbnail_url"]


@pytest.mark.django_db(transaction=True)
def test_upload_to_cheque(client, owner_cheque, sample_upload):
    resp = client.post(
        LIST_URL,
        {"file": sample_upload("png"), "cheque": owner_cheque.id},
        format="multipart",
    )
    assert resp.status_code == 201, resp.content
    assert Attachment.objects.count() == 1
    att = Attachment.objects.get()
    assert att.cheque_id == owner_cheque.id
    assert att.transaction_id is None
    assert resp.data["content_type"] == "image/jpeg"


@pytest.mark.django_db(transaction=True)
def test_upload_pdf_to_transaction(client, owner_transaction, sample_upload):
    resp = client.post(
        LIST_URL,
        {"file": sample_upload("pdf"), "transaction": owner_transaction.id},
        format="multipart",
    )
    assert resp.status_code == 201, resp.content
    att = Attachment.objects.get()
    assert att.content_type == "application/pdf"
    # PDFs carry no server-side thumbnail (D-07 generic icon client-side).
    assert resp.data["thumbnail_url"] is None
    assert resp.data["file_url"]


@pytest.mark.django_db(transaction=True)
def test_upload_both_targets_400(client, owner_transaction, owner_cheque, sample_upload):
    resp = client.post(
        LIST_URL,
        {
            "file": sample_upload("jpeg"),
            "transaction": owner_transaction.id,
            "cheque": owner_cheque.id,
        },
        format="multipart",
    )
    assert resp.status_code == 400
    # DRF wraps the {"detail": "..."} value in a list of ErrorDetail.
    assert str(resp.data["detail"][0]) == "exactly_one_target"
    assert Attachment.objects.count() == 0


@pytest.mark.django_db(transaction=True)
def test_upload_neither_target_400(client, sample_upload):
    resp = client.post(
        LIST_URL,
        {"file": sample_upload("jpeg")},
        format="multipart",
    )
    assert resp.status_code == 400
    # DRF wraps the {"detail": "..."} value in a list of ErrorDetail.
    assert str(resp.data["detail"][0]) == "exactly_one_target"
    assert Attachment.objects.count() == 0
