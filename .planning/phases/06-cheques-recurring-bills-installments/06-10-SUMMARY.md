---
phase: 06-cheques-recurring-bills-installments
plan: 10
subsystem: ui
tags: [react, mui, accordion, react-hook-form, vitest, recurring, occurrences, d-02, d-05]

# Dependency graph
requires:
  - phase: 06-cheques-recurring-bills-installments
    plan: 06
    provides: "recurring i18n namespace (kind toggle/filter, schedule line, installment progress, occurrence statuses, empty state) + dashboard:markPaid/kindBill/kindInstallment + cheques:confirm.* shared dialog copy"
  - phase: 06-cheques-recurring-bills-installments
    plan: 07
    provides: "useRecurring typed hooks (item CRUD, useOccurrencesQuery, usePayOccurrence); RecurringItem/Occurrence types"
  - phase: 06-cheques-recurring-bills-installments
    plan: 08
    provides: "shared MarkCashedPaidDialog consumed via source={type:'occurrence',occurrence,item}"
  - phase: 04-transactions-transfers
    provides: "AddTransactionDialog conventions (RHF, amountPatternFor unsigned, toEnglishDigits, dateObjectToApi/apiToDateObject, useCalendarConfig); AccountsPage show-archived/Undo treatment"
provides:
  - "RecurringPage — the Recurring management screen: unified kind-badged Accordion item list, kind filter, installment progress + due-now chip in summaries, completed-item treatment under Show completed, delete+Undo, distinct states"
  - "AddRecurringDialog — add/edit recurring item dialog (kind toggle locked in edit, conditional installment count, expense-only category, linked account, currency, start date)"
  - "OccurrenceList — per-period occurrence rows with status chips (Unpaid/Paid/Overdue derived-at-read), expected amount, and Mark-paid wired to the shared confirm dialog"
  - "RecurringItem.linked_account threaded through the 06-07 data layer (type + create payload) so the backend-required field is sent and the D-02 occurrence-account prefill works"
affects: [06-11, 06-12]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Master-detail via MUI Accordion (first repo use, Novel Piece 6): each recurring item is an Accordion whose details lazily mount (slotProps.transition.unmountOnExit) the per-period OccurrenceList; the summary shows installment progress + a due-now status chip without expanding"
    - "Shared occurrence read: both the Accordion summary and the details' OccurrenceList call useOccurrencesQuery(item.id) — TanStack dedupes on the ['occurrences','list',id] key, so the summary gets progress/due-now data at zero extra fetch cost"
    - "Overdue-derived-at-read (RECUR-02 safety net): an unpaid occurrence with due_date < today renders the error-outlined Overdue chip even before the backend flips its status — ISO YYYY-MM-DD strings compare lexicographically, no Date math"
    - "Completed-item treatment reuses the house archived pattern (AccountsPage): is_active===false items sit under a Show-completed Switch at reduced opacity with a success Completed chip; delete is reversible via an Undo Snackbar that re-creates the item"

key-files:
  created:
    - frontend/src/features/recurring/AddRecurringDialog.tsx
    - frontend/src/features/recurring/RecurringPage.tsx
    - frontend/src/features/recurring/OccurrenceList.tsx
    - frontend/src/features/recurring/RecurringPage.test.tsx
  modified:
    - frontend/src/lib/api/useRecurring.ts
    - frontend/src/lib/api/useRecurring.test.ts
    - frontend/src/features/shared/MarkCashedPaidDialog.tsx
    - frontend/src/features/shared/MarkCashedPaidDialog.test.tsx

key-decisions:
  - "Threaded linked_account through the 06-07 data layer (RecurringItem type + RecurringItemCreatePayload) because the 06-04 serializer requires it — omitting it would 400 every create. This unblocked D-02: MarkCashedPaidDialog now prefills the occurrence's account from item.linked_account instead of leaving it empty (the 06-08 deliberate-gap is now closed with a one-line change, as that summary anticipated)"
  - "Kind toggle + start date are LOCKED in edit mode (they fix the item's cadence/termination shape); the update PATCH omits kind/start_date entirely, matching the RecurringItemUpdatePayload Omit"
  - "Category picker is EXPENSE-only (T-06-28) client-side, backing the server's expense validation — a recurring bill/installment only ever generates an expense transaction"
  - "The occurrence pay result reuses the shared confirm dialog's cheques:* messaging (paymentFeedback/error/invalidTransition) rather than inventing new recurring copy + Persian strings — consistent with 06-06 nesting the shared dialog's copy under cheques:confirm.*"

patterns-established:
  - "MUI Accordion master-detail with lazy-mounted details and cache-deduped summary/detail reads"
  - "Overdue derived at read for occurrence status chips"

requirements-completed: []  # RECUR-01/RECUR-02 advanced (UI now present) but left Pending until 06-12 wires routes/nav + live-verifies the phase end-to-end, matching every prior Phase-6 plan's precedent

# Metrics
duration: ~24min
completed: 2026-07-17
---

# Phase 6 Plan 10: Recurring Management Screen Summary

**Built the Recurring screen (UI-SPEC §4, RECUR-01/02): a unified kind-badged `Accordion` item list where each item expands to its per-period `OccurrenceList`, an add/edit dialog with a kind toggle (locked in edit) and a conditional installment-count field over an expense-only category, and per-occurrence status chips (Unpaid/Paid/Overdue derived-at-read) whose Mark-paid button opens the shared `MarkCashedPaidDialog` with an `{type:"occurrence"}` source. Also threaded the backend-required `linked_account` through the 06-07 data layer, closing the 06-08 occurrence-account-prefill gap. 8 new tests, full suite 307/307 green, tsc clean.**

## Performance

- **Duration:** ~24 min
- **Completed:** 2026-07-17
- **Tasks:** 2
- **Files created:** 4; **modified:** 4

## Accomplishments

- **AddRecurringDialog.tsx (Task 1):** Add/edit dialog mirroring AddTransactionDialog's RHF + currency-aware unsigned-amount + calendar date-picker idioms. Kind `ToggleButtonGroup` (Bill/Installment, default Bill) `disabled` in edit; Name; Linked account Select (active, prefilled-archived kept selectable); expense-only Category Select (T-06-28); currency-aware Amount; Currency Select; Installment-count `TextField` shown/required ONLY for installments; Start date picker disabled in edit (immutable cadence anchor). Dirty-gated primary; edits never imply history rewrite (kind/start_date omitted from the PATCH).
- **OccurrenceList.tsx (Task 2):** Given a RecurringItem, reads `useOccurrencesQuery(item.id)`, renders newest-period-first rows with a status chip (Unpaid neutral / Paid `color="success"` / Overdue `color="error"`, Overdue **derived at read** when unpaid && due_date<today), the due date in the user's calendar, the expected amount via `formatMoney`, and — for unpaid/overdue — a Mark-paid button opening `MarkCashedPaidDialog` with `source={type:"occurrence",occurrence,item}`. Empty state uses the item's next_due_date.
- **RecurringPage.tsx (Task 2):** `Container maxWidth="md"`, heading + Add CTA, kind filter Select (All/Bills/Installments). One `RecurringAccordion` per item: kind badge (Bill/Installment) + `EventRepeat`, name (h6), schedule line "Monthly · Next due {{date}}" (+ installment progress "{{paid}} of {{count}}" + per-period amount for installments), a due-now status chip from the current unpaid occurrence, Edit/Delete icons (stopPropagation so they don't toggle), and lazily-mounted `<OccurrenceList>` details. Auto-completed installments (is_active===false) sit under a Show-completed Switch at reduced opacity with a Completed chip; delete → Undo Snackbar re-creates the item. Distinct loading/error/empty/populated states.
- **Data-layer threading:** Added required `linked_account: number` to `RecurringItem` + `RecurringItemCreatePayload` (06-04 serializer requires it) and enabled the D-02 occurrence-account prefill in MarkCashedPaidDialog (`account: item.linked_account`).

## Task Commits

1. **Task 1 — AddRecurringDialog + linked_account threading** — `c1253b5` (feat)
2. **Task 2 — RecurringPage + OccurrenceList + test** — `56c0670` (feat)

**Plan metadata:** (this commit) (docs: complete plan)

## Files Created/Modified

- `frontend/src/features/recurring/AddRecurringDialog.tsx` - add/edit recurring item dialog (kind toggle, conditional installment count, expense category, linked account).
- `frontend/src/features/recurring/RecurringPage.tsx` - unified kind-badged Accordion list, filter, completed treatment, delete+Undo, distinct states.
- `frontend/src/features/recurring/OccurrenceList.tsx` - per-period occurrence rows + status chips + Mark-paid wired to the shared confirm dialog.
- `frontend/src/features/recurring/RecurringPage.test.tsx` - 8 tests (badges/accordions, expand reveals occurrences, Mark paid opens dialog, overdue-at-read chip, completed toggle, kind filter, delete+Undo, empty).
- `frontend/src/lib/api/useRecurring.ts` + `.test.ts` - added required `linked_account` to type + create payload; fixture updated.
- `frontend/src/features/shared/MarkCashedPaidDialog.tsx` + `.test.tsx` - occurrence account now prefills from `item.linked_account` (D-02); fixture updated.

## Decisions Made

- **linked_account threaded through the data layer.** The 06-04 `RecurringItemSerializer` requires `linked_account`, but the 06-07 frontend type/payload omitted it — so a create would 400. Added it (Rule 3, blocking) and, since the item now carries it, enabled the D-02 occurrence-account prefill the 06-08 summary explicitly deferred ("a one-line change if a future plan adds linked_account to RecurringItem").
- **Occurrence pay copy reuses cheques:*.** No recurring-specific pay feedback keys exist; the shared dialog's messaging lives under `cheques:confirm.*` (06-06 decision). `paymentFeedback`/`error` and the `invalidTransition` refresh copy are reused rather than inventing new (and new Persian) strings.
- **MUI Switch renders `role="switch"`** in this version (not checkbox) — the completed-toggle test selects it by that role.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Backend-required `linked_account` missing from the 06-07 data layer**
- **Found during:** Task 1 (AddRecurringDialog needs the linked-account field per UI-SPEC §4c).
- **Issue:** `RecurringItemSerializer` (06-04) declares `linked_account` as a required field, but `RecurringItem`/`RecurringItemCreatePayload` (06-07) omitted it — a create POST would 400, and the dialog had no typed field to bind.
- **Fix:** Added `linked_account: number` to both the read type and the create payload; updated the two existing fixtures (`useRecurring.test.ts`, `MarkCashedPaidDialog.test.tsx`) that construct a `RecurringItem`.
- **Files modified:** frontend/src/lib/api/useRecurring.ts, frontend/src/lib/api/useRecurring.test.ts, frontend/src/features/shared/MarkCashedPaidDialog.test.tsx
- **Verification:** tsc clean; useRecurring + MarkCashedPaidDialog suites green (19/19); full suite 307/307.
- **Committed in:** `c1253b5` (Task 1 commit)

**2. [Rule 2 - Missing Critical] D-02 occurrence account not prefilled**
- **Found during:** Task 1 (after linked_account became available on the item).
- **Issue:** MarkCashedPaidDialog left the occurrence account empty (a 06-08 documented gap, because RecurringItem then had no linked account) — UI-SPEC §5 wants the item's linked account prefilled.
- **Fix:** Prefill `account: item.linked_account` for the occurrence case (still user-editable). Delivers the D-02 field-matrix contract.
- **Files modified:** frontend/src/features/shared/MarkCashedPaidDialog.tsx
- **Verification:** MarkCashedPaidDialog suite green (10/10); tsc clean.
- **Committed in:** `c1253b5` (Task 1 commit)

---

**Total deviations:** 2 auto-fixed (1 blocking data-layer gap, 1 missing-critical D-02 prefill).
**Impact on plan:** Both were necessary for a working create path and the D-02 contract. No scope creep beyond threading one already-server-required field; no architectural change.

## Issues Encountered

- Two RecurringPage tests failed on first run for test-precision reasons (not component bugs): the Overdue chip legitimately appears in BOTH the summary due-now affordance and the expanded occurrence row (asserted via `findAllByText`), and MUI's Switch exposes `role="switch"` rather than `checkbox`. Both test assertions were corrected; 8/8 green.

## Threat Model Coverage

- **T-06-27** (UI exposing occurrence status edit): no direct status control exists — the only mutation path is the Mark-paid button opening the shared confirm dialog, which POSTs to the server-enforced pay `@action`. The overdue chip is a read-only derivation, never a writable status.
- **T-06-28** (recurring category not expense → mis-categorized ledger row): the AddRecurringDialog category Select is filtered to `useCategoriesQuery("expense")` client-side, backing the server's expense validation.

No new trust boundary — the screen is a client over the already-owner-scoped 06-04/06-07 endpoints.

## Known Stubs

None. All data is wired to live hooks. Route/nav wiring is 06-12 (a documented phase boundary), and RECUR-01/02 are marked Complete only after the 06-12 live E2E — matching every prior Phase-6 plan.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- 06-11 (Dashboard) can mount the same shared `MarkCashedPaidDialog` for its quick actions; the occurrence-account prefill it now inherits is live.
- 06-12 wires `/recurring` into the Router + AppBar (nav label `common:recurringMenuItem` already exists from 06-06) and runs the phase's live real-Chrome E2E, at which point RECUR-01/02 are marked Complete in REQUIREMENTS.md.

## Self-Check: PASSED

- All 4 created files verified present on disk (AddRecurringDialog.tsx, RecurringPage.tsx, OccurrenceList.tsx, RecurringPage.test.tsx).
- Both task commits (`c1253b5`, `56c0670`) verified in git history.
- Full frontend suite re-confirmed: 307/307 vitest green, tsc --noEmit clean; all acceptance greps meet thresholds.

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
