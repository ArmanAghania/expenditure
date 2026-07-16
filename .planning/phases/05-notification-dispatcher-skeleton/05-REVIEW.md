---
phase: 05-notification-dispatcher-skeleton
reviewed: 2026-07-16T00:00:00Z
depth: standard
files_reviewed: 41
files_reviewed_list:
  - backend/api/urls.py
  - backend/apps/notifications/admin.py
  - backend/apps/notifications/apps.py
  - backend/apps/notifications/channels.py
  - backend/apps/notifications/messages.py
  - backend/apps/notifications/migrations/0001_initial.py
  - backend/apps/notifications/migrations/0002_backfill_notification_preferences.py
  - backend/apps/notifications/models.py
  - backend/apps/notifications/serializers.py
  - backend/apps/notifications/signals.py
  - backend/apps/notifications/tasks.py
  - backend/apps/notifications/telegram.py
  - backend/apps/notifications/tests/test_channels.py
  - backend/apps/notifications/tests/test_dispatch.py
  - backend/apps/notifications/tests/test_linking.py
  - backend/apps/notifications/tests/test_models.py
  - backend/apps/notifications/tests/test_notifications_api.py
  - backend/apps/notifications/tests/test_polling.py
  - backend/apps/notifications/tests/test_preferences.py
  - backend/apps/notifications/tests/test_telegram.py
  - backend/apps/notifications/views.py
  - backend/apps/notifications/viewsets.py
  - backend/config/settings/base.py
  - backend/requirements/base.txt
  - backend/requirements/dev.txt
  - frontend/src/app/AppBar.tsx
  - frontend/src/features/notifications/NotificationBell.tsx
  - frontend/src/features/notifications/NotificationBell.test.tsx
  - frontend/src/features/notifications/relativeTime.ts
  - frontend/src/features/notifications/relativeTime.test.ts
  - frontend/src/features/settings/NotificationsSection.tsx
  - frontend/src/features/settings/NotificationsSection.test.tsx
  - frontend/src/features/settings/SettingsPage.tsx
  - frontend/src/i18n/index.ts
  - frontend/src/i18n/locales/en/notifications.json
  - frontend/src/i18n/locales/fa/notifications.json
  - frontend/src/lib/api/useNotifications.ts
  - frontend/src/lib/api/useNotificationPreferences.ts
findings:
  critical: 1
  warning: 2
  info: 2
  total: 5
status: issues_found
---

# Phase 5: Code Review Report

**Reviewed:** 2026-07-16T00:00:00Z
**Depth:** standard
**Files Reviewed:** 41
**Status:** issues_found

## Summary

Phase 5 wires the Event → Dispatcher → Channel Adapter pipeline. The architecture is
faithfully implemented: producers only ever create a `NotificationEvent`, dispatch is
deferred to `transaction.on_commit`, channel fan-out and all external I/O (Telegram HTTP,
SMTP) live in Celery tasks, ownership is re-derived server-side, `chat_id` is never
client-writable, and cross-owner access is 404-not-403 by queryset scoping. The
per-channel `DeliveryLog("sent")` idempotency guard, the atomic single-use link-code
claim, the single-poller cache lock with `finally` release, and the graceful
`not_configured` degradation all check out and are well-tested.

One BLOCKER stands out and is confirmed with hard evidence: **the user's live Telegram
bot token is leaked in plaintext to the celery-worker logs.** The token is carried in the
Bot API URL path, and `httpx` 0.28.1 logs the full request URL at INFO level on every
call; the celery worker runs at `-l info` with no `LOGGING` config to raise the `httpx`
logger, so `docker compose logs` records the token every ~30s (the poll cadence) plus on
every send. The module's own no-log discipline and the `test_module_never_logs_request_urls`
static test do NOT cover httpx's internal logging — they give false assurance. Two
WARNINGs concern poller robustness (mid-batch failure re-sends bot replies) and a
permanent-failure channel being re-sent on retries.

## Critical Issues

### CR-01: Live Telegram bot token leaked to celery-worker logs via httpx INFO logging

**File:** `backend/apps/notifications/telegram.py:42-46` (leak origin), `backend/config/settings/base.py` (no `LOGGING` config), `docker-compose.yml:96` (`-l info`)

**Issue:**
The bot token is interpolated into the httpx base URL path (`https://api.telegram.org/bot{token}`, `telegram.py:43`). Because the Bot API carries the token in the URL **path**, every request URL contains the live token. Confirmed against the pinned version (`httpx==0.28.1`, `requirements/base.txt:21`): `httpx._client` emits, for every request,

```
logger.info('HTTP Request: %s %s "%s %d %s"', request.method, request.url, ...)
```

i.e. `HTTP Request: POST https://api.telegram.org/bot<LIVE_TOKEN>/sendMessage "HTTP/1.1 200 OK"` at **INFO** on the `httpx` logger.

The chain that turns this into a real leak:
- `backend/config/settings/base.py` defines **no `LOGGING` setting at all** — the `httpx`/`httpcore` loggers are left at whatever the process root is set to.
- The celery worker starts with `celery -A config worker -l info ...` (`docker-compose.yml:96`), and the prod overlay (`docker-compose.prod.yml:19-21`) inherits that same base command. Celery hijacks the root logger (default `worker_hijack_root_logger=True`) and sets it to the `-l` level (INFO), so the propagated `httpx` INFO line is emitted to the worker's console handler.
- Result: on every `poll_telegram_updates` beat (every 30s, `base.py:232-237` → `get_updates`/`get_me`) and every `TelegramChannel.send` (`sendMessage`), the full `bot<TOKEN>` URL is written to `docker compose logs` — permanently, in plaintext, in prod.

The in-module discipline (`telegram.py:8-14`) and `test_module_never_logs_request_urls` (`tests/test_telegram.py:110-121`) only assert the *module's own source* never logs the URL. They do not — and cannot — suppress httpx's internal logger, so the existing test is a false-assurance guard against exactly this leak.

Anyone with read access to the container logs (ops, log aggregation, a compromised sidecar) can recover the live bot token and take over the bot: read all users' linked-chat messages, send arbitrary messages, and hijack the linking flow.

No other token/chat_id/link-code leak was found: `DeliveryResult.detail` and `NotificationDeliveryLog.detail` only ever carry exception type names or `error_code=NNN` (`channels.py:84,111,119-120`); task logs use `type(exc).__name__` / `error_code` only (`tasks.py:158,185,188`); `chat_id` appears in no serializer and `TelegramStatusView` returns only a boolean `linked` (`views.py:56-63`); `_check_bot_username_once` logs only public usernames (`tasks.py:162-166`).

**Fix:** Add a `LOGGING` config to `base.py` that pins the httpx/httpcore loggers above INFO so the request line is never emitted (defense that does not depend on the worker's `-l` flag):

```python
# backend/config/settings/base.py
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "loggers": {
        # httpx logs the full request URL at INFO; the Telegram Bot API carries the
        # token in the URL path, so this MUST stay above INFO to avoid leaking the
        # token into celery-worker logs (RESEARCH Pitfall 5 / T-05-07).
        "httpx": {"level": "WARNING"},
        "httpcore": {"level": "WARNING"},
    },
}
```

Alternatively (or additionally), attach a logging filter that scrubs `/bot<token>/` → `/bot<redacted>/` on any record, and add a test that constructs a `TelegramClient`, makes a call under `caplog`/a captured handler at INFO, and asserts the token string never appears in emitted records (a behavioral test, not a source-text test).

## Warnings

### WR-01: Poller mid-batch exception loses the offset and re-sends bot replies (duplicate replies / whole-batch failure)

**File:** `backend/apps/notifications/tasks.py:191-197`

**Issue:**
`poll_telegram_updates` processes the batch and only persists the offset *after* the loop:

```python
for update in payload["result"]:
    handle_update(update, client)     # may raise
    max_id = update["update_id"]
if max_id is not None:
    state.set_last_update_id(max_id)  # never reached if handle_update raised
```

`handle_update` calls `client.send_message(...)` for the `bare_start`, `invalid_code`, and `link_success` replies (`tasks.py:132,137,144`). If any `send_message` raises (e.g. `httpx.HTTPError` because api.telegram.org becomes unreachable mid-batch — the exact Pitfall 7 condition this phase guards elsewhere), or an update has an unexpected shape, the exception propagates out of the loop *before* `set_last_update_id`. The `finally` releases the lock, but the offset is never advanced, so the **entire batch is re-polled** on the next beat. `test_lock_released_on_exception` (`tests/test_polling.py:206-217`) actually demonstrates this: the task raises `RuntimeError` and the offset is never persisted.

The single-use link-code claim protects `link_success` from double-linking, but the two stateless replies are not idempotent: a `/start` (bare) or invalid-code message that was already answered gets its reply **sent again** on the re-poll. A transient Telegram outage while replying also fails the whole poll task rather than degrading gracefully — inconsistent with the graceful-degradation contract the `get_updates` call already honors (`tasks.py:184-186`).

**Fix:** Isolate per-update processing so one bad/failing update neither aborts the batch nor loses the offset:

```python
max_id = None
for update in payload["result"]:
    try:
        handle_update(update, client)
    except httpx.HTTPError as exc:
        logger.warning("telegram reply unreachable: %s", type(exc).__name__)
    except Exception as exc:  # noqa: BLE001 — one bad update must not drop the batch
        logger.warning("telegram update skipped: %s", type(exc).__name__)
    max_id = update["update_id"]
if max_id is not None:
    state.set_last_update_id(max_id)
```

(Advancing `max_id` even when a reply fails is the correct trade-off: Telegram will re-deliver nothing, and re-sending a failed reply on the next beat is the very duplication being avoided. If retrying a failed reply is desired, persist per-update and stop at the first failure — but do not silently re-send everything before it.)

### WR-02: `failed_permanent` (403) channel is re-sent on every retry triggered by another channel

**File:** `backend/apps/notifications/tasks.py:81-95`

**Issue:**
The dispatcher's idempotency short-circuit only skips channels that already have a `status="sent"` log:

```python
if NotificationDeliveryLog.objects.filter(
    event=event, channel=name, status="sent"
).exists():
    continue
```

A `failed_permanent` result (Telegram 403 — user blocked the bot / never started a chat, `channels.py:116-119`) is correctly excluded from `any_transient_failure`, so it does not *trigger* a retry. But if a *different* channel (e.g. email) returns transient `failed` in the same dispatch, `self.retry()` re-runs the whole task, and on the retry the Telegram channel is re-invoked (no `sent` log exists) → another live `sendMessage` round-trip to a chat that just returned 403, another 403, another `failed_permanent` log row. This repeats on each of up to `max_retries=3` retries. This contradicts the docstring's stated intent that a 403 "does NOT count toward the retry" (`tasks.py:69-70`) — true for triggering, false for re-sending — and wastes Bot API calls against a known-dead chat while accumulating duplicate `failed_permanent` rows.

**Fix:** Also short-circuit channels that already recorded a terminal non-retryable outcome for this event:

```python
if NotificationDeliveryLog.objects.filter(
    event=event, channel=name,
    status__in=("sent", "failed_permanent", "not_configured"),
).exists():
    continue
```

## Info

### IN-01: Non-`skipped` delivery outcomes accumulate a new log row per retry attempt

**File:** `backend/apps/notifications/tasks.py:86-92`

**Issue:** `skipped` outcomes use `_log_once` (get_or_create) to avoid duplicate rows across retries (`tasks.py:48-58,79`), but `sent`/`failed`/`failed_permanent` use a plain `create`. A channel that fails transiently on every attempt yields up to four `failed` rows for one (event, channel). This is arguably intentional (one row per attempt is an audit trail), but it is an inconsistency worth a deliberate decision: if the ledger is meant to be one-row-per-(event, channel), fixing WR-02 plus switching to `update_or_create` keyed on (event, channel) would also collapse these.

**Fix:** Decide explicitly — either document "one row per attempt" in the model docstring, or key the log on (event, channel) with `update_or_create` and a unique constraint.

### IN-02: `handle_update` indexes `chat["id"]` directly after a `.get()`-guarded read

**File:** `backend/apps/notifications/tasks.py:124-128`

**Issue:** `chat = message.get("chat") or {}` reads defensively, but `chat_id = str(chat["id"])` then indexes with `[]`, which would `KeyError` for a private-typed message missing `id`. Telegram always includes `chat.id`, so this is low-risk, but it is an inconsistent defensive posture within the same function (and, combined with WR-01, a malformed update currently aborts the whole batch). Using `chat.get("id")` with an early return, or letting WR-01's per-update guard catch it, closes the gap.

**Fix:** `chat_id = str(chat.get("id") or "")` with an early `return` when empty, or rely on the WR-01 per-update try/except.

---

_Reviewed: 2026-07-16T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
