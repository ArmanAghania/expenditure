"""List-row attachment summary proofs (07-04 Task 2, D-09 / Open-Q1).

The Transaction and Cheque LIST responses must embed a lightweight, prefetched
`attachments` summary per row ({id, thumbnail_url, content_type}) so the row
indicator has its thumbnail + count WITHOUT an N+1 (and without file_url — the
lightbox mints that lazily). Proven by:
  - the summary array shape on both list endpoints;
  - a bounded query count as the number of attachment-bearing rows grows
    (prefetch_related keeps it constant, not O(rows)).

Live SeaweedFS (thumbnail_url is a real presigned GET); teardown cleans S3.
"""
import pytest
from rest_framework.test import APIClient

from apps.documents.models import Attachment
from apps.documents.services import process_upload

TXN_LIST = "/api/transactions/"
CHQ_LIST = "/api/cheques/"


@pytest.fixture(autouse=True)
def _cleanup_attachments():
    yield
    for att in Attachment.objects.all():
        att.delete()


def _client(user):
    api = APIClient()
    api.force_authenticate(user)
    return api


def _rows(resp):
    return resp.data["results"] if isinstance(resp.data, dict) else resp.data


@pytest.mark.django_db(transaction=True)
def test_transaction_list_embeds_attachment_summary(
    owner, owner_transaction, sample_upload
):
    att = process_upload(
        owner=owner, upload=sample_upload("jpeg"), transaction=owner_transaction
    )
    resp = _client(owner).get(TXN_LIST)
    assert resp.status_code == 200
    row = next(r for r in _rows(resp) if r["id"] == owner_transaction.id)
    assert "attachments" in row
    assert len(row["attachments"]) == 1
    summary = row["attachments"][0]
    assert summary["id"] == att.id
    assert summary["content_type"] == "image/jpeg"
    assert "X-Amz-Signature" in summary["thumbnail_url"]
    # The lightweight summary must NOT leak the full-size file_url.
    assert "file_url" not in summary


@pytest.mark.django_db(transaction=True)
def test_cheque_list_embeds_attachment_summary(owner, owner_cheque, sample_upload):
    att = process_upload(
        owner=owner, upload=sample_upload("png"), transaction=None, cheque=owner_cheque
    )
    resp = _client(owner).get(CHQ_LIST)
    assert resp.status_code == 200
    row = next(r for r in _rows(resp) if r["id"] == owner_cheque.id)
    assert "attachments" in row
    assert len(row["attachments"]) == 1
    assert row["attachments"][0]["id"] == att.id
    assert "file_url" not in row["attachments"][0]


@pytest.mark.django_db(transaction=True)
def test_transaction_list_summary_no_n_plus_1(
    owner, make_transaction, sample_upload, django_assert_max_num_queries
):
    # Two attachment-bearing transactions; prefetch_related keeps attachment
    # fetching to a single extra query regardless of row count.
    for _ in range(2):
        txn = make_transaction(owner)
        process_upload(owner=owner, upload=sample_upload("jpeg"), transaction=txn)

    client = _client(owner)
    with django_assert_max_num_queries(12):
        resp = client.get(TXN_LIST)
    assert resp.status_code == 200
    bearing = [r for r in _rows(resp) if r["attachments"]]
    assert len(bearing) == 2
