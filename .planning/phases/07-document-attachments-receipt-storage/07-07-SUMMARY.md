---
phase: 07-document-attachments-receipt-storage
plan: 07
subsystem: ui
tags: [react, mui, attachments, dialog, list-row, indicator, staged-upload, rtl, tdd]

# Dependency graph
requires:
  - phase: 07-04
    provides: "/api/attachments/ multipart endpoint + a prefetched {id, thumbnail_url, content_type} attachments summary embedded read-only on each Transaction & Cheque LIST row (N+1-free)"
  - phase: 07-05
    provides: "AttachmentUploader (forwardRef uploadStaged handle, staged/immediate modes) + AttachmentGallery ({target, onRequestDelete})"
  - phase: 07-06
    provides: "AttachmentIndicator ({target, summary, subtitle?}) + AttachmentsDialog + DeleteAttachmentConfirm"
provides:
  - "AddTransactionDialog inline Attachments section — staged AttachmentUploader in create (uploads after the parent save), AttachmentGallery + immediate uploader + DeleteAttachmentConfirm in edit; hidden for transfers"
  - "AddChequeDialog inline Attachments section mirroring the transaction dialog (type: cheque)"
  - "AttachmentIndicator mounted in every Transactions + Cheques list row from the row's embedded summary, opening the post-hoc AttachmentsDialog"
  - "AttachmentSummary type exported from useAttachments; optional read-only attachments? field added to the Transaction + Cheque wire types"
affects: [07-08]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Record-first staged attach (T-07-13): the parent POST resolves and returns the new id, THEN uploaderRef.uploadStaged({type, id}) fires — a failed upload never rolls back the saved record; it keeps the dialog open + reported and stays retryable via the post-hoc dialog"
    - "The inline attachment section adds NO field to the parent RHF payload — attachments are a separate resource POSTed independently"
    - "List-row indicator derives purely from the 07-04 row-embedded summary (never fetches); a successful attach/delete invalidates ['transactions']/['cheques'] (07-02 hooks) so the indicator refreshes without a reload"
    - "Attachments target a single ledger row, so the transaction section is hidden for transfers (two rewritten legs); post-hoc attach on a leg row still works via the indicator"

key-files:
  created:
    - frontend/src/features/cheques/AddChequeDialog.test.tsx
  modified:
    - frontend/src/features/transactions/AddTransactionDialog.tsx
    - frontend/src/features/transactions/AddTransactionDialog.test.tsx
    - frontend/src/features/cheques/AddChequeDialog.tsx
    - frontend/src/features/transactions/TransactionsPage.tsx
    - frontend/src/features/transactions/TransactionsPage.test.tsx
    - frontend/src/features/cheques/ChequesPage.tsx
    - frontend/src/features/cheques/ChequesPage.test.tsx
    - frontend/src/lib/api/useAttachments.ts
    - frontend/src/lib/api/useTransactions.ts
    - frontend/src/lib/api/useCheques.ts

decisions:
  - "Attachments section HIDDEN for transfers in AddTransactionDialog — a transfer is two legs that updateTransfer rewrites, so there is no stable single ledger row to hang a staged create-time upload off; post-hoc attach on an existing leg row still works via the list indicator. Documented scoping decision, not a deviation."
  - "Create-mode upload errors keep the dialog OPEN (uploadErrorRef) with a local attachToast Snackbar, since onClose would unmount the reporting surface — the saved record is safe and the failed files are retryable inline + from the post-hoc AttachmentsDialog (T-07-13)"
  - "Edit-mode inline section wires a real DeleteAttachmentConfirm for the gallery's onRequestDelete (the gallery always renders per-tile delete affordances) rather than leaving a dead button"
  - "DOCS-01 stays Pending — flips to Complete only after the 07-08 live real-Chrome E2E (every prior Phase-7 plan's precedent)"

requirements-completed: []  # DOCS-01 remains Pending until the 07-08 live E2E

# Metrics
duration: ~40min
completed: 2026-07-17
---

# Phase 7 Plan 07: Wire Inline Attach + List-Row Indicators Summary

**The shared 07-05/07-06 attachment components become a usable feature on both DOCS-01 targets: AddTransactionDialog + AddChequeDialog carry an inline "Attachments" section (staged uploader in create that fires against the new record id AFTER the parent save, gallery + immediate uploader + delete-confirm in edit) that adds no field to the parent payload, and every Transactions + Cheques list row renders the AttachmentIndicator off the 07-04 embedded summary — list invalidation keeps it fresh, the record always saves first (T-07-13), all target-discriminated and TDD-covered, zero new dependency.**

## Performance

- **Duration:** ~40 min
- **Completed:** 2026-07-17
- **Tasks:** 2 (both TDD; tests + implementation committed atomically per task)
- **Files:** 11 (1 created, 10 modified)

## Accomplishments

### Task 1 — inline Attachments section in AddTransactionDialog + AddChequeDialog (D-08)
Both dialogs now append an "Attachments" section (`attachments:sectionHeading`, a `Typography component="h3"` heading → `role="heading"`) below the existing fields, before `</DialogContent>`:
- **Create mode** renders a staged `<AttachmentUploader mode="staged" ref={uploaderRef}>`. Picking files does not upload; on submit the parent record saves FIRST and independently — `const created = await createTransaction/createCheque.mutateAsync(...)` → `onSaved()` → `uploadErrorRef.current = false` → (guarded on `created?.id != null`) `await uploaderRef.current?.uploadStaged({ type, id: created.id })` → `if (!uploadErrorRef.current) onClose()`. A failed upload flips `uploadErrorRef` (via the uploader's `onError`) so the dialog stays OPEN with a local `attachToast` Snackbar and inline per-file Retry, while the record remains saved (T-07-13). The attachment section adds **no field** to the RHF/parent payload.
- **Edit mode** renders `<AttachmentGallery target={{type, id}} onRequestDelete={setPendingDelete}>` + `<AttachmentUploader mode="immediate" target={{type, id}}>` + a wired `DeleteAttachmentConfirm` (so the gallery's per-tile delete affordance is live) with the same `attachToast` feedback.
- The transaction section is **hidden for transfers** (`kind !== "transfer"` gate) — a transfer is two rewritten legs, not a single row to attach to. AddChequeDialog has no such case (always shown).

### Task 2 — AttachmentIndicator in the Transactions + Cheques list rows (D-09)
Each row's logical-end action cluster (next to Edit/Delete) now mounts `<AttachmentIndicator target={{type, id: row.id}} summary={row.attachments ?? []} subtitle={...}>`. The indicator derives its four-state variant purely from the 07-04 row-embedded summary (never fetches) and opens the shared post-hoc `AttachmentsDialog` on click. A shared `AttachmentSummary` type (`{id, thumbnail_url, content_type}`) is exported from `useAttachments` and added as an optional read-only `attachments?` field on the `Transaction` + `Cheque` wire types (additive; absent on create/update responses). Because every attachment mutation invalidates `['transactions']`/`['cheques']` (07-02 hooks), the row indicator refreshes without a reload; the indicator is bound to the row's OWN id (T-07-08).

## Verification

- `AddTransactionDialog.test.tsx` 18/18, `AddChequeDialog.test.tsx` 4/4 (new file), `TransactionsPage.test.tsx` 16/16, `ChequesPage.test.tsx` 8/8 — all green.
- **Full frontend suite: 388/388** (49 files, +11 over 07-06's 377) — no regression.
- `docker compose exec -T frontend npx tsc --noEmit`: clean.
- Acceptance greps (all pass): `AttachmentUploader` in both dialogs ≥1 (6/6 with docstrings + imports + usages); `mode="staged"|uploadStaged` in the txn dialog = 3; `AttachmentGallery` in the txn dialog = 2; `AttachmentIndicator` in both pages = 2 each.

### Must-have truths (all verified)
- Both dialogs carry an inline Attachments section — create = staged uploader firing against the NEW record id AFTER the parent save; edit = gallery + immediate uploader.
- The attachment section adds NO field to the transaction/cheque payload (asserted: create payload has no `attachments`/`file` key).
- Each Transactions + Cheques row renders the AttachmentIndicator from its embedded summary, opening the AttachmentsDialog (mounted; a populated row → count 1, an empty row → count 0, target bound to the row's own id).
- A successful attach invalidates `['transactions']`/`['cheques']` (07-02) so the indicator appears/updates without a reload.

## Deviations from Plan

None — the plan's `<action>` was executed as written. Two design details resolved within the plan's stated discretion (UI-SPEC lines 187-199 "staged-uploads discretion"), documented above as decisions rather than deviations:
- The transaction Attachments section is scoped OUT for transfers (no single ledger row; the plan's key_link targets `{type:"transaction", id: created.id}`, which only a non-transfer create yields). Post-hoc attach on a transfer leg row still works via the indicator.
- Create-mode upload failures keep the dialog open (record already saved) rather than closing, so the error stays visible and retryable.

## Known Stubs

None — the dialogs compose the real 07-05 uploader/gallery + 07-06 delete-confirm; the pages mount the real 07-06 indicator off the real 07-04 embedded summary; every path hits the live 07-02 hooks. No hardcoded/placeholder data.

## Threat Flags

None — no new security surface beyond the plan's `<threat_model>`. T-07-13 (staged-upload failure must not corrupt the parent save) is mitigated by the record-first / upload-after ordering with no rollback; T-07-08 (mis-scoped id) is mitigated by binding the indicator to the row's own id against the already owner-scoped list + owner-scoped attachment endpoints (07-04).

## User Setup Required

None — no new deps, env vars, or migrations.

## Next Phase Readiness

- 07-08 (Wave 5) is the final gate: full-suite run + live real-Chrome E2E (real HEIC + PDF → a transaction and a cheque, presigned lightbox, delete, cascade) that flips DOCS-01/DOCS-02 to Complete in REQUIREMENTS.md.
- Both DOCS-01 entry points are now wired end-to-end (attach-while-creating via staged-after-save; post-hoc from the row indicator's AttachmentsDialog) and the row indicators ride the existing list round-trip.
- DOCS-01 remains Pending until the 07-08 live pass.

## Self-Check: PASSED

- All modified/created files present on disk (AddTransactionDialog/AddChequeDialog .tsx + tests, TransactionsPage/ChequesPage .tsx + tests, useAttachments/useTransactions/useCheques, new AddChequeDialog.test.tsx).
- Both task commits verified in git log: `38b9eee` (Task 1 dialogs), `479dab3` (Task 2 indicators).
- 11 new tests + full frontend suite 388/388 + `tsc --noEmit` clean; all acceptance greps pass.

---
*Phase: 07-document-attachments-receipt-storage*
*Completed: 2026-07-17*
