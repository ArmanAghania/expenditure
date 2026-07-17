---
phase: 07-document-attachments-receipt-storage
plan: 05
subsystem: ui
tags: [react, mui, attachments, drag-drop, lightbox, presigned-url, i18n, rtl, tdd]

# Dependency graph
requires:
  - phase: 07-02
    provides: useAttachments hooks (useAttachmentsQuery/useUploadAttachment/useDeleteAttachment) + Attachment/AttachmentTarget types + attachments i18n namespace (en+fa)
provides:
  - AttachmentUploader — shared drag-drop + picker uploader with per-file client pre-validation, per-file status, staged/immediate modes, forwardRef uploadStaged handle
  - AttachmentGallery — 96px thumbnail grid; image→lightbox, PDF→new tab; per-tile delete affordance emitting onRequestDelete; four states
  - AttachmentLightbox — presigned full-size viewer (MUI Dialog/Backdrop), RTL-mirrored chevron nav, Escape close, expired-link reopen-refresh
affects: [07-04, 07-06, 07-07, 07-08]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Shared target-discriminated attachment components consuming the 07-02 useAttachments hooks (MarkCashedPaidDialog cross-surface precedent)"
    - "PDF opens on the SeaweedFS origin in a new tab (window.open ..., _blank, noopener); only server-normalized JPEG thumbnails render inline (T-07-04)"
    - "Lightbox fetches presigned file_url lazily per shown image; expired link surfaces a reopen-to-refresh error rather than caching a durable link (T-07-06 / D-11)"
    - "opacity (not display:none/visibility:hidden) toggle keeps a decoding <img> in the accessibility tree for role-based queries"

key-files:
  created:
    - frontend/src/features/shared/AttachmentUploader.tsx
    - frontend/src/features/shared/AttachmentUploader.test.tsx
    - frontend/src/features/shared/AttachmentGallery.tsx
    - frontend/src/features/shared/AttachmentGallery.test.tsx
    - frontend/src/features/shared/AttachmentLightbox.tsx
    - frontend/src/features/shared/AttachmentLightbox.test.tsx
  modified:
    - frontend/src/i18n/locales/en/attachments.json
    - frontend/src/i18n/locales/fa/attachments.json

key-decisions:
  - "PDFs never render inline nor open in the lightbox — window.open(file_url, _blank, noopener) on the object-store origin (D-10, T-07-04)"
  - "Lightbox index addresses only the image subset so chevron navigation skips PDFs cleanly"
  - "Client pre-validation (type + 10MB) is a fast-fail courtesy; the authoritative content-sniff + cap live server-side in 07-03 (T-07-10)"
  - "DOCS-01 stays Pending — marked Complete only after the 07-08 live E2E (07-01..07-05 precedent)"

patterns-established:
  - "Gallery tile = ButtonBase labelled by filename + a SIBLING (not nested) delete IconButton, so the tile's accessible name stays the filename and there is no button-in-button"
  - "Persian-digit file sizes / counters via the shared digit helper; never formatMoney for a byte count"

requirements-completed: []  # DOCS-01 remains Pending until the 07-08 live E2E

# Metrics
duration: ~15min (finishing run) / ~35min total plan
completed: 2026-07-17
---

# Phase 7 Plan 05: Attachment Uploader / Gallery / Lightbox Summary

**Three shared, target-discriminated attachment components — a drag-drop pre-validating uploader (staged/immediate), a 96px thumbnail gallery (image→lightbox, PDF→new tab), and a presigned MUI lightbox with RTL-mirrored chevron nav and an expired-link reopen path — with full TDD coverage and zero new dependency.**

## Performance

- **Duration:** ~15 min (this finishing run; a prior interrupted run built the Uploader + RED tests)
- **Completed:** 2026-07-17
- **Tasks:** 2 (both TDD; Task 1 completed by the prior run, Task 2 finished here)
- **Files modified:** 8 (6 created, 2 modified)

## Accomplishments
- Finished `AttachmentGallery` (GREEN) — 96px `ButtonBase` tiles labelled by filename: image thumbnails open the local lightbox at that image's index; `application/pdf` tiles render a neutral `PictureAsPdf` glyph + hint and `window.open(file_url, "_blank", "noopener")` in a new tab (never the lightbox, D-10). A neutral `DeleteOutlined` icon-button at the logical top inline-end emits `onRequestDelete(a)` only. Renders four distinct states (populated / empty / loading / error).
- Reviewed, fixed, and committed `AttachmentLightbox` — stock MUI `Dialog`/`Backdrop` full-screen scrim showing the presigned `file_url` (object-fit contain, ≤90vw/90vh) fetched lazily per shown image (D-11); RTL-mirrored `ChevronLeft`/`ChevronRight` bound to fixed logical prev/next; Persian-digit `{{current}} of {{total}}` counter; Escape close; arrow keys mapped to visual direction; `onError`→`BrokenImage` + `loadError` reopen-to-refresh path.
- Added `galleryDeleteLabel` + `galleryError` copy keys to the en + fa attachments namespaces.
- 17/17 component tests pass (Gallery 6, Lightbox 6, Uploader 5); full frontend suite **359/359** across 45 files; `tsc --noEmit` clean.

## Task Commits

Each task was committed atomically (TDD):

1. **Task 1: AttachmentUploader** — `7ffeeb0` (test/RED) → `b777b14` (feat/GREEN) — *completed by the prior interrupted run*
2. **Task 2: AttachmentGallery + AttachmentLightbox** — `1fbe6d3` (test/RED, both, prior run) → `5aed50f` (feat: AttachmentLightbox) → `37485fa` (feat: AttachmentGallery + gallery i18n keys)

**Plan metadata:** committed with this SUMMARY (docs: complete plan)

## Files Created/Modified
- `frontend/src/features/shared/AttachmentGallery.tsx` — 96px thumbnail grid; image→lightbox, PDF→new tab; per-tile delete emit; four states (created this run)
- `frontend/src/features/shared/AttachmentLightbox.tsx` — presigned MUI Dialog/Backdrop viewer, mirrored chevrons, Escape close, expired-link path (draft reviewed + fixed + committed this run)
- `frontend/src/features/shared/AttachmentUploader.tsx` — drag-drop + picker, client pre-validation, per-file status, staged/immediate (prior run; unchanged here)
- `frontend/src/features/shared/{AttachmentGallery,AttachmentLightbox,AttachmentUploader}.test.tsx` — TDD suites (RED committed prior; satisfied GREEN)
- `frontend/src/i18n/locales/{en,fa}/attachments.json` — added `galleryDeleteLabel` + `galleryError`

## Decisions Made
- Followed the plan as specified. The gallery passes only the image subset to the lightbox and derives the lightbox index from the clicked image's position in that subset, so chevron navigation never lands on a PDF.
- Reused the existing `pdfHint` / `galleryEmpty` copy keys; added only the two genuinely-missing keys (`galleryDeleteLabel`, `galleryError`).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Lightbox `<img>` was hidden from the accessibility tree while loading**
- **Found during:** Task 2 (reviewing/finishing the uncommitted AttachmentLightbox draft I was asked to complete)
- **Issue:** The draft used `display: loading ? "none" : "block"`. In jsdom the `<img>` `onLoad` never fires, so `loading` stayed `true` and the image was `display:none` — Testing Library's `getByRole("img")` excludes `display:none` (and `visibility:hidden`) elements, so the committed RED tests "shows the current image from its presigned file_url" and the load-error test could never find the image.
- **Fix:** Swapped the toggle to `opacity: loading ? 0 : 1` (with a short transition), which keeps the node in the layout/a11y tree while decoding; the spinner still overlays it.
- **Files modified:** frontend/src/features/shared/AttachmentLightbox.tsx
- **Verification:** AttachmentLightbox.test.tsx 6/6 green.
- **Committed in:** `5aed50f`

**2. [Rule 1 - Bug] Deprecated `PaperProps` leaking onto the DOM**
- **Found during:** Task 2 (running the Lightbox/Gallery suites — React warned "does not recognize the `PaperProps` prop on a DOM element")
- **Issue:** The draft passed `PaperProps` alongside `slots`/`slotProps`; in this MUI version it was not consumed and leaked to the DOM as an unknown attribute.
- **Fix:** Moved it to `slotProps.paper` (the supported slot API), removing the warning.
- **Files modified:** frontend/src/features/shared/AttachmentLightbox.tsx
- **Verification:** Warning gone; suite green; `tsc --noEmit` clean.
- **Committed in:** `5aed50f`

---

**Total deviations:** 2 auto-fixed (both Rule 1, both on the AttachmentLightbox draft I was tasked to finish).
**Impact on plan:** Both were correctness fixes needed for the committed RED tests to pass and to keep the console clean. No scope creep — the Uploader (committed, complete) was untouched.

## Issues Encountered
Resumed a mid-plan interruption: `AttachmentUploader` (+ both RED test files) were already committed; `AttachmentLightbox.tsx` existed untracked and `AttachmentGallery.tsx` was missing. Verified the committed work against the plan, finished the two remaining components, and committed each atomically. No rework of the Uploader.

## Known Stubs
None — all three components are fully wired to the 07-02 `useAttachments` hooks. (The delete-confirm dialog is intentionally out of scope: the gallery only EMITS `onRequestDelete`; the confirm arrives in 07-06 per the plan.)

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- The three interface-first components are ready to be consumed by 07-06 (AttachmentsDialog + delete-confirm + row indicator) and 07-07 (inline attach wiring, which drives `uploadStaged` after the parent save).
- DOCS-01 remains Pending; it flips to Complete only after the 07-08 live real-browser E2E (real HEIC+PDF → transaction + cheque, presigned lightbox, delete, cascade).

## Self-Check: PASSED

- All three components present on disk (AttachmentUploader/Gallery/Lightbox.tsx)
- Feat commits verified in git log: `5aed50f` (Lightbox), `37485fa` (Gallery)
- 17/17 component tests + full frontend suite 359/359 + `tsc --noEmit` clean

---
*Phase: 07-document-attachments-receipt-storage*
*Completed: 2026-07-17*
