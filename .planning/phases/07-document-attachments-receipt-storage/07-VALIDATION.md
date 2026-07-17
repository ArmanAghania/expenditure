---
phase: 7
slug: 07-document-attachments-receipt-storage
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-07-17
---

# Phase 7 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Seeded from 07-RESEARCH.md "## Validation Architecture" (live-verified). The Per-Task Verification Map is finalized by the planner (task IDs) and the nyquist auditor.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Backend: pytest + DRF `APIClient` (existing `apps/*/tests/`). Frontend: Vitest + Testing Library (existing `*.test.tsx`). |
| **Config file** | Backend: `config.settings.dev` (pytest config in place). Frontend: `vite.config.ts`. |
| **Quick run command** | `docker compose exec -T backend python -m pytest apps/documents/tests/ -x` |
| **Full suite command** | `docker compose exec -T backend pytest` + `docker compose exec -T frontend npx vitest run` |
| **Estimated runtime** | ~25s backend + ~50s frontend |

---

## Sampling Rate

- **After every task commit:** Run `docker compose exec -T backend python -m pytest apps/documents/tests/ -x`
- **After every plan wave:** Full backend suite + `apps/accounting`/`apps/cheques` (list-serializer changes) + full frontend suite
- **Before `/gsd-verify-work`:** Full suite green + a genuine live real-Chrome E2E (real browser upload of a real HEIC + PDF to a transaction and a cheque, presigned view, delete, cascade) per prior-phase live-verification precedent
- **Max feedback latency:** ~30 seconds (quick), ~90 seconds (full)

---

## Per-Task Verification Map

> Populated with task IDs by the planner. The Requirement → Test map below is the authoritative load-bearing coverage contract; each row must map to at least one task's `<automated>` verify.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| _TBD (planner)_ | — | — | DOCS-01 | T-07-* | see Security Domain in RESEARCH | integration | see map below | ❌ W0 | ⬜ pending |

### Requirement → Test Map (load-bearing truths — from RESEARCH §Validation Architecture)

| Req | Behavior | Test |
|-----|----------|------|
| DOCS-01 | Upload image → attach to owner's transaction → 201, row created, thumbnail set | `apps/documents/tests/test_upload.py::test_upload_to_transaction` |
| DOCS-01 | Upload image → attach to owner's cheque → 201 | `test_upload.py::test_upload_to_cheque` |
| DOCS-01 | Cross-owner target id rejected → 400 "does not exist", no row | `test_isolation.py::test_cross_owner_target_rejected` |
| DOCS-01 | Cross-owner read of an attachment → 404 (not 403) | `test_isolation.py::test_cross_owner_read_404` |
| DOCS-01 | Exactly-one-target invariant: both/neither set → 400 (API) + IntegrityError (DB CheckConstraint) | `test_invariant.py` |
| DOCS-01 | Type rejection: SVG/txt/spoofed by content → 400 `unsupported_type` | `test_validation.py::test_rejects_non_image_pdf` |
| DOCS-01 | Size rejection: >10 MB → 400 `file_too_large` | `test_validation.py::test_rejects_oversize` |
| DOCS-01 | HEIC upload converts → stored `content_type=image/jpeg`, thumbnail present, decodes as JPEG | `test_heic.py::test_heic_converts_to_jpeg` |
| DOCS-01 | EXIF-rotated image → thumbnail orientation corrected | `test_thumbnail.py::test_exif_transpose` |
| DOCS-02 | Presigned URL: owner gets a signed GET that fetches bytes from SeaweedFS with a short expiry | `test_presigned.py::test_owner_presigned_roundtrip` |
| DOCS-02 | Presigned URL never minted for a non-owned row (404 before serialize) | `test_presigned.py::test_no_cross_owner_url` |
| DOCS-01 | Delete attachment → row gone AND S3 object gone (idempotent) | `test_delete.py::test_delete_removes_s3` |
| DOCS-01 | Cascade: delete parent transaction/cheque → attachment rows AND S3 objects gone (proves A1) | `test_delete.py::test_cascade_removes_s3` |
| DOCS-01 | Frontend: FormData upload sent WITHOUT `Content-Type` header; success invalidates host list key | `useAttachments.test.ts` |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `apps/documents/tests/__init__.py` + `conftest.py` — two users; a transaction + cheque per user; sample bytes for JPEG/PNG/WebP/HEIC/PDF/SVG (generate HEIC via `pillow_heif` at test time)
- [ ] `apps/documents/tests/{test_upload,test_isolation,test_invariant,test_validation,test_heic,test_thumbnail,test_presigned,test_delete}.py` — per the map above
- [ ] Frontend `useAttachments.test.ts` — asserts no `Content-Type` header on the FormData request + correct invalidation
- [ ] Framework install: none new (pytest + vitest present); Pillow + pillow-heif must be baked into the backend + celery images before tests run (Phase-6 rebuild lesson)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Real HEIC + PDF upload → presigned lightbox view → delete → cascade, in a real browser | DOCS-01, DOCS-02 | Full multipart→S3→presigned→browser-render loop can't be fully proven by API tests alone (prior-phase live-verification standing rule) | Phase-gate live real-Chrome E2E against the running stack: upload a real iPhone HEIC + a PDF to a transaction and a cheque, view via presigned lightbox, delete one, delete a parent record and confirm its attachments + S3 objects are gone; delete throwaway data |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 90s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
