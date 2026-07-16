---
phase: 06-cheques-recurring-bills-installments
plan: 06
subsystem: ui
tags: [i18n, i18next, react, persian, rtl, l10n]

# Dependency graph
requires:
  - phase: 05-notifications
    provides: "i18n namespace registration pattern (index.ts import + resources + ns array), flat-key JSON + ZWNJ conventions, i18n.test.ts style"
  - phase: 06-04
    provides: "wave dependency — API routing/UpcomingView landed the shapes the dashboard/cheques/recurring screens consume"
provides:
  - "cheques i18n namespace (en+fa): statuses, transitions, confirm dialog (confirm.*), feedback, 409 copy, empty states"
  - "recurring i18n namespace (en+fa): schedule line, installment progress, occurrence statuses, empty state"
  - "dashboard i18n namespace (en+fa): Expected strip, kind badges, relative-time plural keys, empty state"
  - "common nav labels: dashboardMenuItem, chequesMenuItem, recurringMenuItem (en+fa)"
  - "registration of the 3 new namespaces in i18n/index.ts (resources.en/.fa + ns array)"
affects: [06-08, 06-09, 06-10, 06-11, 06-12]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Interface-first i18n: land all phase copy under stable namespace keys before the screens that consume them, so screen plans reference fixed keys with no scavenger hunt"
    - "Persian plural single-form via duplicated _one/_other keys carrying identical text (i18next resolves whichever CLDR category fa selects)"
    - "Shared confirm-dialog copy nested under cheques:confirm.* consumed by both cheques and recurring via a multi-namespace useTranslation"

key-files:
  created:
    - frontend/src/i18n/locales/en/cheques.json
    - frontend/src/i18n/locales/fa/cheques.json
    - frontend/src/i18n/locales/en/recurring.json
    - frontend/src/i18n/locales/fa/recurring.json
    - frontend/src/i18n/locales/en/dashboard.json
    - frontend/src/i18n/locales/fa/dashboard.json
  modified:
    - frontend/src/i18n/index.ts
    - frontend/src/i18n/locales/en/common.json
    - frontend/src/i18n/locales/fa/common.json
    - frontend/src/i18n/i18n.test.ts

key-decisions:
  - "Reused-marked strings (amount/currency/note/name/category labels + amount/account/category/income-source validations + Cancel/Save/Edit/Delete + generic error) were NOT duplicated — they already live in common/transactions; only NEW keys were added"
  - "Confirm-dialog copy placed under cheques:confirm.* (nested) so the shared mark-cashed/mark-paid dialog can load [cheques, recurring, common] and resolve one set of keys"
  - "Persian relative-time count keys ship both _one and _other with identical single-form text; digit localization to Persian numerals is a display-layer concern (i18next interpolates the raw count)"

patterns-established:
  - "Interface-first localization: copy foundation landed ahead of the screens (06-08..06-11) that consume it"
  - "ZWNJ (U+200C) typography preserved verbatim from the UI-SPEC Copywriting Contract in every fa string"

requirements-completed: []  # CHEQ-01/02/03, RECUR-01/02 are advanced but NOT completed here — this is copy-only; they complete when the screens (06-08..06-11) + phase live-verification (06-12) land.

# Metrics
duration: 14min
completed: 2026-07-17
---

# Phase 6 Plan 06: Phase-6 i18n Namespaces Summary

**Landed the `cheques`, `recurring`, and `dashboard` i18n namespaces (en+fa) plus AppBar nav labels — every Phase-6 frontend string verbatim from the UI-SPEC Copywriting Contract, ZWNJ preserved, namespaces registered, tests + tsc green.**

## Performance

- **Duration:** ~14 min
- **Completed:** 2026-07-17
- **Tasks:** 2
- **Files created:** 6
- **Files modified:** 4

## Accomplishments
- Created 6 namespace JSON files (cheques/recurring/dashboard × en/fa) with every user-facing Phase-6 string copied verbatim from 06-UI-SPEC's Copywriting Contract (frontend rows only; the `[backend]` notification rows stay in messages.py from 06-01).
- Registered the 3 namespaces in `i18n/index.ts` (imports + `resources.en`/`resources.fa` + `ns` array).
- Added the 3 AppBar nav labels (`dashboardMenuItem`/`chequesMenuItem`/`recurringMenuItem`) to `common` in both locales — consumed by the 06-09..06-12 nav wiring.
- Extended `i18n.test.ts` with 4 new tests asserting all 3 namespaces resolve representative keys in both locales, the nav labels resolve, and the dashboard relative-time plural keys work.

## Task Commits

Each task was committed atomically:

1. **Task 1: Create cheques + recurring + dashboard namespace files (en+fa)** — `27f17e3` (feat)
2. **Task 2: Register namespaces + add common nav labels + test** — `300486f` (feat)

**Plan metadata:** (this commit) (docs: complete plan)

## Files Created/Modified
- `frontend/src/i18n/locales/{en,fa}/cheques.json` - Cheques namespace: page/dialog copy, field labels, 4-state status chips, transition labels, bounce/cancel confirm dialogs, saved/error/deleted+undo feedback, 409 invalid-transition copy, empty states, and shared `confirm.*` dialog keys.
- `frontend/src/i18n/locales/{en,fa}/recurring.json` - Recurring namespace: page/dialog copy, kind toggle/filter, start-date + installment-count fields, monthly schedule line, installment progress, occurrence statuses, empty state, installment-count validation.
- `frontend/src/i18n/locales/{en,fa}/dashboard.json` - Dashboard namespace: Expected strip (incoming/outgoing/none/caption), Overdue/Upcoming headings, kind badges, To/From rows, quick actions, relative-time plural keys (today/tomorrow/inDays/yesterday/daysAgo), empty state.
- `frontend/src/i18n/index.ts` - Imports + resources + ns array registration of the 3 namespaces.
- `frontend/src/i18n/locales/{en,fa}/common.json` - Added the 3 AppBar nav labels.
- `frontend/src/i18n/i18n.test.ts` - 4 new namespace-load/plural tests.

## Decisions Made
- **No duplication of reused strings.** The UI-SPEC marks several fields/validations/buttons "(reused)" — amount/currency/note/name/category labels, amount/account/category/income-source validations, Cancel/Save-changes/Edit/Delete, and the generic network error (already `common:genericError`). These were intentionally NOT re-added; the new namespaces contain only NEW keys, per the plan's "only add NEW keys" instruction.
- **Confirm-dialog copy nested under `cheques:confirm.*`** so the shared mark-cashed/mark-paid dialog (which loads `[cheques, recurring, common]`) resolves one set of keys rather than duplicating across cheques and recurring.
- **Persian plural single-form via duplicated keys.** `relativeInDays_one`/`_other` and `relativeDaysAgo_one`/`_other` in `fa` carry identical single-form text, so i18next resolves correctly regardless of which CLDR plural category Persian selects for a given count.

## Deviations from Plan

None - plan executed exactly as written. (The i18n test's Persian plural assertion asserts the raw ASCII count `"3 روز دیگر"` rather than Persian digits, because i18next default interpolation does not localize numerals — digit localization is a display-layer concern handled by `formatMoney`/number formatting in the screens, per UI-SPEC Numeral Rules line 118/120. This is a test-correctness detail, not a deviation from the plan's copy contract.)

## Issues Encountered
None.

## Known Stubs
None — this plan is static localized copy content only. No data sources, no placeholder rendering.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- The copy foundation is complete and stable: screen plans 06-08 (Dashboard), 06-09 (Cheques), 06-10 (Recurring), and the mark-cashed/paid confirm dialog can reference fixed namespace keys with no scavenger hunt.
- Nav labels are in `common` ready for the 06-09..06-12 AppBar/route wiring.
- Requirement IDs CHEQ-01/02/03 and RECUR-01/02 are advanced by this copy but complete only once their screens land and the phase live-verification (06-12) passes — not marked complete in REQUIREMENTS.md here, matching prior-phase precedent (requirements marked complete only after live/verified functionality).

## Self-Check: PASSED

- All 6 namespace files + SUMMARY.md present on disk.
- Task commits `27f17e3` and `300486f` present in git history.

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
