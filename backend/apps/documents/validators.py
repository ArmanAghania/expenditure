"""Authoritative upload content-sniffing + size cap + decompression-bomb guard.

This is the security boundary for Phase 7: an uploaded file's type is decided by
its REAL bytes, never the client-supplied MIME type or extension (D-04). A `.png`
can be anything, so:

  * PDFs are accepted only on the exact ``%PDF-`` magic prefix (and are NEVER
    parsed server-side — the magic check is the whole PDF handling, T-07-03).
  * Images are accepted only when Pillow can ``Image.open(...).verify()`` them AND
    the decoded format is one we allow (JPEG/PNG/WEBP/HEIF). ``verify()`` is
    content-based, so a spoofed/truncated/polyglot file fails here. SVG/HTML/txt
    are not Pillow-decodable rasters → rejected 400 ``unsupported_type`` (T-07-01,
    T-07-04).

Two DoS guards run BEFORE any full decode (D-06):
  * ``MAX_ATTACHMENT_BYTES`` (10 MB) is checked on ``upload.size`` FIRST, so an
    oversized file is rejected before it is ever handed to Pillow (T-07-07).
  * ``Image.MAX_IMAGE_PIXELS`` is pinned below Pillow's default so a tiny file
    whose header claims an enormous pixel grid raises ``DecompressionBombError``
    (caught → 400) instead of exhausting memory (T-07-02, 07-RESEARCH Pitfall 2).

07-RESEARCH.md Pattern 2 (lines 281-303) is followed verbatim, plus the bomb guard.
"""
from PIL import Image
from rest_framework import serializers

MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024  # D-06 ~10 MB per-file cap
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP", "HEIF"}  # HEIF == HEIC; converted to JPEG on save

# Decompression-bomb guard (07-RESEARCH Pitfall 2): pin the pixel ceiling well
# below Pillow's ~178 MP default so a huge-grid header raises DecompressionBombError
# (which the try/except around verify() catches → 400) instead of OOMing a worker.
Image.MAX_IMAGE_PIXELS = 50_000_000


def sniff_and_validate(upload):
    """Type an upload by real content; return ``(kind, content_type)``.

    ``kind`` is ``"pdf"`` (content_type ``"application/pdf"``) or ``"image"``
    (content_type is the Pillow format string, e.g. ``"JPEG"``/``"HEIF"``).

    Raises ``serializers.ValidationError``:
      * ``file_too_large`` if ``upload.size`` exceeds the 10 MB cap (checked FIRST,
        before any decode);
      * ``unsupported_type`` if the bytes are neither a ``%PDF-`` document nor a
        Pillow-decodable image in ``ALLOWED_IMAGE_FORMATS`` (this also covers the
        DecompressionBombError path).

    The file pointer is always rewound to 0 before returning so the caller can
    re-read the bytes for storage/conversion.
    """
    if upload.size > MAX_ATTACHMENT_BYTES:
        raise serializers.ValidationError({"detail": "file_too_large"})

    head = upload.read(5)
    upload.seek(0)
    if head == b"%PDF-":
        return "pdf", "application/pdf"

    try:
        img = Image.open(upload)
        img.verify()  # content-based: catches truncation/spoofing/decompression bombs
    except Exception:
        raise serializers.ValidationError({"detail": "unsupported_type"})
    finally:
        upload.seek(0)

    if img.format not in ALLOWED_IMAGE_FORMATS:
        raise serializers.ValidationError({"detail": "unsupported_type"})
    return "image", img.format
