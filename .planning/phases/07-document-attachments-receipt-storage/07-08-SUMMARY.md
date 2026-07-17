---
phase: 07-document-attachments-receipt-storage
plan: 08
subsystem: verification
tags: [e2e, playwright, real-chrome, seaweedfs, presigned, cascade, heic, pdf, phase-close]

# Dependency graph
requires:
  - phase: 07-document-attachments-receipt-storage
    plan: 04
    provides: "/api/attachments/ multipart endpoint + presigned file_url/thumbnail_url from seaweedfs:8333 + list-row summary + live cascade S3 proof"
  - phase: 07-document-attachments-receipt-storage
    plan: 07
    provides: "inline attach in Add Transaction/Cheque dialogs + AttachmentIndicator in every Transactions/Cheques list row (post-hoc AttachmentsDialog entry point)"
provides:
  - "Live real-Chrome end-to-end proof of the whole attachment loop (HEIC+PDF → transaction + cheque, presigned SeaweedFS lightbox, PDF new-tab, single + cascade delete removing S3 objects) for BOTH DOCS-01 targets"
  - "DOCS-01 + DOCS-02 marked Complete in REQUIREMENTS.md after the genuine pass"
  - "Phase 7 CLOSED (8/8 plans)"
affects: []

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Live real-Chrome E2E via playwright-core channel:chrome against the running Docker Compose stack (prior-phase precedent 06-12/05-09/04-10/03-06)"
    - "Browser reaches the presigned seaweedfs:8333 endpoint via a socat host↔container bridge + Chrome --host-resolver-rules=MAP seaweedfs 127.0.0.1 (network shim, SigV4 Host header preserved — not a mock)"
    - "Server-side English pin (seeded UserSettings.locale=en) required because LocaleSync is server-wins and overrides a localStorage-only pin"

key-files:
  created: []
  modified:
    - .planning/REQUIREMENTS.md
    - .planning/ROADMAP.md
    - .planning/STATE.md

key-decisions:
  - "DOCS-01/DOCS-02 flipped to Complete ONLY after the genuine six-stage live pass (T-07-14 mitigation honored — never marked on unproven ground)"
  - "The browser fetches bytes DIRECTLY from SeaweedFS via the presigned URL (host seaweedfs:8333, X-Amz-* signed); a socat bridge + Chrome host-resolver MAP provides host-network reachability to that exact signed endpoint without changing the URL or Host header"
  - "Zero-residue re-confirmed by a RAW S3 bucket scan under attachments/<owner>/ (not just an ORM count) plus a global e2e-doc-* user sweep"

requirements-completed: [DOCS-01, DOCS-02]

# Metrics
duration: ~39min
completed: 2026-07-17
---

# Phase 7 Plan 08: Full-Suite Gate + Live real-Chrome E2E + REQUIREMENTS Completion Summary

**Phase 7 is proven end-to-end against the live self-hosted SeaweedFS stack: both full suites are green (backend 345/345, frontend 388/388 + tsc clean), and a genuine non-mocked live real-Chrome pass drove the whole loop in a real browser for BOTH DOCS-01 targets — real signup→Mailpit-verify→login, a real HEIC (converted to a JPEG thumbnail) + a real PDF uploaded to a transaction AND a cheque, the presigned lightbox rendering the full image direct from `seaweedfs:8333`, the PDF opening in a new tab via its presigned URL, a single delete removing its S3 object, and a parent-record delete cascade-removing every attachment row + S3 object — after which DOCS-01/DOCS-02 were flipped to Complete and all throwaway data + S3 objects were deleted with zero residue re-confirmed.**

## Performance

- **Duration:** ~39 min
- **Completed:** 2026-07-17
- **Tasks:** 2 (full-suite gate; live E2E + REQUIREMENTS completion)

## Task 1 — Full-suite green gate (against the running stack)

| Suite | Command | Result |
|-------|---------|--------|
| Backend (incl. apps/documents + accounting/cheques regressions) | `docker compose exec -T backend pytest -q` | **345 passed** (31.99s) |
| Frontend | `docker compose exec -T frontend npx vitest run` | **388 passed** (49 files) |
| Types | `docker compose exec -T frontend npx tsc --noEmit` | **clean (exit 0)** |

Both full suites + tsc green before the live pass — no red suite carried into the browser run.

## Task 2 — Live real-Chrome E2E (genuine, non-mocked)

**Harness:** playwright-core 1.61.1, `channel: "chrome"` (installed Google Chrome; the bundled-Chromium CDN is geo-blocked in this env), headless, against the running Docker Compose stack at `http://localhost:5173` (Vite proxy → backend). English pinned via `localStorage.locale=en` **and** a seeded `UserSettings.locale="en"` (server-wins LocaleSync). Account/expense-category/transaction/cheque seeded for the throwaway user via a Django shell helper (those screens are already live-verified in prior phases); the browser proof focused on the Phase-7 attachment surfaces.

**Auth (genuine):** real `/signup` form submit → allauth created the account → the verification email really landed in **Mailpit** → the key was extracted (URL-decoded) and POSTed to allauth headless `email/verify` (HTTP 401 = verified, login-still-required; `EmailAddress.verified=true` confirmed by shell) → real `/login` form submit → JWT minted, authenticated SPA reached.

**Sample files (real):** a genuine HEIC (`ftypheic` container, EXIF orientation=6 to exercise transpose) produced via `pillow_heif`, and a real `%PDF-1.4` document.

### Per-stage evidence (all observed in the real browser)

| # | Stage | Concrete evidence |
|---|-------|-------------------|
| 1 | HEIC → **transaction** | Backend `content_type=image/jpeg` (HEIC auto-converted, D-05), server thumbnail present; gallery thumbnail **decoded in-browser** (`naturalWidth>0`); thumbnail `src` host = **`seaweedfs:8333`** |
| 2 | PDF → **transaction** | Generic `PictureAsPdf` tile + "PDF · opens in a new tab" hint; clicking opened a **NEW browser tab** at `http://seaweedfs:8333/expenditure-dev/attachments/44/…/original` with `X-Amz-*` present (presigned, D-07/D-10) |
| 3 | Presigned **lightbox** | Tapping the HEIC thumbnail opened `AttachmentLightbox`; full image `src` host = **`seaweedfs:8333`**, `X-Amz-*` signed, **decoded in-browser** — fetched DIRECTLY from SeaweedFS, not Django-proxied (DOCS-02, D-11) |
| 4 | HEIC+PDF → **cheque** | Same upload + presigned lightbox from `seaweedfs:8333` on the cheque — proving **DOCS-01 for BOTH targets** |
| 5 | **Single delete** | Destructive-red confirm → no-Undo "Attachment deleted" Snackbar; the row is gone AND its S3 object (`attachments/44/…/original`) removed = true (D-12) |
| 6 | **Parent cascade** | Deleting the parent **transaction** and the parent **cheque** cascade-removed all attachment rows (`rows_remaining=0`) AND all their S3 objects (`still_present=[]` across 3+2 checked keys) — research assumption **A1 proven live in a browser flow** |

### Zero-residue teardown (re-confirmed independently)

Throwaway data deleted leaf-first (attachments → cheques → transactions → categories → income sources → accounts → user). Independent re-confirmation via a **raw S3 bucket scan** under `attachments/<owner_id>/` (not just an ORM count):

- Post-cleanup owner scan: `user_id=null`, `s3_keys=[]`, `db_rows={}`.
- Global sweep: **zero** `e2e-doc-*` users remain; **total attachments in DB = 0**.

### REQUIREMENTS completion (only after the pass)

- `grep -c '[x] **DOCS-01'` → **1**, `grep -c '[x] **DOCS-02'` → **1**
- Traceability rows: DOCS-01 + DOCS-02 → **Complete (Plan 07-08)** (`grep -c Complete` over both → 2)

## Deviations from Plan

### Auto-fixed / harness reconciliations (Rule 3 — blocking issues resolved to enable the genuine pass)

**1. [Rule 3 - Blocking] Browser could not reach the presigned `seaweedfs:8333` endpoint**
- **Issue:** SeaweedFS's S3 port 8333 is not published to the host, and presigned URLs are signed for host `seaweedfs:8333` (the docker-internal name), which the host browser can't resolve. Without reachability the browser can't fetch the bytes the presigned URL points to.
- **Fix:** Started a `socat` bridge container on the compose network publishing host `:8333` → `seaweedfs:8333`, and launched Chrome with `--host-resolver-rules=MAP seaweedfs 127.0.0.1`. The browser therefore fetches the **unchanged** `http://seaweedfs:8333/…` presigned URL (Host header preserved, SigV4 valid) via the bridge. This is a network shim only — the same class of harness reconciliation as Phase-2's Vite proxy — **not a mock**; the bytes are genuinely served by SeaweedFS. Bridge torn down after the pass.

**2. [Rule 3 - Blocking] App rendered Persian mid-pass (server-wins locale)**
- **Issue:** A `localStorage.locale=en`-only pin was overridden by `LocaleSync` (server-wins), flipping the UI to Persian after login — the first attempt was caught (screenshot) failing on the English `Add a receipt` aria-label.
- **Fix:** The seed helper now also sets the user's `UserSettings.locale="en"` server-side before login, matching the prior-phase harness precedent. English held for the successful run.

**Harness selector fixes (non-product):** post-login route is `/settings` (not `/`) so authentication is detected via the hamburger; the MUI hamburger Menu's invisible backdrop was awaited-to-detach before the next click; the Mailpit verification key is URL-decoded (`%3A`→`:`) before POSTing.

**No product-code changes were required or made** — every attachment behavior worked as built by 07-01..07-07 on the first genuine run.

## Known Stubs

None — the full loop is real: real multipart uploads, real HEIC→JPEG conversion, real presigned SeaweedFS delivery to a real browser, real cascade S3 cleanup.

## Threat Flags

None. The plan's `<threat_model>` mitigations are honored: **T-07-14** (never mark Complete without a genuine pass) — DOCS-01/02 flipped only after all six live stages passed; **T-07-06** (presigned URL outliving the test) — 600s expiry + throwaway attachments and their S3 objects deleted leaf-first with zero-residue re-confirmed, so no durable link remains.

## User Setup Required

None — no new deps, env vars, or migrations. (The socat bridge is an ephemeral test-only container, already removed.)

## Next Phase Readiness

- **Phase 7 CLOSED** (8/8 plans). DOCS-01 + DOCS-02 live-verified and Complete.
- Recommended next: `/gsd-verify-work` (independent phase verification / code review) then Phase 8 (Asset Foundation — Manual Valuation & Currency Holdings).

## Self-Check: PASSED

- `.planning/phases/07-document-attachments-receipt-storage/07-08-SUMMARY.md` written (this file).
- REQUIREMENTS.md: DOCS-01/DOCS-02 checkbox `[x]` = 1 each; traceability "Complete" = 2 (verified by grep).
- ROADMAP.md: Phase 7 `[x]`, plan 07-08 `[x]`, progress row `8/8 | Complete | 2026-07-17`.
- STATE.md: Phase 7 marked COMPLETE, progress bar 100%.
- Live pass genuinely observed (six stages, concrete `seaweedfs:8333` presigned evidence); zero residue re-confirmed by raw S3 scan.

---
*Phase: 07-document-attachments-receipt-storage*
*Completed: 2026-07-17*
