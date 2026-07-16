---
phase: 05-notification-dispatcher-skeleton
fixed_at: 2026-07-16T00:00:00Z
review_path: .planning/phases/05-notification-dispatcher-skeleton/05-REVIEW.md
iteration: 1
findings_in_scope: 3
fixed: 3
skipped: 0
deferred: 2
status: all_fixed
---

# Phase 5: Code Review Fix Report

**Fixed at:** 2026-07-16
**Source review:** .planning/phases/05-notification-dispatcher-skeleton/05-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 3 (CR-01, WR-01, WR-02)
- Fixed: 3
- Skipped: 0
- Deferred (out of scope): 2 (IN-01, IN-02)

**Verification:** `docker compose exec -T backend pytest apps/notifications -x -q` → 76 passed.
Full backend suite `docker compose exec -T backend pytest -q` → 209 passed, 1 pre-existing
warning (`UnorderedObjectListWarning` in `apps/core/tests/test_isolation.py`, unrelated to
these changes). Runtime confirmation for CR-01: inside the running backend container the
`httpx` and `httpcore` logger effective levels are both `WARNING`.

## Fixed Issues

### CR-01: Live Telegram bot token leaked to celery-worker logs via httpx INFO logging

**Files modified:** `backend/config/settings/base.py`, `backend/apps/notifications/tests/test_logging.py`
**Commit:** 3698dc4
**Applied fix:** Added a Django `LOGGING` dict to `base.py` with `disable_existing_loggers:
False` that pins the `httpx` and `httpcore` loggers to `WARNING`. httpx logs the full
request URL (`HTTP Request: POST https://api.telegram.org/bot<TOKEN>/... "..."`) at INFO on
every call, and with the celery worker at `-l info` and no prior `LOGGING` config that line
(carrying the live token in the URL path) was written to `docker compose logs` on every
~30s poll and every send. Pinning the loggers to WARNING suppresses the request line at the
source, independent of the worker's `-l` flag; `disable_existing_loggers: False` leaves
Django's and all app loggers intact.

Added `tests/test_logging.py` with two BEHAVIORAL tests (not source greps): (1) asserts the
`httpx`/`httpcore` logger effective levels are `>= WARNING` after Django settings load; (2)
makes real (mock-transport) `send_message`/`get_updates`/`get_me` calls through
`TelegramClient` with a handler attached to the `httpx` logger and asserts the token never
reaches an emitted record — the WARNING pin means httpx's INFO request line is dropped at
the source and produces no record. The test deliberately does NOT force the logger to INFO
(that would make httpx emit the token and prove the leak rather than the fix).

### WR-01: Poller mid-batch exception loses the offset and re-sends bot replies

**Files modified:** `backend/apps/notifications/tasks.py`, `backend/apps/notifications/tests/test_polling.py`
**Commit:** f424f03
**Applied fix:** Wrapped each update's `handle_update(...)` in a per-update try/except inside
`poll_telegram_updates`, catching `httpx.HTTPError` and any other exception (logging only the
exception TYPE name — never a URL/token, preserving the module's logging discipline). `max_id`
is advanced even when a reply fails, so one failing/malformed update neither aborts the batch
nor drops the offset. This preserves the two load-bearing invariants: the single-poller cache
lock (still released in `finally`) and offset-persisted-after-processing. The trade-off (do
not re-send a failed reply on the next beat) is the correct one — re-sending is the very
duplication being avoided, and the single-use link-code claim already protects `link_success`.

Test change: the old `test_lock_released_on_exception` asserted the task PROPAGATED the
exception (the old buggy behavior). It was repurposed to
`test_reply_failure_does_not_abort_batch_or_lose_offset` (proves no propagation, lock still
released, offset advanced past the failed update) and a new
`test_mid_batch_failure_does_not_re_reply_processed_update` proves that when the first of two
replies fails and the second succeeds, the offset advances past both and the next beat
requests `offset = max + 1` with no re-reply. Accounted for the autouse `_clear_cache`
fixture (poll-lock isolation) already in the polling suite.

### WR-02: `failed_permanent` (403) channel re-sent on every retry triggered by another channel

**Files modified:** `backend/apps/notifications/tasks.py`, `backend/apps/notifications/tests/test_dispatch.py`
**Commit:** 308145c
**Applied fix:** Widened the dispatcher's idempotency short-circuit from `status="sent"` to
`status__in=("sent", "failed_permanent", "not_configured")`. Both added statuses were verified
as terminal against `DELIVERY_STATUS_CHOICES` in `models.py` and `channels.py`:
`failed_permanent` is a Telegram 403 (blocked bot / never started a chat) and
`not_configured` is a missing token / unlinked chat — neither can flip to success on a retry.
Previously, when a different channel (e.g. email) returned transient `failed` and the task
retried, the terminal Telegram channel was re-invoked (another live `sendMessage` to a
known-dead chat, another duplicate `failed_permanent` row) on each of up to `max_retries`
attempts.

Test change: added `test_failed_permanent_channel_not_resent_on_retry` to the dispatch suite
— telegram returns 403 (`failed_permanent`) while email fails transiently (broken SMTP host,
which also exercises the autouse real-SMTP backend rather than locmem, so the SMTP failure is
genuine); on the retry the task is called again and the test asserts telegram is NOT
re-invoked (`fake.calls == 1`) and no duplicate `failed_permanent` row is created.

## Deferred Issues (out of scope — INFO findings, left unfixed by request)

### IN-01: Non-`skipped` delivery outcomes accumulate a new log row per retry attempt

**File:** `backend/apps/notifications/tasks.py:86-92`
**Reason:** Out of scope (INFO). Note: the WR-02 fix already reduces the specific duplicate
`failed_permanent`/`not_configured` accumulation this finding mentions, but the broader
"one row per attempt vs one row per (event, channel)" decision (documenting it, or moving to
`update_or_create` + unique constraint) is left for a deliberate follow-up.

### IN-02: `handle_update` indexes `chat["id"]` directly after a `.get()`-guarded read

**File:** `backend/apps/notifications/tasks.py:124-128`
**Reason:** Out of scope (INFO). Note: the WR-01 per-update try/except now catches the
`KeyError` this finding describes, so a malformed update no longer aborts the whole batch —
the residual inconsistency (defensive `.get()` followed by `chat["id"]`) is left as-is.

---

_Fixed: 2026-07-16_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
