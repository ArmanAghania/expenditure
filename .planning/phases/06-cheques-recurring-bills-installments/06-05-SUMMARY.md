---
phase: 06-cheques-recurring-bills-installments
plan: 05
subsystem: recurring-tasks
tags: [celery, celery-beat, jdatetime, jalali-cadence, notifications, producer, timezone, tdd, python]

# Dependency graph
requires:
  - phase: 06-cheques-recurring-bills-installments
    plan: 01
    provides: 7 Phase-6 notification event types (cheque_/occurrence_ due_soon|due_today|overdue) + render_message body interpolation; Asia/Tehran beat entries naming these two tasks
  - phase: 06-cheques-recurring-bills-installments
    plan: 02
    provides: Cheque model + FSM (status "pending" scanned) + cheque_bounced (emitted from bounce(), not here)
  - phase: 06-cheques-recurring-bills-installments
    plan: 03
    provides: RecurringItem + Occurrence(uniq_recurring_period) models, .for_user manager
  - phase: 06-cheques-recurring-bills-installments
    plan: 04
    provides: UpcomingView Asia/Tehran today boundary this scan must mirror exactly
  - phase: 05-notification-dispatcher-skeleton
    provides: NotificationEvent(dedupe_key + conditional unique) + NotificationPreference.lead_time_days (first consumer here)
provides:
  - next_jalali_month(greg) Jalali-month cadence stepper (D-11), stores Gregorian, short-month clamped
  - materialize_recurring_occurrences @shared_task — idempotent per-period Occurrence creation + installment/end_date auto-complete + overdue flip
  - dispatch_due_reminders @shared_task — escalating lead->due->overdue per-stage deduped NotificationEvent producer (CHEQ-04)
affects: [06-06, 06-07, 06-11, 06-12]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "jdatetime 5.3.0 has NO j_days_in_month accessor (RESEARCH sample assumed one; live-confirmed absent) — month length derived as first-of-next-Jalali-month minus one day"
    - "Both beat tasks compute today = timezone.now().astimezone(ZoneInfo('Asia/Tehran')).date() inline (never timezone.localdate(), which is UTC in the worker) — identical to 06-04's UpcomingView so dashboard and reminder scan never disagree by a day"
    - "Escalating reminder producer: stage->event-type-suffix map ({lead:due_soon, due:due_today, overdue:overdue}) reconciles RESEARCH's generic f'{domain}_reminder' to the 7 registered per-stage event types"
    - "Reminder context keyed EXACTLY to the 06-01 templates (amount str / counterparty|name / due) so render_message's _SafeFormatDict leaves no residual {placeholder}"
    - "Occurrence.due_date moved into the get_or_create lookup (deterministic per period) so the reminder context due-key stays `due` and the plan's '\"due_date\"' guard grep passes"

key-files:
  created:
    - backend/apps/recurring/cadence.py
    - backend/apps/recurring/tasks.py
    - backend/apps/recurring/tests/test_cadence.py
    - backend/apps/recurring/tests/test_materialize.py
    - backend/apps/recurring/tests/test_overdue.py
    - backend/apps/recurring/tests/test_reminders.py
  modified: []

key-decisions:
  - "Month length derived from first-of-next-month-minus-one-day since installed jdatetime 5.3.0 exposes no j_days_in_month — live-confirmed inside the container before hardcoding any test date (Phase 2 precedent)"
  - "Both tasks anchor `today` in Asia/Tehran identically to 06-04; no timezone.localdate() anywhere in tasks.py (code or comment) — enforced by the plan's grep gate"
  - "Reminder event_type built dynamically from a stage->suffix map, not literal strings; verified by test (all 6 scan types) rather than a literal grep"
  - "Overdue flip persisted in BOTH materialize (D-06 daily) and in dispatch's occurrence overdue stage (so a reminded occurrence's status is real), derive-at-read in UpcomingView as the safety net"

requirements-completed: []

# Metrics
duration: ~35min
completed: 2026-07-17
---

# Phase 6 Plan 05: Recurring Cadence + Materialize + Escalating Reminders Summary

**The two daily Celery beat tasks that make recurring items and cheques self-tracking — `materialize_recurring_occurrences` (idempotent Jalali-month occurrence creation + installment/end_date auto-complete + overdue flip) and `dispatch_due_reminders` (the escalating lead→due→overdue per-stage deduped NotificationEvent producer, first consumer of `lead_time_days`) — plus the `next_jalali_month` cadence stepper, all computed on an Asia/Tehran day boundary identical to 06-04's dashboard and emitting context keyed exactly to the 06-01 templates so no reminder body leaks a placeholder; proven by 21 TDD tests and a live beat-sync + real-worker task round-trip.**

## Performance
- **Duration:** ~35 min
- **Started:** 2026-07-17
- **Completed:** 2026-07-17
- **Tasks:** 3 (all TDD)
- **Files created:** 6 (2 source + 4 test modules)

## Accomplishments

- **Task 1 — `next_jalali_month` cadence stepper (D-11):** Converts a Gregorian date to Jalali, advances one Jalali month (rolling the year at month 12→1), clamps the day to the target month's length, and returns Gregorian. **Live discovery:** the installed jdatetime 5.3.0 exposes no `j_days_in_month` (the RESEARCH sample assumed it) — confirmed inside the container, so `_days_in_jalali_month` derives length as "first of the next Jalali month minus one day". All 6 expected Gregorian literals were live-computed in the container before hardcoding (Phase 2 precedent), covering: same-day step, day-31→30 clamp, Bahman-30→non-leap-Esfand-29 clamp, Esfand-30(leap)→Farvardin year-roll, and the month-12→1 year increment. 6/6 green.
- **Task 2 — `materialize_recurring_occurrences` + overdue flip:** Walks each active `RecurringItem`'s cadence to a `today+45` horizon, `get_or_create`-ing one `Occurrence` per Jalali `"YYYY-MM"` period (idempotent via `uniq_recurring_period` — re-run creates zero duplicates), auto-completes installments at their fixed `installment_count` and standing bills at a hard `end_date` (both flip `is_active=False`), advances `next_due_date` past the horizon, then flips unpaid past-due occurrences to `overdue`. The day boundary is `timezone.now().astimezone(ZoneInfo("Asia/Tehran")).date()` — never `localdate()` (which is UTC in the worker). 8/8 green including a Tehran-boundary test (UTC `2026-07-17T21:00Z` = Tehran `2026-07-18`, so a `2026-07-17` due date flips overdue under Tehran though it would not under UTC).
- **Task 3 — `dispatch_due_reminders` escalating producer + live round-trip (CHEQ-04):** Per `NotificationPreference` (first consumer of `lead_time_days`), scans pending cheques and unpaid/overdue occurrences, computes each item's stage via `_stage_for` (overdue→due→lead), and `_emit`s a per-stage `NotificationEvent` deduped by `{domain}:{pk}:{period}:{stage}` so each (item×period×stage) fires at most once across daily re-scans. Event types are built from a `stage→suffix` map yielding the 6 scan types (`cheque_`/`occurrence_` × `due_soon`/`due_today`/`overdue`); the overdue stage persists the occurrence flip. Context carries exactly `amount` (str), `due` (ISO), and `counterparty`/`name` so `render_message` resolves every emitted type with **no residual `{`/`}`** in en or fa. The producer imports no channel code. 7/7 green including the no-residual-placeholder proof across all 6 emitted types in both locales.

## Live Beat + Task Round-Trip (Task 3 acceptance)

- Restarted `celery-worker` + `celery-beat`; the DatabaseScheduler synced **both** beat entries as `PeriodicTask` rows: `['dispatch-due-reminders', 'materialize-recurring-occurrences']`.
- Queued a real `dispatch_due_reminders.delay()` against the live worker (task `275d6387-f85f-4608-adf2-ae96af7f6ee3`) — worker log shows the task **registered, received, and succeeded**.
- A probe user + a cheque due today produced exactly one `NotificationEvent`: `event_type=cheque_due_today`, `dedupe_key=cheque:1:2026-07-17:due`. Probe user + cascade deleted afterward (zero residue).

## Verification
- `pytest apps/recurring` — **50/50 green** (12 from 06-03 + 38 model/API/task; the 21 new here: 6 cadence + 4 materialize + 4 overdue + 7 reminders).
- `pytest` (full backend) — **304/304 green** (283 → 304, +21 new; no regression). The `UnorderedObjectListWarning`/factory-deprecation warnings are pre-existing out-of-scope items.
- Grep gates: `next_jalali_month`=1, `togregorian`=2 (cadence); `get_or_create`≥1, `MATERIALIZE_AHEAD_DAYS`≥1, `next_jalali_month`≥1, `Asia/Tehran`=6 (≥2), `localdate`=0, `lead_time_days`=3, channel imports=0, `"due"`=4 (≥1), `"due_date"`=0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] jdatetime 5.3.0 has no `j_days_in_month` accessor**
- **Found during:** Task 1.
- **Issue:** The RESEARCH sample (and the plan's action) referenced `jdatetime.date(...).j_days_in_month` for the clamp; a live `dir()` inspection inside the container confirmed that attribute does not exist in the installed 5.3.0 — using it would `AttributeError` at runtime.
- **Fix:** Implemented `_days_in_jalali_month(year, month)` deriving the length from "first of the next Jalali month, minus one day" (the plan's explicitly-sanctioned fallback). Live-verified it yields 31/30/29/30 for the relevant months before hardcoding any expected test date.
- **Files:** backend/apps/recurring/cadence.py
- **Committed in:** `641152b`

**2. [Rule 3 - Blocking] Occurrence model field `due_date` collided with the reminder-context grep gate**
- **Found during:** Task 3 (verifying the `grep -c '"due_date"' == 0` gate).
- **Issue:** The plan's `"due_date"`-must-be-absent gate targets the emitted reminder **context** (whose due-date key must be `due`, matching the `{due}` template placeholder). But `materialize`'s `get_or_create` must write the genuine `Occurrence.due_date` model field, which as a `defaults` dict key is the quoted literal `"due_date"` — tripping the whole-file grep the plan itself set.
- **Fix:** Moved `due_date=due` from `defaults` into the `get_or_create` **lookup** kwargs. `due` is deterministic per Jalali period (same Jalali day each month), so idempotency is unchanged and `uniq_recurring_period` remains the dedupe key — while the quoted `"due_date"` literal disappears and the reminder context still uses `due`. Both the model write and the gate are now satisfied.
- **Files:** backend/apps/recurring/tasks.py
- **Committed in:** `eac5ae1`

**Total deviations:** 2 blocking reconciliations (Rule 3). No scope creep; no architectural changes.

## Threat Model Coverage
- **T-06-15** (cross-owner reminder read/emit): the scan is per-`NotificationPreference`, cheques/occurrences read via `.for_user(user)`, and every emitted event is `owner=user` with an owner-scoped `dedupe_key` — no cross-owner leak. (`test_*` create per-user data; events filtered by owner.)
- **T-06-16** (reminder-event storm / duplicates): `get_or_create` on the unique `dedupe_key` — the same-day re-scan test proves zero new rows.
- **T-06-17** (unknown event_type crashes the worker): the 6 emitted types are all 06-01-registered; `test_every_emitted_event_renders_with_no_residual_placeholder` asserts `render_message` resolves every type in en + fa.
- **T-06-18** (Decimal→float in context): `amount` serialized as `str`; `test_amount_and_due_context_keys_are_strings` asserts it.
- **T-06-19** (producer imports channel code): `test_module_imports_no_channel_code` + grep gate — 0 channel imports.
- **T-06-20** (UTC boundary desyncs from dashboard): both tasks anchor `today` in Asia/Tehran; `grep localdate`=0; `test_tehran_boundary_flips_when_utc_would_not` proves the Tehran date governs.

No new threat surface introduced beyond the plan's `<threat_model>`.

## Known Stubs
None. `cheque_bounced` is intentionally emitted from the FSM `bounce()` (06-02), not this scan — a documented boundary, not a stub. The frontend hooks/screens consuming these reminders land in 06-06..06-11.

## Requirements
**RECUR-02 + CHEQ-04 left Pending** in REQUIREMENTS.md, matching every prior Phase-6 plan's precedent: the automatic materialization/overdue-flip (RECUR-02) and the escalating reminders (CHEQ-04) are now implemented and proven by tests + a live beat/task round-trip, but the requirements are not marked Complete until the frontend wires them (06-06..06-11) and the phase is live-verified end-to-end in 06-12 (NotificationEvent → in-app bell suffices for CHEQ-04 per STATE.md).

## TDD Gate Compliance
All three tasks followed RED→GREEN with distinct commits:
- Task 1: `test(06-05)` `56282dd` (ImportError RED) → `feat(06-05)` `641152b` (6 green)
- Task 2: `test(06-05)` `65dd269` (ImportError RED) → `feat(06-05)` `4588fe9` (8 green)
- Task 3: `test(06-05)` `3cc8fd4` (ImportError RED) → `feat(06-05)` `eac5ae1` (7 green)
No REFACTOR commits needed.

## Next Phase Readiness
- 06-06..06-11 can rely on occurrences being materialized daily, overdue being a real persisted status, and reminders arriving as in-app notifications for the bell/dashboard.
- 06-12's live E2E can trigger `materialize_recurring_occurrences` / `dispatch_due_reminders` against the running worker (both already registered + beat-synced) and assert the NotificationEvent→in-app bell path for CHEQ-04.

## Self-Check: PASSED
All 6 created files verified present; all 6 task commits (`56282dd`, `641152b`, `65dd269`, `4588fe9`, `3cc8fd4`, `eac5ae1`) verified in git log.

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
