# Phase 7: Document Attachments & Receipt Storage - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-17
**Phase:** 7-document-attachments-receipt-storage
**Areas discussed:** Cardinality & linkage, Accepted file types, Upload placement (UX), Viewing experience

---

## Cardinality & linkage

| Option | Description | Selected |
|--------|-------------|----------|
| Many per record, each tied to one | Multiple attachments per transaction/cheque; each attachment belongs to exactly one record; no shared images | ✓ |
| Exactly one per record | At most a single attached image per record | |
| Many per record, shareable across records | Same image linkable to both a transaction and its cheque (join table) | |

**User's choice:** Many per record, each tied to one.
**Notes:** Covers multi-photo / multi-page receipts with the simplest model. Link mechanism (GFK vs. nullable FKs) left to research; must enforce exactly-one-target + owner-consistency.

---

## Accepted file types

| Option | Description | Selected |
|--------|-------------|----------|
| Images + PDF, auto-convert HEIC, ~10MB | JPG/PNG/WebP + PDF; HEIC→JPEG server-side; ~10MB cap | ✓ |
| Images + PDF, reject HEIC | Same but reject HEIC with a clear message (no libheif dep) | |
| Images only, auto-convert HEIC | No PDF support | |

**User's choice:** Images + PDF, auto-convert HEIC, ~10MB cap.
**Notes:** HEIC conversion chosen deliberately for the Iranian iPhone-heavy user base so default photos upload without friction. PDF covers e-receipts/statements.

---

## Upload placement (UX)

| Option | Description | Selected |
|--------|-------------|----------|
| Both inline + post-hoc, thumbnail in list | Attach during add/edit AND from the saved row/detail; thumbnail (paperclip when multiple) in list | ✓ |
| Inline during add/edit only | Only in the add/edit dialog | |
| Post-hoc only, from the row/detail | Lean forms; attach as a separate action | |

**User's choice:** Both inline + post-hoc, thumbnail in list.
**Notes:** Supports both a receipt-first workflow and adding a receipt to an already-saved record without a full edit.

---

## Viewing experience

| Option | Description | Selected |
|--------|-------------|----------|
| Inline lightbox via presigned URLs | Tap thumbnail → full-size lightbox; presigned SeaweedFS URLs (direct from storage); PDF opens in new tab | ✓ |
| Download link only, presigned URLs | No in-app preview | |
| Inline lightbox, proxied through Django | Preview but stream bytes through an owner-checked Django endpoint | |

**User's choice:** Inline lightbox via presigned URLs.
**Notes:** `querystring_auth: True` already enabled in `STORAGES`, so presigned direct-from-SeaweedFS needs no config change; Django only owner-checks + mints the URL. Expiry window (~5–15 min) left to research.

## Claude's Discretion

- Exact attachment→target link mechanism (GenericForeignKey vs. two nullable FKs vs. per-target rows).
- Whether HEIC conversion + thumbnail generation run synchronously on upload or via a Celery `process_uploaded_document` task (leaning sync for simplicity).
- Presigned-URL expiry window and thumbnail dimensions.
- `post_delete` signal vs. `django-cleanup` for S3-object cleanup on delete.

## Deferred Ideas

- Receipt OCR / line-item extraction — out of scope (REQUIREMENTS.md §131).
- Virus scanning of uploads — optional future hardening.
- Attachments on non-transaction/cheque record types — out of scope.
- Server-side PDF thumbnail rasterization — v1 uses a generic PDF icon.
