# Phase 7: Document Attachments & Receipt Storage - Research

**Researched:** 2026-07-17
**Domain:** File upload + object storage (Django/DRF multipart, django-storages S3 against SeaweedFS, Pillow/pillow-heif image processing, React FormData uploads)
**Confidence:** HIGH (nearly every load-bearing claim live-verified inside the running backend container against the real SeaweedFS S3 gateway)

## Summary

Phase 7 attaches receipt/document images (JPG/PNG/WebP, plus HEIC auto-converted to JPEG) and PDFs to `accounting.Transaction` and `cheques.Cheque`, storing bytes in the already-live SeaweedFS S3 gateway and serving them via short-lived presigned URLs fetched directly by the browser. The storage backend, bucket bootstrap, and presigned-URL config already exist and are live-verified — this phase consumes them, it does not provision them.

The core build is: one new `documents` app with an `Attachment(OwnedModel)` model linked to its parent by **two nullable FKs + an exactly-one-target CheckConstraint** (not a GenericForeignKey — rationale below); a MultiPart DRF upload endpoint that validates file type by real content (Pillow decode + PDF magic bytes, since `imghdr` is gone in Python 3.13 and `python-magic` would need an apt package this image deliberately avoids); **synchronous** HEIC→JPEG conversion and thumbnail generation on upload (Pillow + pillow-heif, whose manylinux wheel bundles libheif so **no Dockerfile apt line is needed**); presigned GET delivery via `default_storage.url(name, expire=…)`; and S3 cleanup via a `post_delete` signal registered on `transaction.on_commit`. The frontend needs one fix: `apiFetch` unconditionally sets `Content-Type: application/json`, which breaks `FormData` multipart — it must skip that header when the body is a `FormData`.

**Primary recommendation:** Two nullable FKs (`transaction`, `cheque`) + XOR CheckConstraint; content-sniff with Pillow (images) + `%PDF-` magic bytes (PDF), no `python-magic`; `pillow==12.3.0` + `pillow-heif==1.4.0` (wheel bundles libheif, zero apt); synchronous convert+thumbnail on upload; `post_delete`+`on_commit` S3 cleanup; presigned URLs at 600s expiry; fix `apiFetch` to omit `Content-Type` for `FormData`. Rebuild backend **and** celery images (Phase-6 lesson) and run the migration on the live DB.

## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Many attachments per record; each attachment belongs to exactly one record (no sharing/cross-linking).
- **D-02:** An attachment links to **either** a `Transaction` **or** a `Cheque` (the two DOCS-01 targets only). Link mechanism is a research decision but MUST structurally enforce exactly-one-target and reject a record owned by a different user.
- **D-03:** `Attachment` is an `OwnedModel` (owner FK + scoped manager). Upload sets `owner = request.user`; the target must be owned by the same user — validated on write, mirroring Phase 4's `OwnedPrimaryKeyRelatedField`. Cross-owner access returns **404-not-403**.
- **D-04:** Accept JPG / PNG / WebP **and** PDF. Reject any other type with a clear validation error, validated by real content sniffing (not extension/client MIME).
- **D-05:** HEIC accepted and **auto-converted to JPEG server-side on upload** (pillow-heif / libheif).
- **D-06:** ~**10 MB** per-file cap enforced server-side **and** pre-checked client-side. Persist original filename, content-type, byte size.
- **D-07:** Server-side **thumbnail** for image attachments (list display). PDFs use a generic icon (no server-side PDF rasterization). Sync-on-upload vs Celery is a research decision — **lean synchronous** unless it makes the upload too slow.
- **D-08:** Attach from **both** entry points: inline in the add/edit Transaction/Cheque dialogs, **and** post-hoc from the row/detail.
- **D-09:** List-row thumbnail when an attachment exists (count / paperclip badge when several); distinct loading/error/empty states.
- **D-10:** Tap thumbnail → full-size **inline lightbox**; PDFs open in a new browser tab.
- **D-11:** Bytes served via **short-lived presigned SeaweedFS URLs** (`querystring_auth: True` already enabled); browser fetches direct from SeaweedFS; Django mints the URL only **after an owner check**; expiry ~5–15 min (research to pick).
- **D-12:** Deleting a transaction/cheque **cascade-deletes its attachments and removes the underlying S3 objects**; deleting a single attachment removes its S3 object. Mechanism is a research decision but MUST be idempotent and MUST NOT fail the DB delete if the S3 object is already gone.

### Claude's Discretion

- Exact link mechanism (GFK vs. nullable FKs vs. per-target), sync-vs-Celery for HEIC-convert/thumbnail, presigned-URL expiry window, and thumbnail dimensions — all within the constraints above.

### Deferred Ideas (OUT OF SCOPE)

- Receipt OCR / line-item extraction (REQUIREMENTS.md §131).
- Virus scanning of uploads (optional future hardening, not v1).
- Attachments on other record types (accounts, recurring items/occurrences, income sources) — only transactions + cheques.
- Server-side PDF thumbnail rasterization (v1 shows a generic PDF icon).

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DOCS-01 | User can upload a receipt/document image and attach it to a transaction or cheque | Attachment model (§ Architecture Pattern 1), MultiPart upload endpoint (Pattern 2), owner-scoped target validation (Pattern 3), frontend FormData path (Pattern 7) |
| DOCS-02 | Uploaded images stored via a self-hosted S3-compatible object storage (not MinIO) in Docker Compose | SeaweedFS S3Storage already live (`STORAGES["default"]`); presigned GET round-trip **live-verified** against `seaweedfs:8333` (Code Examples §Storage round-trip). This phase proves DOCS-02 end-to-end through a real feature. |

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| File byte storage | Object storage (SeaweedFS S3) | — | Never in Postgres; django-storages S3Storage already configured. |
| Byte delivery to browser | Object storage (SeaweedFS, presigned) | API (mints URL after owner check) | D-11: Django never proxies the body; it only signs a short-lived URL for an owned row. |
| Content-type sniffing, size cap, HEIC→JPEG, thumbnail | API / Backend (DRF + Pillow) | — | Security boundary + conversion are authoritative server-side; client checks are a courtesy only. |
| Owner scoping / exactly-one-target invariant | API + Database | — | Queryset scoping (404) + `OwnedPrimaryKeyRelatedField` at API; CheckConstraint + FK integrity at DB. |
| S3 object cleanup on delete/cascade | API / Backend (signal) | Database (FK CASCADE fires the signal) | FK CASCADE deletes rows; `post_delete` + `on_commit` removes objects idempotently. |
| Upload UI, gallery, lightbox, drag-drop | Browser / Client | — | Native File/FormData + stock MUI; no new frontend dependency. |
| Multipart transport | Browser (FormData) ↔ API (MultiPartParser) | — | `apiFetch` must NOT set `Content-Type` for FormData. |

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Pillow | 12.3.0 | Image decode/encode, content sniffing, thumbnails, EXIF transpose | The Python imaging standard; needed anyway for thumbnails, so it doubles as the image content-sniffer (removes the need for `python-magic`). [VERIFIED: `pip install` + functional test in backend container] |
| pillow-heif | 1.4.0 | HEIC decode → hand off to Pillow (D-05) | The de-facto HEIC opener for Pillow; `register_heif_opener()` then `Image.open` works. Wheel **bundles libheif** — no apt. [VERIFIED: wheel contents + live HEIC→JPEG round-trip] |
| django-storages | 1.14.6 (installed) | S3Storage backend against SeaweedFS; `.url()` presigning | Already configured and live-verified in `STORAGES["default"]`. [VERIFIED: base.py + live round-trip] |
| boto3 | 1.43.46 (installed) | S3 client under django-storages / bootstrap | Already present. [VERIFIED: base.txt] |
| djangorestframework | 3.17.1 (installed) | MultiPartParser upload endpoint | `MultiPartParser` is already in `DEFAULT_PARSER_CLASSES`. [VERIFIED: `api_settings.DEFAULT_PARSER_CLASSES`] |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| (none new) | — | — | The frontend adds **zero** dependencies (native File/FormData + stock MUI per UI-SPEC). |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Two nullable FKs + CheckConstraint | GenericForeignKey (contenttypes) | GFK loses DB-level referential integrity and DB-level CASCADE, can't use the project's `OwnedPrimaryKeyRelatedField` cleanly, and complicates admin/query ergonomics. Rejected — see Pattern 1. |
| Pillow + `%PDF-` magic bytes for sniffing | `python-magic` (libmagic) | `python-magic` needs an apt `libmagic1` package; the Dockerfile deliberately installs no apt build/runtime libs. Pillow is required anyway, so it sniffs images for free. Rejected to keep the image apt-free. |
| `post_delete` signal for S3 cleanup | `django-cleanup` | `django-cleanup` is another dependency and hooks field changes globally; an explicit signal is clearer and we fully control idempotency + `on_commit` timing. Rejected. |
| Synchronous convert+thumbnail | Celery `process_uploaded_document` | Celery adds a queue-wiring + async-status-polling burden for sub-second work at personal-app concurrency. Sync returns the finished attachment (thumbnail ready) in the upload response. Recommended sync; see Pattern 4. |

**Installation (backend `requirements/base.txt` — new lines):**
```
# Image processing for receipt attachments (Phase 7). Pillow is also the content-type
# sniffer (imghdr was removed in Python 3.13; python-magic would need an apt libmagic1
# package this image deliberately avoids). pillow-heif's manylinux wheel BUNDLES libheif
# + libde265 + libx265 — no Dockerfile apt line is required (verified: wheel contents).
pillow==12.3.0
pillow-heif==1.4.0
```

**Version verification (live, in the running backend container):**
- `pillow==12.3.0` — installed cleanly, `features.check('webp')` = True. [VERIFIED: pip install]
- `pillow-heif==1.4.0` — cp313 manylinux wheel `pillow_heif-1.4.0-cp313-cp313-manylinux_2_26_aarch64...whl` (6.2 MB), contains `pillow_heif.libs/libheif-b8b2dc69.so.1.23.0`, `libde265`, `libx265`. HEIC encode+decode+JPEG round-trip succeeded. [VERIFIED: `pip download` + `python -m zipfile -l` + functional test]

**Dockerfile:** **No change required.** `python:3.13-slim` + the two wheels above install with no apt packages. (Confirmed by live install + functional HEIC conversion in the current `python:3.13-slim`-based image.)

## Architecture Patterns

### System Architecture Diagram

```
                         UPLOAD (multipart)                         VIEW (presigned)
  Browser                                                   Browser
  ┌───────────────┐  POST /api/attachments/                 ┌───────────────┐
  │ AttachmentU-  │  FormData{ file, target_transaction |   │ Lightbox /    │
  │ ploader       │──────────target_cheque }───────────┐    │ PDF new-tab   │
  │ (FormData,    │  (NO Content-Type header set)       │    └──────┬────────┘
  │  no C-Type)   │                                     │           │ GET presigned URL
  └───────────────┘                                     ▼           │ (direct, bypasses Django)
                                              ┌──────────────────┐  │
                                              │ DRF Attachment-  │  │  ┌──────────────────┐
                                              │ ViewSet          │  └─▶│  SeaweedFS S3     │
                                              │ MultiPartParser  │     │  gateway :8333    │
                                              │ IsAuthenticated  │◀────│  (s3v4 presigned  │
                                              │ +IsOwner         │ .url│   GET honored)    │
                                              └───────┬──────────┘(expire)└─────▲───────────┘
                                                      │ serializer.validate:          │
                                    ┌─────────────────┤  - exactly-one target (XOR)   │ put object
                                    │                 │  - target owned by caller     │ (+ thumb)
                                    │ content sniff    │  - size <= 10MB               │
                                    ▼ (Pillow/PDF)     │  - sniff type by content      │
                          reject 400 ◀── not allowed   ▼                               │
                                              ┌──────────────────┐                     │
                                              │ HEIC? → JPEG      │  default_storage    │
                                              │ (pillow-heif)    │  .save(file)  ──────┤
                                              │ thumbnail        │  .save(thumb) ──────┘
                                              │ (Pillow, EXIF)   │
                                              └───────┬──────────┘
                                                      │ INSERT Attachment row
                                                      ▼ (owner, transaction|cheque, keys, meta)
                                              ┌──────────────────┐
                                              │ Postgres         │  FK CASCADE from parent
                                              │ Attachment       │  ── delete ──▶ post_delete signal
                                              └──────────────────┘        └─▶ on_commit: storage.delete(file, thumb)
```

### Recommended Project Structure

```
backend/apps/documents/          # ARCHITECTURE.md §97 — new app
├── __init__.py
├── apps.py                       # AppConfig.ready(): register_heif_opener() + import signals
├── models.py                     # Attachment(OwnedModel) + upload_to callables
├── serializers.py                # AttachmentSerializer (write: target FKs + file; read: presigned urls)
├── viewsets.py                   # AttachmentViewSet(OwnedModelViewSet) MultiPartParser
├── services.py                   # process_upload(): sniff → HEIC convert → thumbnail → save (thin-api mandate)
├── signals.py                    # post_delete → on_commit S3 cleanup
├── validators.py                 # size + content-type sniff (Pillow/PDF magic)
├── admin.py                      # AttachmentAdmin(OwnedModelAdmin), owner_scoped_fk_fields
├── filters.py                    # ?transaction= / ?cheque= filter
├── migrations/
└── tests/                        # isolation, invariant, type/size, HEIC, presigned, delete/cascade
```

Register the app in `INSTALLED_APPS` and its router in `config/urls.py` (or the api urls module — mirror how accounting registered its routes).

### Pattern 1: Attachment model — two nullable FKs + exactly-one CheckConstraint (RQ1)

**What:** Link the attachment to its parent with two nullable `ForeignKey`s (`transaction`, `cheque`), both `on_delete=CASCADE`, plus a DB `CheckConstraint` enforcing exactly one is set (XOR). This mirrors the project's existing `transfer_group_iff_transfer` CheckConstraint pattern in `accounting.Transaction`.

**Why this over GenericForeignKey:**
- **Referential integrity + DB CASCADE for free.** Real FKs give a DB-level cascade — deleting a `Transaction`/`Cheque` deletes its attachment rows, and Django's collector fires `post_delete` per cascaded row (which we use for S3 cleanup). A GFK (`content_type` + `object_id`) has no FK constraint and no DB cascade; you'd need a `GenericRelation` on both parents plus signal plumbing just to emulate what real FKs do natively.
- **Reuses the project's cross-owner guard.** The write path can use `OwnedPrimaryKeyRelatedField(queryset=Transaction.objects.all())` / `Cheque.objects.all())` verbatim (Phase 4 pattern) — a cross-owner or nonexistent id 400s as "does not exist". A GFK can't use that field type without bespoke content-type validation.
- **Query ergonomics.** `transaction.attachments.all()` / `cheque.attachments.all()` reverse relations + `prefetch_related("attachments")` for the list indicator, no N+1. Admin works with `OwnedModelAdmin.owner_scoped_fk_fields`.
- **Structural exactly-one invariant.** The CheckConstraint makes "both set" or "neither set" impossible at the DB layer, satisfying D-02's structural requirement.

**Model (concrete fields — `owner`/`created_at`/`updated_at` come from `OwnedModel`, do NOT redeclare):**
```python
# apps/documents/models.py
# Source: derived from apps/core/models.OwnedModel + apps/accounting CheckConstraint pattern
import uuid
from django.db import models
from apps.core.models import OwnedModel

def _attachment_key(instance, filename):
    # UUID key partitioned by owner — never uses the client filename in the S3 key
    # (path-traversal / collision defense). Original name is stored as metadata only.
    return f"attachments/{instance.owner_id}/{uuid.uuid4().hex}/original"

def _thumbnail_key(instance, filename):
    return f"attachments/{instance.owner_id}/{uuid.uuid4().hex}/thumb.jpg"

class Attachment(OwnedModel):
    transaction = models.ForeignKey(
        "accounting.Transaction", on_delete=models.CASCADE,
        related_name="attachments", null=True, blank=True,
    )
    cheque = models.ForeignKey(
        "cheques.Cheque", on_delete=models.CASCADE,
        related_name="attachments", null=True, blank=True,
    )
    file = models.FileField(upload_to=_attachment_key)          # uses STORAGES["default"] (SeaweedFS)
    thumbnail = models.FileField(upload_to=_thumbnail_key, null=True, blank=True)  # null for PDFs
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100)            # AUTHORITATIVE sniffed type, not client MIME
    size_bytes = models.PositiveIntegerField()                 # stored (converted) object size

    class Meta:
        ordering = ["created_at", "id"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(transaction__isnull=False, cheque__isnull=True)
                    | models.Q(transaction__isnull=True, cheque__isnull=False)
                ),
                name="attachment_exactly_one_target",
            ),
        ]
        indexes = [
            models.Index(fields=["owner", "transaction"]),
            models.Index(fields=["owner", "cheque"]),
        ]
```
Note: `FileField` with no explicit `storage=` uses `STORAGES["default"]` (the SeaweedFS S3Storage) automatically. [VERIFIED: `default_storage` is the S3Storage in the live shell.]

### Pattern 2: MultiPart upload endpoint (RQ2)

**What:** An `OwnedModelViewSet` with `parser_classes = [MultiPartParser, FormParser]`. `MultiPartParser` is already a DRF default, but set it explicitly on the viewset for clarity. The serializer takes `file` + write-only `transaction`/`cheque` target FKs.

```python
# apps/documents/viewsets.py
from rest_framework.parsers import MultiPartParser, FormParser
from apps.core.viewsets import OwnedModelViewSet
from django_filters.rest_framework import DjangoFilterBackend

class AttachmentViewSet(OwnedModelViewSet):
    queryset = Attachment.objects.all()            # OwnedModelViewSet scopes to owner → 404-not-403
    serializer_class = AttachmentSerializer
    parser_classes = [MultiPartParser, FormParser]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["transaction", "cheque"]   # gallery/dialog: ?transaction=<id> / ?cheque=<id>
```
```python
# apps/documents/serializers.py (write path — mirrors accounting's OwnedPrimaryKeyRelatedField use)
from rest_framework import serializers
from apps.core.serializer_fields import OwnedPrimaryKeyRelatedField
from apps.accounting.models import Transaction
from apps.cheques.models import Cheque
from . import services

class AttachmentSerializer(serializers.ModelSerializer):
    transaction = OwnedPrimaryKeyRelatedField(queryset=Transaction.objects.all(),
                                              required=False, allow_null=True)
    cheque = OwnedPrimaryKeyRelatedField(queryset=Cheque.objects.all(),
                                         required=False, allow_null=True)
    file = serializers.FileField(write_only=True)          # raw upload in; not echoed back
    file_url = serializers.SerializerMethodField()          # presigned (see Pattern 5)
    thumbnail_url = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = ["id", "transaction", "cheque", "file", "file_url", "thumbnail_url",
                  "original_filename", "content_type", "size_bytes", "owner", "created_at"]
        read_only_fields = ["owner", "original_filename", "content_type", "size_bytes", "created_at"]

    def validate(self, attrs):
        # API-layer mirror of the DB CheckConstraint → clean 400 instead of an IntegrityError 500.
        has_txn = attrs.get("transaction") is not None
        has_chq = attrs.get("cheque") is not None
        if has_txn == has_chq:
            raise serializers.ValidationError({"detail": "exactly_one_target"})
        return attrs

    def create(self, validated_data):
        upload = validated_data.pop("file")
        # services.process_upload does: size cap → content sniff → HEIC convert → thumbnail → save.
        return services.process_upload(owner=validated_data["owner"], upload=upload, **validated_data)
```
- **Target validation:** `OwnedPrimaryKeyRelatedField.get_queryset()` scopes to `request.user` → a cross-owner or unknown target id 400s as "does not exist" (D-03, 404-not-403 convention preserved at the field level). `owner=request.user` is set by `OwnedModelViewSet.perform_create`.
- **Content sniff (by real bytes, NOT extension/client MIME):** images via Pillow `Image.open(...).verify()` + `.format in {"JPEG","PNG","WEBP","HEIF"}`; PDF via first-5-bytes `== b"%PDF-"`. Reject everything else (incl. SVG — Pillow raises `UnidentifiedImageError`). [VERIFIED: Pillow correctly identifies JPEG/PNG/WEBP by content and rejects SVG/PDF-as-image with `UnidentifiedImageError`.] `imghdr` is **not** an option (removed in Python 3.13 — confirmed `ModuleNotFoundError` in-container).
- **Size cap (D-06):** enforce with an explicit validator on `upload.size` (see below). **Critical nuance:** `DATA_UPLOAD_MAX_MEMORY_SIZE` (2.5 MB) and `FILE_UPLOAD_MAX_MEMORY_SIZE` (2.5 MB) do **NOT** cap file uploads — the former excludes file fields from its total, and the latter only decides memory-vs-temp-file handling (files above it stream to a temp file on disk; they are not rejected). [VERIFIED: both at Django default 2621440.] So the 10 MB cap lives in a serializer/validator on `file.size`, not in settings.
```python
# apps/documents/validators.py
import io
from PIL import Image
from rest_framework import serializers

MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024        # D-06 ~10 MB
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP", "HEIF"}   # HEIF == HEIC; converted to JPEG on save

def sniff_and_validate(upload):
    if upload.size > MAX_ATTACHMENT_BYTES:
        raise serializers.ValidationError({"detail": "file_too_large"})
    head = upload.read(5); upload.seek(0)
    if head == b"%PDF-":
        return "pdf", "application/pdf"
    try:
        img = Image.open(upload); img.verify()      # verify() = content-based, catches truncation/spoof
    except Exception:
        raise serializers.ValidationError({"detail": "unsupported_type"})
    finally:
        upload.seek(0)
    if img.format not in ALLOWED_IMAGE_FORMATS:
        raise serializers.ValidationError({"detail": "unsupported_type"})
    return "image", img.format
```
- Also set `Image.MAX_IMAGE_PIXELS` explicitly and pre-check size before full decode — see Common Pitfalls (decompression bomb).

### Pattern 3: Owner-scoped target validation (RQ2/RQ3)

Exactly the Phase-4 precedent: `OwnedPrimaryKeyRelatedField` scopes the FK queryset to `request.user`, `OwnedModelViewSet.get_queryset()` scopes reads to the owner (404 cross-owner), `perform_create` sets `owner=request.user`. No new mechanism — reuse verbatim. [VERIFIED: `apps/core/serializer_fields.py`, `apps/core/viewsets.py`, `apps/accounting/serializers.py`.]

### Pattern 4: HEIC→JPEG + thumbnail, SYNCHRONOUS on upload (RQ3/RQ4)

**Recommendation: run conversion + thumbnail synchronously inside the request** (D-07 "lean synchronous"). Rationale:
- The work is sub-second-to-low-seconds for a ≤10 MB image (live test: 4032×3024 HEIC decode + JPEG encode was near-instant). Personal-finance-app concurrency is low; a brief gunicorn worker hold is acceptable.
- Sync returns the **finished** attachment (thumbnail key populated) in the upload response, so the list/gallery refresh immediately — no async status endpoint, no polling, no "still converting" placeholder to reconcile (the UI-SPEC "Converting…" state simply may not render, which it explicitly allows).
- **Celery routing caveat if async is ever chosen:** the running worker consumes `-Q celery,notifications` only (`docker-compose.yml`), **not** `default`. A `process_uploaded_document` task must land on the `celery` queue (no `CELERY_TASK_ROUTES` entry needed) or the worker's `-Q` must be extended — otherwise the task enqueues and never runs (Phase-5 silent-failure trap). Document this even though we recommend sync.

**Conversion + thumbnail (register the opener once at app ready):**
```python
# apps/documents/apps.py
from django.apps import AppConfig
class DocumentsConfig(AppConfig):
    name = "apps.documents"
    def ready(self):
        from pillow_heif import register_heif_opener
        register_heif_opener()          # HEIC → Pillow can now Image.open() it
        from . import signals            # noqa: F401  (wire post_delete)
```
```python
# apps/documents/services.py  (thin-api mandate: "process an upload" is one function)
import io, uuid
from django.core.files.base import ContentFile
from PIL import Image, ImageOps
from .models import Attachment
from .validators import sniff_and_validate

THUMB_MAX = (400, 400)      # thumbnail bounding box (discretion); UI shows 40px & 96px tiles

def process_upload(*, owner, upload, transaction=None, cheque=None):
    kind, _ = sniff_and_validate(upload)
    original_name = upload.name
    if kind == "pdf":
        att = Attachment(owner=owner, transaction=transaction, cheque=cheque,
                         original_filename=original_name, content_type="application/pdf")
        att.file.save(f"{uuid.uuid4().hex}.pdf", upload, save=False)
        att.size_bytes = att.file.size          # PDFs: no thumbnail (D-07 generic icon client-side)
        att.save()
        return att

    img = Image.open(upload)
    img = ImageOps.exif_transpose(img)          # honor EXIF orientation (iPhone photos) — VERIFIED available
    rgb = img.convert("RGB")                     # HEIC/RGBA/P → RGB for JPEG

    full_buf = io.BytesIO(); rgb.save(full_buf, format="JPEG", quality=88); full_buf.seek(0)
    thumb = rgb.copy(); thumb.thumbnail(THUMB_MAX)      # in-place, preserves aspect
    thumb_buf = io.BytesIO(); thumb.save(thumb_buf, format="JPEG", quality=80); thumb_buf.seek(0)

    att = Attachment(owner=owner, transaction=transaction, cheque=cheque,
                     original_filename=original_name, content_type="image/jpeg")
    att.file.save("original.jpg", ContentFile(full_buf.read()), save=False)
    att.thumbnail.save("thumb.jpg", ContentFile(thumb_buf.read()), save=False)
    att.size_bytes = att.file.size
    att.save()
    return att
```
- **All formats normalize to JPEG on store** (simplest: one output type, consistent thumbnails, strips the original HEIC/PNG/WebP container). If the planner prefers to preserve non-HEIC originals byte-for-byte, only convert HEIC and thumbnail the rest — either is within D-05/D-07; the above is the simplest that satisfies the decisions. `content_type` stored is always the **authoritative** post-processing type.
- **PDF:** no server-side rasterization (D-07). No thumbnail. `thumbnail` field left null → client renders the `PictureAsPdf` glyph. [Confirmed: no server work needed for PDF thumbnails.]
- **EXIF orientation:** `ImageOps.exif_transpose` — [VERIFIED available in Pillow 12.3.0].

### Pattern 5: Presigned viewing (RQ5)

`default_storage.url(name)` returns a fully-signed s3v4 GET URL because `querystring_auth: True`. SeaweedFS's S3 gateway **honors s3v4 presigned GETs** — live round-trip fetch succeeded. Custom expiry via `.url(name, expire=SECONDS)` — live-verified.

**Recommendation:**
- Set a project default expiry in `STORAGES["default"]["OPTIONS"]`: `"querystring_expire": 600` (10 min — middle of the 5–15 min D-11 window: long enough to open+view, short enough not to be a durable public link). Current default is 3600 (1 h) — tighten it. [VERIFIED: default URL carried `X-Amz-Expires=3600`; `.url(name, expire=600)` produced `X-Amz-Expires=600`.]
- **Owner check happens before the URL is minted, structurally:** the presigned URL is produced by a `SerializerMethodField` that calls `obj.file.url` — and `obj` only ever comes from `AttachmentViewSet.get_queryset()`, which is owner-scoped. A cross-owner attachment id 404s **before** any serialization, so a presigned URL is never mintable cross-owner.
- **Minting is a local HMAC signing operation, not a network call** to SeaweedFS — cheap enough to include a `thumbnail_url` on every list row. Recommended delivery split (matches UI-SPEC "mint lazily"):
  - **List / gallery rows:** serializer returns `thumbnail_url` (presigned GET of the thumbnail) so the row indicator + 96px gallery tiles render.
  - **Full-size (lightbox / PDF new-tab):** minted on demand from the **detail** retrieve `GET /api/attachments/{id}/` (`file_url`), so the link is freshest when the lightbox opens. The lightbox re-fetches on reopen if a link expired mid-view (UI-SPEC error path).
```python
def get_thumbnail_url(self, obj):
    return obj.thumbnail.url if obj.thumbnail else None   # signed GET, expires per querystring_expire
def get_file_url(self, obj):
    return obj.file.url
```

### Pattern 6: Delete + S3 cleanup via post_delete + on_commit (RQ6)

**Recommendation: a `post_delete` signal on `Attachment`, registered to run on `transaction.on_commit`** (not `django-cleanup`).
```python
# apps/documents/signals.py
from django.db import transaction as db_tx
from django.db.models.signals import post_delete
from django.dispatch import receiver
from .models import Attachment

@receiver(post_delete, sender=Attachment)
def _delete_s3_objects(sender, instance, **kwargs):
    file_name = instance.file.name
    thumb_name = instance.thumbnail.name if instance.thumbnail else None
    def _cleanup():
        for name in (file_name, thumb_name):
            if not name:
                continue
            try:
                instance.file.storage.delete(name)   # idempotent: deleting a gone key does not raise
            except Exception:
                pass                                   # never fail the (already-committed) DB delete
    db_tx.on_commit(_cleanup)
```
- **Idempotent:** `storage.delete()` on an already-absent key does **not** raise — [VERIFIED: second delete of the same key succeeded]. The `try/except` is belt-and-suspenders so no storage hiccup can surface after the row is already gone.
- **Never fails the DB delete:** `on_commit` runs the S3 cleanup **after** the DB transaction commits, so if the delete rolls back, no object is removed; and any storage error happens outside the delete path.
- **Cascade coverage (D-12):** `Transaction`/`Cheque` FK `on_delete=CASCADE` deletes the attachment rows; Django's deletion collector fires `post_delete` for each cascaded `Attachment`, so parent-delete cleans S3 too. [Django cascade sends `post_delete` per collected object — standard behavior; confirm in the cascade test, Validation §.] Deleting a single attachment (`DELETE /api/attachments/{id}/`) fires the same signal.

### Pattern 7: Frontend multipart (RQ7)

**The blocker:** `frontend/src/lib/api/client.ts` line 38 does `headers.set("Content-Type", "application/json")` **unconditionally**. Sending a `FormData` body with that header **breaks multipart** — the browser must set `Content-Type: multipart/form-data; boundary=…` itself, and it only does so when you do NOT set the header. [VERIFIED: client.ts source.]

**Fix (single code path — keeps the 401-refresh retry):** make the JSON content-type conditional on the body not being a `FormData`:
```ts
// in withAuth(), replace the unconditional header set:
const headers = new Headers(init.headers);
if (!(init.body instanceof FormData)) {
  headers.set("Content-Type", "application/json");   // let the browser set the multipart boundary otherwise
}
if (token) headers.set("Authorization", `Bearer ${token}`);
```
This is preferable to a separate `apiUpload` helper because it preserves the existing 401→refresh→retry logic for uploads too (a `FormData` can be re-submitted to `fetch` on the retry). Do **not** manually set `Content-Type` anywhere on the upload call.

**Mutation shape (mirrors `useTransactions.ts` conventions):**
```ts
export function useUploadAttachment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ target, file }: { target: {type:"transaction"|"cheque"; id:number}; file: File }) => {
      const fd = new FormData();
      fd.append("file", file);
      fd.append(target.type === "transaction" ? "transaction" : "cheque", String(target.id));
      const res = await apiFetch("/api/attachments/", { method: "POST", body: fd }); // NO Content-Type
      if (!res.ok) throw await apiMutationError("Failed to upload attachment", res);
      return res.json();
    },
    onSuccess: (_data, { target }) => {
      // Refresh the row indicator on the host list + the per-record gallery.
      queryClient.invalidateQueries({ queryKey: [target.type === "transaction" ? "transactions" : "cheques"] });
      queryClient.invalidateQueries({ queryKey: ["attachments", target.type, target.id] });
    },
  });
}
```
- **Keys to invalidate:** the host list family (`["transactions"]` / `["cheques"]`) so the list-row thumbnail appears/updates (Phase-4 Pitfall-8 discipline), plus a per-record `["attachments", type, id]` gallery key.
- **Upload progress:** `fetch()` does not expose upload progress → use an **indeterminate** `LinearProgress` (UI-SPEC allows "indeterminate where the browser doesn't expose progress"). Only if determinate progress is later required would an `XMLHttpRequest`-based helper be needed; not for v1.
- **Staged create-mode (D-08 / UI-SPEC):** in the add dialog, files are staged client-side and uploaded (immediate mode) against the new record id after the parent POST succeeds. Purely a frontend orchestration concern; the endpoint is identical.

### Anti-Patterns to Avoid

- **Proxying file bytes through Django.** D-11 forbids it; use presigned direct-from-SeaweedFS. Django only signs.
- **Trusting client MIME / file extension for type.** Sniff by content (Pillow/PDF magic). A `.png` can be anything.
- **Using the client filename in the S3 key.** Path-traversal / collision risk — use a UUID key partitioned by owner; store the original name as a metadata column only.
- **Setting `Content-Type: application/json` (or any Content-Type) on the FormData upload.** Breaks the multipart boundary.
- **Relying on `DATA_UPLOAD_MAX_MEMORY_SIZE`/`FILE_UPLOAD_MAX_MEMORY_SIZE` to cap file size.** They don't; enforce in a validator.
- **Routing an async document task to `default`.** The worker consumes `celery,notifications`; a `default`-queued task never runs.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| HEIC decoding | A custom libheif ctypes binding / subprocess to `heif-convert` | `pillow-heif` `register_heif_opener()` | Wheel bundles libheif+codecs; one call and Pillow opens HEIC. |
| Content-type sniffing | Byte-signature tables by hand / trusting extension | Pillow `Image.open().verify()` + `%PDF-` check | Pillow decodes = authoritative; catches spoofs/truncation; `imghdr` is gone in 3.13. |
| Presigned URLs | Manual boto3 `generate_presigned_url` | `default_storage.url(name, expire=…)` | django-storages already signs s3v4; SeaweedFS honors it (verified). |
| Thumbnails | ImageMagick subprocess / custom resize | Pillow `Image.thumbnail()` + `ImageOps.exif_transpose` | In-process, aspect-preserving, EXIF-correct. |
| S3 cleanup on delete | Cron sweeping orphans | `post_delete` + `transaction.on_commit` | Idempotent, cascade-aware, no orphans, never blocks the DB delete. |
| Owner scoping / cross-owner guard | Ad-hoc `.filter(owner=…)` in each view | `OwnedModelViewSet` + `OwnedPrimaryKeyRelatedField` | Project's structural 404-not-403 pattern; can't be forgotten. |
| Drag-drop / lightbox (frontend) | `react-dropzone` / a lightbox library | Native File/FormData + HTML5 DnD + stock MUI `Dialog`/`Backdrop` | UI-SPEC mandates zero new frontend dependency. |

**Key insight:** Pillow is required for thumbnails anyway, so it also becomes the content-type oracle — which is exactly what lets this phase add **zero** system (apt) packages and avoid `python-magic`/`libmagic` entirely.

## Runtime State Inventory

> This is a greenfield feature (new app, new table, new S3 key prefix). No rename/refactor/migration of existing runtime state. Categories checked explicitly:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None — no existing rows reference attachments; the `attachments/` S3 key prefix is new. | New migration only. |
| Live service config | None — SeaweedFS bucket `expenditure-dev` already bootstrapped by `bootstrap_storage`; `STORAGES` already configured; only a `querystring_expire: 600` tweak (code, in git). | Edit `base.py` STORAGES OPTIONS. |
| OS-registered state | None. No Task Scheduler / cron / pm2 entries. (If async were chosen, a Celery beat/queue entry would be needed — but sync is recommended, so none.) | None. |
| Secrets/env vars | None new. `AWS_*` S3 credentials already set and live. | None. |
| Build artifacts / installed packages | `pillow` + `pillow-heif` are **not** in the running image — new deps. Per the Phase-6 lesson, `requirements/base.txt` must be updated AND the backend **and celery-worker/celery-beat** images rebuilt (`docker compose build`) + recreated (`up -d --force-recreate`), and the new migration applied to the live dev DB. | Rebuild all Python images; run migrate. |

**The canonical question — after every file is updated, what still has stale state?** The running Docker images (missing Pillow/pillow-heif) and the live DB (missing the `documents_attachment` table). Both are handled by rebuild + migrate, which the plan MUST include as explicit steps.

## Common Pitfalls

### Pitfall 1: `apiFetch` breaks FormData
**What goes wrong:** Upload requests send `Content-Type: application/json` over a `FormData` body → Django's MultiPartParser can't find the boundary → 400/empty `request.FILES`.
**Why:** `client.ts` sets the JSON content-type unconditionally.
**How to avoid:** Guard the header with `if (!(init.body instanceof FormData))` (Pattern 7).
**Warning signs:** `request.FILES` empty server-side; "Multipart form parse error".

### Pitfall 2: Decompression bomb / huge-pixel images
**What goes wrong:** A small file that decodes to an enormous pixel grid exhausts memory (image bomb).
**Why:** File-size cap ≠ decoded-pixel cap.
**How to avoid:** Set `Image.MAX_IMAGE_PIXELS` explicitly (Pillow raises `DecompressionBombError` past ~178 MP by default; set it lower, e.g. `Image.MAX_IMAGE_PIXELS = 50_000_000`, and wrap decode in try/except → 400). The 10 MB byte cap runs **before** full decode.
**Warning signs:** Worker OOM/timeout on a small upload.

### Pitfall 3: Forgetting to rebuild the celery images / run migrate (Phase-6 lesson)
**What goes wrong:** `pip install` line added but running containers still lack Pillow/pillow-heif; or the table doesn't exist.
**Why:** Compose doesn't pick up new deps/migrations automatically.
**How to avoid:** Plan explicit steps: `docker compose build backend celery-worker celery-beat` + `up -d --force-recreate`, then `docker compose exec backend python manage.py migrate`.
**Warning signs:** `ModuleNotFoundError: No module named 'PIL'`; `relation "documents_attachment" does not exist`.

### Pitfall 4: Presigned URL minted for a cross-owner object
**What goes wrong:** A user could view another user's file if the URL is minted without an owner check.
**Why:** Presigned URLs are unauthenticated bearer links.
**How to avoid:** Only ever serialize `.url` from an owner-scoped queryset (`AttachmentViewSet.get_queryset`), so a cross-owner id 404s before minting. Keep expiry short (600 s).
**Warning signs:** A URL for an id the caller doesn't own returns 200.

### Pitfall 5: EXIF-rotated iPhone photos display sideways
**What goes wrong:** HEIC/JPEG from phones carry an EXIF orientation flag; naive resize ignores it → rotated thumbnails.
**Why:** Pixel data isn't pre-rotated; orientation is metadata.
**How to avoid:** `ImageOps.exif_transpose(img)` before convert/thumbnail (Pattern 4).
**Warning signs:** Portrait photos show landscape in the gallery.

### Pitfall 6: PDF-as-image (polyglot) or SVG slipping through
**What goes wrong:** An SVG/HTML file with an image extension could carry active content.
**Why:** Extension/MIME are attacker-controlled.
**How to avoid:** Pillow rejects SVG/HTML/PDF-as-image with `UnidentifiedImageError` [VERIFIED]; PDFs are accepted only via the exact `%PDF-` magic prefix and are never parsed server-side. Store the sniffed `content_type`, and note files are served from the **SeaweedFS origin** (`:8333`), a different origin than the app — an uploaded HTML can't reach app cookies.
**Warning signs:** A stored object served with `text/html`.

## Code Examples

### Storage presigned round-trip (LIVE-VERIFIED against SeaweedFS)
```python
# Source: run in `docker compose exec backend python` against the live stack (2026-07-17)
from django.core.files.storage import default_storage
from django.core.files.base import ContentFile
import urllib.request
name = default_storage.save('probe/x.txt', ContentFile(b'hello-presigned-world'))
url = default_storage.url(name)                       # → http://seaweedfs:8333/expenditure-dev/...&X-Amz-Signature=...
assert urllib.request.urlopen(url).read() == b'hello-presigned-world'   # PASSED
assert 'X-Amz-Expires=600' in default_storage.url(name, expire=600)      # PASSED (custom expiry)
default_storage.delete(name); default_storage.delete(name)               # PASSED (idempotent, 2nd no-raise)
```

### HEIC → JPEG (LIVE-VERIFIED in python:3.13-slim backend image)
```python
# Source: functional test in the backend container (Pillow 12.3.0, pillow_heif 1.4.0)
from pillow_heif import register_heif_opener
from PIL import Image, ImageOps
import io
register_heif_opener()
im = Image.open(io.BytesIO(heic_bytes))               # format='HEIF', size=(4032,3024) — PASSED
im = ImageOps.exif_transpose(im).convert("RGB")
out = io.BytesIO(); im.save(out, format="JPEG", quality=88)   # 191 KB JPEG — PASSED, zero apt packages
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `imghdr` for type sniffing | Removed from stdlib | Python 3.13 | Must sniff with Pillow / `filetype` / magic bytes. [VERIFIED: `ModuleNotFoundError` in-container] |
| `python-magic` + apt `libmagic1` | Pillow decode (already a dep) + `%PDF-` bytes | this phase | No apt package needed; smaller image. |
| pillow-heif needing system libheif | Wheel bundles libheif+libde265+libx265 | pillow-heif ≥ recent | No Dockerfile apt line. [VERIFIED: wheel contents] |
| `AWS_QUERYSTRING_EXPIRE` (deprecated alias) | `querystring_expire` in `STORAGES[...]["OPTIONS"]`, or `.url(name, expire=)` | django-storages 1.14 | Set expiry in OPTIONS; per-call override works. [VERIFIED: `.url(expire=)`] |

**Deprecated/outdated:**
- `imghdr`, `cgi.FieldStorage`-style parsing — gone/removed; not applicable.
- The older `storages.backends.s3boto3.S3Boto3Storage` alias — the project correctly uses `storages.backends.s3.S3Storage`.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Django's deletion collector fires `post_delete` for each cascaded `Attachment` when a parent `Transaction`/`Cheque` is deleted (so parent-delete cleans S3). This is standard Django behavior but is **not** re-verified live in this session. | Pattern 6 / D-12 | If a bulk/fast-path delete skipped signals, cascaded S3 objects would orphan. **Mitigation:** the cascade-delete test in Validation Architecture asserts the S3 objects are gone after a parent delete — this converts A1 into a proven fact at execution time. |
| A2 | Normalizing all images (incl. PNG/WebP) to JPEG on store is acceptable under D-04/D-07 (vs. preserving non-HEIC originals byte-for-byte). Chosen for simplicity; both satisfy the decisions. | Pattern 4 | If lossless preservation of PNG transparency/originals is later desired, only-convert-HEIC is the alternative (trivial change). Low risk — flag for planner. |
| A3 | 600 s presigned expiry is the right point in the 5–15 min D-11 window. | Pattern 5 | Purely a tuning value; trivially changed in one OPTIONS key. |

## Open Questions

1. **Nested attachments in the list serializer vs. a separate filtered fetch for the row indicator.**
   - What we know: the gallery/dialog uses `GET /api/attachments/?transaction=<id>`; the list-row indicator needs count + first thumbnail per row.
   - What's unclear: whether to embed a prefetched lightweight `attachments` summary (id, thumbnail_url, content_type) in the Transaction/Cheque **list** serializers (one query via `prefetch_related("attachments")`, cheap since attachments per record are few) or fetch per-row separately.
   - Recommendation: embed the prefetched summary in the list serializers (avoids N+1, gives the indicator its thumbnail+count in the existing list round-trip). This touches the Phase-4 Transaction and Phase-6 Cheque list serializers/viewsets — expected for this phase. Planner's call on exact field shape.

2. **Convert-all-to-JPEG vs. preserve-non-HEIC originals (A2).** Recommend convert-all for v1 simplicity; revisit only if transparency/original fidelity is requested.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| SeaweedFS S3 gateway | DOCS-02 storage + presigned delivery | ✓ | chrislusf/seaweedfs:4.39 (healthy, :8333) | — |
| django-storages S3Storage | file save + `.url()` | ✓ | 1.14.6 | — |
| boto3 | S3 client / bootstrap | ✓ | 1.43.46 | — |
| DRF MultiPartParser | upload endpoint | ✓ | in `DEFAULT_PARSER_CLASSES` | — |
| Pillow | thumbnails + content sniff | ✗ (not in image) | to install 12.3.0 | none — required; add to base.txt + rebuild |
| pillow-heif (+ bundled libheif) | HEIC→JPEG (D-05) | ✗ (not in image) | to install 1.4.0 | none — required; wheel self-contained, rebuild |
| Celery worker (`celery,notifications`) | only if async convert chosen | ✓ (running) | — | sync path recommended → not needed |
| python-magic / libmagic | (rejected) | ✗ | — | Pillow + `%PDF-` bytes (chosen) |

**Missing dependencies with no fallback:** Pillow and pillow-heif — both **must** be added to `requirements/base.txt` and baked into the backend + celery images via rebuild (Phase-6 discipline). No fallback; they are the feature.
**Missing dependencies with fallback:** content sniffing without `python-magic` — fallback (Pillow + PDF magic bytes) is the recommended primary.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework (backend) | pytest / Django test runner (existing `apps/*/tests/`, e.g. `test_transaction_isolation.py`); DRF `APIClient` |
| Framework (frontend) | Vitest + Testing Library (existing `*.test.tsx`) |
| Config file | backend: project pytest config / Django settings `config.settings.dev`; frontend: `vite.config.ts` |
| Quick run command | `docker compose exec -T backend python -m pytest apps/documents/tests/ -x` |
| Full suite command | `docker compose exec -T backend python -m pytest` (backend) + `docker compose exec -T frontend npm test` (frontend) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DOCS-01 | Upload image → attach to a transaction (owner's) → 201, row created, thumbnail set | integration | `pytest apps/documents/tests/test_upload.py::test_upload_to_transaction -x` | ❌ Wave 0 |
| DOCS-01 | Upload image → attach to a cheque (owner's) → 201 | integration | `pytest apps/documents/tests/test_upload.py::test_upload_to_cheque -x` | ❌ Wave 0 |
| DOCS-01 | Cross-owner target id rejected (attach to another user's transaction) → 400 "does not exist", no row | integration | `pytest .../test_isolation.py::test_cross_owner_target_rejected -x` | ❌ Wave 0 |
| DOCS-01 | Cross-owner **read** of an attachment → 404 (not 403) | integration | `pytest .../test_isolation.py::test_cross_owner_read_404 -x` | ❌ Wave 0 |
| DOCS-01 | Exactly-one-target invariant: both set / neither set → 400 (API) and IntegrityError blocked (DB CheckConstraint) | integration + unit | `pytest .../test_invariant.py -x` | ❌ Wave 0 |
| DOCS-01 | Type rejection: SVG/txt/oversized-extension by content → 400 `unsupported_type` | integration | `pytest .../test_validation.py::test_rejects_non_image_pdf -x` | ❌ Wave 0 |
| DOCS-01 | Size rejection: >10 MB → 400 `file_too_large` | integration | `pytest .../test_validation.py::test_rejects_oversize -x` | ❌ Wave 0 |
| DOCS-01 | HEIC upload actually converts → stored `content_type=image/jpeg`, thumbnail present, decodes as JPEG | integration | `pytest .../test_heic.py::test_heic_converts_to_jpeg -x` | ❌ Wave 0 |
| DOCS-01 | EXIF-rotated image → thumbnail orientation corrected | unit | `pytest .../test_thumbnail.py::test_exif_transpose -x` | ❌ Wave 0 |
| DOCS-02 | Presigned URL: owner gets a signed GET that fetches bytes from SeaweedFS; it carries a short expiry | integration | `pytest .../test_presigned.py::test_owner_presigned_roundtrip -x` | ❌ Wave 0 |
| DOCS-02 | Presigned URL is never minted for a non-owned row (404 before serialize) | integration | `pytest .../test_presigned.py::test_no_cross_owner_url -x` | ❌ Wave 0 |
| DOCS-01 | Delete attachment → row gone AND S3 object gone (idempotent: delete again OK) | integration | `pytest .../test_delete.py::test_delete_removes_s3 -x` | ❌ Wave 0 |
| DOCS-01 | Cascade: delete parent transaction/cheque → its attachment rows AND S3 objects gone (proves A1) | integration | `pytest .../test_delete.py::test_cascade_removes_s3 -x` | ❌ Wave 0 |
| DOCS-01 | Frontend: FormData upload sent WITHOUT `Content-Type` header; success invalidates the host list key | unit (vitest) | `npm test -- useAttachments` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `docker compose exec -T backend python -m pytest apps/documents/tests/ -x`
- **Per wave merge:** full backend suite + `apps/accounting` / `apps/cheques` (list-serializer changes) + frontend suite
- **Phase gate:** full suite green + a genuine live E2E (real browser upload of a real HEIC + PDF to a transaction and a cheque, presigned view, delete, cascade) before `/gsd-verify-work`, per prior-phase live-verification precedent.

### Wave 0 Gaps
- [ ] `apps/documents/tests/__init__.py` + shared fixtures (`conftest.py`): two users, a transaction + cheque per user, sample bytes for JPEG/PNG/WebP/HEIC/PDF/SVG (generate HEIC via `pillow_heif` at test time).
- [ ] `apps/documents/tests/test_upload.py`, `test_isolation.py`, `test_invariant.py`, `test_validation.py`, `test_heic.py`, `test_thumbnail.py`, `test_presigned.py`, `test_delete.py` — per the map above.
- [ ] Frontend `useAttachments.test.ts` — asserts no `Content-Type` header on the FormData request + correct invalidation.
- [ ] Framework install: none new (pytest + vitest already present); Pillow/pillow-heif must be in the image before tests run.

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V1 Encoding/Sanitization (file upload) | yes | Content-sniff by bytes (Pillow decode + `%PDF-`); reject SVG/HTML/others; UUID S3 keys, never client filename in path. |
| V4 Access Control | yes | `OwnedModelViewSet` owner-scoping (404-not-403) + `OwnedPrimaryKeyRelatedField` on target FKs; presigned URL only from owner-scoped queryset. |
| V5 Input Validation | yes | Size cap (`file.size` ≤ 10 MB) + `Image.MAX_IMAGE_PIXELS` decompression-bomb guard + exactly-one-target. |
| V6 Cryptography | yes (delegated) | Presigned URL signing via boto3/django-storages (s3v4) — never hand-rolled; short expiry (600 s). |
| V12 Files & Resources | yes | Stored on SeaweedFS (separate origin :8333), authoritative `content_type` stored, no server-side PDF parsing, no filename-in-key. |

### Known Threat Patterns for {Django multipart upload + S3 presigned delivery}

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Content-type spoofing (`.png` that's HTML/SVG/PDF) | Spoofing/Tampering | Sniff by content (Pillow decode / `%PDF-`); reject all else; store sniffed type. [VERIFIED reject path] |
| Image decompression bomb (tiny file, huge pixels) | DoS | `Image.MAX_IMAGE_PIXELS` cap → `DecompressionBombError` → 400; byte cap before decode. |
| Malicious HEIC/PDF (parser CVEs) | Elevation/DoS | libheif pinned via wheel (updateable); PDFs stored but **never parsed** server-side (magic-byte check only) → minimal surface. |
| SVG/HTML-as-image XSS | Elevation (XSS) | SVG rejected (not in allowed formats; Pillow can't open it). Files served from SeaweedFS origin, not app origin → no app-cookie access even if a polyglot slipped through. |
| Path traversal in object key | Tampering | UUID key partitioned by `owner_id`; client filename stored only as a metadata column, never in the path. |
| Presigned-URL leakage / over-long life | Info disclosure | 600 s expiry; minted only for owner-scoped rows; links are lazy (lightbox/detail), re-minted on reopen. |
| File-size DoS | DoS | 10 MB validator on `file.size`; `FILE_UPLOAD_MAX_MEMORY_SIZE` streams larger files to temp disk (not held in RAM). |
| Cross-owner access (IDOR) | Elevation | Owner-scoped queryset (404) + `OwnedPrimaryKeyRelatedField` target guard; presigned URL unmintable cross-owner. |
| Unsafe content-disposition on view | Tampering/XSS | Store the authoritative `content_type`; SeaweedFS serves from its own origin. Optionally set `response-content-disposition=attachment` for downloads (images shown inline in-lightbox is acceptable; PDFs open in a new tab per D-10). |

## Sources

### Primary (HIGH confidence — live-verified in this session)
- `docker compose exec backend` live shell — presigned GET round-trip against SeaweedFS `:8333`, custom `expire=`, idempotent delete, Pillow content sniffing (JPEG/PNG/WebP identified, SVG/PDF-as-image rejected), `ImageOps.exif_transpose` availability, HEIC→JPEG functional round-trip, DRF `DEFAULT_PARSER_CLASSES`, `DATA_/FILE_UPLOAD_MAX_MEMORY_SIZE` defaults, `imghdr`/`PIL`/`magic` absence.
- `pip download pillow-heif` + `python -m zipfile -l` — cp313 manylinux wheel bundles `libheif`/`libde265`/`libx265`.
- Codebase (read directly): `backend/config/settings/base.py` (STORAGES, REST_FRAMEWORK, Celery), `apps/core/models.py`, `apps/core/viewsets.py`, `apps/core/serializer_fields.py`, `apps/accounting/models.py` + `serializers.py` + `viewsets.py` + `admin.py`, `apps/cheques/models.py`, `apps/core/management/commands/bootstrap_storage.py`, `backend/Dockerfile`, `backend/requirements/base.txt`, `docker-compose.yml`, `frontend/src/lib/api/client.ts`, `frontend/src/lib/api/useTransactions.ts`, `.planning/research/ARCHITECTURE.md` (§30/§69/§90/§97/§188/§103-104), `.planning/STATE.md`, `.planning/REQUIREMENTS.md`.

### Secondary (MEDIUM confidence)
- Django docs behavior (training knowledge, consistent with observed defaults): `DATA_UPLOAD_MAX_MEMORY_SIZE` excludes file fields; `FILE_UPLOAD_MAX_MEMORY_SIZE` = memory-vs-tempfile threshold (not a cap); deletion collector fires `post_delete` per cascaded object (flagged A1, converted to fact by the cascade test).

### Tertiary (LOW confidence)
- None load-bearing; every critical claim was verified in-container.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — versions installed/functionally tested in the exact runtime image.
- Architecture (model/endpoint/delete/presigned): HIGH — mirrors existing verified project patterns; storage behaviors live-verified.
- HEIC/thumbnail/sniffing: HIGH — end-to-end functional test in `python:3.13-slim`.
- Cascade signal firing (A1): MEDIUM — standard Django behavior, not re-run this session; the cascade test proves it at execution time.
- Pitfalls: HIGH — the `apiFetch` FormData break and the upload-settings-don't-cap nuance were verified from source/live.

**Research date:** 2026-07-17
**Valid until:** ~2026-08-16 (30 days; stable stack — the only fast-moving pieces are pillow/pillow-heif patch releases).
</content>
</invoke>
