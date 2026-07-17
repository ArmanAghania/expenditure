---
phase: 07-document-attachments-receipt-storage
plan: 01
subsystem: database
tags: [django, pillow, pillow-heif, seaweedfs, s3, attachments, checkconstraint, signals, docker]

# Dependency graph
requires:
  - phase: 01-infrastructure
    provides: SeaweedFS S3Storage (STORAGES default, querystring_auth) + bootstrap_storage bucket
  - phase: 03-accounts-categories
    provides: OwnedModel / OwnedModelAdmin base + Account/Category
  - phase: 04-transactions
    provides: accounting.Transaction (attachment target #1)
  - phase: 06-cheques
    provides: cheques.Cheque (attachment target #2)
provides:
  - "apps.documents Django app (registered; ready() registers HEIC opener + post_delete signal)"
  - "Attachment(OwnedModel) — two nullable CASCADE FKs (transaction, cheque) + attachment_exactly_one_target XOR CheckConstraint + UUID owner-partitioned S3 keys + file/thumbnail/original_filename/content_type/size_bytes"
  - "documents_attachment table migrated on the live dev DB"
  - "post_delete → transaction.on_commit idempotent S3-object cleanup"
  - "querystring_expire=600 presigned-URL default (D-11)"
  - "pillow==12.3.0 + pillow-heif==1.4.0 baked into backend + celery images"
  - "shared Phase-7 conftest (two users, per-user txn+cheque, JPEG/PNG/WebP/HEIC/PDF/SVG sample-byte factories)"
affects: [07-03-validators-process_upload, 07-04-serializers-viewset-api, 07-08-live-e2e]

# Tech tracking
tech-stack:
  added: [pillow==12.3.0, pillow-heif==1.4.0]
  patterns: [two-nullable-FK-XOR-CheckConstraint over GenericForeignKey, UUID owner-partitioned S3 keys, post_delete+on_commit idempotent storage cleanup, apt-free HEIC via bundled-libheif wheel]

key-files:
  created:
    - backend/apps/documents/apps.py
    - backend/apps/documents/models.py
    - backend/apps/documents/signals.py
    - backend/apps/documents/admin.py
    - backend/apps/documents/migrations/0001_initial.py
    - backend/apps/documents/tests/conftest.py
    - backend/apps/documents/tests/test_invariant.py
  modified:
    - backend/requirements/base.txt
    - backend/config/settings/base.py

key-decisions:
  - "Two nullable CASCADE FKs + DB CheckConstraint (D-02) — chosen over GenericForeignKey to keep DB referential integrity, DB CASCADE (D-12), and reuse OwnedPrimaryKeyRelatedField"
  - "UUID per-owner S3 keys never using the client filename (T-07-05 path-traversal defense); original name kept only as metadata"
  - "querystring_expire via the STORAGES OPTIONS key, not the deprecated top-level alias (D-11)"
  - "No Dockerfile/apt change — pillow-heif manylinux wheel bundles libheif/libde265/libx265"

patterns-established:
  - "XOR CheckConstraint on two nullable FKs to enforce exactly-one-target at the DB layer"
  - "post_delete signal deferring S3 cleanup to transaction.on_commit, idempotent + never fails the committed delete"
  - "Shared per-phase conftest with content-based sample-byte upload factories"

requirements-completed: []  # DOCS-01/DOCS-02 stay Pending until the 07-08 live E2E, per prior-phase precedent

# Metrics
duration: 24min
completed: 2026-07-17
---

# Phase 7 Plan 01: Backend Foundation Summary

**Attachment(OwnedModel) with a two-nullable-CASCADE-FK XOR CheckConstraint, UUID owner-partitioned S3 keys, and a post_delete on_commit S3-cleanup signal — plus pillow/pillow-heif baked into the backend+celery images and the documents_attachment table migrated on the live dev DB.**

## Performance

- **Duration:** ~24 min
- **Completed:** 2026-07-17
- **Tasks:** 2
- **Files created/modified:** 10 (8 created, 2 modified)

## Accomplishments
- `apps.documents` registered; `ready()` calls `register_heif_opener()` (HEIC → Pillow can `Image.open`) then imports signals — `manage.py check` clean against the running stack.
- `Attachment` model: `transaction`/`cheque` nullable `CASCADE` FKs + `attachment_exactly_one_target` CheckConstraint (both-set / neither-set rejected at the DB), UUID `attachments/{owner_id}/{uuid}/...` keys, `file`/`thumbnail` FileFields (auto-using SeaweedFS), and `original_filename`/`content_type`/`size_bytes` metadata.
- `0001_initial` migration generated and applied to the live dev DB — `documents_attachment` confirmed present via `connection.introspection`.
- `post_delete` signal schedules idempotent S3 object deletion on `transaction.on_commit` (D-12) — never blocks the DB delete.
- `pillow==12.3.0` + `pillow-heif==1.4.0` pinned; backend/celery-worker/celery-beat images rebuilt; `import PIL, pillow_heif` verified in the running backend **and** celery-worker containers (no apt/Dockerfile change).
- `querystring_expire: 600` tightens presigned-URL lifetime (D-11).
- Shared Phase-7 conftest with two users, a Transaction + Cheque per user, and JPEG/PNG/WebP/HEIC/PDF/SVG sample-byte factories; 7 invariant tests green; full backend suite 318 passed.

## Task Commits

1. **Task 1: Pin pillow/pillow-heif, register documents app, tighten presigned expiry, rebuild images** — `37a2d74` (feat)
2. **Task 2: Attachment model + XOR CheckConstraint + UUID keys + post_delete signal + admin + migration + conftest + invariant test** — `9de2bb4` (feat, tdd)

## Files Created/Modified
- `backend/requirements/base.txt` — added pillow + pillow-heif pins (with apt-free rationale comment)
- `backend/config/settings/base.py` — `apps.documents` in INSTALLED_APPS; `querystring_expire: 600` in STORAGES default OPTIONS
- `backend/apps/documents/apps.py` — `ready()` registers HEIC opener + imports signals
- `backend/apps/documents/models.py` — Attachment model (XOR constraint, UUID keys, metadata, indexes)
- `backend/apps/documents/signals.py` — post_delete → on_commit idempotent S3 cleanup
- `backend/apps/documents/admin.py` — AttachmentAdmin(OwnedModelAdmin) on admin_site
- `backend/apps/documents/migrations/0001_initial.py` — Attachment table
- `backend/apps/documents/tests/conftest.py` — shared phase fixtures + sample-byte factories
- `backend/apps/documents/tests/test_invariant.py` — 7 DB-level invariant/cascade tests

## Decisions Made
None beyond the plan — all locked D-01..D-12 choices followed as specified.

## Deviations from Plan

**None requiring code changes.** Two notes on acceptance-grep proxies (same "grep count from legit code/prose" class prior phases logged, e.g. 06-01/06-03):

- Several acceptance greps assumed an exact `== 1` count but correct code yields more, and the underlying must-have is genuinely satisfied and independently verified:
  - `register_heif_opener` in apps.py = 2 (the `import` line **and** the `()` call — both required).
  - `on_commit` in signals.py = 2 (docstring reference + the actual `db_tx.on_commit(_cleanup)` call).
  - `original_filename` in models.py = 3 (field declaration + `__str__` usage + docstring).
  - `uuid4` = 2 (both `_attachment_key`/`_thumbnail_key` builders — acceptance allowed `>= 1`).
- The load-bearing greps hit exactly: `attachment_exactly_one_target` = 1, `on_delete=models.CASCADE` = 2, `owner_scoped_fk_fields` = 1, `admin_site.register` = 1, deprecated presigned alias = 0.

No source was altered to game a count; the constraint/keys/signal/admin/registration are all real and proven by `check` + `migrate` + the 7 passing invariant tests + the running-container imports.

## Issues Encountered
- **`override_settings` in `pytestmark` list** — pytest rejected it (`got override_settings object instead of Mark`) during the first test run. Fixed before commit by switching to an autouse fixture using pytest-django's `settings` fixture to swap STORAGES to `InMemoryStorage` for the hermetic DB-level tests. Self-caught and resolved within Task 2.
- **App boot ordering** — `apps.py ready()` imports `.signals` (created in Task 2), so Task 1's PIL/pillow-heif verification used `docker compose run --rm` (a bare `python -c` import does not trigger Django `ready()`), and the `--force-recreate` + running-container verification ran in Task 2 once signals + model existed. This matches the plan's own Task-1 NOTE; no functional deviation.

## User Setup Required
None — SeaweedFS storage + bucket were provisioned in Phase 1; no new env vars.

## Next Phase Readiness
- The `documents_attachment` table + importable Pillow/pillow-heif in both images + the shared conftest unblock every later Phase-7 plan.
- 07-03 (validators + `process_upload`) and 07-04 (serializers/viewset/API) can now build on the model.
- DOCS-01/DOCS-02 remain Pending in REQUIREMENTS.md — marked Complete only after the 07-08 live real-Chrome E2E, per every prior phase's precedent.

## Self-Check: PASSED

- Files verified present: apps.py, models.py, signals.py, admin.py, migrations/0001_initial.py, tests/conftest.py, tests/test_invariant.py — all found.
- Commits verified in `git log`: `37a2d74` (Task 1), `9de2bb4` (Task 2) — both found.
- Live-stack verification: `documents_attachment` table exists; `manage.py check` clean; `import PIL, pillow_heif` OK in running backend + celery-worker; `makemigrations --check` reports no changes; 7/7 invariant tests + 318/318 full backend suite green.

---
*Phase: 07-document-attachments-receipt-storage*
*Completed: 2026-07-17*
