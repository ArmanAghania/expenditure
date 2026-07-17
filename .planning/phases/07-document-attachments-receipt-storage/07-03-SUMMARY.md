---
phase: 07-document-attachments-receipt-storage
plan: 03
subsystem: backend
tags: [django, pillow, pillow-heif, content-sniff, decompression-bomb, heic, exif, thumbnail, security, tdd]

# Dependency graph
requires:
  - phase: 07-document-attachments-receipt-storage
    plan: 01
    provides: "apps.documents app + Attachment(OwnedModel) model + register_heif_opener() at app-ready + shared Phase-7 conftest (users, per-user txn+cheque, JPEG/PNG/WebP/HEIC/PDF/SVG sample-byte factories)"
provides:
  - "validators.sniff_and_validate(upload) -> (kind, content_type): 10MB cap (before decode) + %PDF- magic + Pillow verify + allowed-format gate + Image.MAX_IMAGE_PIXELS=50M decompression-bomb guard"
  - "services.process_upload(*, owner, upload, transaction=None, cheque=None): sniff -> HEIC/EXIF/RGB convert -> JPEG q88 full + q80 thumbnail (THUMB_MAX 400x400) -> Attachment save; PDFs stored unparsed with no thumbnail; captures original_filename + authoritative content_type + size_bytes"
  - "MAX_ATTACHMENT_BYTES / ALLOWED_IMAGE_FORMATS / THUMB_MAX constants"
affects: [07-04-serializers-viewset-api]

# Tech tracking
tech-stack:
  added: []
  patterns: [content-sniff-by-real-bytes-not-MIME, size-cap-before-decode, Image.MAX_IMAGE_PIXELS-decompression-bomb-guard, exif_transpose-before-thumbnail, normalize-all-images-to-JPEG-on-store, thin-api-keyword-only-service, InMemoryStorage-override-for-conversion-unit-tests]

key-files:
  created:
    - backend/apps/documents/validators.py
    - backend/apps/documents/services.py
    - backend/apps/documents/tests/test_validation.py
    - backend/apps/documents/tests/test_heic.py
    - backend/apps/documents/tests/test_thumbnail.py
  modified: []

key-decisions:
  - "Normalize ALL images (not just HEIC) to JPEG on store (07-RESEARCH A2) — one output type, consistent thumbnails, strips the source container/polyglot surface"
  - "Size cap enforced on upload.size in the validator BEFORE any decode (DATA_/FILE_UPLOAD_MAX_MEMORY_SIZE do NOT cap file uploads); Image.MAX_IMAGE_PIXELS pinned at module import so the bomb guard is active before the first decode"
  - "process_upload is NOT @transaction.atomic — bytes land in SeaweedFS before the row saves and there is no multi-row DB invariant to roll back (thin-api keyword-only shape still followed)"

patterns-established:
  - "Authoritative content-type sniffing by real bytes (Pillow Image.open().verify() + %PDF- magic), rejecting SVG/HTML/txt — the project's first upload security gate"
  - "Decompression-bomb guard via module-level Image.MAX_IMAGE_PIXELS caught by the try/except around verify()"
  - "exif_transpose applied before thumbnailing so orientation-tagged photos are upright"

requirements-completed: []  # DOCS-01 stays Pending until the 07-08 live E2E, per prior-phase precedent

# Metrics
duration: 18min
completed: 2026-07-17
---

# Phase 7 Plan 03: Validators + process_upload Summary

**The security + conversion heart of Phase 7: `validators.sniff_and_validate` types every upload by REAL bytes (%PDF- magic + Pillow decode/verify + allowed-format gate), caps at 10 MB before any decode, and guards decompression bombs via `Image.MAX_IMAGE_PIXELS`; `services.process_upload` then converts HEIC (and all images) to a stored JPEG with an EXIF-correct thumbnail, stores PDFs unparsed with no thumbnail, and captures original_filename + authoritative content_type + size_bytes — proven by 12 new tests, full backend suite 330 green.**

## Performance

- **Duration:** ~18 min
- **Completed:** 2026-07-17
- **Tasks:** 2 (both TDD: RED → GREEN)
- **Files created/modified:** 5 created, 0 modified

## Accomplishments

- **`validators.sniff_and_validate`** (07-RESEARCH Pattern 2 verbatim + Pitfall 2 bomb guard):
  - `MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024`; `upload.size` check runs FIRST → `file_too_large` before any Pillow decode (T-07-07 file-size DoS).
  - First-5-bytes `b"%PDF-"` → `("pdf", "application/pdf")` (PDFs are magic-checked only, never parsed server-side, T-07-03).
  - Else `Image.open(upload); img.verify()` in try/except (any failure → `unsupported_type`), `finally: upload.seek(0)`; format must be in `{"JPEG","PNG","WEBP","HEIF"}` → returns `("image", <FORMAT>)`. SVG/HTML/txt fail the decode → rejected (T-07-01 spoofing, T-07-04 SVG-XSS).
  - `Image.MAX_IMAGE_PIXELS = 50_000_000` set at module level → a tiny file whose header claims a 60000×60000 grid raises `DecompressionBombError` (caught → 400), never OOMs (T-07-02).
- **`services.process_upload`** (07-RESEARCH Pattern 4 verbatim, thin-api keyword-only):
  - Calls `sniff_and_validate(upload)` as the gate before any decode/convert.
  - **PDF branch:** stores bytes unparsed, `content_type="application/pdf"`, NO thumbnail (D-07 generic client icon), captures `size_bytes`/`original_filename`.
  - **Image branch:** `ImageOps.exif_transpose` (D-05/Pitfall 5) → `convert("RGB")` → full JPEG q88 + aspect-preserving thumbnail q80 within `THUMB_MAX=(400,400)`; `content_type="image/jpeg"` (all images normalized to JPEG, A2); captures `size_bytes = att.file.size` + `original_filename`.
- **12 new tests, all green** (TDD RED→GREEN each task):
  - `test_validation.py` (8): PDF-by-magic accept; JPEG/PNG/WEBP/HEIC accept (parametrized, each real decode); SVG + HTML-renamed-.png rejected `unsupported_type`; >10 MB rejected `file_too_large`; crafted 98-byte decompression-bomb PNG rejected.
  - `test_heic.py` (2): HEIC → `image/jpeg` + file & thumbnail re-decode as JPEG + metadata captured; PDF → `application/pdf`, thumbnail falsy.
  - `test_thumbnail.py` (2): EXIF orientation=6 landscape source → portrait thumbnail (transpose applied before thumbnailing); large image thumbnail fits within `THUMB_MAX`.
- **Full backend suite 330 passed** (318 from 07-01 + 12 new); documents suite 19/19.

## Task Commits

1. **Task 1: validators.sniff_and_validate — content-sniff + size cap + bomb guard**
   - `d7466a3` (test, RED) — failing content-sniff/size/bomb tests
   - `ccbceee` (feat, GREEN) — validators.py
2. **Task 2: services.process_upload — HEIC→JPEG + EXIF thumbnail + metadata + save**
   - `85d2e28` (test, RED) — failing HEIC/EXIF-thumbnail tests
   - `079956e` (feat, GREEN) — services.py

## TDD Gate Compliance

Both tasks followed RED→GREEN: a `test(...)` commit precedes each `feat(...)` commit, and the RED runs were confirmed failing (ModuleNotFoundError on the not-yet-created module) before GREEN. No REFACTOR commit needed — implementations were clean on first pass.

## Files Created/Modified

- `backend/apps/documents/validators.py` — `sniff_and_validate` + `MAX_ATTACHMENT_BYTES` + `ALLOWED_IMAGE_FORMATS` + `Image.MAX_IMAGE_PIXELS` guard
- `backend/apps/documents/services.py` — `process_upload` + `THUMB_MAX`
- `backend/apps/documents/tests/test_validation.py` — 8 content-sniff/size/bomb tests
- `backend/apps/documents/tests/test_heic.py` — HEIC-convert + PDF-no-thumbnail tests
- `backend/apps/documents/tests/test_thumbnail.py` — EXIF-transpose + within-box thumbnail tests

## Decisions Made

None beyond the plan — all D-04/D-05/D-06/D-07 choices and 07-RESEARCH Patterns 2/4 followed as specified. The A2 discretion (normalize all images to JPEG vs. preserve non-HEIC originals) was resolved to normalize-all-to-JPEG, exactly as the plan's `<action>` directed.

## Deviations from Plan

**None requiring code changes.** Two acceptance-grep proxies over-counted because the load-bearing token also appears in the module docstring — the same "grep count from legit code/prose" class prior Phase-7 plans logged (07-01, 07-02). The underlying must-haves are genuinely satisfied and independently proven by the passing tests:

- `grep -c 'MAX_IMAGE_PIXELS' validators.py` = 2 (docstring reference to the guard + the real `Image.MAX_IMAGE_PIXELS = 50_000_000` assignment). Acceptance assumed 1; the guard is real and proven by `test_rejects_decompression_bomb`.
- `grep -c '\.verify()' validators.py` = 2 (docstring mention + the actual `img.verify()` call). Acceptance assumed 1; the call is real and proven by every accept/reject test.
- `grep -c 'exif_transpose' services.py` = 2 (docstring citation of Pitfall 5 + the real `ImageOps.exif_transpose(img)` call). Acceptance assumed 1; the call is real and proven by `test_exif_transpose`.

All load-bearing greps hit exactly (`MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024` = 1, `b"%PDF-"` = 1, `def process_upload` = 1, `THUMB_MAX` = 3 ≥ 1). No source was altered to game a count.

## Issues Encountered

- **Crafting a reliable decompression-bomb fixture:** a hand-built PNG with only a signature+IHDR raised `UnidentifiedImageError` (incomplete chunk stream), not `DecompressionBombError`. Resolved by generating a real 32×32 PNG and patching the IHDR width/height bytes to 60000×60000 with a recomputed IHDR CRC — a 98-byte file that decodes far enough for Pillow to hit the pixel-count check and raise `DecompressionBombError` (verified in-container before writing the test). The validator's try/except maps it to `unsupported_type` (400).

## Known Stubs

None — both modules are fully wired and exercised against the running backend container. `process_upload` writes real bytes to storage (InMemoryStorage in these unit tests; real SeaweedFS presigning is exercised in 07-04 per the plan).

## User Setup Required

None — pillow/pillow-heif were baked into the backend+celery images in 07-01; no new deps, env vars, or migrations.

## Next Phase Readiness

- 07-04 (serializers/viewset/routing) can now call `services.process_upload(...)` from `AttachmentSerializer.create()` (the interface the 07-02 frontend already targets) and delegate all type/size/bomb rejection + HEIC conversion + thumbnailing to this pipeline.
- DOCS-01 remains Pending in REQUIREMENTS.md — marked Complete only after the 07-08 live real-Chrome E2E, per every prior phase's precedent.

## Self-Check: PASSED

- Files verified present: validators.py, services.py, tests/test_validation.py, tests/test_heic.py, tests/test_thumbnail.py — all found.
- Commits verified in `git log`: d7466a3, ccbceee, 85d2e28, 079956e — all found.
- Live-stack verification: documents suite 19/19; full backend suite 330/330 green in the running backend container.

---
*Phase: 07-document-attachments-receipt-storage*
*Completed: 2026-07-17*
