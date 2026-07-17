"""Shared Phase-7 backend fixtures (07-RESEARCH.md Wave-0 conftest).

Every later Phase-7 backend test reuses these: two users (owner + other), a
Transaction and a Cheque per user (so cross-owner isolation and exactly-one-
target tests have real targets to point at), and sample-byte generators for
JPEG / PNG / WebP / HEIC / PDF / SVG delivered as SimpleUploadedFile factories
so upload tests can POST them.

The HEIC bytes rely on register_heif_opener() (called at app-ready in
apps/documents/apps.py) so Pillow can encode HEIF.
"""
import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from apps.accounting.models import Account, Category, Transaction
from apps.cheques.models import Cheque

# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------


@pytest.fixture
def owner(django_user_model):
    return django_user_model.objects.create_user(
        email="owner@example.com", password="owner-pw-1", is_active=True
    )


@pytest.fixture
def other(django_user_model):
    return django_user_model.objects.create_user(
        email="other@example.com", password="other-pw-1", is_active=True
    )


# ---------------------------------------------------------------------------
# Per-user Transaction + Cheque targets
# ---------------------------------------------------------------------------


def _make_transaction(user):
    account = Account.objects.create(
        owner=user, name="Checking", currency="USD", opening_balance="0"
    )
    category = Category.objects.create(
        owner=user, name="Groceries", category_type="expense"
    )
    return Transaction.objects.create(
        owner=user,
        kind="expense",
        account=account,
        category=category,
        amount="-100.000",
        date="2026-07-01",
    )


def _make_cheque(user):
    return Cheque.objects.create(
        owner=user,
        direction="issued",
        counterparty="Landlord",
        amount="500.000",
        currency="USD",
        due_date="2026-08-01",
    )


@pytest.fixture
def owner_transaction(owner):
    return _make_transaction(owner)


@pytest.fixture
def owner_cheque(owner):
    return _make_cheque(owner)


@pytest.fixture
def other_transaction(other):
    return _make_transaction(other)


@pytest.fixture
def other_cheque(other):
    return _make_cheque(other)


@pytest.fixture
def make_transaction():
    """Factory: build a Transaction for an arbitrary user."""
    return _make_transaction


@pytest.fixture
def make_cheque():
    """Factory: build a Cheque for an arbitrary user."""
    return _make_cheque


# ---------------------------------------------------------------------------
# Sample-byte generators (content-based, not extension-based)
# ---------------------------------------------------------------------------


def _image_bytes(fmt):
    buf = io.BytesIO()
    Image.new("RGB", (32, 32), color=(120, 90, 200)).save(buf, format=fmt)
    return buf.getvalue()


def jpeg_bytes():
    return _image_bytes("JPEG")


def png_bytes():
    return _image_bytes("PNG")


def webp_bytes():
    return _image_bytes("WEBP")


def heic_bytes():
    # register_heif_opener() (app-ready) also registers the HEIF save handler.
    buf = io.BytesIO()
    Image.new("RGB", (32, 32), color=(200, 40, 40)).save(buf, format="HEIF")
    return buf.getvalue()


def pdf_bytes():
    return (
        b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
        b"2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\n"
        b"trailer<</Root 1 0 R>>\n%%EOF\n"
    )


def svg_bytes():
    return (
        b'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">'
        b'<rect width="32" height="32"/></svg>'
    )


# Registry so later tests can parametrize by sample kind.
SAMPLE_BYTES = {
    "jpeg": ("receipt.jpg", "image/jpeg", jpeg_bytes),
    "png": ("receipt.png", "image/png", png_bytes),
    "webp": ("receipt.webp", "image/webp", webp_bytes),
    "heic": ("receipt.heic", "image/heic", heic_bytes),
    "pdf": ("receipt.pdf", "application/pdf", pdf_bytes),
    "svg": ("receipt.svg", "image/svg+xml", svg_bytes),
}


@pytest.fixture
def sample_upload():
    """Factory -> SimpleUploadedFile for any registered sample kind.

    Usage: sample_upload("jpeg") / sample_upload("pdf", name="custom.pdf").
    """

    def _make(kind, name=None, content_type=None):
        default_name, default_ct, gen = SAMPLE_BYTES[kind]
        return SimpleUploadedFile(
            name or default_name,
            gen(),
            content_type=content_type or default_ct,
        )

    return _make


@pytest.fixture
def sample_bytes():
    """Factory -> raw bytes for any registered sample kind."""

    def _make(kind):
        return SAMPLE_BYTES[kind][2]()

    return _make
