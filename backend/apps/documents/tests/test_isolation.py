"""Owner-isolation proofs for the attachment API (07-04 Task 2, D-03/T-07-08).

  - uploading to ANOTHER user's transaction id -> 400 "does not exist" (the
    OwnedPrimaryKeyRelatedField scopes the target queryset), no row created;
  - a cross-owner RETRIEVE of an attachment -> 404 (not 403), by queryset
    scoping — a presigned url is never even reached;
  - a user's LIST never shows another user's attachments.

Live SeaweedFS (no InMemoryStorage swap); transaction=True so bytes commit and
the teardown's ORM delete fires the post_delete -> on_commit S3 cleanup.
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
def test_cross_owner_target_rejected(owner, other_transaction, sample_upload):
    # owner tries to attach to `other`'s transaction.
    resp = _client(owner).post(
        LIST_URL,
        {"file": sample_upload("jpeg"), "transaction": other_transaction.id},
        format="multipart",
    )
    assert resp.status_code == 400
    assert "transaction" in resp.data  # scoped-queryset "does not exist"
    assert Attachment.objects.count() == 0


@pytest.mark.django_db(transaction=True)
def test_cross_owner_read_404(owner, other, owner_transaction, sample_upload):
    att = process_upload(
        owner=owner,
        upload=sample_upload("jpeg"),
        transaction=owner_transaction,
    )
    # `other` must not be able to read `owner`'s attachment -> 404, not 403.
    resp = _client(other).get(detail_url(att.id))
    assert resp.status_code == 404
    assert "file_url" not in resp.data  # no presigned url minted for a non-owned row


@pytest.mark.django_db(transaction=True)
def test_list_scoped_to_owner(owner, other, owner_transaction, sample_upload):
    process_upload(
        owner=owner, upload=sample_upload("jpeg"), transaction=owner_transaction
    )
    resp = _client(other).get(LIST_URL)
    assert resp.status_code == 200
    results = resp.data["results"] if isinstance(resp.data, dict) else resp.data
    assert results == []
