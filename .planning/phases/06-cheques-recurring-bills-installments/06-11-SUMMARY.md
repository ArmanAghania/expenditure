---
phase: 06-cheques-recurring-bills-installments
plan: 11
subsystem: ui
tags: [react, mui, tanstack-query, i18n, dashboard, relative-time, d-03, d-09]

# Dependency graph
requires:
  - phase: 06-cheques-recurring-bills-installments
    plan: 07
    provides: "useUpcomingQuery -> {expected: Record<cur,{incoming,outgoing}>, overdue/upcoming: UpcomingRow[]}; useChequesQuery + useRecurringItemsQuery/useOccurrencesQuery for row resolution"
  - phase: 06-cheques-recurring-bills-installments
    plan: 08
    provides: "MarkCashedPaidDialog (D-02/D-12 shared confirm) + MarkCashedPaidSource discriminated union"
  - phase: 06-cheques-recurring-bills-installments
    plan: 06
    provides: "dashboard i18n namespace (Expected strip, kind badges, relative-time plural keys, empty state) + To/From counterparty keys"
  - phase: 05-notifications
    provides: "relativeTime bucketed-formatter precedent (past-only) this plan extends with future buckets"
provides:
  - "UpcomingDuePage — the combined Upcoming/Due Dashboard (D-09): neutral per-currency Expected strip (D-03), Overdue-then-Upcoming grouped cheque+occurrence rows with relative+absolute due dates, inline Mark-cashed/paid quick actions, positive all-caught-up empty state"
  - "dueRelativeTime — future+past due-date relative bucketing (today/tomorrow/in N days/yesterday/N days ago) with a >14-day absolute-only null fallback and fa Persian-digit localization"
affects: [06-12]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Row-resolution launcher components: the /api/upcoming/ row carries only an id (+ item name for occurrences), so a small ChequeMarkLauncher / OccurrenceMarkLauncher resolves it to the full Cheque (useChequesQuery cache) or Occurrence+RecurringItem before mounting the shared MarkCashedPaidDialog -- keeping the dynamic per-click hook calls isolated and rules-of-hooks clean"
    - "String-only zero test (isNonZeroAmount = /[1-9]/.test) to hide a currency's un-funded Expected direction without ever coercing money to a JS number (Pitfall 1) -- the backend always emits both incoming/outgoing keys defaulting to '0'"
    - "Future+past relative-time as the Phase-5 formatter's sibling (a NEW file in the dashboard namespace, not a mutation of the shared notifications relativeTime.ts) -- whole-day delta computed against LOCAL midnights so 'today' is time-of-day agnostic"

key-files:
  created:
    - frontend/src/features/dashboard/dueRelativeTime.ts
    - frontend/src/features/dashboard/dueRelativeTime.test.ts
    - frontend/src/features/dashboard/UpcomingDuePage.tsx
    - frontend/src/features/dashboard/UpcomingDuePage.test.tsx
  modified: []

key-decisions:
  - "Expected figures render in neutral text.primary with a data-testid the test asserts is never success-classed, currency as a neutral outlined Chip, per-currency rows only (D-03/T-06-29/T-06-30) -- structurally impossible to blend or read as a real balance"
  - "Occurrence rows are resolved to their parent RecurringItem by NAME (the 06-04 upcoming row carries the occurrence id + item name but NOT the recurring_item id) then the occurrence is looked up within that item's occurrences by id -- documented as a data-shape limitation, not a name-collision-proof match"
  - "Requirements CHEQ-04/RECUR-02 left Pending in REQUIREMENTS.md, matching every prior Phase-6 plan: the dashboard surface lands here but the requirements complete only after route/nav wiring + live E2E in 06-12"

patterns-established:
  - "Combined dashboard as read-only aggregation that mutates nothing except through the shared confirm dialog launched by a row quick action"

requirements-completed: []  # CHEQ-04, RECUR-02 advanced but NOT completed -- complete after 06-12 route wiring + live E2E, per prior-phase precedent.

# Metrics
duration: ~11min
completed: 2026-07-17
---

# Phase 6 Plan 11: Combined Upcoming/Due Dashboard Summary

**Built `UpcomingDuePage` (UI-SPEC §2, D-09) — the authenticated landing payoff view: a neutral, never-blended, never-green per-currency "Expected" strip of pending-cheque Incoming/Outgoing figures (D-03) with the "not reflected in your balances" caption, then an Overdue group (error-tone heading + `ReportProblemOutlined` glyph) and an Upcoming group of cheque + occurrence rows carrying a type icon, kind badge, To/From counterparty, relative + absolute due date, Overdue/Bounced attention chips, a neutral amount, and an inline Mark-cashed/Mark-paid quick action that resolves the row into the full Cheque / Occurrence+item and opens the shared `MarkCashedPaidDialog` (bounced cheque → View → `/cheques`); plus a genuinely-positive "You're all caught up" empty state. Also shipped `dueRelativeTime`, the future+past relative-time bucketer with a >14-day absolute-only fallback and fa digit localization. 21/21 vitest (14 helper + 7 page) + tsc clean.**

## Performance

- **Duration:** ~11 min
- **Started:** 2026-07-16T23:39:48Z
- **Completed:** 2026-07-17
- **Tasks:** 2 (Task 1 TDD)
- **Files created:** 4 (2 helper + 2 page, each with its test); **modified:** 0

## Accomplishments

- **dueRelativeTime.ts (Task 1, TDD):** `dueRelativeTime(dueIso, now, t, locale) -> string | null`. A whole-day signed delta computed against each date's LOCAL midnight (time-of-day agnostic, `Math.round` DST-tolerant) mapped to `today`/`tomorrow`/`in N days` (≤+14) and `yesterday`/`N days ago` (≥−14); anything beyond ±14 days returns `null` so the caller shows only the absolute date. fa localizes the interpolated count to Persian digits (mirrors the Phase-5 formatter). 14 tests: every bucket, both ±14 inclusive edges, the >14 null cases each direction, and fa digit localization — RED (`ee58aee`) → GREEN (`4f67896`).
- **UpcomingDuePage.tsx (Task 2):** `Container maxWidth="md"`, Display heading, then the Expected strip and (xl gap) the Upcoming & due list.
  - **Expected strip (D-03):** per-currency Incoming/Outgoing via `formatMoney` in neutral `text.primary`, currency as a neutral outlined `<bdi>` Chip, a currency's un-funded direction hidden via a string-only zero test; the strip stays present with a "No pending cheques." line when empty. Never `color="success"` (grep = 0), never balance-styled — the visual enforcement of D-03/T-06-29/T-06-30.
  - **Overdue then Upcoming groups:** the Overdue heading carries the `ReportProblemOutlined` glyph + heading both in `error.main` (indicator, not a button); rows render a type icon (`ReceiptLong`/`EventRepeat`) + neutral kind badge, the To/From counterparty or item name, `dueRelativeTime · absolute` due, an Overdue/Bounced attention chip, a neutral end-aligned amount, and a quick action.
  - **Quick actions + resolution:** pending cheque → Mark cashed; unpaid/overdue occurrence → Mark paid; bounced cheque → View (`navigate("/cheques")`). A mark action mounts `ChequeMarkLauncher` (resolves the cheque from `useChequesQuery`) or `OccurrenceMarkLauncher` (matches the parent item by name, then the occurrence by id) and opens the shared `MarkCashedPaidDialog`; success/`invalidTransition`(refetch)/`recordError` feedback reuses the cheques confirm copy.
  - **Distinct states:** loading `CircularProgress`, error `Alert`, the positive `CheckCircleOutlined` + "You're all caught up" empty state, and the populated grouped list.
  - **7 page tests** (mocked hooks + stubbed dialog + mocked `useNavigate`): per-currency figures never success-classed, one-direction currency shows only that figure, two currencies never blended (two distinct figures), Overdue-before-Upcoming DOM order, Mark cashed opens the dialog with a cheque source, a bounced row shows View (→ `/cheques`), and the all-caught-up empty state.

## Task Commits

1. **Task 1 — dueRelativeTime (TDD):** RED `ee58aee` (test) → GREEN `4f67896` (feat)
2. **Task 2 — UpcomingDuePage:** `0681801` (feat)

**Plan metadata:** (this commit) (docs: complete plan)

## Files Created/Modified

- `frontend/src/features/dashboard/dueRelativeTime.ts` — future+past due-date relative bucketing with the >14-day null fallback + fa digits.
- `frontend/src/features/dashboard/dueRelativeTime.test.ts` — 14 deterministic (injected-`now`) bucket + edge + fa tests.
- `frontend/src/features/dashboard/UpcomingDuePage.tsx` — the combined Upcoming/Due Dashboard (Expected strip + Overdue/Upcoming groups + quick actions + states + row-resolution launchers).
- `frontend/src/features/dashboard/UpcomingDuePage.test.tsx` — 7 page tests (Expected strip D-03, grouping, quick actions, empty state).

## Decisions Made

- **Neutral Expected strip is structural, not cosmetic:** figures use `text.primary` with a `data-testid` the test asserts is never success-classed; a per-currency string-only zero test hides an un-funded direction so a currency shows only the direction it actually has a pending cheque in. Two currencies render as two separate figures — no blended total exists to render (D-03).
- **Occurrence → item resolution by name:** the 06-04 `/api/upcoming/` occurrence row carries the occurrence id + the item name but not the `recurring_item` id, so the launcher matches the parent by name and then the occurrence by id within it. Documented as a data-shape limitation (see Deviations).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Plan referenced un-prefixed dashboard relative-time i18n keys that don't exist**
- **Found during:** Task 1 (implementing `dueRelativeTime`).
- **Issue:** The plan's `<behavior>`/acceptance grep named the keys `dashboard:today` / `tomorrow` / `inDays` / `yesterday` / `daysAgo`. The keys 06-06 actually shipped are `relativeToday` / `relativeTomorrow` / `relativeInDays` / `relativeYesterday` / `relativeDaysAgo` (the `relative*` prefix, verified in `dashboard.json`). Using the un-prefixed keys would leave the raw key string visible (missing translation).
- **Fix:** Used the actually-shipped `dashboard:relative*` keys so the strings resolve. The literal acceptance grep (`dashboard:today\|…`) therefore returns 0, but the equivalent grep against the shipped key names returns 5 (≥4) and all 14 tests pass — the real gate.
- **Files modified:** frontend/src/features/dashboard/dueRelativeTime.ts
- **Verification:** 14/14 dueRelativeTime tests green (strings resolve to real copy, incl. fa).
- **Committed in:** `4f67896`

**2. [Rule 3 - Blocking] MUI icon `CheckCircleOutline` does not exist in the installed @mui/icons-material**
- **Found during:** Task 2 verification (first test run failed to resolve the import).
- **Issue:** UI-SPEC named `CheckCircleOutline`; `@mui/icons-material/CheckCircleOutline.js` is absent — the installed package ships `CheckCircleOutlined` (with the trailing 'd').
- **Fix:** Imported `@mui/icons-material/CheckCircleOutlined` for the positive empty-state glyph. Same outline glyph, visually per spec.
- **Files modified:** frontend/src/features/dashboard/UpcomingDuePage.tsx
- **Verification:** test suite resolves + runs; `tsc --noEmit` clean.
- **Committed in:** `0681801`

---

**Total deviations:** 2 auto-fixed (1 i18n-key correction, 1 blocking icon-name fix). No scope creep; no architectural changes.

### Deliberate scope note (not a deviation)

- **Occurrence rows are matched to their RecurringItem by name.** The `/api/upcoming/` occurrence row shape (06-04) carries the occurrence id and the item name but not the `recurring_item` id, so `OccurrenceMarkLauncher` matches the parent item by name and then the occurrence by id within that item's occurrences. This is correct for distinct item names; two active recurring items sharing an identical name is an unhandled edge. If a future contract adds `recurring_item` to the upcoming row, this becomes a one-line id match. (Consistent with 06-08's precedent of documenting a data-layer gap rather than inventing a field.)

## Issues Encountered

None beyond the two auto-fixed deviations above.

## Threat Model Coverage

- **T-06-29** (Expected figures read as a real balance): the Expected figures render in neutral `text.primary` (never `color="success"`, grep = 0), never styled like a balance, under the explicit "Pending cheques — not yet reflected in your balances." caption; a test asserts no figure carries a success class (D-03).
- **T-06-30** (cross-currency blending into one total): the strip renders one row per currency straight off the backend's structural per-currency `expected` dict; a test asserts two currencies produce two distinct figures with no combined total. Blending is impossible by construction (backend never blends; UI renders per currency).
- Owner-scoping is enforced server-side by `UpcomingView.for_user()` (06-04); this screen reads only the current user's aggregation and adds no trust boundary.

## Known Stubs

None. The page is fully wired to the live `useUpcomingQuery` payload and mounts the live `MarkCashedPaidDialog`. Route/nav wiring (mounting the page at `/`) is 06-12 — a documented phase boundary, not a stub.

## Requirements

**CHEQ-04 and RECUR-02 left Pending** in REQUIREMENTS.md, matching every prior Phase-6 plan: this plan lands the dashboard surface that delivers CHEQ-04's in-app upcoming-due view and the RECUR-02 at-a-glance view, but the requirements are marked Complete only once 06-12 wires the route/nav and the phase is live-verified end-to-end.

## Threat Flags

None — no new network endpoint, auth path, file access, or schema surface introduced (read-only consumer of the already-owner-scoped 06-04/06-07 endpoints).

## Next Phase Readiness

- 06-12 can mount `<UpcomingDuePage />` at the `/` index route (ProtectedRoute-gated) and add the Dashboard nav item (the `common:dashboardMenuItem` label already shipped in 06-06), then run the phase's live real-Chrome E2E and mark CHEQ-04/RECUR-02 complete.
- The page needs no new props; it self-fetches via `useUpcomingQuery` and resolves rows for the shared dialog on its own.

## Self-Check: PASSED

- All 4 created files verified present on disk.
- Task commits `ee58aee` (RED), `4f67896` (GREEN), `0681801` (feat) verified in git history.
- 21/21 vitest (14 dueRelativeTime + 7 UpcomingDuePage) + tsc clean re-confirmed; acceptance greps meet thresholds (useUpcomingQuery 3, MarkCashedPaidDialog 4, color="success" 0, formatMoney 2, ReportProblemOutlined 2, relative keys 5, toPersianDigits 2).

## TDD Gate Compliance

Task 1 followed the RED→GREEN gate: `test(06-11)` commit `ee58aee` (failing) precedes the `feat(06-11)` commit `4f67896` (passing). No REFACTOR commit was needed.

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
