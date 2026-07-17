---
phase: 07-document-attachments-receipt-storage
plan: 04
subsystem: api
tags: [django, drf, multipart, seaweedfs, s3, presigned, prefetch, owner-scoping, tdd]

# Dependency graph
requires:
  - phase: 07-document-attachments-receipt-storage
    plan: 01
    provides: "Attachment(OwnedModel) model + two nullable CASCADE FKs + XOR CheckConstraint + post_delete on_commit S3 cleanup + querystring_expire=600 + shared conftest"
  - phase: 07-document-attachments-receipt-storage
    plan: 03
    provides: "services.process_upload(*, owner, upload, transaction, cheque) + validators.sniff_and_validate (sniff/size/bomb gate + HEIC→JPEG + thumbnail)"
provides:
  - "AttachmentSerializer — OwnedPrimaryKeyRelatedField targets, write-only file, presigned file_url/thumbnail_url method fields, XOR validate(), create()→services.process_upload"
  - "AttachmentSummarySerializer — lightweight {id, thumbnail_url, content_type} row-indicator embed (no file_url)"
  - "AttachmentViewSet(OwnedModelViewSet) — MultiPartParser/FormParser + filterset_fields[transaction,cheque]; list/create/retrieve/destroy at /api/attachments/"
  - "router.register('attachments', ...) in backend/api/urls.py"
  - "Transaction + Cheque LIST serializers embed a prefetched N+1-free attachments summary (D-09)"
  - "Live-proven presigned SeaweedFS delivery (DOCS-02) + single/cascade S3 cleanup (D-12, A1 fact)"
affects: [07-06-indicator-attachments-dialog, 07-07-wire-inline-attach, 07-08-live-e2e]

# Tech tracking
tech-stack:
  added: []
  patterns: [presigned-SerializerMethodField-from-owner-scoped-queryset, thin-serializer-delegates-to-service, prefetch_related-list-row-summary-no-N+1, structural-owner-check-before-URL-mint, live-SeaweedFS-integration-test-transaction=True]

key-files:
  created:
    - backend/apps/documents/serializers.py
    - backend/apps/documents/viewsets.py
    - backend/apps/documents/tests/test_upload.py
    - backend/apps/documents/tests/test_isolation.py
    - backend/apps/documents/tests/test_presigned.py
    - backend/apps/documents/tests/test_delete.py
    - backend/apps/documents/tests/test_list_summary.py
  modified:
    - backend/api/urls.py
    - backend/apps/accounting/serializers.py
    - backend/apps/accounting/viewsets.py
    - backend/apps/cheques/serializers.py
    - backend/apps/cheques/viewsets.py

key-decisions:
  - "No documents/filters.py — filterset_fields=['transaction','cheque'] on the viewset (CategoryViewSet style) is sufficient; a declared FilterSet would be ceremony (the plan made it optional)"
  - "Shared AttachmentSummarySerializer defined once in documents/serializers.py and imported by both accounting + cheques serializers, so the {id, thumbnail_url, content_type} shape cannot drift (addresses the planner's cross-wave consolidation warning at the backend layer)"
  - "The presigned owner check stays STRUCTURAL: file_url/thumbnail_url are only serialized from the owner-scoped viewset queryset, so a cross-owner id 404s before any URL is minted — no explicit per-field owner assertion needed"

patterns-established:
  - "Presigned delivery via SerializerMethodField returning obj.file.url / obj.thumbnail.url — the project's first object-storage byte-delivery serializer (owner check is structural)"
  - "List-row summary embedded via prefetch_related('attachments') + a read-only nested summary serializer — N+1-free indicator data in the existing list round-trip"
  - "Live-SeaweedFS integration tests marked django_db(transaction=True) so transaction.on_commit S3 cleanup actually fires + an autouse teardown ORM-deletes rows to avoid S3 residue"

requirements-completed: []  # DOCS-01/DOCS-02 stay Pending until the 07-08 live real-Chrome E2E, per every prior Phase-7 plan's precedent

# Metrics
duration: 22min
completed: 2026-07-17
---

# Phase 7 Plan 04: Attachment HTTP Surface Summary

**The multipart `/api/attachments/` API is live and owner-scoped: `AttachmentSerializer` maps owned target FKs + delegates create() to `services.process_upload`, mints short-lived presigned SeaweedFS `file_url`/`thumbnail_url`, and mirrors the exactly-one-target constraint at the API layer; the Transaction + Cheque lists carry an N+1-free attachments summary — all proven against the live stack including a real presigned byte round-trip from `seaweedfs:8333` and cascade S3 cleanup, backend suite 345 green.**

## Performance

- **Duration:** ~22 min
- **Completed:** 2026-07-17
- **Tasks:** 2 (both TDD: RED → GREEN)
- **Files created/modified:** 7 created, 5 modified

## Accomplishments

- **`AttachmentSerializer`** (07-RESEARCH Pattern 2 + Pattern 5): `transaction`/`cheque` via `OwnedPrimaryKeyRelatedField(required=False, allow_null=True)` (cross-owner/unknown id → 400 "does not exist"); write-only `file`; presigned `file_url`/`thumbnail_url` `SerializerMethodField`s; `owner`/`original_filename`/`content_type`/`size_bytes`/`created_at` read-only; `validate()` raises `400 exactly_one_target` on both/neither target (API mirror of the DB CheckConstraint); `create()` pops `file` + `owner` and delegates to `services.process_upload` (no sniff/convert/thumbnail reimplementation).
- **`AttachmentViewSet(OwnedModelViewSet)`**: `MultiPartParser`/`FormParser` + `filterset_fields=["transaction","cheque"]`; owner scoping (404-not-403) + `perform_create(owner=request.user)` inherited; no custom destroy (CASCADE + `post_delete` signal handle cleanup). Routed at `/api/attachments/`.
- **List-row summary (D-09):** a shared `AttachmentSummarySerializer` ({id, thumbnail_url, content_type} — deliberately NO file_url) embedded read-only on the Transaction and Cheque LIST serializers, with `prefetch_related("attachments")` added to `TransactionViewSet.get_queryset()` and a new `ChequeViewSet.get_queryset()` so the indicator's thumbnail+count ride the existing list round-trip N+1-free.
- **15 new tests, all green** (TDD RED→GREEN each task) against the LIVE SeaweedFS stack:
  - `test_upload.py` (5): upload-to-transaction / upload-to-cheque / PDF-to-transaction → 201 with the right content_type + presigned thumbnail_url; both/neither target → 400 exactly_one_target with no row.
  - `test_isolation.py` (3): cross-owner target → 400 (no row); cross-owner retrieve → 404 (not 403, no url in body); list scoped to owner.
  - `test_presigned.py` (2): **LIVE round-trip** — `urllib.request.urlopen(file_url)` fetches the stored JPEG bytes from `seaweedfs:8333` (JPEG SOI marker verified) and both urls carry `X-Amz-Expires=600`; a cross-owner id 404s before any url is minted.
  - `test_delete.py` (2): DELETE → 204 removes the row AND both S3 objects (idempotent second delete no-raise); **parent-Transaction ORM delete cascade removes the row AND the S3 objects — converting research assumption A1 into a proven fact.**
  - `test_list_summary.py` (3): Transaction + Cheque lists embed the attachments summary (correct shape, no file_url) and stay N+1-free under a bounded `django_assert_max_num_queries`.
- **Full backend suite 345 passed** (330 from 07-03 + 15 new); documents suite 34/34; accounting + cheques regression green (additive read-only field).

## Task Commits

1. **Task 1: AttachmentSerializer + AttachmentViewSet + filters + router**
   - `c348814` (test, RED) — failing HTTP upload contract tests (404 no route)
   - `9407374` (feat, GREEN) — serializer + viewset + route (incl. a Rule-1 test-shape fix)
2. **Task 2: Isolation + presigned round-trip + delete/cascade + list-row summary**
   - `0b6920b` (test, RED) — isolation/presigned/delete pass on existing code; list-summary fails (no field)
   - `b20e471` (feat, GREEN) — AttachmentSummarySerializer + Transaction/Cheque list embed + prefetch_related

## Files Created/Modified

- `backend/apps/documents/serializers.py` — `AttachmentSummarySerializer` + `AttachmentSerializer` (owned targets, presigned method fields, XOR validate, create→process_upload)
- `backend/apps/documents/viewsets.py` — `AttachmentViewSet` (MultiPartParser + filterset_fields)
- `backend/api/urls.py` — import + `router.register("attachments", ...)`
- `backend/apps/accounting/serializers.py` + `viewsets.py` — Transaction list embed + `prefetch_related("attachments")`
- `backend/apps/cheques/serializers.py` + `viewsets.py` — Cheque list embed + `get_queryset()` prefetch
- `backend/apps/documents/tests/test_{upload,isolation,presigned,delete,list_summary}.py` — 15 HTTP/isolation/presigned/delete/cascade/summary tests

## Decisions Made

- **No `documents/filters.py`** — `filterset_fields` on the viewset suffices (the plan made the declared FilterSet optional); avoids ceremony.
- **Shared `AttachmentSummarySerializer`** imported by both host serializers so the summary shape is single-sourced at the backend (no cross-app drift).
- Otherwise the plan's `<action>` was followed verbatim (07-RESEARCH Patterns 2/3/5/6).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] test_upload exactly_one_target assertion shape**
- **Found during:** Task 1 (GREEN run)
- **Issue:** The RED test asserted `resp.data["detail"] == "exactly_one_target"`, but DRF wraps a `ValidationError({"detail": "..."})` string value in a list of `ErrorDetail`, so the real body is `{"detail": ["exactly_one_target"]}`. The serializer behavior is correct and matches the plan verbatim; the test's expectation was wrong.
- **Fix:** Assert `str(resp.data["detail"][0]) == "exactly_one_target"`.
- **Files modified:** backend/apps/documents/tests/test_upload.py
- **Verification:** 5/5 test_upload pass.
- **Committed in:** `9407374` (Task 1 GREEN)

---

**Total deviations:** 1 auto-fixed (1 bug, test-only). **Impact:** none on product code — a test-expectation correction; no scope creep.

### Acceptance-grep over-counts (benign, non-deviation)

Same "grep-from-prose" class every prior Phase-7 plan logged — several acceptance greps assumed an exact `== 1` but correct code (docstring citation + import + real usage) yields more. Each load-bearing token is real and test-proven:
- `exactly_one_target` in serializers.py = 2 (docstring + the `raise`); `process_upload` = 2 (docstring + the `create()` call); `MultiPartParser` in viewsets.py = 3 (import + docstring + `parser_classes`); `filterset_fields` = 2 (docstring + attribute); `OwnedPrimaryKeyRelatedField` = 4 (import + docstring + 2 field decls, acceptance wanted ≥2).
- The `>=`-style greps all hit: `"attachments"` in api/urls.py = 1, `prefetch_related('attachments')` in accounting+cheques viewsets = 1 each, `attachments` in accounting+cheques serializers = 3 each, `transaction=True` in test_delete/test_presigned = 3 each. No source was altered to game a count.

## Issues Encountered

None. The isolation/presigned/delete tests passed immediately on the Task-1 implementation (owner scoping + presigned minting were already correct by construction via `OwnedModelViewSet` + the owner-scoped queryset), so Task 2's RED gate was carried solely by the not-yet-implemented list summary — exactly the intended TDD shape.

## Known Stubs

None — every endpoint is fully wired against the running stack. `file_url`/`thumbnail_url` return real presigned SeaweedFS GETs (proven by a live byte round-trip); the list summary returns real prefetched rows.

## Threat Flags

None — no new security surface beyond the plan's `<threat_model>`. T-07-08 (IDOR upload/read), T-07-06 (presigned leak), T-07-02 (exactly-one-target), and T-07-12 (cascade orphan) are all mitigated and test-proven exactly as the register specified.

## User Setup Required

None — no new deps, env vars, or migrations (the model + storage + Pillow were provisioned in 07-01).

## Next Phase Readiness

- **07-06** (Indicator + AttachmentsDialog + delete-confirm) can consume `GET /api/attachments/?transaction=|cheque=` for the gallery and the list-embedded `attachments` summary for the row indicator; `DELETE /api/attachments/{id}/` is live and idempotent.
- **07-07** wires the inline attach + row indicators end-to-end; **07-08** is the final live real-Chrome E2E that flips DOCS-01/DOCS-02 to Complete.
- DOCS-01/DOCS-02 remain Pending in REQUIREMENTS.md — marked Complete only after the 07-08 live pass, per every prior Phase-7 plan's precedent.

## Self-Check: PASSED

- Files verified present: serializers.py, viewsets.py, tests/test_{upload,isolation,presigned,delete,list_summary}.py — all found.
- Commits verified in `git log`: c348814, 9407374, 0b6920b, b20e471 — all found.
- Live-stack verification: documents suite 34/34; accounting+cheques regression green; full backend suite 345/345; live presigned byte round-trip from seaweedfs:8333 + cascade S3 cleanup proven.

---
*Phase: 07-document-attachments-receipt-storage*
*Completed: 2026-07-17*
