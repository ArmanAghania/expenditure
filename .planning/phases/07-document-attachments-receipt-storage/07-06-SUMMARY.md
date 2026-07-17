---
phase: 07-document-attachments-receipt-storage
plan: 06
subsystem: ui
tags: [react, mui, attachments, indicator, dialog, delete-confirm, i18n, rtl, tdd]

# Dependency graph
requires:
  - phase: 07-02
    provides: useAttachments hooks (useDeleteAttachment) + Attachment/AttachmentTarget types + attachments i18n namespace (en+fa)
  - phase: 07-05
    provides: AttachmentGallery ({target, onRequestDelete}) + AttachmentUploader ({target, mode}) shared components
provides:
  - AttachmentIndicator — list-row thumbnail / paperclip+Badge / accent attach-button derived from the row summary; four distinct neutral D-09 states; opens the shared AttachmentsDialog
  - AttachmentsDialog — shared post-hoc management surface composing AttachmentGallery (top) + AttachmentUploader mode=immediate (bottom) for a saved record; hosts the delete-confirm + no-reversal Snackbar
  - DeleteAttachmentConfirm — Destructive-red (color=error), no-reversal confirmation calling useDeleteAttachment; idempotent-success on an already-gone S3 object
affects: [07-07]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Row-level indicator derives its variant purely from the list-embedded summary (07-04) and never fetches — the four D-09 states are the single <img>'s own loading/error, not a query"
    - "opacity load toggle + CircularProgress overlay keeps the decoding <img> in the a11y tree (07-05 lightbox precedent) so getByRole('img') resolves and onError can flip to a neutral BrokenImage"
    - "Destructive delete is a confirm dialog (color=error) with a host-owned no-action Snackbar — the house Undo affordance is deliberately absent because the S3 bytes are irreversibly gone (D-12)"

key-files:
  created:
    - frontend/src/features/shared/AttachmentIndicator.tsx
    - frontend/src/features/shared/AttachmentIndicator.test.tsx
    - frontend/src/features/shared/AttachmentsDialog.tsx
    - frontend/src/features/shared/AttachmentsDialog.test.tsx
    - frontend/src/features/shared/DeleteAttachmentConfirm.tsx
    - frontend/src/features/shared/DeleteAttachmentConfirm.test.tsx
  modified:
    - frontend/src/i18n/locales/en/common.json
    - frontend/src/i18n/locales/fa/common.json

decisions:
  - "Built Task 2 (DeleteAttachmentConfirm) before Task 1's AttachmentsDialog because the dialog imports it — keeps each per-task tsc gate clean (Rule 3 ordering)"
  - "Added the missing common:cancel key (en/fa) the UI-SPEC Copywriting Contract lists as a reused key (Rule 2); AttachmentUploader already referenced it, previously falling back to the raw key"
  - "Used the actually-shipped 07-02 i18n keys addReceipt/count rather than the plan's aspirational attachAction/indicatorCount names (which do not exist in the namespace)"
  - "DOCS-01 stays Pending — flips to Complete only after the 07-08 live E2E (07-01..07-05 precedent)"

requirements-completed: []  # DOCS-01 remains Pending until the 07-08 live E2E

# Metrics
duration: ~25min
completed: 2026-07-17
---

# Phase 7 Plan 06: Attachment Indicator / Dialog / Delete-Confirm Summary

**The post-hoc attach entry point + management surface: a neutral four-state `AttachmentIndicator` (thumbnail / paperclip+count / accent attach-button) that opens a shared `AttachmentsDialog` composing the 07-05 gallery + immediate uploader for a saved record, with a Destructive-red, no-reversal `DeleteAttachmentConfirm` — all target-discriminated, fully TDD-covered, zero new dependency.**

## Performance

- **Duration:** ~25 min
- **Completed:** 2026-07-17
- **Tasks:** 2 (both TDD; executed as Task 2 → Task 1 for the import-dependency)
- **Files:** 8 (6 created, 2 modified)

## Accomplishments

### `DeleteAttachmentConfirm` (D-12 — the phase's first genuine Destructive action-color use)
A lightweight MUI `Dialog`: `deleteConfirmTitle` / `deleteConfirmBody` + a neutral `deleteConfirmDismiss` ("Keep") and a `<Button color="error" variant="contained">` `deleteConfirmButton` ("Delete") — the first genuine use of the Destructive token reserved since Phase 2 (UI-SPEC Note 1). Confirming `await useDeleteAttachment().mutateAsync({ id, target })` → `onDeleted()`; catch → `onError("deleteError")`. The delete hook's double-invalidation (07-02) refreshes the row indicator, and an already-gone S3 object is idempotent-success at the data layer (T-07-11), so it surfaces here as the success path. There is deliberately **no reversal affordance anywhere** (`grep -Eic 'undo'` = 0) — the bytes are gone, so "Undo" would be a lie (UI-SPEC Note 2).

### `AttachmentIndicator` (D-09 — the neutral list-row indicator + post-hoc entry point)
Derives its variant purely from the row-embedded `summary` (07-04) and **never fetches**:
- **0 attachments** → an accent `AttachFile` `IconButton` (`color="primary"`, 44px target, `addReceipt` aria/tooltip) — the "add a receipt without editing" affordance (D-08).
- **1 attachment** → a 40×40 rounded thumbnail: an `<img>` with an `opacity` load toggle + a `CircularProgress` overlay until `onLoad`, a neutral `BrokenImage` on `onError` (still clickable), or a neutral `PictureAsPdf` tile for a single PDF / null-thumb.
- **>1** → a neutral `AttachFile` glyph + a `Badge color="default"` count (Persian digits in `fa`), `count` plural tooltip.

All variants are neutral `text.secondary` — no semantic color (`color="success"` = 0, Note 3). Clicking any variant opens a locally-controlled `AttachmentsDialog` for that exact target. The four D-09 states (loading / error / empty / populated) are all rendered and visually distinct.

### `AttachmentsDialog` (D-08 — the shared post-hoc management surface)
A MarkCashedPaidDialog-style MUI `Dialog` (`fullWidth maxWidth="sm"`): `dialogTitle` + a Label subtitle naming the host record, `DialogContent` = `<AttachmentGallery onRequestDelete={setPendingDelete}>` (top) + a `Divider` + `<AttachmentUploader mode="immediate">` (bottom), `DialogActions` = a neutral `common:cancel` close. The gallery's `onRequestDelete` feeds a locally-held `pendingDelete` that drives `DeleteAttachmentConfirm`; a host-owned **no-action** `Snackbar` shows `deleteSuccess` / error feedback. Every mutation inside already invalidates the host list query (07-02), so the underlying row indicator is current when the dialog closes.

## Verification

- `DeleteAttachmentConfirm.test.tsx` 5/5, `AttachmentIndicator.test.tsx` 9/9, `AttachmentsDialog.test.tsx` 4/4 — all green.
- Full frontend suite: **377/377** (48 files, +18 over 07-05's 359) — no regression.
- `tsc --noEmit`: clean.
- Acceptance greps (all pass): indicator `AttachmentsDialog`≥1, `Badge|AttachFile`≥1, `color="success"`=0; dialog `AttachmentGallery`≥1, `AttachmentUploader`≥1, `mode="immediate"`≥1; confirm `color="error"`≥1, `useDeleteAttachment`≥1, `undo`=0, `deleteConfirmBody|deleteConfirmButton`≥1.

### Must-have truths (all verified)
- Indicator renders per-row from the list summary — one → 40px thumbnail, several → `AttachFile` + `Badge` count, none → accent attach icon-button; all four states distinct + neutral (D-09).
- Clicking the indicator (incl. the no-attachments variant) opens the `AttachmentsDialog`, which for a none-record presents the uploader (D-08).
- The dialog composes the gallery (top) + immediate uploader (bottom) for a known record id (D-08).
- Delete goes through a Destructive-red confirm with NO reversal; success shows a no-Undo Snackbar + invalidates the list so the row indicator updates; an already-gone S3 object surfaces as success (D-12).

## Deviations from Plan

### Auto-fixed / Auto-added

**1. [Rule 3 - Blocking dependency ordering] Built Task 2 before Task 1's AttachmentsDialog**
- **Found during:** Task 1 planning — `AttachmentsDialog` (Task 1) must import `DeleteAttachmentConfirm` (Task 2) to satisfy the plan's "wire onRequestDelete to open DeleteAttachmentConfirm", but Task 1's per-task `tsc` acceptance gate would fail on a missing module.
- **Fix:** Executed the RED/GREEN commits in the order Task 2 → Task 1 so every per-task tsc gate is clean. Both tasks' TDD cycles are intact and committed atomically.
- **Files:** DeleteAttachmentConfirm.{tsx,test.tsx} committed first.
- **Commits:** 23f114f, 88db548 (Task 2) then 122a993, dc85397 (Task 1).

**2. [Rule 2 - Missing critical functionality] Added the mandated `common:cancel` i18n key**
- **Found during:** Task 1 GREEN — the `AttachmentsDialog` Cancel button resolved `common:cancel`, but the key was absent from the common namespace (i18next fell back to the raw "cancel" token). The UI-SPEC Copywriting Contract explicitly lists it as a reused key ("Cancel / انصراف"), and `AttachmentUploader` (07-05) already referenced it with the same silent fallback.
- **Fix:** Added `"cancel": "Cancel"` (en) and `"cancel": "انصراف"` (fa) to the common namespace.
- **Files modified:** frontend/src/i18n/locales/en/common.json, frontend/src/i18n/locales/fa/common.json
- **Commit:** dc85397

**3. [Note - Key naming] Plan's `attachAction`/`indicatorCount` keys don't exist**
- The plan's `<interfaces>` block named `indicatorCount` / `attachAction`, but the 07-02 attachments namespace actually ships `count` (plural in en / single in fa) and `addReceipt` ("Add a receipt"). Used the shipped keys; no behavior gap. No new copy invented.

---

**Total deviations:** 1 ordering (Rule 3), 1 auto-added i18n key (Rule 2), 1 benign key-name reconciliation. No architectural changes; no user permission needed.

## Known Stubs
None — all three components are fully wired: the indicator consumes the row summary and opens the real dialog; the dialog composes the real 07-05 gallery + uploader and the real delete-confirm; the confirm calls the real 07-02 `useDeleteAttachment`. (Host-page mounting of the indicator into the Transactions/Cheques rows and the inline uploader into the add/edit dialogs is 07-07's scope, per the plan.)

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- 07-07 can now mount `<AttachmentIndicator target={...} summary={row.attachments} subtitle={...} />` into the Transactions + Cheques list rows (off the 07-04 embedded summary) and append the inline `AttachmentUploader` (+ edit-mode gallery) into `AddTransactionDialog` / `AddChequeDialog`.
- `AttachmentsDialog` is the shared cross-surface post-hoc surface both host pages open from their row indicators.
- DOCS-01 remains Pending; it flips to Complete only after the 07-08 live real-browser E2E.

## Self-Check: PASSED

- All 6 component/test files present on disk (Indicator/Dialog/Confirm .tsx + .test.tsx).
- All four commits verified in git log: 23f114f, 88db548, 122a993, dc85397.
- 18/18 new component tests + full frontend suite 377/377 + `tsc --noEmit` clean.

---
*Phase: 07-document-attachments-receipt-storage*
*Completed: 2026-07-17*
