---
phase: 05-notification-dispatcher-skeleton
verified: 2026-07-16T07:35:10Z
status: passed
score: 4/4 success criteria verified (all plan must-haves verified)
overrides_applied: 0
re_verification:
  note: "First formal verification, but post-dates the 05-09 live human-verified E2E and the 05-REVIEW-FIX cycle (CR-01, WR-01, WR-02). Re-confirms green state after the 3 fix commits."
---

# Phase 5: Notification Dispatcher Skeleton — Verification Report

**Phase Goal:** A single, reusable notification pipeline exists so every future reminder-producing feature only ever has to create an event.
**Verified:** 2026-07-16T07:35:10Z
**Status:** passed
**Re-verification:** No — initial formal verification (post live E2E + code-review-fix cycle)

## Goal Achievement

The Event → Dispatcher → Channel Adapter architecture (CLAUDE.md locked decision) is real, running, and live-proven. A producer's entire contract is `NotificationEvent.objects.create(...)` — the `post_save` signal defers `dispatch_notification.delay()` to `transaction.on_commit`, the task fans out over enabled channels, and each channel is a dumb adapter behind one `send()` contract. Phase 6 can emit events with confidence. Goal achieved.

### Observable Truths (ROADMAP Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User receives an in-app notification for a test/upcoming due-date event | VERIFIED | `InAppChannel` creates owner-scoped `Notification` rows (channels.py:53-65); live E2E (05-09) badge → 1 in real Chrome, dropdown row, `in_app=sent` DeliveryLog |
| 2 | User receives an email notification for the same event | VERIFIED | `EmailChannel.send_mail` over Phase-1 Mailpit/SMTP (channels.py:68-85); live E2E real Mailpit `Expenditure: Test notification`, `email=sent` |
| 3 | User receives a Telegram bot notification for the same event | VERIFIED | `TelegramChannel` via `telegram_client()` (channels.py:88-120); live E2E real bot `@expenditurenotifbot`, real deep-link claim, `sendMessage` 200 OK, `telegram=sent`, **human-confirmed on physical device (checkpoint:human-verify "approved")** |
| 4 | User can configure preferences (channels + lead time); preferences take effect on next generated event | VERIFIED | `NotificationPreference` (4-field allowlist serializer); dispatcher checks `prefs.channel_enabled(name)` before send (tasks.py:78); live E2E Email OFF → `email=skipped`, no Mailpit email, other channels unaffected |

**Score:** 4/4 success criteria verified

### Live Test Suites (run this verification, not trusted from SUMMARY)

| Suite | Command | Result | Executor claim |
|-------|---------|--------|----------------|
| Backend | `docker compose exec -T backend pytest -q` | **209 passed**, 1 pre-existing unrelated warning, 18.10s | 209 ✓ |
| Frontend | `docker compose exec -T frontend npm test` | **259 passed** (33 files), 48.96s | 259 ✓ |
| Type check | `docker compose exec -T frontend npx tsc --noEmit` | clean (exit 0) | — |

Both suites green after the 3 review-fix commits. (05-09 SUMMARY cited 205 backend; the review-fix cycle added 4 behavioral tests → 209 — consistent, not a regression.)

### Review-Fix Re-verification (post-live-E2E hardening)

| Fix | Claim | Independent verification | Status |
|-----|-------|--------------------------|--------|
| CR-01 (3698dc4) | httpx/httpcore pinned to WARNING; token no longer leaks to logs | base.py:184-190 `LOGGING` dict with `disable_existing_loggers: False`; **live container check: `httpx` effective level = 30 (WARNING), `httpcore` = 30 (WARNING)**; behavioral tests in test_logging.py (effective-level + token-never-in-record) | VERIFIED |
| WR-01 (f424f03) | per-update offset; mid-batch failure can't re-reply processed messages | tasks.py:200-215 — per-update `try/except`, `max_id = update["update_id"]` advanced even on failure, lock still released in `finally` | VERIFIED |
| WR-02 (308145c) | dispatch idempotency skips terminal channels | tasks.py:81-85 — short-circuit `status__in=("sent", "failed_permanent", "not_configured")` | VERIFIED |

### Load-Bearing Guarantees (direct code read)

| Guarantee | Evidence | Status |
|-----------|----------|--------|
| Event → on_commit → dispatch fan-out | signals.py:30-39 `transaction.on_commit(lambda: dispatch_notification.delay(instance.pk))` on `post_save(NotificationEvent, created)` | VERIFIED |
| Per-channel DeliveryLog idempotency | tasks.py:81-92 terminal-status skip + `_log_once` get_or_create for skipped | VERIFIED |
| Single-poller cache lock released in finally | tasks.py:185 `cache.add(LOCK_KEY, timeout=60)` (atomic SETNX) + tasks.py:217-218 `finally: cache.delete(LOCK_KEY)` | VERIFIED |
| One-time link-code atomic single-use claim | tasks.py:117-120 conditional `.update()` returning row count (single winner, no select_for_update) | VERIFIED |
| chat_id never client-writable | Absent from `NotificationPreferenceSerializer` (4-field allowlist) and read-only `NotificationSerializer`; unlink view NULLs only (views.py:105-109); set server-side only after successful claim (tasks.py:148-150) | VERIFIED |
| Owner-scoped rows | Event/Notification/DeliveryLog/LinkCode all `OwnedModel`; viewset `.for_user()` scoping (viewsets.py:34), 404-not-403 cross-owner | VERIFIED |
| Producers never call channel code inline | `TestNotificationView` creates event and returns 202 (views.py:112-133); views never import channels/telegram | VERIFIED |
| Test button rate-limited | views.py:124-129 per-user `cache.add` 60s window → 429 | VERIFIED |
| Worker consumes notifications queue + 30s beat | base.py CELERY_TASK_ROUTES `apps.notifications.tasks.* → notifications`; CELERY_BEAT_SCHEDULE `poll-telegram-updates`; docker-compose `-Q celery,notifications` | VERIFIED |

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| backend/apps/notifications/{models,signals,channels,messages,telegram,tasks,views,viewsets,serializers,admin}.py | VERIFIED | All present; 6 models migrated (0001+0002 backfill) |
| backend/apps/notifications/tests/ (10 files) | VERIFIED | Incl. test_logging.py (CR-01), test_polling.py (WR-01), test_dispatch.py (WR-02) — all green live |
| backend/config/settings/base.py LOGGING + CELERY_BEAT_SCHEDULE | VERIFIED | httpx/httpcore WARNING pin + poll schedule |
| frontend/src/features/notifications/{NotificationBell,relativeTime}.{ts,tsx} | VERIFIED | Bell wired into AppBar.tsx:34 |
| frontend/src/features/settings/NotificationsSection.tsx | VERIFIED | Wired into SettingsPage.tsx:160 |
| frontend/src/lib/api/{useNotifications,useNotificationPreferences}.ts | VERIFIED | Hooks present |
| frontend i18n en/fa notifications.json | VERIFIED | Both namespaces present |
| .planning/REQUIREMENTS.md | VERIFIED | NOTIF-01..04 `[x]` + "Complete (Plan 05-09)" |

### Requirements Coverage

| Requirement | Source Plans | Status | Evidence |
|-------------|-------------|--------|----------|
| NOTIF-01 (in-app) | 05-01,03,04,05,06,07,09 | SATISFIED | Criterion 1 live-proven; REQUIREMENTS.md Complete |
| NOTIF-02 (email) | 05-02,03,05,09 | SATISFIED | Criterion 2 live-proven; REQUIREMENTS.md Complete |
| NOTIF-03 (Telegram) | 05-02,03,04,05,08,09 | SATISFIED | Criterion 3 live-proven + human device confirm; REQUIREMENTS.md Complete |
| NOTIF-04 (preferences) | 05-01,04,06,08,09 | SATISFIED | Criterion 4 live-proven (gating); REQUIREMENTS.md Complete |

All 4 IDs accounted for across plan frontmatter; none orphaned. Every ID maps to at least one plan and shows Complete (Plan 05-09) in REQUIREMENTS.md traceability.

### Anti-Patterns / Known Non-Blocking Items

| Item | Severity | Note |
|------|----------|------|
| IN-01: per-attempt DeliveryLog row accumulation | ℹ️ Info | Deliberately logged-not-fixed (05-REVIEW-FIX). WR-02 already reduces the failed_permanent/not_configured case; broader one-row-per-attempt decision deferred. Non-blocking. |
| IN-02: `chat["id"]` index after `.get()`-guarded read (tasks.py:136) | ℹ️ Info | Deliberately logged-not-fixed. WR-01 per-update try/except now catches the KeyError so a malformed update can't abort the batch. Non-blocking. |
| httpx token-in-logs (deferred-items.md) | ✓ Resolved | This was the 05-09 deferred security note — now FIXED by CR-01 (3698dc4). |

### Human Verification

None outstanding. The live three-channel delivery was already human-verified in 05-09 (user tapped Start on a real Telegram deep link and confirmed on their physical device that the linking message + both test notifications arrived, each exactly once / no duplicates). The subsequent review fixes are logging/idempotency hardening that do not alter the delivery success path, so no re-driving is required (confirmed by direct code read of the load-bearing guarantees above).

### Operational Note (not a verification failure)

The user's live bot token leaked into the running worker's **pre-fix** logs (before CR-01 pinned httpx to WARNING on ~2026-07-16). The fix stops future leakage at the source, but the already-written log lines retain the token. **Token rotation via @BotFather is advisable** as an ops follow-up. This is an operational recommendation, not a code gap.

### Gaps Summary

None. All 4 ROADMAP success criteria are live-proven and human-confirmed; all plan must-haves and load-bearing guarantees verified by direct code read; both test suites green live (backend 209 / frontend 259 / tsc clean) after the 3 review-fix commits; all 4 NOTIF requirements Complete. Phase goal achieved — a single reusable notification pipeline exists and future features need only create a `NotificationEvent`.

---

_Verified: 2026-07-16T07:35:10Z_
_Verifier: Claude (gsd-verifier)_
