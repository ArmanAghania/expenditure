---
phase: 07-document-attachments-receipt-storage
verified: 2026-07-17T12:30:00Z
status: passed
score: 3/3 success criteria verified (all plan must-haves verified)
overrides_applied: 0
security_fixes_confirmed:
  CR-01: "AttachmentViewSet.http_method_names = [get,post,delete,head,options] — PUT/PATCH removed; test_methods.py::test_put_not_allowed / test_patch_not_allowed PASS (405, bytes/metadata untouched)"
  CR-02: "PDF branch writes ContentFile + _attachment_key preserves .pdf ext -> served application/pdf regardless of client MIME; test_presigned.py::test_pdf_served_with_server_forced_content_type PASS (poison text/html upload served application/pdf)"
  WR-01: "validators.sniff_and_validate explicit header dim check > HARD_PIXEL_CAP (50MP); test_rejects_pixel_grid_over_ceiling PASS"
  WR-02: "_attachment_key carries server ext; test_image_served_with_matching_content_type PASS (image/jpeg)"
  WR-03: "fa/attachments.json now count_one/count_other (was bare count)"
  WR-04: "AttachmentLightbox comment corrected; degrades gracefully on expiry"
  WR-05: "inline Retry renders only when mode === 'immediate'"
suites:
  backend_documents_accounting_cheques: "182 passed (in-container pytest)"
  frontend_vitest: "389 passed, 49 files (in-container)"
  frontend_tsc: "clean, exit 0 (in-container)"
  security_regression: "7 passed (test_methods + test_presigned + pixel-ceiling)"
gaps: []
---

# Phase 7: Document Attachments & Receipt Storage — Verification Report

**Phase Goal:** Users can attach visual proof (receipts/documents) to their financial records, backed by self-hosted object storage.
**Verified:** 2026-07-17
**Status:** passed
**Re-verification:** No — initial verification (post code-review-fix)

## Goal Achievement

### Success Criteria (ROADMAP contract)

| # | Criterion | Status | Evidence |
| --- | --- | --- | --- |
| 1 | User can upload a receipt/document image and attach it to a transaction | ✓ VERIFIED | `test_upload.py::test_upload_to_transaction` (201, `att.transaction_id` set, `cheque_id` None) PASS; frontend `AddTransactionDialog.tsx:345` fires `uploaderRef.uploadStaged({type:"transaction", id})` after parent POST; staged + immediate `AttachmentUploader` mounted (lines 619/626). Live real-Chrome E2E ran (07-08). |
| 2 | User can upload a receipt/document image and attach it to a cheque | ✓ VERIFIED | `test_upload.py::test_upload_to_cheque` (201, `att.cheque_id` set, `transaction_id` None) PASS; frontend `AddChequeDialog.tsx:260` fires `uploadStaged({type:"cheque", id})`; uploader mounted (lines 463/470). |
| 3 | Uploaded images stored via self-hosted S3-compatible object store (SeaweedFS, not MinIO) in Docker Compose | ✓ VERIFIED | `STORAGES.default.BACKEND = storages.backends.s3.S3Storage`, `endpoint_url http://seaweedfs:8333`, `querystring_expire 600` (base.py:214-232). `docker-compose.yml:27` = `chrislusf/seaweedfs:4.39` (no MinIO). `test_presigned.py::test_owner_presigned_roundtrip` does a **live** `urllib.urlopen(file_url)` against seaweedfs:8333, asserts `X-Amz-Expires=600` and JPEG SOI bytes — PASS. FileField stores only the S3 key; bytes never in Postgres. |

**Score:** 3/3 success criteria verified

### Plan Must-Haves (all 8 plans)

| Plan | Focus | Status | Evidence |
| --- | --- | --- | --- |
| 07-01 | Model + signals + settings + heic opener | ✓ VERIFIED | `Attachment(OwnedModel)` two nullable CASCADE FKs + `attachment_exactly_one_target` CheckConstraint (models.py:42-74); `_delete_s3_objects` uses `db_tx.on_commit` (signals.py:37); `apps.py ready()` calls `register_heif_opener()` + imports signals; migration `0001_initial.py` present + table live (182 tests run against DB); `querystring_expire:600`; `pillow==12.3.0` + `pillow-heif==1.4.0` pinned. UUID per-owner keys, no client filename (`_attachment_key`). |
| 07-02 | apiFetch FormData fix + hooks + i18n | ✓ VERIFIED | `client.ts:42` `if (!(init.body instanceof FormData))` guard; `useAttachments.ts` double invalidation (hostListKey + targetKey, lines 74-75); `useUploadAttachment`/`useDeleteAttachment`/`useAttachmentsQuery` present; en+fa attachments namespaces present. |
| 07-03 | Validators + process_upload | ✓ VERIFIED | `sniff_and_validate` = size cap FIRST, `%PDF-` magic, Pillow verify, ALLOWED_IMAGE_FORMATS gate, explicit `HARD_PIXEL_CAP` dim check; `process_upload` exif_transpose + convert RGB + JPEG + thumbnail; `test_heic.py`/`test_thumbnail.py`/`test_validation.py` PASS. |
| 07-04 | Serializer + viewset + routing + list summary | ✓ VERIFIED | `OwnedPrimaryKeyRelatedField` targets, write-only file, presigned SerializerMethodFields, XOR `validate()`, `create()→process_upload`; `AttachmentViewSet` MultiPartParser + filterset; `router.register("attachments", ...)`; accounting+cheques viewsets `prefetch_related("attachments")` + `AttachmentSummarySerializer`. Isolation/presigned/delete/cascade tests PASS. |
| 07-05 | Uploader + gallery + lightbox | ✓ VERIFIED | `AttachmentUploader.tsx` staged/immediate modes + client pre-validation + per-file status; `AttachmentGallery.tsx` (image→lightbox, PDF→`window.open`); `AttachmentLightbox.tsx` MUI Dialog/Backdrop. Vitest green. |
| 07-06 | Indicator + dialog + delete-confirm | ✓ VERIFIED | `AttachmentIndicator.tsx` four states → opens `AttachmentsDialog`; `AttachmentsDialog.tsx` gallery + immediate uploader; `DeleteAttachmentConfirm.tsx` Destructive-red + `useDeleteAttachment`. |
| 07-07 | Wire into add-dialogs + list rows | ✓ VERIFIED | `AddTransactionDialog`/`AddChequeDialog` staged (create) + immediate (edit) uploaders firing `uploadStaged(newId)` after save; `TransactionsPage.tsx:307` + `ChequesPage.tsx:251` mount `AttachmentIndicator` from row summary. |
| 07-08 | Full-suite gate + live E2E + REQUIREMENTS flip | ✓ VERIFIED | Suites green (see below); live real-Chrome E2E ran per SUMMARY; DOCS-01/DOCS-02 flipped to Complete in REQUIREMENTS.md (lines 98-99, 176-177). |

### Security Fixes (07-REVIEW.md) — Confirmed Present in Code, Not Regressed

| ID | Fix | Status | Evidence |
| --- | --- | --- | --- |
| CR-01 | PUT/PATCH bypass of upload pipeline | ✓ CONFIRMED | `viewsets.py:36` `http_method_names = ["get","post","delete","head","options"]`; `test_methods.py::test_put_not_allowed` / `test_patch_not_allowed` PASS (405). |
| CR-02 | PDF served with client-controlled Content-Type | ✓ CONFIRMED | `services.py:60-68` re-wraps bytes in `ContentFile` (no `.content_type`); `_attachment_key` preserves `.pdf` ext → forces `application/pdf`. `test_pdf_served_with_server_forced_content_type` uploads `%PDF-`/`text/html` poison, asserts served `application/pdf` — PASS. |
| WR-01 | Decompression-bomb ceiling | ✓ CONFIRMED | `validators.py:73` explicit `img.width*img.height > HARD_PIXEL_CAP` (50MP) pre-decode; `test_rejects_pixel_grid_over_ceiling` (64MP) PASS. |
| WR-02 | Object stored no extension | ✓ CONFIRMED | `_attachment_key` carries ext; `test_image_served_with_matching_content_type` → `image/jpeg` PASS. |
| WR-03 | fa plural key | ✓ CONFIRMED | `fa/attachments.json:14-15` `count_one`/`count_other`. |
| WR-04 | Lightbox stale-URL comment | ✓ CONFIRMED | Comment corrected; graceful `loadError` degradation retained. |
| WR-05 | Staged Retry no-op | ✓ CONFIRMED | `AttachmentUploader.tsx:336` `row.status === "error" && mode === "immediate"`. |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Docs/accounting/cheques suite | `docker compose exec -T backend pytest apps/documents apps/accounting apps/cheques -q` | 182 passed | ✓ PASS |
| Security regressions | `pytest test_methods.py test_presigned.py ...pixel_grid...` | 7 passed | ✓ PASS |
| Frontend suite | `docker compose exec -T frontend npx vitest run` | 389 passed / 49 files | ✓ PASS |
| Type check | `docker compose exec -T frontend npx tsc --noEmit` | exit 0, clean | ✓ PASS |
| Live SeaweedFS roundtrip | `test_owner_presigned_roundtrip` (urlopen seaweedfs:8333) | bytes fetched, JPEG SOI, expires=600 | ✓ PASS |
| Stack health | `docker compose ps` | backend/frontend/seaweedfs/db/valkey/celery all healthy | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| DOCS-01 | 07-01/03/04/08 | Upload receipt/document image, attach to transaction or cheque | ✓ SATISFIED | test_upload_to_transaction + test_upload_to_cheque PASS; full frontend attach flow wired; live E2E. REQUIREMENTS.md marks Complete (Plan 07-08). |
| DOCS-02 | 07-01/04/08 | Stored via self-hosted S3-compatible store (not MinIO) in Docker Compose | ✓ SATISFIED | S3Storage → seaweedfs:8333; live presigned roundtrip; compose runs chrislusf/seaweedfs (not MinIO). REQUIREMENTS.md marks Complete. |

No orphaned requirements: REQUIREMENTS.md maps only DOCS-01/DOCS-02 to Phase 7, both claimed by plan frontmatter.

### Anti-Patterns Found

None blocking. The only remaining review items (IN-01 unused i18n keys, IN-02 indicator state not reset) were explicitly deferred as cosmetic/low-impact and do not affect goal achievement.

### Data-Flow Trace (Level 4)

- List-row indicator: `TransactionViewSet`/`ChequeViewSet` `prefetch_related("attachments")` → `AttachmentSummarySerializer` (id, thumbnail_url, content_type) → `AttachmentIndicator` renders from `row.attachments`. Real data, N+1-free. ✓ FLOWING
- Presigned URLs: `get_file_url`/`get_thumbnail_url` → `obj.file.url` minted from owner-scoped queryset → live SeaweedFS GET. ✓ FLOWING (proven by live roundtrip test)
- File bytes: `FileField` on `S3Storage` → object store only; DB holds key + metadata columns. No bytes in Postgres. ✓ FLOWING

### Human Verification Required

None outstanding. The visual/UX loop (upload → HEIC-as-JPEG thumbnail → presigned lightbox → PDF new-tab → delete → parent cascade) was covered by the phase's own live real-Chrome E2E (07-08). The post-review fixes are backend hardening (CR-01/CR-02/WR-01/WR-02) covered by new regression tests, plus two frontend changes (WR-03 fa plural, WR-05 staged Retry visibility) covered by passing unit tests.

### Gaps Summary

No gaps. All three ROADMAP success criteria are genuinely TRUE in the code and against the running stack. All 8 plans' must-haves are verified. Both security BLOCKERs (CR-01 PUT/PATCH bypass, CR-02 PDF Content-Type) and all 5 warnings from 07-REVIEW.md landed in the code and are backed by passing regression tests — no regressions. Backend 182 / frontend 389 / tsc clean / 7 security tests all green in-container.

---

_Verified: 2026-07-17_
_Verifier: Claude (gsd-verifier)_
