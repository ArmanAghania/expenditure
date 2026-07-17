# Phase 7: Document Attachments & Receipt Storage - Context

**Gathered:** 2026-07-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 7 lets a user attach visual proof — receipt/document images and PDFs — to their **transactions** and **cheques**, stored in the already-provisioned self-hosted SeaweedFS S3 object store, with owner-scoped upload / list / view / delete and inline preview.

**In scope:** an Attachment model + upload/list/view/delete API (owner-scoped) against `accounting.Transaction` and `cheques.Cheque`; server-side file-type/size validation; HEIC→JPEG conversion; thumbnails for list display; upload UI (inline in add/edit dialogs **and** post-hoc from the row/detail) on the Transactions and Cheques surfaces; inline lightbox viewing via presigned SeaweedFS URLs.

**Out of scope (own phases / deferred):** OCR / receipt line-item extraction (explicitly deferred — REQUIREMENTS.md §131); attachments on any record type other than transactions and cheques (accounts, categories, recurring items/occurrences, income sources); virus scanning; server-side PDF rasterization/preview. The SeaweedFS backend itself is **already built and live-verified in Phase 1** — this phase consumes it, it does not stand it up (DOCS-02 infra is done; this phase proves it end-to-end through a real feature).
</domain>

<decisions>
## Implementation Decisions

### Attachment model & cardinality
- **D-01:** Many attachments per record (multi-photo / multi-page receipts). Each attachment belongs to **exactly one** record — no shared or cross-linked images.
- **D-02:** An attachment links to **either** a `Transaction` **or** a `Cheque` — the two DOCS-01 targets only. The link mechanism (polymorphic `GenericForeignKey` vs. two nullable FKs vs. per-target rows) is a **research decision** (ARCHITECTURE.md §69 notes "generic relation or explicit FKs"), but whatever is chosen MUST structurally enforce exactly-one-target and reject a record owned by a different user.
- **D-03:** `Attachment` is an `OwnedModel` (owner FK + scoped manager, per the project's row-level multi-tenancy). Upload sets `owner = request.user`; the target transaction/cheque must be owned by the same user — validate on write, mirroring Phase 4's `OwnedPrimaryKeyRelatedField` cross-owner-write guard. Cross-owner access returns **404-not-403** like every other owned resource.

### Accepted file types & processing
- **D-04:** Accept images (JPG / PNG / WebP) **and** PDF. Reject any other type with a clear validation error (validate by real content sniffing, not just extension/client MIME).
- **D-05:** HEIC is accepted and **auto-converted to JPEG server-side on upload** (via `pillow-heif` / libheif) so default-iPhone photos "just work" — a real concern for the Iranian iPhone-heavy user base.
- **D-06:** ~**10 MB** per-file cap, enforced **server-side** (raise/lower Django's `DATA_UPLOAD_MAX_MEMORY_SIZE` / `FILE_UPLOAD_MAX_MEMORY_SIZE` — currently unset, so Django defaults apply) **and** pre-checked client-side. Persist original filename, content-type, and byte size on the model.
- **D-07:** Generate a **server-side thumbnail** for image attachments for list display (never ship a full ~10 MB image as a list thumbnail). PDFs use a generic PDF icon in v1 (no server-side PDF rasterization). Whether HEIC-convert + thumbnail run **synchronously on upload** or via a **Celery task** (ARCHITECTURE.md §188 already anticipates `process_uploaded_document(document_id)`) is a research decision — **lean synchronous for simplicity** unless it makes the upload response too slow; the Celery topology already exists if async is chosen.

### Upload UX
- **D-08:** Attach from **both** entry points: inline in the add/edit **Transaction** and **Cheque** dialogs, **and** post-hoc from the existing row/detail. A receipt-first user attaches while creating; an already-saved record can gain a receipt without a full edit round-trip.
- **D-09:** Show a small **thumbnail** in the Transactions and Cheques lists when an attachment exists (a count / paperclip badge when there are several). Distinct loading / error / empty states per the established prior-phase convention.

### Viewing & delivery
- **D-10:** Tap a thumbnail → full-size **inline lightbox** preview. PDFs open in a new browser tab.
- **D-11:** Bytes are served via **short-lived presigned SeaweedFS URLs** (`querystring_auth: True` is already enabled in `STORAGES`). The browser fetches the file **directly from SeaweedFS**; Django never proxies the file body — it only mints the presigned URL **after an owner check**. Presigned-URL expiry is a short window (research to pick, ~5–15 min) — long enough to view, short enough not to become a durable public link.

### Deletion & lifecycle
- **D-12:** Deleting a transaction/cheque **cascade-deletes its attachments and removes the underlying S3 objects** (no orphaned storage); deleting a single attachment removes its S3 object too. Mechanism (`post_delete` signal vs. `django-cleanup`) is a research decision, but it MUST be idempotent and MUST NOT fail the DB delete if the S3 object is already gone.

### Claude's Discretion
- Exact link mechanism (GFK vs. nullable FKs vs. per-target), sync-vs-Celery for HEIC-convert/thumbnail, presigned-URL expiry window, and thumbnail dimensions are all left to research/planning **within the constraints above**.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/ROADMAP.md` § "Phase 7: Document Attachments & Receipt Storage" — goal, depends-on (Phase 4, Phase 6), 3 success criteria
- `.planning/REQUIREMENTS.md` — DOCS-01, DOCS-02 (and §131: OCR explicitly out of scope)
- `.planning/PROJECT.md` — Key Decisions row: object storage = SeaweedFS (Apache-2.0, S3-gateway), explicitly **not** MinIO

### Architecture & stack
- `.planning/research/ARCHITECTURE.md` §49, §69, §97 (dedicated `documents` app: "Attachment model + S3-compatible storage config"), §188 (`process_uploaded_document` post-processing task), §265, §407 — object-storage topology and the intended documents-app shape
- `.planning/research/STACK.md` — SeaweedFS finalization (image tag pinned in Phase 1)
- `.planning/research/PITFALLS.md` — Pitfall 9 (storage bootstrap must be automated, already closed by `bootstrap_storage`)
- `.planning/research/SUMMARY.md` — object-storage rationale

### Live infrastructure already in place (read the real code, don't re-derive)
- `backend/config/settings/base.py` — `STORAGES["default"]` S3Storage block (SeaweedFS endpoint, `signature_version: s3v4`, `addressing_style: path`, `querystring_auth: True` → presigned URLs enabled)
- `backend/apps/core/management/commands/bootstrap_storage.py` — idempotent bucket creation, chained into the `migrate` Compose service
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **SeaweedFS S3Storage** (`STORAGES["default"]`): fully configured and live-verified in Phase 1; presigned URLs already enabled (`querystring_auth: True`) — D-11 needs no config change.
- **`bootstrap_storage` command**: bucket already auto-created on cold start; no new infra bootstrapping needed.
- **`OwnedModel` / `OwnedModelViewSet` / `IsOwner`** (`backend/apps/core/`): the mandatory base for the owner-scoped Attachment model + viewset (D-03).
- **`OwnedPrimaryKeyRelatedField`** (Phase 4, `apps/accounting`): the exact pattern for rejecting a cross-owner FK write on the target transaction/cheque (D-03).
- **`ProtectedErrorDestroyMixin` / 409 conventions** (Phase 4): reuse for delete-path error mapping if needed.
- **`AddTransactionDialog`** (`frontend/src/features/transactions/`) and **`AddChequeDialog`** (`frontend/src/features/cheques/`): the inline attach insertion points (D-08); their file-input + validation conventions and the `amountPatternFor`-style client validation precedent.
- **TanStack Query invalidation** (`invalidateLedger`, Phase 4/6 hooks): the attachment mutations invalidate the relevant `["transactions"]` / `["cheques"]` keys so list thumbnails refresh.

### Established Patterns
- Owner-scoped viewsets return **404-not-403** cross-owner (structural, by queryset scoping).
- **Celery task routing topology** already exists (`CELERY_TASK_ROUTES`) — if D-07 goes async, add a task, don't invent routing.
- **Docker rebuild discipline (Phase 6 lesson):** a new Python dep like `pillow-heif` must be added to `requirements/base.txt` AND baked into the backend/celery images via `docker compose build` + `up -d --force-recreate`; new migrations must be applied to the running dev DB. The running containers do NOT pick up new deps/migrations automatically.

### Integration Points
- New Django app (`documents` per ARCHITECTURE.md §97, or `attachments`) holding the Attachment model, serializer, viewset, and (optional) `process_uploaded_document` task.
- Model FK/GFK to `accounting.Transaction` + `cheques.Cheque`.
- Frontend attach controls added to the Transactions and Cheques features (dialogs + row/detail); a shared attachment upload/preview component is likely (mirrors how `MarkCashedPaidDialog` was shared across cheque + occurrence surfaces in Phase 6).
</code_context>

<specifics>
## Specific Ideas

- **HEIC support is a deliberate, explicit requirement** (D-05) — the user chose auto-conversion over rejection specifically so default-iPhone photos upload without friction.
- **Presigned-direct-from-SeaweedFS** (D-11) was chosen over proxying bytes through Django for efficiency; Django's role is limited to an owner check + minting the presigned URL.
- Multi-attachment per record (D-01) is intended for real receipts — several photos of one purchase, or a multi-page invoice.
</specifics>

<deferred>
## Deferred Ideas

- **Receipt OCR / line-item extraction** — explicitly out of scope (REQUIREMENTS.md §131); Persian-script OCR is not a solved problem and image storage alone covers most practical value.
- **Virus scanning of uploads** — ARCHITECTURE.md §188 muses "virus-scan/whatever"; treat as optional future hardening, not v1.
- **Attachments on other record types** (accounts, recurring items/occurrences directly, income sources) — only transactions + cheques are in scope; a recurring occurrence gains attachments indirectly via the Transaction it creates when paid.
- **Server-side PDF thumbnail rasterization** — v1 shows a generic PDF icon; rendering a PDF's first page as a thumbnail is a future nicety.

None of the above blocks Phase 7.
</deferred>

---

*Phase: 7-document-attachments-receipt-storage*
*Context gathered: 2026-07-17*
