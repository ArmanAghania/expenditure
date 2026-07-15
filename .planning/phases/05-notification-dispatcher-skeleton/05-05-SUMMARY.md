---
phase: 05-notification-dispatcher-skeleton
plan: 05
subsystem: backend
tags: [django, celery, notifications, telegram, signals, beat, tdd]

# Dependency graph
requires:
  - phase: 05-notification-dispatcher-skeleton
    plan: 01
    provides: "NotificationEvent/NotificationDeliveryLog/TelegramLinkCode (OwnedModel), NotificationPreference.channel_enabled, TelegramBotState.load()/next_offset()/set_last_update_id()"
  - phase: 05-notification-dispatcher-skeleton
    plan: 03
    provides: "CHANNELS registry + DeliveryResult, render_message(event, locale), telegram_client() factory seam"
  - phase: 05-notification-dispatcher-skeleton
    plan: 02
    provides: "celery-worker consuming -Q celery,notifications (live-verified); httpx pinned in base image"
  - phase: 01-foundation
    provides: "CELERY_TASK_ROUTES notifications-queue routing, django-celery-beat DatabaseScheduler, Valkey cache, conftest autouse _use_real_email_backend/_clear_cache, django_capture_on_commit_callbacks"
provides:
  - "dispatch_notification Celery task: per-channel idempotent fan-out over CHANNELS, bounded retry (max_retries=3, retry_backoff) that never re-sends a sent channel; 403 → failed_permanent (no retry); owner re-derived from the event row"
  - "post_save(NotificationEvent) → transaction.on_commit → dispatch_notification.delay signal — the Phase-6 'create a row, done' producer contract is now real"
  - "poll_telegram_updates beat task: single-poller cache lock, short-poll getUpdates, atomic single-use link-code claim + expiry, localised/bilingual bot replies, offset persisted after processing"
  - "claim_link_code / handle_update helpers (importable, unit-tested)"
  - "BOT_REPLIES copy registry (link-success localised, bare-start/invalid-code bilingual) verbatim from UI-SPEC"
  - "CELERY_BEAT_SCHEDULE poll-telegram-updates @ 30s (synced to a PeriodicTask DB row; live-verified firing)"
affects: [05-07, 05-08, 05-09, phase-06-cheques-recurring]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "First Celery tasks in the repo (dispatch + poll); autodiscovered via config.celery app"
    - "First transaction.on_commit signal (post_save → deferred .delay), tested with django_capture_on_commit_callbacks"
    - "First cache.add single-poller lock (Valkey SETNX), released in finally"
    - "Direct bound-task call in tests (dispatch_notification(pk)); self.retry() raises Retry under request.called_directly without touching the broker"
    - "get_or_create-keyed idempotency ledger (_log_once) preventing duplicate skipped logs across retries"

key-files:
  created:
    - backend/apps/notifications/tasks.py
    - backend/apps/notifications/tests/test_dispatch.py
    - backend/apps/notifications/tests/test_polling.py
  modified:
    - backend/apps/notifications/signals.py
    - backend/apps/notifications/messages.py
    - backend/config/settings/base.py

key-decisions:
  - "Per-channel DeliveryLog idempotency gate (filter status='sent').exists()) BEFORE each send — retries re-attempt only non-sent channels; NO autoretry_for (the ARCHITECTURE sketch's latent double-send bug is not reproduced)"
  - "any_transient_failure counts only status=='failed'; failed_permanent (403) / not_configured / skipped / sent never trigger retry"
  - "Signal queues via transaction.on_commit so the worker never fetches the event before commit (Pitfall 1); on pytest's non-committing path it simply never fires"
  - "Offset persisted as max(update_id) AFTER the processing loop (Pitfall 6); next_offset() returns max+1; single-use codes make a re-polled batch harmless"
  - "link_success reply localised to the linked owner's locale; bare_start/invalid_code are bilingual single strings (locale unknown pre-link) — verbatim UI-SPEC copy"

patterns-established:
  - "on_commit-deferred task dispatch from post_save"
  - "cache.add poll lock + finally release"
  - "atomic single-use claim via queryset.update() row-count"

requirements-completed: []

# Metrics
duration: ~8min
completed: 2026-07-15
---

# Phase 5 Plan 05: Dispatcher Pipeline Spine Summary

**The async spine that makes the notification pipeline real: an idempotent `dispatch_notification` fan-out wired to a `post_save → transaction.on_commit` signal (so Phase 6 producers just "create a NotificationEvent row, done"), plus the single beat-scheduled `poll_telegram_updates` linking poller (single-poller lock, atomic single-use code claim, localised/bilingual replies, offset-after-processing) — all built test-first, with the queue + beat wiring proven LIVE against the running worker.**

## Performance

- **Duration:** ~8 min active
- **Completed:** 2026-07-15
- **Tasks:** 3 (Tasks 1-2 TDD RED→GREEN; Task 3 config + live verification) — 5 commits
- **Files:** 3 created, 3 modified
- **Tests:** 16 new (6 dispatch + 10 polling); full `apps/notifications` suite 72 passed; full backend suite 205 passed

## Accomplishments

- **Task 1 — dispatch + signal:** `dispatch_notification(bind=True, max_retries=3, retry_backoff=True)` loads the event with `select_related("owner__settings")`, re-derives ownership from the row (OwnedModel task convention), renders copy in the owner's locale, and fans out over `CHANNELS`. Per-channel idempotency: a `sent` DeliveryLog short-circuits re-sends, so a single transient Telegram failure retries the task without re-emailing or re-creating the in-app row. 403 → `failed_permanent` (no retry). `_log_once` (get_or_create-keyed) stops duplicate `skipped` rows across retries. A `post_save(NotificationEvent)` receiver queues the task via `transaction.on_commit` (Pitfall 1).
- **Task 2 — poller + copy:** `poll_telegram_updates` returns `not_configured` with no token, guards overlap with a `cache.add` lock released in `finally` (Pitfall 4), short-polls `getUpdates`, and processes `/start` messages via `handle_update`. `claim_link_code` is an atomic single-use `queryset.update()` on the `used_at IS NULL AND expires_at > now` predicate (threat T-05-14); chat_id is set only after a successful claim (T-05-15). Offset is persisted as `max(update_id)` AFTER the loop (Pitfall 6). `BOT_REPLIES` carries the three UI-SPEC bot-reply strings verbatim (localised link-success; bilingual bare-start/invalid-code). A once-a-day `getMe` username check warns (never fails) on mismatch.
- **Task 3 — beat + live proof:** `CELERY_BEAT_SCHEDULE["poll-telegram-updates"]` @ 30s (stable name; Pitfall 8). After restarting worker+beat: both tasks registered; a manual `.delay()` round-trip was **received AND succeeded** on the notifications queue; beat fired the due task; the `PeriodicTask` DB row synced (count=1).

## Task Commits

1. **Task 1 RED** — failing dispatch/on-commit tests: `1d72456` (test)
2. **Task 1 GREEN** — dispatch_notification + on_commit signal: `e70ba3b` (feat)
3. **Task 2 RED** — failing polling/link-claim tests: `542a5e8` (test)
4. **Task 2 GREEN** — poll_telegram_updates + BOT_REPLIES: `8476d65` (feat)
5. **Task 3** — beat schedule + live-verified wiring: `49022d6` (feat)

## Live Round-Trip Evidence (Task 3)

Worker registration:
```
* apps.notifications.tasks.dispatch_notification
* apps.notifications.tasks.poll_telegram_updates
```
Manual `.delay()` round-trip (proves broker → notifications queue → worker consumption end-to-end; `not_configured` is the expected tokenless result):
```
Task apps.notifications.tasks.poll_telegram_updates[bf497769-...] received
Task apps.notifications.tasks.poll_telegram_updates[bf497769-...] succeeded in 0.0003s: 'not_configured'
```
Beat firing every 30s + DB sync:
```
Scheduler: Sending due task poll-telegram-updates (apps.notifications.tasks.poll_telegram_updates)
PeriodicTask count: 1
```

## Verification

- `docker compose exec -T backend pytest apps/notifications -q` → **72 passed**
- `docker compose exec -T backend pytest -q` (full backend) → **205 passed, 1 warning** (pre-existing deferred `ExampleOwnedRecord` `UnorderedObjectListWarning` — out of scope)
- Acceptance greps all pass: `transaction.on_commit` in signals.py → **1**; `status="sent"` idempotency gate → **1**; `autoretry_for` → **0**; `cache.add(LOCK_KEY` → **1**; `cache.delete(LOCK_KEY)` → **1**; `used_at__isnull=True, expires_at__gt` → **1**; `BOT_REPLIES` in messages.py → **1**; `"This link has expired"` verbatim → **1**; `"poll-telegram-updates"` in base.py → **1**

## Decisions Made

- **Per-channel idempotency, never `autoretry_for`.** The task checks for a `sent` DeliveryLog before each send and only counts `status=='failed'` toward retry — the ARCHITECTURE sketch's coarse `autoretry_for=(Exception,)` double-send bug is deliberately not reproduced (proven by `test_retry_never_double_sends`).
- **`transaction.on_commit` for dispatch queuing** so the worker never races the DB write (Pitfall 1); on pytest's uncommitted transaction the callback simply never fires, so tests call the bound task directly.
- **Offset persisted after processing** as `max(update_id)`; `next_offset()` returns `+1`. A crash re-polls (harmless — single-use codes) rather than dropping a batch (Pitfall 6).
- **Reply locale policy:** link-success is localised (the account is now known); bare-start and invalid-code are bilingual single strings because they fire before any account is linked. Copy is verbatim from the UI-SPEC `[backend]` rows.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Signal docstring tripped its own acceptance grep (self-inflicted false positive)**
- **Found during:** Task 1 GREEN
- **Issue:** `grep -c "transaction.on_commit" apps/notifications/signals.py` must return 1, but my explanatory docstrings named the literal `transaction.on_commit` on two extra lines, making it return 3.
- **Fix:** Reworded the two docstring mentions ("defers queuing until the creating transaction commits"; "The on-commit hook defers `.delay`") to preserve meaning without the forbidden literal — only the actual code line now matches. Zero behavioral change. Same class as Plans 05-01/03/04's documented docstring-grep deviations.
- **Files modified:** `backend/apps/notifications/signals.py`
- **Committed in:** `e70ba3b` (Task 1 GREEN)

---

**Total deviations:** 1 class, auto-fixed (cosmetic docstring wording; zero behavioral change).
**Impact on plan:** None — dispatcher, signal, poller, beat, and copy all implemented exactly as specified; live wiring proven.

## TDD Gate Compliance

Tasks 1 and 2 followed RED → GREEN with the expected commit sequence:
- Task 1: `test(05-05)` `1d72456` → `feat(05-05)` `e70ba3b`
- Task 2: `test(05-05)` `542a5e8` → `feat(05-05)` `8476d65`

Each RED run failed for the right reason (`ModuleNotFoundError: apps.notifications.tasks` for Task 1; `ImportError: cannot import name 'BOT_REPLIES'` for Task 2), not a collection/syntax error. No unexpected-GREEN-in-RED occurred. No REFACTOR commits were needed (GREEN implementations were minimal and clean). Task 3 is config + live verification (non-TDD by plan design).

## Known Stubs

None. `_check_bot_username_once` warns-only by design (RESEARCH Pattern 6 — cheap validation, never fails the poll). `poll_telegram_updates` returning `not_configured` without a token is the intended graceful-degradation path, live-verified as the expected result; the real Telegram E2E with a live `TELEGRAM_BOT_TOKEN` is Plan 05-09 per the phase's live-verification convention.

## Threat Flags

None. The two tasks implement exactly the surface in the plan's threat register (T-05-14 code replay → atomic single-use claim; T-05-15 chat_id race → set only after claim; T-05-16 poll overlap → cache lock + 409-as-skip; T-05-17 token in logs → only exception type names + error codes logged; T-05-18 queue payload trust → event_id server-side, owner re-derived from the row) and add no new network endpoints, auth paths, or trust-boundary surface beyond the (already-catalogued) Telegram getUpdates ingress.

## Next Phase Readiness

- **05-09 (live E2E):** with a real `TELEGRAM_BOT_TOKEN`, the D-07 test button now flows end-to-end (signal → queue → worker → channels), and the beat poller links `/start <code>` messages within ~30s. The queue + beat wiring is already live-verified here for the tokenless path.
- **Phase 6 producers:** the "create a `NotificationEvent` row, done" contract is real — a committed event auto-dispatches via the on_commit signal.

## Self-Check: PASSED

All 3 created files present on disk; all 5 task commits present in git history (verified below).

---
*Phase: 05-notification-dispatcher-skeleton*
*Completed: 2026-07-15*
