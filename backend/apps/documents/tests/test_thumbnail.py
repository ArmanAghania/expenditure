"""Thumbnail EXIF-orientation + bounding-box tests for services.process_upload
(D-07 thumbnail, 07-RESEARCH Pitfall 5 EXIF).

iPhone photos carry an EXIF orientation flag; the thumbnail must honor it
(ImageOps.exif_transpose) so portrait photos are not stored sideways, and every
thumbnail must fit inside the THUMB_MAX box. STORAGES is swapped to
InMemoryStorage (logic-only; real presigning is exercised in 07-04).
"""
import io

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

import pytest

from apps.documents.services import THUMB_MAX, process_upload

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _in_memory_storage(settings):
    settings.STORAGES = {
        "default": {"BACKEND": "django.core.files.storage.InMemoryStorage"},
        "staticfiles": {
            "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"
        },
    }


def _reopen_size(fieldfile):
    with fieldfile.storage.open(fieldfile.name, "rb") as fh:
        return Image.open(fh).size


def _jpeg_with_orientation(width, height, orientation):
    img = Image.new("RGB", (width, height), (10, 20, 30))
    exif = img.getexif()
    exif[0x0112] = orientation  # 0x0112 == EXIF Orientation tag
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif)
    return SimpleUploadedFile("rotated.jpg", buf.getvalue(), content_type="image/jpeg")


def test_exif_transpose(owner, owner_transaction):
    # Raw pixels are landscape 100x40, but orientation=6 means "display rotated
    # 90° CW" → the upright image is portrait 40x100. exif_transpose must apply
    # that BEFORE thumbnailing, so the thumbnail is portrait (height > width).
    upload = _jpeg_with_orientation(100, 40, orientation=6)
    att = process_upload(owner=owner, upload=upload, transaction=owner_transaction)

    width, height = _reopen_size(att.thumbnail)
    assert height > width, (
        "thumbnail should reflect the upright (transposed) orientation, "
        f"got {width}x{height}"
    )


def test_thumbnail_within_box(owner, owner_transaction):
    # A large image must be shrunk so its max dimension fits THUMB_MAX.
    big = Image.new("RGB", (1000, 800), (5, 5, 5))
    buf = io.BytesIO()
    big.save(buf, format="JPEG")
    upload = SimpleUploadedFile("big.jpg", buf.getvalue(), content_type="image/jpeg")
    att = process_upload(owner=owner, upload=upload, transaction=owner_transaction)

    width, height = _reopen_size(att.thumbnail)
    assert max(width, height) <= max(THUMB_MAX)
    assert width <= THUMB_MAX[0] and height <= THUMB_MAX[1]
