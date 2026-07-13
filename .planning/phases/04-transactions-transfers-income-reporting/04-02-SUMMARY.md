---
phase: 04-transactions-transfers-income-reporting
plan: 02
subsystem: ui
tags: [react, i18n, i18next, react-date-object, react-multi-date-picker, jalali, vitest, tdd]

# Dependency graph
requires:
  - phase: 02-authentication-i18n-settings
    provides: "i18n bootstrap (namespace registration pattern), dateAdapter.ts CalendarPref/useCalendarConfig, react-date-object subpath typings, live-verified Jalali/Gregorian date pairs"
  - phase: 03-accounts-categories
    provides: "categories i18n namespace (extended with deleteInUseError), locale key-naming house style"
provides:
  - "apiDate.ts — the single tested Jalali<->Gregorian conversion boundary for the API wire (dateObjectToApi, apiToDateObject, thisMonthRange)"
  - "transactions i18n namespace registered with complete 65-key en/fa copy from the approved UI-SPEC Copywriting Contract"
  - "common.json nav strings (transactionsMenuItem, incomeSourcesMenuItem) and categories.json deleteInUseError (409 in-use copy) in both locales"
affects: [04-transactions-frontend, 04-income-sources-frontend, 06-cheques, transactions-ui, filter-bar, add-transaction-dialog]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Gregorian-only API wire format: every date crossing the API boundary routes through apiDate.ts (Pitfall 6 / T-04-05 mitigation)"
    - "'This month' default range computed in the user's calendar_pref month boundary, not always Gregorian"
    - "Injectable `today` parameter for deterministic date-range testing"

key-files:
  created:
    - frontend/src/lib/date/apiDate.ts
    - frontend/src/lib/date/apiDate.test.ts
    - frontend/src/i18n/locales/en/transactions.json
    - frontend/src/i18n/locales/fa/transactions.json
  modified:
    - frontend/src/i18n/index.ts
    - frontend/src/i18n/i18n.test.ts
    - frontend/src/i18n/locales/en/common.json
    - frontend/src/i18n/locales/fa/common.json
    - frontend/src/i18n/locales/en/categories.json
    - frontend/src/i18n/locales/fa/categories.json

key-decisions:
  - "Assumption A2 resolved: DateObject.toFirstOfMonth() EXISTS on react-date-object@2.1.9 (verified in index.d.ts line 279 and at test runtime) — the setDay(1) fallback was not needed"
  - "thisMonthRange normalizes any injected `today` into the pref's calendar via .convert() so the month boundary is always computed in the calendar the user perceives"
  - "Imported DateObject from react-multi-date-picker and Calendar/Locale types from react-date-object — both pass tsc --noEmit cleanly"

patterns-established:
  - "apiDate boundary: dateObjectToApi/apiToDateObject are the ONLY sanctioned date-conversion path for API traffic; no `new Date(` or `toLocaleDateString` near wire dates"
  - "Jalali test fixtures: only the two live-verified pairs (1404-01-01<->2025-03-21, 1403-12-30<->2025-03-20) plus same-month day arithmetic — never invented Jalali dates"

requirements-completed: [TXN-06]

# Metrics
duration: 6min
completed: 2026-07-13
---

# Phase 4 Plan 02: Date Boundary + Transactions i18n Summary

**Tested Gregorian-only API date boundary (apiDate.ts with Jalali-aware thisMonthRange) plus the complete 65-key en/fa transactions i18n namespace copied verbatim from the approved UI-SPEC Copywriting Contract**

## Performance

- **Duration:** ~6 min
- **Started:** 2026-07-13T18:57:42Z
- **Completed:** 2026-07-13T19:03:30Z
- **Tasks:** 2 (Task 1 TDD: RED + GREEN commits)
- **Files modified:** 10

## Accomplishments

- Pitfall 6 (raw Jalali string silently parsing as ancient-Gregorian on the wire) closed at a single shared, tested utility layer before any Phase 4 screen exists — 9 tests covering Nowruz, the Jalali leap day (Esfand 30), round-trips, and ASCII ISO output
- `thisMonthRange("jalali")` proven to return the JALALI month boundary (2025-02-19 for a 1403-12-30 "today"), not the Gregorian 1st — the D-09 "this month" default means the month the user perceives
- All Phase 4 user-facing copy locked in both locales with exact key-set parity (65/65 keys, diff empty), including `{{account}}` i18next interpolation for transfer rows
- Nav strings and the category-409 `deleteInUseError` copy landed in `common`/`categories` namespaces (no "archive" mention — Category has no archive flag)

## Task Commits

Each task was committed atomically:

1. **Task 1 (RED): failing apiDate boundary tests** - `30e1f42` (test)
2. **Task 1 (GREEN): Gregorian-only API date boundary** - `95624e4` (feat)
3. **Task 2: transactions i18n namespace + common/categories additions** - `844f6ce` (feat)

## Files Created/Modified

- `frontend/src/lib/date/apiDate.ts` - dateObjectToApi / apiToDateObject / thisMonthRange; the single Jalali<->Gregorian wire boundary
- `frontend/src/lib/date/apiDate.test.ts` - 9 tests on live-verified pairs: round-trip, leap-year, month-boundary, ASCII pattern
- `frontend/src/i18n/locales/{en,fa}/transactions.json` - full 65-key Copywriting Contract copy
- `frontend/src/i18n/index.ts` - transactions namespace registered (imports + both resources maps + ns array)
- `frontend/src/i18n/i18n.test.ts` - en/fa namespace resolution, fallback-vs-translation proof, {{account}} interpolation
- `frontend/src/i18n/locales/{en,fa}/common.json` - transactionsMenuItem / incomeSourcesMenuItem
- `frontend/src/i18n/locales/{en,fa}/categories.json` - deleteInUseError (409 in-use copy)

## Decisions Made

- **A2 resolved:** `toFirstOfMonth()` exists on the installed react-date-object@2.1.9 (present in its `index.d.ts` and verified passing at test runtime), so `thisMonthRange` uses it directly; the documented `setDay(1)` fallback was never needed.
- `thisMonthRange` converts any injected `today` into the pref's calendar before computing the boundary, so callers cannot accidentally get a wrong-calendar month edge.
- The Jalali month-boundary test asserts `2025-02-19` derived by day arithmetic from the verified `1403-12-30 <-> 2025-03-20` pair (days within one Jalali month map to consecutive Gregorian days) plus a structural round-trip proof (`1403-12-01`) — no invented Jalali fixture pairs.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None. RED failed exactly as expected (unresolved `./apiDate` import), GREEN passed on first run, full frontend suite (21 files / 108 tests) green with no regressions, `tsc --noEmit` clean throughout.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Every later Phase 4 frontend plan (filter bar, Add Transaction dialog, transaction list, income sources UI) can now import `dateObjectToApi`/`apiToDateObject`/`thisMonthRange` and consume the `transactions` namespace — both zero-dependency foundations are in place.
- Downstream plans MUST route all wire dates through `apiDate.ts` (T-04-05 mitigation) — grep guard: no `format("YYYY-MM-DD")` on non-Gregorian DateObjects outside this module.

## Self-Check: PASSED

- FOUND: frontend/src/lib/date/apiDate.ts
- FOUND: frontend/src/lib/date/apiDate.test.ts
- FOUND: frontend/src/i18n/locales/en/transactions.json
- FOUND: frontend/src/i18n/locales/fa/transactions.json
- FOUND commit: 30e1f42
- FOUND commit: 95624e4
- FOUND commit: 844f6ce

---
*Phase: 04-transactions-transfers-income-reporting*
*Completed: 2026-07-13*
