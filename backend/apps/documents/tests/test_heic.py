"""HEIC auto-conversion + PDF-no-thumbnail tests for services.process_upload
(D-05 HEIC→JPEG, D-06 metadata, D-07 thumbnail policy).

A HEIC upload must be converted server-side to a stored JPEG (content_type
``image/jpeg``) that re-decodes as a valid JPEG, with a thumbnail generated. A
PDF is stored unparsed with NO thumbnail (the client shows a generic icon).
STORAGES is swapped to InMemoryStorage — this exercises the conversion/metadata
logic, not real SeaweedFS presigning (that is exercised live in 07-04).
"""
from PIL import Image

import pytest

from apps.documents.models import Attachment
from apps.documents.services import process_upload

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _in_memory_storage(settings):
    settings.STORAGES = {
        "default": {"BACKEND": "django.core.files.storage.InMemoryStorage"},
        "staticfiles": {
            "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"
        },
    }


def _reopen_format(fieldfile):
    with fieldfile.storage.open(fieldfile.name, "rb") as fh:
        return Image.open(fh).format


def test_heic_converts_to_jpeg(owner, owner_transaction, sample_upload):
    upload = sample_upload("heic")
    att = process_upload(owner=owner, upload=upload, transaction=owner_transaction)

    assert isinstance(att, Attachment)
    assert att.pk is not None
    # The authoritative stored type is JPEG, not the client's image/heic.
    assert att.content_type == "image/jpeg"
    # The stored bytes re-decode as a real JPEG.
    assert _reopen_format(att.file) == "JPEG"
    # A thumbnail was generated and is itself a valid JPEG.
    assert att.thumbnail
    assert _reopen_format(att.thumbnail) == "JPEG"
    # Metadata captured (D-06): original name + stored size + correct target.
    assert att.original_filename == upload.name
    assert att.size_bytes == att.file.size
    assert att.transaction_id == owner_transaction.id
    assert att.cheque_id is None


def test_pdf_no_thumbnail(owner, owner_cheque, sample_upload):
    upload = sample_upload("pdf")
    att = process_upload(owner=owner, upload=upload, cheque=owner_cheque)

    assert att.content_type == "application/pdf"
    # PDFs are never rasterized server-side (D-07) → no thumbnail.
    assert not att.thumbnail
    assert att.size_bytes == att.file.size
    assert att.original_filename == upload.name
    assert att.cheque_id == owner_cheque.id
    assert att.transaction_id is None
