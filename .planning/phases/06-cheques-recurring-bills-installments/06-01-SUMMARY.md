---
phase: 06-cheques-recurring-bills-installments
plan: 01
subsystem: infra
tags: [django-fsm-2, celery, celery-beat, notifications, i18n, python, str-format]

# Dependency graph
requires:
  - phase: 05-notification-dispatcher-skeleton
    provides: NotificationEvent producer→dispatcher→channel spine, render_message registry, CELERY_BEAT_SCHEDULE, -Q celery,notifications worker
provides:
  - django-fsm-2 dependency importable inside the backend/celery images (django_fsm.FSMField/transition/TransitionNotAllowed)
  - apps.cheques + apps.recurring registered Django apps (empty scaffolds passing manage.py check)
  - CELERY_TIMEZONE=Asia/Tehran day-boundary anchor for the beat scheduler
  - two stable-named daily beat entries (materialize-recurring-occurrences @01:00, dispatch-due-reminders @08:00) targeting the as-yet-uncreated 06-05 tasks
  - 7 Phase-6 notification event types (cheque_due_soon/due_today/overdue/bounced + occurrence_due_soon/due_today/overdue) with en+fa copy and LINKS targets
  - render_message body interpolation from event.context via a missing-key-safe single-brace str.format map
affects: [06-02, 06-03, 06-04, 06-05, 06-12]

# Tech tracking
tech-stack:
  added: [django-fsm-2==4.2.4]
  patterns: ["cross-app shared-config edits landed one wave ahead of the parallel app plans", "notification event types registered before any producer emits them (crash-gate-first)", "missing-key-safe str.format body interpolation via a __missing__ dict subclass"]

key-files:
  created:
    - backend/apps/cheques/__init__.py
    - backend/apps/cheques/apps.py
    - backend/apps/recurring/__init__.py
    - backend/apps/recurring/apps.py
    - backend/apps/notifications/tests/test_messages.py
  modified:
    - backend/requirements/base.txt
    - backend/config/settings/base.py
    - backend/apps/notifications/messages.py

key-decisions:
  - "django-fsm-2 stays out of INSTALLED_APPS (ships no models); import module remains django_fsm"
  - "Converted UI-SPEC i18next double-brace placeholders to single-brace str.format form for the stored backend templates — double braces would escape to a literal {amount} and never substitute"
  - "_SafeFormatDict.__missing__ returns the literal {key} so a template/context key mismatch degrades to a visible token instead of KeyError-crashing the dispatch worker"
  - "CELERY_TIMEZONE=Asia/Tehran anchors only the beat scheduler; Django TIME_ZONE stays UTC and the reminder scan/overdue-flip tasks (06-05) must compute today in Tehran themselves"

patterns-established:
  - "Crash-gate-first: every new notification event_type is registered in MESSAGES+LINKS before any producer emits it"
  - "Body interpolation lives in render_message (not the channels) so all three channels receive the already-substituted body"

requirements-completed: []

# Metrics
duration: ~15min
completed: 2026-07-17
---

# Phase 6 Plan 01: Backend Foundation Summary

**django-fsm-2 dependency + apps.cheques/apps.recurring scaffolds + Asia/Tehran Celery beat schedule + 7 Phase-6 notification event types with missing-key-safe body interpolation in render_message.**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-07-17T00:00:00Z
- **Completed:** 2026-07-17
- **Tasks:** 2
- **Files modified:** 8 (5 created, 3 modified)

## Accomplishments
- Added `django-fsm-2==4.2.4`, rebuilt backend/celery-worker/celery-beat images, and verified `django_fsm` (FSMField/transition/TransitionNotAllowed) imports inside them — the FSM foundation 06-02's Cheque model needs.
- Scaffolded and registered `apps.cheques` (ChequesConfig) and `apps.recurring` (RecurringConfig); `manage.py check` passes clean with both loaded.
- Set `CELERY_TIMEZONE = "Asia/Tehran"` and added two stable-named daily beat entries (`materialize-recurring-occurrences`, `dispatch-due-reminders`) pointing at 06-05's future task modules (a startup warning until they exist, never a settings-load error).
- Registered all 7 Phase-6 event types (cheque_* → `/cheques`, occurrence_* → `/recurring`) with verbatim UI-SPEC en+fa copy, closing render_message's ValueError crash gate before any producer emits them.
- Added the missing body-interpolation step: `render_message` now substitutes the body from `event.context` via a missing-key-safe single-brace `str.format` map, so Phase-6 reminders render their real amount/counterparty/name/due — never a literal `{amount}` — and a missing key can never crash the dispatch worker.

## Task Commits

Each task was committed atomically:

1. **Task 1: Add django-fsm-2, scaffold apps, wire settings** - `aa48bbb` (feat)
2. **Task 2 (TDD RED): failing tests for 7 event types + interpolation** - `a248a66` (test)
3. **Task 2 (TDD GREEN): register event types + body interpolation** - `567b7dc` (feat)

**Plan metadata:** (final docs commit)

## Files Created/Modified
- `backend/apps/cheques/__init__.py` / `apps.py` - ChequesConfig app scaffold
- `backend/apps/recurring/__init__.py` / `apps.py` - RecurringConfig app scaffold
- `backend/requirements/base.txt` - added django-fsm-2==4.2.4
- `backend/config/settings/base.py` - crontab import, INSTALLED_APPS +2, CELERY_TIMEZONE, 2 beat entries
- `backend/apps/notifications/messages.py` - 7 event types in MESSAGES+LINKS + _SafeFormatDict + body format_map
- `backend/apps/notifications/tests/test_messages.py` - 5 new tests (resolution, interpolation, missing-key safety, test-event no-op, unknown-type guard)

## Decisions Made
- django-fsm-2 deliberately NOT in INSTALLED_APPS (ships no models); import module stays `django_fsm`.
- Converted UI-SPEC i18next double-brace placeholders to single-brace `str.format` form for the stored templates (the one required deviation from "verbatim" — double braces would escape to a literal `{amount}` and never substitute).
- Interpolation lands in `render_message`, not the channels, so all three channels get the substituted body.
- CELERY_TIMEZONE anchors only the beat scheduler; `TIME_ZONE` stays UTC — 06-05's worker tasks must compute "today" in Tehran themselves.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Explanatory comment tripped the no-double-brace acceptance grep**
- **Found during:** Task 2 (registry additions)
- **Issue:** The explanatory comment justifying the single-brace conversion literally spelled the i18next `{{amount}}` form, so `grep -c '{{' messages.py` returned 2 instead of the required 0 — a false positive that would fail the acceptance check the plan set to guard against a real double-brace leak into a stored template.
- **Fix:** Reworded the comment to describe "i18next double-brace form" without writing the literal `{{`. No stored template ever contained double braces.
- **Files modified:** backend/apps/notifications/messages.py
- **Verification:** `grep -c '{{' messages.py` now returns 0; full notifications suite still green.
- **Committed in:** `567b7dc` (Task 2 GREEN commit)

---

**Total deviations:** 1 auto-fixed (1 bug).
**Impact on plan:** Cosmetic comment fix to satisfy the plan's own leak-guard grep. No scope creep.

## Issues Encountered
None — RED confirmed 3 expected failures (the 2 regression guards were already green since they test unchanged behavior), GREEN passed all 5 new tests plus the full 81-test notifications suite.

## Requirements

- **CHEQ-04** (due-date reminders) is listed in this plan's frontmatter but is intentionally left **Pending** in REQUIREMENTS.md, matching every prior phase's precedent: this plan only lays the foundation (event-type templates + interpolation + beat entries). The requirement is not genuinely satisfied until the reminder producer fires (06-05) and is live-verified end-to-end (06-12).

## TDD Gate Compliance
Task 2 followed the RED→GREEN cycle: `test(06-01)` commit `a248a66` (3 failing) preceded `feat(06-01)` commit `567b7dc` (all green). No REFACTOR commit needed.

## User Setup Required
None - no new external service configuration required. (Standing ops item from Phase 5 — rotate the Telegram bot token — remains outstanding but is unrelated to this plan.)

## Next Phase Readiness
- 06-02 can build the Cheque model on `django_fsm.FSMField` (importable) and emit `cheque_bounced` into a registered, interpolating template.
- 06-03/06-04/06-05 can rely on both apps being installed, the Tehran-anchored beat entries existing, and all reminder templates resolving.
- Reminder: 06-05's scan/overdue-flip must compute "today" in Asia/Tehran inside the worker (CELERY_TIMEZONE only drives the beat scheduler).

## Self-Check: PASSED

All created files verified present (cheques/recurring apps, test_messages.py, SUMMARY.md); all task commits verified in git log (aa48bbb, a248a66, 567b7dc).

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
