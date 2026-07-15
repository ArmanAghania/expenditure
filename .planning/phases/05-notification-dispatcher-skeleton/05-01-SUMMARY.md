---
phase: 05-notification-dispatcher-skeleton
plan: 01
subsystem: database
tags: [django, notifications, celery, telegram, migrations, admin, signals]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: OwnedModel/OwnedManager/OwnedModelViewSet chain, SuperuserAdminSite + OwnedModelAdmin, UserSettings 1:1 pattern + auto-create signal precedent, CELERY_TASK_ROUTES notifications-queue routing, django-celery-beat DatabaseScheduler
  - phase: 04-transactions
    provides: apps/accounting model/admin conventions (choices tuples, Meta.ordering/indexes/constraints, owner_scoped_fk_fields)
provides:
  - "apps.notifications Django app installed under the load-bearing name CELERY_TASK_ROUTES already routes"
  - "Six migrated models: NotificationEvent, Notification, NotificationDeliveryLog, TelegramLinkCode (owner-scoped), NotificationPreference (1:1), TelegramBotState (singleton)"
  - "NotificationPreference auto-create post_save(User) signal + backfill migration 0002 — every user (past and future) has a preference row"
  - "TELEGRAM_BOT_TOKEN / TELEGRAM_BOT_USERNAME settings surface with empty-string defaults (graceful degradation)"
  - "Six admin registrations on the superuser-gated admin_site"
affects: [05-02, 05-03, 05-04, 05-05, phase-06-cheques-recurring]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Singleton-row model (TelegramBotState pk=1 via load()/next_offset()/set_last_update_id) — first in repo"
    - "Conditional UniqueConstraint (owner, dedupe_key) enforced only WHERE dedupe_key IS NOT NULL"
    - "One-time CSPRNG code issuance via secrets.token_urlsafe(24) classmethod (TelegramLinkCode.issue)"
    - "RunPython backfill closing a post_save-signal gap for pre-existing users (mirrors the signal)"

key-files:
  created:
    - backend/apps/notifications/__init__.py
    - backend/apps/notifications/apps.py
    - backend/apps/notifications/models.py
    - backend/apps/notifications/signals.py
    - backend/apps/notifications/admin.py
    - backend/apps/notifications/migrations/0001_initial.py
    - backend/apps/notifications/migrations/0002_backfill_notification_preferences.py
    - backend/apps/notifications/tests/test_models.py
  modified:
    - backend/config/settings/base.py

key-decisions:
  - "NotificationPreference deliberately mirrors UserSettings 1:1 (plain models.Model), NOT OwnedModel — OwnedModel's related_name='+' would break event.owner.notification_preference reverse access (RESEARCH Pattern 5)"
  - "dedupe_key nullable this phase; conditional UniqueConstraint only when set — the D-07 test button always passes null so every click fires (RESEARCH Open Question 3)"
  - "CELERY_BEAT_SCHEDULE deliberately NOT added here — deferred to 05-05 with the task it references, so beat does not fire an unregistered task"
  - "telegram_chat_id stays on UserSettings where it already exists — not duplicated onto notification models"

patterns-established:
  - "TelegramBotState singleton (load()/next_offset()/set_last_update_id) per RESEARCH Pattern 3"
  - "Backfill-migration-mirrors-signal pattern for guaranteeing per-user singleton rows"

requirements-completed: [NOTIF-01, NOTIF-04]

# Metrics
duration: ~22min
completed: 2026-07-15
---

# Phase 5 Plan 01: Notification App Skeleton & Models Summary

**apps.notifications app with all six pipeline models migrated, NotificationPreference guaranteed for every user via signal + backfill, Telegram env-var surface, and superuser admin — the schema foundation every later Phase-5 plan builds on.**

## Performance

- **Duration:** ~22 min
- **Started:** 2026-07-15
- **Completed:** 2026-07-15
- **Tasks:** 3 (Task 2 was TDD: RED → GREEN)
- **Files modified:** 10 (9 created, 1 modified)

## Accomplishments
- Created `apps.notifications` under the load-bearing name that `CELERY_TASK_ROUTES` already routes to the `notifications` queue — no routing invented, just inherited.
- Migrated all six models: `NotificationEvent`, `Notification`, `NotificationDeliveryLog`, `TelegramLinkCode` (all owner-scoped via `OwnedModel`), `NotificationPreference` (1:1), `TelegramBotState` (singleton) — including the conditional `uniq_owner_dedupe_key_notnull` constraint.
- Guaranteed a `NotificationPreference` row for **every** user: `post_save(User)` signal for new users, RunPython migration `0002` backfilling all Phase 1-4 users.
- Wired `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_USERNAME` with empty-string defaults; registered all six models on the superuser-gated `admin_site`.
- 9 new model/signal/backfill/constraint tests; full backend suite green at 142 passed (133 prior + 9 new).

## Task Commits

1. **Task 1: App skeleton, six models, initial migration, settings wiring** - `1d7c014` (feat)
2. **Task 2 (RED): failing tests for preference signal / backfill / model invariants** - `92ff35b` (test)
3. **Task 2 (GREEN): preference auto-create signal + backfill migration 0002** - `77ae634` (feat)
4. **Task 3: admin registrations for all six models** - `263693d` (feat)

## Files Created/Modified
- `backend/apps/notifications/apps.py` - `NotificationsConfig` (load-bearing name; `ready()` imports signals)
- `backend/apps/notifications/models.py` - all six Phase-5 models + choices + `TelegramLinkCode.issue()` / `TelegramBotState` singleton helpers
- `backend/apps/notifications/signals.py` - `create_notification_preference` post_save(User) receiver
- `backend/apps/notifications/migrations/0001_initial.py` - six-model schema + dedupe constraint
- `backend/apps/notifications/migrations/0002_backfill_notification_preferences.py` - RunPython backfill for pre-Phase-5 users
- `backend/apps/notifications/admin.py` - six registrations on `admin_site` (DeliveryLog scopes its event FK)
- `backend/apps/notifications/tests/test_models.py` - 9 tests (signal, backfill, dedupe uniqueness, null-dedupe, unread default, for_user scoping, link-code issue, bot-state singleton, channel_enabled helper)
- `backend/config/settings/base.py` - INSTALLED_APPS `apps.notifications` + Telegram env vars

## Decisions Made
- **NotificationPreference is a plain `models.Model` 1:1, not OwnedModel** — mirroring UserSettings so `event.owner.notification_preference` reverse access works (OwnedModel's `related_name="+"` would break it). Per RESEARCH Pattern 5.
- **`dedupe_key` nullable + conditional UniqueConstraint** — enforced only where non-null so the D-07 test button (always null) fires on every click; Phase 6 defines key construction. Per RESEARCH Open Question 3.
- **No `CELERY_BEAT_SCHEDULE` here** — deferred to 05-05 alongside the poll task, so beat cannot fire an unregistered task every 30s.
- **`telegram_chat_id` left on UserSettings** — already exists there (Phase 1); not duplicated.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Docstring wording tripped an acceptance-criterion grep**
- **Found during:** Task 3 (admin registrations)
- **Issue:** The admin.py module docstring contained the literal phrase `django.contrib.admin.site` (in "never `django.contrib.admin.site`"), which made the acceptance grep `grep -c "django.contrib.admin.site"` return 1 instead of the required 0.
- **Fix:** Reworded the docstring to "never the default global admin registry" — same meaning, no forbidden literal.
- **Files modified:** backend/apps/notifications/admin.py
- **Verification:** `grep -c 'django.contrib.admin.site' apps/notifications/admin.py` now returns 0; admin still imports cleanly and registers all six models.
- **Committed in:** `263693d` (Task 3 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking, cosmetic — docstring wording only)
**Impact on plan:** No behavioral change; models/signal/migration/admin all implemented exactly as specified. No scope creep.

## Issues Encountered
- `python -c "import ..."` verification commands from the plan fail with `AppRegistryNotReady` because raw `python -c` does not run Django setup; used `python manage.py shell -c "..."` instead (established project fallback). No code impact.

## Known Stubs
None. `lead_time_days` is stored/exposed but not yet consumed — this is D-06's explicit, documented design (Phase 6's `dispatch_due_reminders` reads it), not a stub.

## User Setup Required
None for this plan. `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_USERNAME` are read with empty-string defaults and only gate the live Telegram E2E in Plan 05-09 (user supplies a real bot via @BotFather then).

## Next Phase Readiness
- Schema is in place for 05-02+ (channels, dispatcher/polling tasks, API, frontend).
- `NotificationDeliveryLog.owner` is denormalized-by-convention (the dispatch task must set it from `event.owner` at create time) — noted for 05-05.
- Full backend suite green (142 passed); `makemigrations --check --dry-run` clean.

---
*Phase: 05-notification-dispatcher-skeleton*
*Completed: 2026-07-15*
