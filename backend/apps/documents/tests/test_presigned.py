"""Presigned SeaweedFS delivery proofs (07-04 Task 2, DOCS-02/D-11).

The load-bearing DOCS-02 truth: `file_url`/`thumbnail_url` are short-lived
presigned SeaweedFS GET URLs that fetch the stored bytes DIRECTLY from the
object store (Django never proxies the body). Proven by a LIVE round-trip:
upload as the owner, take the url off the retrieve response, and actually fetch
the bytes from seaweedfs:8333 — asserting the URL carries a short X-Amz-Expires.
A cross-owner id 404s before any url is minted (T-07-06).

transaction=True + live SeaweedFS (no InMemoryStorage swap); teardown deletes
the rows so the S3 objects are cleaned.
"""
import urllib.request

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
def test_owner_presigned_roundtrip(owner, owner_transaction, sample_upload):
    att = process_upload(
        owner=owner, upload=sample_upload("jpeg"), transaction=owner_transaction
    )
    resp = _client(owner).get(detail_url(att.id))
    assert resp.status_code == 200

    file_url = resp.data["file_url"]
    thumb_url = resp.data["thumbnail_url"]
    assert "X-Amz-Signature" in file_url
    # Short-lived link: querystring_expire=600 (D-11), never the 3600 default.
    assert "X-Amz-Expires=600" in file_url
    assert "X-Amz-Expires=600" in thumb_url

    # LIVE round-trip: the browser would fetch these directly from SeaweedFS.
    with urllib.request.urlopen(file_url) as fh:
        body = fh.read()
    assert fh.status == 200
    assert len(body) > 0
    # The stored object is the normalized JPEG.
    assert body[:2] == b"\xff\xd8"  # JPEG SOI marker

    with urllib.request.urlopen(thumb_url) as fh:
        assert fh.status == 200
        assert len(fh.read()) > 0


@pytest.mark.django_db(transaction=True)
def test_no_cross_owner_url(owner, other, owner_transaction, sample_upload):
    att = process_upload(
        owner=owner, upload=sample_upload("jpeg"), transaction=owner_transaction
    )
    # `other` 404s before serialization -> no presigned url is ever minted.
    resp = _client(other).get(detail_url(att.id))
    assert resp.status_code == 404
    assert "file_url" not in resp.data
