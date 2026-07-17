"""Content-sniff + size-cap + decompression-bomb tests for
`validators.sniff_and_validate` (D-04 real-content typing, D-06 size cap + bomb).

Uploads are typed by REAL bytes, never the client MIME/extension: PDFs pass only
on the %PDF- magic prefix; images pass only when Pillow decodes them to an
allowed format; SVG/HTML/txt are rejected 400 unsupported_type; >10 MB is
rejected 400 file_too_large BEFORE any decode; and a tiny file claiming an
enormous pixel grid raises (DecompressionBombError caught → 400) instead of OOMing.
"""
import struct
import zlib

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import serializers

from apps.documents.validators import MAX_ATTACHMENT_BYTES, sniff_and_validate


def _png_claiming(width, height):
    """A minimal valid PNG whose IHDR falsely claims a ``width x height`` grid
    (tiny on the wire). Used to probe the decompression-bomb ceiling by header
    dimensions, before any full decode."""
    from io import BytesIO

    from PIL import Image

    buf = BytesIO()
    Image.new("RGB", (32, 32), (1, 2, 3)).save(buf, format="PNG")
    data = bytearray(buf.getvalue())
    # IHDR width @ byte 16, height @ byte 20; recompute the IHDR CRC (bytes 12..29).
    struct.pack_into(">II", data, 16, width, height)
    struct.pack_into(">I", data, 29, zlib.crc32(bytes(data[12:29])))
    return bytes(data)


def _bomb_png_bytes():
    """A PNG whose IHDR claims a 60000x60000 grid (3.6e9 px) — well past the
    ceiling. Only ~98 bytes on the wire (a real bomb)."""
    return _png_claiming(60000, 60000)


def test_accepts_pdf_by_magic(sample_upload):
    kind, content_type = sniff_and_validate(sample_upload("pdf"))
    assert kind == "pdf"
    assert content_type == "application/pdf"


@pytest.mark.parametrize(
    "sample_kind,expected_format",
    [("jpeg", "JPEG"), ("png", "PNG"), ("webp", "WEBP"), ("heic", "HEIF")],
)
def test_accepts_jpeg_png_webp_heic(sample_upload, sample_kind, expected_format):
    kind, fmt = sniff_and_validate(sample_upload(sample_kind))
    assert kind == "image"
    assert fmt == expected_format


def test_rejects_non_image_pdf(sample_upload):
    # SVG is not a Pillow-decodable raster and lacks the %PDF- prefix → reject.
    with pytest.raises(serializers.ValidationError) as exc_svg:
        sniff_and_validate(sample_upload("svg"))
    assert "unsupported_type" in str(exc_svg.value)

    # A text/HTML blob renamed .png is rejected by CONTENT, not its extension.
    fake_png = SimpleUploadedFile(
        "evil.png",
        b"<html><body>not an image at all</body></html>",
        content_type="image/png",
    )
    with pytest.raises(serializers.ValidationError) as exc_html:
        sniff_and_validate(fake_png)
    assert "unsupported_type" in str(exc_html.value)


def test_rejects_oversize():
    # A payload just over the 10 MB cap is rejected BEFORE any decode attempt.
    oversized = SimpleUploadedFile(
        "big.jpg",
        b"\x00" * (MAX_ATTACHMENT_BYTES + 1),
        content_type="image/jpeg",
    )
    with pytest.raises(serializers.ValidationError) as exc:
        sniff_and_validate(oversized)
    assert "file_too_large" in str(exc.value)


def test_rejects_decompression_bomb():
    # A tiny file claiming a huge pixel grid must raise (→400), never OOM.
    bomb = SimpleUploadedFile(
        "bomb.png", _bomb_png_bytes(), content_type="image/png"
    )
    with pytest.raises(serializers.ValidationError) as exc:
        sniff_and_validate(bomb)
    assert "unsupported_type" in str(exc.value)


def test_rejects_pixel_grid_over_ceiling():
    # 8000x8000 = 64 MP: above the 50 MP HARD_PIXEL_CAP but BELOW Pillow's own
    # 2x DecompressionBombError threshold, so pre-WR-01 it slipped through
    # verify() on a mere warning and was then fully decoded (OOM risk). The
    # explicit header-dimension check must now reject it before any decode.
    over = SimpleUploadedFile(
        "wide.png", _png_claiming(8000, 8000), content_type="image/png"
    )
    with pytest.raises(serializers.ValidationError) as exc:
        sniff_and_validate(over)
    assert "unsupported_type" in str(exc.value)
