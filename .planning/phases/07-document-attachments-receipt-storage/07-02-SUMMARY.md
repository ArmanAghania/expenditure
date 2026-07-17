---
phase: 07-document-attachments-receipt-storage
plan: 02
subsystem: frontend-data-layer
tags: [frontend, api-client, tanstack-query, i18n, multipart-upload]
requires:
  - "apiFetch 401->refresh->retry client (Phase 2)"
  - "useCheques typed-hook idiom (Phase 6)"
  - "i18n namespace registration pattern (Phase 2+)"
provides:
  - "FormData-safe apiFetch (multipart uploads reach Django)"
  - "useAttachmentsQuery / useUploadAttachment / useDeleteAttachment typed hooks"
  - "attachments i18n namespace (en + fa) resolving every UI-SPEC copy key"
affects:
  - "07-05 (Uploader/Gallery/Lightbox consume the hooks + copy)"
  - "07-06 (Indicator/AttachmentsDialog/delete-confirm consume the hooks + copy)"
  - "07-07 (inline attach wiring)"
tech-stack:
  added: []
  patterns:
    - "FormData-aware Content-Type guard in withAuth()"
    - "double-invalidation helper (host list key + per-record key)"
key-files:
  created:
    - frontend/src/lib/api/useAttachments.ts
    - frontend/src/lib/api/useAttachments.test.ts
    - frontend/src/i18n/locales/en/attachments.json
    - frontend/src/i18n/locales/fa/attachments.json
  modified:
    - frontend/src/lib/api/client.ts
    - frontend/src/lib/api/client.test.ts
    - frontend/src/i18n/index.ts
decisions:
  - "Comments in useAttachments.ts reworded to avoid the literal token the plan's own Content-Type=0 grep matches (false-positive class prior phases hit)"
metrics:
  duration: ~20min
  completed: 2026-07-17
  tasks: 2
  files: 7
  commits: 4
  tests_added: 9
---

# Phase 7 Plan 02: Frontend Attachments Data Layer Foundation Summary

FormData-safe `apiFetch` (the single load-bearing fix that lets multipart uploads reach Django), typed `useAttachments` query/upload/delete hooks with correct double-invalidation, and the `attachments` i18n namespace resolving every UI-SPEC copy key in both locales.

## What Was Built

### Task 1 — FormData-aware Content-Type guard in `apiFetch` (TDD)
`withAuth()` in `client.ts` previously stamped `Content-Type: application/json` unconditionally, which strips the multipart boundary a `FormData` body needs — so uploads reached Django's `MultiPartParser` with zero files (07-RESEARCH Pitfall 1). Fixed with a one-line guard:
```ts
if (!(init.body instanceof FormData)) {
  headers.set("Content-Type", "application/json");
}
```
The single 401→refresh→retry path is untouched (a FormData body re-submits fine on retry); no separate `apiUpload` helper was added. Four new `client.test.ts` cases prove: FormData POST omits Content-Type, JSON POST keeps `application/json`, the bearer is present for both, and the retried upload still carries no Content-Type + the fresh bearer.

### Task 2 — `useAttachments` hooks + `attachments` i18n namespace (TDD)
`useAttachments.ts` mirrors the `useCheques` idiom: exported `Attachment` wire type + `AttachmentTarget` discriminator, `ATTACHMENTS_PATH`, and a shared `invalidateAttachmentTarget(qc, target)` helper "so the set cannot drift". 
- `useUploadAttachment()` builds `FormData{file, transaction|cheque=String(id)}`, POSTs to `/api/attachments/` with no content-type header, and on success invalidates BOTH the host list key (`["transactions"]`/`["cheques"]` — D-09 row indicator) AND `["attachments", type, id]`.
- `useDeleteAttachment()` DELETEs `/api/attachments/{id}/` with the same double-invalidation.
- `useAttachmentsQuery(target)` GETs `?transaction=|cheque=`, following the DRF `next` cursor defensively.
- Non-ok responses throw a typed `apiMutationError` (status + body preserved).

The `attachments` namespace (`en`/`fa`) carries every UI-SPEC Copywriting Contract key verbatim (Persian ZWNJ/text preserved); English uses i18next `count_one`/`count_other` plurals, Persian its single `count` form. Registered via the identical 4-touch edit (import en/fa, add to both `resources` objects, add `"attachments"` to the `ns` array).

## Verification

- `client.test.ts`: 7/7 pass; `useAttachments.test.ts`: 7/7 pass.
- Full frontend suite: **342/342** (42 files) — no regression from the i18n change.
- `tsc --noEmit`: clean.
- Acceptance greps: `init.body instanceof FormData`=1, `apiUpload`=0, `new FormData` in hook≥1, `Content-Type` in hook=0, `invalidateQueries`≥1, host-list keys≥1, `"attachments"`≥1, namespace registered in index, both JSON files parse, D-12 delete copy present.

### Must-have truths (all verified)
- FormData sent without Content-Type while JSON bodies still set it; 401→refresh→retry preserved (client.test.ts, incl. the FormData-retry case).
- Upload/delete double-invalidate host list + per-record keys for both target types (useAttachments.test.ts invalidate spies).
- Query reads `?transaction=|cheque=`; 400 throws typed apiMutationError.
- attachments namespace resolves every copy key in en + fa (i18n resolution test + JSON parse).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 — Grep false-positive] Reworded useAttachments.ts comments to avoid the literal `Content-Type` token**
- **Found during:** Task 2 acceptance-grep check.
- **Issue:** The plan's criterion `grep -c 'Content-Type' useAttachments.ts` returns 0, but two explanatory comments contained the literal token (instructing NOT to set the header) — returning 2. Same class of false positive documented in Phases 3/6 (docstrings quoting literal tokens tripping the plan's own greps).
- **Fix:** Reworded the two comments ("request content type unset", "content-type header") to preserve intent while satisfying the literal-0 criterion. No behavior change.
- **Files modified:** frontend/src/lib/api/useAttachments.ts
- **Commit:** 6abd3a5

## Notes for downstream plans (07-05 / 07-06 / 07-07)
- Import copy from the `attachments` namespace; representative keys: `dropzonePrompt`, `acceptedHint`, `deleteConfirmTitle`, `count` (plural in en / single in fa), `lightboxCounter` (interpolates `{{current}}`/`{{total}}`).
- Upload/delete mutations already invalidate the host list, so list-row indicators refresh without a manual refetch; components need only invalidate nothing extra.
- The 07-04 backend endpoint contract this was built to: `POST /api/attachments/` (multipart `file` + `transaction`|`cheque`), `GET /api/attachments/?transaction=|cheque=`, `DELETE /api/attachments/{id}/`, wire shape `{id, transaction, cheque, file_url, thumbnail_url, original_filename, content_type, size_bytes, created_at}`.

## Known Stubs

None — this plan is the data layer; components (07-05/06) and the backend endpoint (07-04) land it end-to-end.

## Self-Check: PASSED

- FOUND: frontend/src/lib/api/useAttachments.ts
- FOUND: frontend/src/lib/api/useAttachments.test.ts
- FOUND: frontend/src/i18n/locales/en/attachments.json
- FOUND: frontend/src/i18n/locales/fa/attachments.json
- FOUND: commit e73b923 (test: RED FormData), 312f85a (fix: FormData guard), ae65ac4 (test: RED hooks), 6abd3a5 (feat: hooks + i18n)
