---
phase: 07-document-attachments-receipt-storage
reviewed: 2026-07-17T00:00:00Z
depth: standard
files_reviewed: 34
files_reviewed_list:
  - backend/api/urls.py
  - backend/apps/accounting/serializers.py
  - backend/apps/accounting/viewsets.py
  - backend/apps/cheques/serializers.py
  - backend/apps/cheques/viewsets.py
  - backend/apps/documents/admin.py
  - backend/apps/documents/apps.py
  - backend/apps/documents/migrations/0001_initial.py
  - backend/apps/documents/models.py
  - backend/apps/documents/serializers.py
  - backend/apps/documents/services.py
  - backend/apps/documents/signals.py
  - backend/apps/documents/validators.py
  - backend/apps/documents/viewsets.py
  - backend/config/settings/base.py
  - backend/requirements/base.txt
  - frontend/src/features/cheques/AddChequeDialog.tsx
  - frontend/src/features/cheques/ChequesPage.tsx
  - frontend/src/features/shared/AttachmentGallery.tsx
  - frontend/src/features/shared/AttachmentIndicator.tsx
  - frontend/src/features/shared/AttachmentLightbox.tsx
  - frontend/src/features/shared/AttachmentsDialog.tsx
  - frontend/src/features/shared/AttachmentUploader.tsx
  - frontend/src/features/shared/DeleteAttachmentConfirm.tsx
  - frontend/src/features/transactions/AddTransactionDialog.tsx
  - frontend/src/features/transactions/TransactionsPage.tsx
  - frontend/src/i18n/index.ts
  - frontend/src/i18n/locales/en/attachments.json
  - frontend/src/i18n/locales/fa/attachments.json
  - frontend/src/lib/api/client.ts
  - frontend/src/lib/api/useAttachments.ts
  - frontend/src/lib/api/useCheques.ts
  - frontend/src/lib/api/useTransactions.ts
findings:
  critical: 2
  warning: 5
  info: 2
  total: 9
status: fixes_applied
fixes_applied: 2026-07-17T00:00:00Z
fixes_summary: "CR-01, CR-02 and all 5 warnings fixed; both Info items deferred (see Fix Summary)."
---

# Phase 7: Code Review Report

**Reviewed:** 2026-07-17
**Depth:** standard
**Files Reviewed:** 34 (plus 2 cross-referenced: `apps/core/viewsets.py`, `apps/core/serializer_fields.py`)
**Status:** issues_found

## Summary

Phase 7 adds receipt/document attachments (image + PDF) bound one-to-one to a Transaction or Cheque, with server-side content sniffing, HEIC→JPEG conversion, thumbnails, presigned SeaweedFS GETs, and cascade S3 cleanup. The owner-scoping, XOR-target mirror, presigned-URL structural gating, `post_delete` on-commit cleanup, and the FormData Content-Type guard in the API client are all implemented correctly and match their stated intents.

Two BLOCKER-class defects undermine the phase's central security promise — "an upload's type/size is decided by the server on the POST path, never the client." First, the whole `process_upload` gate (sniff, 10 MB cap, decompression-bomb guard, conversion) is silently bypassable via `PUT`/`PATCH`, which the viewset exposes but the author believed it did not. Second, the stored S3 object's `Content-Type` for PDFs is taken from the client-supplied multipart MIME, re-trusting exactly the value D-04 says never to trust. Five WARNINGs cover a weaker-than-stated decompression-bomb ceiling, an object stored with no content-type/extension, a Persian i18n plural key that resolves to English, a lightbox that reuses possibly-expired presigned URLs, and a dead retry affordance.

## Critical Issues

### CR-01: `PUT`/`PATCH` on the attachment endpoint bypasses the entire upload-validation/conversion pipeline

**Status:** FIXED — `AttachmentViewSet.http_method_names = ["get","post","delete","head","options"]` (update surface removed). Regression tests `test_methods.py::test_put_not_allowed` / `test_patch_not_allowed` assert 405 and that bytes/metadata are untouched.
**File:** `backend/apps/documents/viewsets.py:23-28`, `backend/apps/documents/serializers.py:47-98`
**Issue:** `AttachmentViewSet` extends `OwnedModelViewSet`, which is a full `viewsets.ModelViewSet` (`apps/core/viewsets.py:22`) — it includes `update`/`partial_update`. The viewset does not restrict `http_method_names` and the serializer defines no `update()` override, yet its docstring asserts "list/create/retrieve/destroy," so update was clearly not intended to be reachable. It is. The security pipeline (`services.process_upload` → `sniff_and_validate`) runs **only** in `create()`. On `PUT`/`PATCH`, DRF's default `ModelSerializer.update` sets `instance.file = <raw uploaded bytes>` directly:

- `sniff_and_validate` is skipped → the 10 MB cap, the `%PDF-`/Pillow content sniff, and the decompression-bomb guard are all bypassed. An arbitrary file of any size/type is written straight to storage.
- HEIC→JPEG normalization and thumbnail generation are skipped → the "one output type, polyglot surface stripped" invariant (A2) is broken.
- `content_type`/`size_bytes` are `read_only`, so they retain their stale pre-update values while the bytes change → the DB metadata the frontend trusts no longer describes the object (e.g. `content_type` stays `image/jpeg` while bytes are now a PDF/HTML).

`validate()` still requires exactly-one-target, so the client must resend `transaction=<own id>` (or `cheque`) alongside `file`; `OwnedPrimaryKeyRelatedField` keeps it owner-scoped, so exploitation is confined to the attacker's own rows — but the size cap and content-sniff gate that the whole phase is built around are defeated for those rows.
**Fix:** Remove the update surface entirely (the intended action set is create/list/retrieve/destroy):
```python
class AttachmentViewSet(OwnedModelViewSet):
    queryset = Attachment.objects.all()
    serializer_class = AttachmentSerializer
    parser_classes = [MultiPartParser, FormParser]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["transaction", "cheque"]
    http_method_names = ["get", "post", "delete", "head", "options"]
```
(Or route `update()` through `services.process_upload` if replace-in-place is a real requirement.)

### CR-02: Stored PDF object `Content-Type` is taken from the client-supplied MIME (re-trusts what D-04 forbids)

**Status:** FIXED — the PDF branch now writes bytes via `ContentFile` (no `.content_type` to leak) and `_attachment_key` preserves the `.pdf` extension so django-storages' `guess_type` forces `application/pdf`. Regression test `test_presigned.py::test_pdf_served_with_server_forced_content_type` uploads a `%PDF-`/`Content-Type: text/html` poison file and asserts the LIVE-served header is `application/pdf`.
**File:** `backend/apps/documents/services.py:59`, `backend/apps/documents/models.py:25-28`
**Issue:** In the PDF branch, `att.file.save(f"{uuid4}.pdf", upload, save=False)` hands the raw Django `UploadedFile` to django-storages. `S3Storage._get_write_parameters` (`storages/backends/s3.py:632-633`) derives the object's `ContentType` as `getattr(content, "content_type", None) or guess_type(name) or default`. A Django `UploadedFile` **has** a `.content_type` attribute — the *client-supplied* multipart MIME — so it wins. The server therefore signs a presigned GET that serves the object with an attacker-controlled `Content-Type` header, even though the authoritative `content_type` column is hard-set to `application/pdf`. A file whose bytes begin `%PDF-` (passing `sniff_and_validate`) but whose multipart part declares `Content-Type: text/html` is stored and later served as `text/html`; if the SeaweedFS/S3 serving origin shares a cookie scope with the app in production, this is a stored-XSS vector. This directly violates D-04 ("type decided by real bytes, never the client MIME") at the storage layer.
**Fix:** Never pass the client file straight through; write bytes with an explicit server-controlled content type. E.g. re-wrap as a `ContentFile` and set `ContentType` via the storage's write params, or store PDFs through a content object with no client `content_type`:
```python
pdf_bytes = upload.read()
att.file.save(f"{uuid.uuid4().hex}.pdf", ContentFile(pdf_bytes), save=False)
# and configure the default S3Storage OPTIONS so the object is written with
# ContentType="application/pdf" (never the multipart-declared MIME).
```

## Warnings

### WR-01: Decompression-bomb guard only fires at 2× the stated ceiling (100 MP, not 50 MP)

**Status:** FIXED — `validators.sniff_and_validate` now does an explicit header-dimension check (`img.width * img.height > HARD_PIXEL_CAP` = 50 MP) right after `Image.open`, before `verify()`/decode. Regression test `test_validation.py::test_rejects_pixel_grid_over_ceiling` (8000×8000 = 64 MP) confirms a grid in the old 50–100 MP gap is now rejected.
**File:** `backend/apps/documents/validators.py:33,60-64`
**Issue:** Pillow raises `DecompressionBombError` only when pixel count exceeds `2 * MAX_IMAGE_PIXELS`; between `MAX_IMAGE_PIXELS` and `2×` it emits a non-fatal `DecompressionBombWarning` (not caught by `except Exception`). With `MAX_IMAGE_PIXELS = 50_000_000`, an image of 50–100 MP passes `verify()` and is then **fully decoded** in `process_upload` (`Image.open(...).convert("RGB")`), allocating hundreds of MB per request — the exact OOM the guard claims to prevent. The comment ("pin the pixel ceiling well below Pillow's default so a huge-grid header raises DecompressionBombError") overstates the protection.
**Fix:** Set `Image.MAX_IMAGE_PIXELS` to half the true tolerated ceiling, or add an explicit dimension check after `Image.open` and reject `img.size[0] * img.size[1] > HARD_PIXEL_CAP`, and/or promote `DecompressionBombWarning` to an error via `warnings.simplefilter("error", Image.DecompressionBombWarning)`.

### WR-02: Original object stored with no extension → served as `application/octet-stream`

**Status:** FIXED — `_attachment_key` now carries the server-chosen extension (`original.jpg` / `original.pdf`), so `guess_type` yields the correct served `Content-Type`. Regression test `test_presigned.py::test_image_served_with_matching_content_type` asserts an image original serves as `image/jpeg`.
**File:** `backend/apps/documents/models.py:25-28`, `backend/apps/documents/services.py:85`
**Issue:** `_attachment_key` always returns `attachments/{owner}/{uuid}/original` (no extension), and `att.file.save("original.jpg", ContentFile(...))` ignores the passed filename because `upload_to` is a callable. For images the content is a `ContentFile` (no `content_type`), and `guess_type(".../original")` is `None`, so the object is written with `Content-Type: application/octet-stream`. `<img>` tags still sniff-render it, so the lightbox works, but the stored header does not describe the bytes and any direct navigation to `file_url` would download rather than display. (The thumbnail key `.../thumb.jpg` keeps its extension and is unaffected.)
**Fix:** Include the real extension in the storage key (e.g. `.../original.jpg` / `.../original.pdf`) or pass an explicit `ContentType` write param so the served header matches the authoritative `content_type`.

### WR-03: Persian `count` i18n key uses the wrong plural shape → attachment counts render in English

**Status:** FIXED — `fa/attachments.json` now provides `count_one`/`count_other` (was a bare `count`), so i18next resolves the pluralized key in `fa` instead of falling back to English.
**File:** `frontend/src/i18n/locales/fa/attachments.json:14`, `frontend/src/features/shared/AttachmentIndicator.tsx:48,100`
**Issue:** `AttachmentIndicator` calls `t("attachments:count", { count })`. i18next resolves this to the plural key `count_one` / `count_other`. The English file correctly provides `count_one`/`count_other`; the Persian file provides only a base `count` key, which i18next never matches when a `count` option is passed. The lookup misses in `fa` and falls back to `fallbackLng: "en"`, so Persian users see English text ("1 attachment", "3 attachments") for the count aria-labels/badges — a localization defect in the app's primary locale.
**Fix:** Replace the fa `count` key with proper plural forms, e.g. `"count_one": "{{count}} پیوست"`, `"count_other": "{{count}} پیوست"`.

### WR-04: Lightbox reuses list-query presigned URLs instead of minting fresh ones (contradicts the D-11 comment)

**Status:** FIXED (comment corrected — reviewer's offered alternative). The lightbox is a purely presentational component receiving `images` from the gallery cache; its tests render directly from that prop with no `QueryClientProvider`, so introducing a per-image detail refetch was not a minimal/low-risk change. The misleading "fresh URL per shown image" comment was corrected to describe the real behavior (freshness rides on the gallery query's refetch; an expired URL degrades gracefully to the existing reopen-to-refresh `loadError`). No behavioral regression; expiry recovery already handled.
**File:** `frontend/src/features/shared/AttachmentLightbox.tsx:29-48,112`, `frontend/src/lib/api/useAttachments.ts:78-97`
**Issue:** The lightbox renders `current.file_url` taken from the `useAttachmentsQuery` cache; it never re-fetches per shown image. The component comment claims "The presigned file_url is fetched lazily per shown image (D-11): each mount/navigate uses a fresh URL," which is not what happens — every URL is as old as the last gallery query. With a 600 s presigned expiry (`base.py:229`), a dialog left open past ~10 minutes will surface `loadError` on navigation even though the code was written believing the URL is always fresh. Behavior/documentation mismatch that degrades the "leaked/expired link is not durable" story into an unexpected failure.
**Fix:** Either re-fetch the single attachment (detail endpoint) on index change to mint a fresh `file_url`, or correct the comment and rely on react-query refetch/`staleTime` tuning to keep the cached URLs within expiry.

### WR-05: Inline "Retry" is a no-op in staged (create) mode

**Status:** FIXED — the inline Retry link now renders only when `mode === "immediate"` (where a concrete `target` exists); staged errored rows are re-sent by the parent's `uploadStaged` on dialog re-submit. Regression test `AttachmentUploader.test.tsx` "staged mode hides the inline Retry link on an errored row".
**File:** `frontend/src/features/shared/AttachmentUploader.tsx:331-340`
**Issue:** The per-row error "Retry" link calls `() => target && doUpload(row, target)`. In `mode="staged"` (the create-dialog path) `target` is `undefined` until the parent record is saved, so clicking Retry after a failed staged upload does nothing with no feedback. Errored staged rows are only actually retried by re-submitting the whole dialog (`uploadStaged` re-selects `status === "error"`), so the visible Retry affordance misleads the user.
**Fix:** Hide the inline Retry link when `mode === "staged"` (rely on the parent re-submit), or have staged-mode Retry re-invoke the parent's `uploadStaged` handle.

## Info

### IN-01: Unused i18n keys

**Status:** DEFERRED — cosmetic dead-string cleanup, out of scope for this fix pass (BLOCKER/Warning only). No behavioral impact.
**File:** `frontend/src/i18n/locales/en/attachments.json:6,18` (and fa counterparts)
**Issue:** `addFiles` and `openPdf` are defined in both locales but never referenced (the gallery uses `pdfHint` and `window.open` without a label). Dead translation strings.
**Fix:** Remove the unused keys, or wire `openPdf` as the aria-label on the PDF tile.

### IN-02: `imgLoaded`/`imgError` not reset when the single-attachment summary changes

**Status:** DEFERRED — low-impact edge case (the reviewer notes the row typically remounts on data change). Out of scope for this BLOCKER/Warning fix pass.
**File:** `frontend/src/features/shared/AttachmentIndicator.tsx:44-45,85-111`
**Issue:** The single-thumbnail variant tracks `imgLoaded`/`imgError` in component state but never resets them when `summary[0]` changes (e.g. after an invalidation swaps the sole attachment or refreshes its presigned URL). A previously-errored thumbnail can keep showing `BrokenImageIcon` even after a valid new URL arrives. Low impact because the row typically remounts on data change, but the state is not keyed to the current attachment.
**Fix:** Add `useEffect(() => { setImgLoaded(false); setImgError(false); }, [only?.thumbnail_url])` (or `key={only.id}` on the `<img>`).

---

## Fix Summary (2026-07-17)

Both BLOCKERs and all 5 Warnings fixed; both Info items deferred (cosmetic / low-impact, out of scope for this pass).

| ID | Disposition | Files |
|----|-------------|-------|
| CR-01 | Fixed | `documents/viewsets.py`, `documents/tests/test_methods.py` |
| CR-02 | Fixed | `documents/services.py`, `documents/tests/test_presigned.py` (+ `_attachment_key` from WR-02) |
| WR-01 | Fixed | `documents/validators.py`, `documents/tests/test_validation.py` |
| WR-02 | Fixed | `documents/models.py`, `documents/tests/test_presigned.py` |
| WR-03 | Fixed | `i18n/locales/fa/attachments.json` |
| WR-04 | Fixed (comment corrected) | `features/shared/AttachmentLightbox.tsx` |
| WR-05 | Fixed | `features/shared/AttachmentUploader.tsx` (+ test) |
| IN-01 | Deferred | — |
| IN-02 | Deferred | — |

**Verification after fixes:** backend `pytest -q` → 350 passed (in-container); frontend `vitest run` → 388 passed (49 files) + `tsc --noEmit` clean (in-container). New tests: 2 backend method-guard tests (CR-01), 2 backend served-Content-Type tests (CR-02/WR-02), 1 backend pixel-ceiling test (WR-01), 1 frontend staged-Retry test (WR-05).

**Note on CR-02/WR-02 coupling:** both are fixed through the same `_attachment_key` extension mechanism plus the PDF `ContentFile` re-wrap; the storage-Content-Type test file (`test_presigned.py`) is committed with the CR-02 change and covers both the PDF-forced and image-matching cases.

_Reviewed: 2026-07-17_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
_Fixes applied: 2026-07-17 by Claude (gsd-code-fixer)_
