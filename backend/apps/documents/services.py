"""Authoritative upload-processing pipeline (thin-api service, D-05/D-06/D-07).

`process_upload` is the one function that turns a validated multipart upload into
a stored `Attachment` row. It is the conversion + metadata heart of Phase 7 and
runs SYNCHRONOUSLY in the request (07-RESEARCH Pattern 4 — the work is sub-second
for a ≤10 MB image, so the finished attachment, thumbnail included, is returned in
the upload response with no Celery/async-status plumbing).

Flow:
  1. `sniff_and_validate(upload)` types the file by REAL content and enforces the
     10 MB cap + decompression-bomb guard BEFORE any decode/convert (the security
     gate — never trust the client MIME/extension).
  2. PDF branch: store the bytes unparsed, NO thumbnail (D-07 — the client renders
     a generic PDF icon; there is no server-side rasterization).
  3. Image branch (JPEG/PNG/WebP/HEIC): `ImageOps.exif_transpose` honors the EXIF
     orientation flag so iPhone photos are upright (Pitfall 5), then ALL images are
     normalized to JPEG on store (A2 — one output type, consistent thumbnails,
     strips the original HEIC/PNG/WebP container incl. any SVG/polyglot surface).
     A full JPEG (q88) plus an aspect-preserving thumbnail (q80, within THUMB_MAX)
     are written.

The stored `content_type` is always the AUTHORITATIVE post-processing type
(`application/pdf` or `image/jpeg`), and `original_filename` + `size_bytes`
(the stored/converted object size) are captured for the model (D-06). The caller's
exactly-one-target (`transaction` XOR `cheque`) is passed through unchanged and
enforced by the DB CheckConstraint + serializer. `@transaction.atomic` is not
required here — the object bytes land in SeaweedFS before the row saves, and there
is no multi-row DB invariant to roll back.
"""
import io
import uuid

from django.core.files.base import ContentFile
from PIL import Image, ImageOps

from .models import Attachment
from .validators import sniff_and_validate

THUMB_MAX = (400, 400)  # thumbnail bounding box (aspect preserved); UI shows 40px & 96px tiles


def process_upload(*, owner, upload, transaction=None, cheque=None):
    """Sniff, convert (HEIC/all images → JPEG), thumbnail, and persist an upload.

    Returns the saved `Attachment`. Raises `serializers.ValidationError`
    (via `sniff_and_validate`) on an oversized/unsupported/decompression-bomb file.
    """
    kind, _ = sniff_and_validate(upload)
    original_name = upload.name

    if kind == "pdf":
        # Re-wrap the raw bytes in a ContentFile: a Django UploadedFile carries a
        # `.content_type` attribute (the CLIENT-supplied multipart MIME), and
        # django-storages prefers it over guess_type when writing the object's
        # Content-Type. A %PDF-prefixed but `Content-Type: text/html` upload would
        # otherwise be stored and served as text/html (stored-XSS surface). A
        # ContentFile has no `.content_type`, so storage falls back to
        # guess_type(<uuid>.pdf) -> the server-forced application/pdf, never the
        # client MIME (D-04, CR-02).
        pdf_bytes = upload.read()
        att = Attachment(
            owner=owner,
            transaction=transaction,
            cheque=cheque,
            original_filename=original_name,
            content_type="application/pdf",
        )
        att.file.save(f"{uuid.uuid4().hex}.pdf", ContentFile(pdf_bytes), save=False)
        att.size_bytes = att.file.size  # PDFs: no thumbnail (D-07 generic icon client-side)
        att.save()
        return att

    img = Image.open(upload)
    img = ImageOps.exif_transpose(img)  # honor EXIF orientation (iPhone photos), Pitfall 5
    rgb = img.convert("RGB")  # HEIC/RGBA/P → RGB so JPEG encoding is valid

    full_buf = io.BytesIO()
    rgb.save(full_buf, format="JPEG", quality=88)
    full_buf.seek(0)

    thumb = rgb.copy()
    thumb.thumbnail(THUMB_MAX)  # in-place, aspect-preserving
    thumb_buf = io.BytesIO()
    thumb.save(thumb_buf, format="JPEG", quality=80)
    thumb_buf.seek(0)

    att = Attachment(
        owner=owner,
        transaction=transaction,
        cheque=cheque,
        original_filename=original_name,
        content_type="image/jpeg",
    )
    att.file.save("original.jpg", ContentFile(full_buf.read()), save=False)
    att.thumbnail.save("thumb.jpg", ContentFile(thumb_buf.read()), save=False)
    att.size_bytes = att.file.size
    att.save()
    return att
