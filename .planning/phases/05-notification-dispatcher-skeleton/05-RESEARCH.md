# Phase 5: Notification Dispatcher Skeleton - Research

**Researched:** 2026-07-14
**Domain:** Django event-fanout notification pipeline (in-app + email + Telegram) on existing Celery/Valkey infrastructure
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Telegram Account Linking**
- **D-01:** Deep-link code flow: the Settings notifications section shows a "Connect Telegram" button that opens `t.me/<bot>?start=<one-time-code>`; the user taps Start in Telegram; the bot handler links their `chat_id` to the account via the one-time code. No manual chat-ID copying. Include a visible linked/unlinked status and an unlink action.
- **D-02:** Bot updates are received by **polling via Celery** (a periodic task calling `getUpdates` every ~30–60s to process `/start <code>` messages) — no public HTTPS webhook required, which keeps the self-hosted local Docker Compose deployment fully functional without public exposure. Webhook support can replace polling in a later deployment-hardening phase if ever needed.
- **D-03:** This phase's live verification uses a **real Telegram bot** (user creates one via @BotFather and supplies the token via env var, e.g. `TELEGRAM_BOT_TOKEN` — never committed). The live E2E must prove an actual Telegram message arrives, matching this project's live-verification culture. Tests mock the Bot API; the live pass uses the real one.

**In-App Notification Surface**
- **D-04:** Bell icon in the AppBar with an unread-count badge; clicking opens a dropdown listing recent notifications; clicking a notification marks it read. No dedicated /notifications page this phase (can be added later when volume justifies it). The bell appears only for authenticated users.

**Notification Preferences (NOTIF-04)**
- **D-05:** Per-channel on/off toggles (in-app, email, Telegram) plus **one global lead time** ("remind me N days before due dates"). Lives as a notifications section on the existing Settings page. No per-event-type × channel matrix this phase — that granularity waits until multiple real event types exist (Phase 6+). Preferences take effect on the next generated event (per the ROADMAP success criterion), not retroactively.
- **D-06:** The lead-time setting is stored now and consumed by Phase 6's due-date scan (`dispatch_due_reminders`) — this phase stores and exposes it but nothing reads it yet except as display/validation; that is expected and correct, not dead code to be removed.

**Test Event Source**
- **D-07:** A user-facing **"Send test notification" button** in the Settings notifications section — creates a real `NotificationEvent` that flows through the full pipeline (in-app + email + Telegram, honoring the user's channel preferences). This is a permanent self-service "did I set my channels up right?" feature (especially for verifying Telegram linking), not throwaway scaffolding. It doubles as this phase's live-verification vehicle for all three ROADMAP success criteria.

### Claude's Discretion
- Delivery retry policy and `NotificationDeliveryLog` semantics (research architecture already sketches per-channel attempt logging — exact retry counts/backoff are implementation detail).
- Dedupe-key semantics on `NotificationEvent` (architecture specifies the field; exact key construction matters more in Phase 6 when scans can re-fire).
- Badge refresh mechanism (polling interval vs refetch-on-focus via TanStack Query) and dropdown pagination/count.
- Exact copy for notification templates, Settings section, and the test notification — following the UI-SPEC copywriting-contract process as usual (bilingual en/fa).
- Notification retention (whether/when old read notifications get pruned) — fine to leave unbounded this phase.
- One channel-agnostic message template per event type (title + body + optional deep link), per the research architecture — not per (event type × channel).
- Whether `telegram_chat_id` lives on `UserSettings` (as research sketches) or a dedicated model — planner's choice guided by PATTERNS.

### Deferred Ideas (OUT OF SCOPE)
- Per-event-type × channel preference matrix and per-type lead times — revisit in/after Phase 6 when multiple real event types exist.
- Webhook-based Telegram updates — only if a publicly-reachable deployment materializes.
- Dedicated /notifications page with full history — when notification volume justifies it.
- Quiet hours / do-not-disturb windows — not requested; note for possible v2.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| NOTIF-01 | User receives an in-app notification for upcoming bill, installment, or cheque due dates | InAppChannel writes owner-scoped `Notification` rows via the dispatcher; bell/badge/dropdown UI (§Architecture Patterns 1, 4; §Code Examples). No real due-date producers exist yet — the D-07 test event proves the pipeline these Phase 6 producers will use. |
| NOTIF-02 | User receives an email notification for the same events | EmailChannel wraps Django's `send_mail` over the Phase-1 Mailpit/SMTP wiring — zero new email infrastructure (§Standard Stack, §Code Examples). |
| NOTIF-03 | User receives a Telegram bot notification for the same events | TelegramChannel via raw `httpx` calls to Bot API `sendMessage`; deep-link account linking + Celery `getUpdates` polling verified against official docs (§Architecture Patterns 2, 3; §Common Pitfalls 3–7). |
| NOTIF-04 | User can configure notification preferences (which channels, how much lead time) | `NotificationPreference` 1:1 model mirroring the proven `UserSettings` pattern (auto-create signal, no-ID-in-URL RetrieveUpdateAPIView); Settings-page section with RHF toggles + lead-time field (§Architecture Patterns 5). |
</phase_requirements>

## Summary

This phase has almost no unknown-technology risk: every piece of infrastructure it needs (Celery worker + beat with `DatabaseScheduler`, Valkey broker, Mailpit/SMTP email, the `OwnedModel` chain, the Settings page, TanStack Query hooks) already exists and is live-verified from Phases 1–4. The genuinely new surface is the Telegram Bot API, and its three needed methods (`getMe`, `sendMessage`, `getUpdates`) are simple enough that **raw synchronous `httpx` calls beat any bot framework**: python-telegram-bot v20+ (current: 22.8) is asyncio-only — its `Bot` methods are coroutines, which fights Celery's synchronous prefork workers — and aiogram (3.29.1) is likewise fully async. A ~100-line `TelegramClient` wrapper over `httpx` is the lean, correct choice. `httpx` is already a familiar project dependency (dev.txt); this phase pins it in base.txt.

The codebase audit surfaced three load-bearing facts the planner must build around. **First**, `CELERY_TASK_ROUTES` in `base.py` already routes `apps.notifications.tasks.*` to a `notifications` queue — the new Django app MUST be named `apps.notifications` to inherit that routing, and (critically) the existing `celery-worker` compose command has **no `-Q` flag**, so it consumes only the default `celery` queue: without adding `-Q celery,notifications` to its command, every dispatch task would sit unconsumed forever and the pipeline would silently do nothing. **Second**, `UserSettings.telegram_chat_id` already exists (Phase 1 migration, max_length=64, nullable) — keep it there; only the linking flow that populates it is new. **Third**, the beat scheduler is django-celery-beat's `DatabaseScheduler`, and `CELERY_BEAT_SCHEDULE` entries defined in settings are synced into `PeriodicTask` DB rows on beat startup — so the 30s polling task is declared in code and remains admin-tunable, no data migration needed.

Telegram specifics were verified against official docs: deep-link start payloads allow exactly `A-Z a-z 0-9 _ -` up to 64 characters (so `secrets.token_urlsafe(24)` → 32 base64url chars fits perfectly); `getUpdates` confirms consumed updates by passing `offset = last update_id + 1` and returns HTTP 409 ("terminated by other getUpdates request") if two pollers race — which a cache-lock around the beat task plus a never-share-the-token-across-environments rule prevents; a user who blocked the bot yields a 403 error response that must be treated as permanent, not retried. The two classic Django-Celery correctness traps in this design — queuing the dispatch task from a `post_save` signal before the transaction commits, and task-level `autoretry_for` double-sending to channels that already succeeded — are both addressed prescriptively (use `transaction.on_commit`; make the task idempotent by consulting `NotificationDeliveryLog` before each channel send).

**Primary recommendation:** Build `apps/notifications` (models + dispatcher task + three channel adapters + `getUpdates` polling task) on raw `httpx`, wire the compose worker's `-Q` flag, mirror the `UserSettings` 1:1 pattern for `NotificationPreference`, and drive the live E2E through the D-07 test-notification button with a real bot token.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| NotificationEvent creation + dispatch fan-out | API / Backend (Celery `notifications` queue) | — | Locked ARCHITECTURE.md pattern; producers create rows, Celery delivers. Never in the request/response path. |
| Email delivery | API / Backend (Celery) | External SMTP (Mailpit dev) | Django `send_mail` over existing Phase-1 wiring, called only inside the dispatch task. |
| Telegram delivery + `getUpdates` polling | API / Backend (Celery) | Telegram Bot API (external) | All external Telegram I/O lives in Celery tasks (matches the project's "external fetches only in Celery" discipline); request handlers never call api.telegram.org. |
| In-app notification storage + read state | Database (owner-scoped rows) | API / Backend (DRF viewset) | `Notification` is an `OwnedModel`; list/unread-count/mark-read are standard scoped endpoints. |
| Bell / badge / dropdown | Browser / Client (React + TanStack Query) | API (unread-count endpoint) | Pure presentation over polled query data; no push infra this phase. |
| Preferences (channel toggles + lead time) | Database (1:1 per user) | API + Settings page UI | Stored server-side so Phase 6's scan (backend) can read lead time; UI is a Settings section. |
| Telegram account linking (deep link + code claim) | API / Backend | Telegram Bot API + Browser (opens t.me link) | Code generation/claim is backend state; the browser only opens the deep link; the claim happens via the polling task. |
| Bot token/username config | Deployment (env vars via compose `env_file`) | Backend settings | Secrets never in git; graceful degradation when unset. |

## Project Constraints (from CLAUDE.md)

- **GSD planning conventions** — planning docs in `.planning/`; `gsd-sdk` CLI is NOT installed in this environment; automation steps fall back to manual file edits + direct subagent invocation.
- **Money:** `DecimalField` everywhere, never float (not directly touched this phase, but event `context` payloads that later carry amounts must serialize Decimals as strings).
- **Dates:** stored Gregorian only; Jalali conversion only at the API/UI display boundary — notification timestamps and any due-date copy follow this.
- **Multi-tenancy:** shared-schema row-level ownership (`owner` FK + scoped manager) — `NotificationEvent` and `Notification` must inherit `OwnedModel` and be exposed only via `OwnedModelViewSet`.
- **Notifications (the locked decision this phase implements):** Event → Dispatcher → Channel Adapter (in-app/email/Telegram) — reminder-producing features only ever create a `NotificationEvent`.
- **External I/O discipline:** external price fetches only ever happen in Celery tasks, never in the request/response path — apply the same rule to all Telegram API calls (send, poll, getMe).
- **Redis role is Valkey**; broker/cache URLs already point at it — no change.

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| httpx | 0.28.1 | Sync HTTP client for Telegram Bot API (`getMe`/`sendMessage`/`getUpdates`) | Already a project dev dependency (Plan 01-06); sync `httpx.Client` fits Celery's synchronous prefork workers; only 3 Bot API methods needed — a framework is overkill. `[VERIFIED: PyPI — 0.28.1 current, 2026-07-14]` |
| celery | 5.6.3 (installed) | `dispatch_notification` task + `poll_telegram_updates` periodic task | Already pinned in base.txt since Phase 1. `[VERIFIED: backend/requirements/base.txt]` |
| django-celery-beat | 2.9.0 (installed) | 30s polling schedule via the already-running `DatabaseScheduler` | Already the beat scheduler in docker-compose.yml; `CELERY_BEAT_SCHEDULE` entries sync into `PeriodicTask` DB rows on startup (admin-tunable without redeploy). `[VERIFIED: docker-compose.yml line 99-100; CITED: django-celery-beat.readthedocs.io — DatabaseScheduler `update_from_dict`]` |
| Django email (built-in) | — | EmailChannel | Mailpit (dev)/env SMTP (prod) fully wired since Plan 01-07; `send_mail` uses it as-is. `[VERIFIED: base.py EMAIL_* block]` |
| @mui/material + @mui/icons-material | 9.2.0 (installed) | `Badge` + `NotificationsIcon` bell, `Menu` dropdown, Settings section | Already installed; AppBar already imports from @mui/icons-material. `[VERIFIED: frontend/package.json]` |
| @tanstack/react-query | 5.101.2 (installed) | Notification list / unread-count / preferences hooks; badge refresh | Established hook conventions in `frontend/src/lib/api/`. `[VERIFIED: frontend/package.json]` |

**No new frontend dependencies. Exactly one backend dependency change: move/pin `httpx==0.28.1` into `backend/requirements/base.txt`** (it is currently unpinned in dev.txt only — Celery workers run the prod dependency set in a real deployment).

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `secrets` (stdlib) | — | One-time link code generation (`token_urlsafe(24)` → 32 chars) | Always — never hand-roll randomness. base64url alphabet (`A-Za-z0-9_-`) exactly matches Telegram's allowed start-payload charset. `[CITED: core.telegram.org/bots/features — "A-Z, a-z, 0-9, _ and - are allowed… up to 64 characters"]` |
| Django cache (Valkey) | — | Poll-overlap lock (`cache.add` with TTL) | Prevents concurrent `getUpdates` → 409 Conflict; pattern from Celery's own task cookbook. `[CITED: docs.celeryq.dev/en/stable/tutorials/task-cookbook.html]` |
| pytest-django `django_capture_on_commit_callbacks` | installed | Testing signal→task wiring that uses `transaction.on_commit` | Required because pytest-django wraps tests in transactions, so `on_commit` callbacks never fire without it. `[CITED: pytest-django docs — django_capture_on_commit_callbacks fixture]` |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Raw httpx client | python-telegram-bot 22.8 | **Rejected for this project.** PTB v20+ is asyncio-only — `Bot.send_message` etc. are coroutines requiring an event loop (`[VERIFIED: docs.python-telegram-bot.org — Bot methods are async, `async with bot:` context]`). Inside sync Celery prefork tasks you'd wrap every call in `asyncio.run()`, creating/destroying a loop per send and fighting the framework's connection pooling. All value PTB adds (handlers, conversation state, rate limiting) is unused here. |
| Raw httpx client | aiogram 3.29.1 | Same asyncio mismatch ("fully asynchronous framework" is its own description); even more framework-shaped. `[VERIFIED: PyPI]` |
| Raw httpx client | pyTelegramBotAPI (telebot) 4.35.0 | Actually synchronous and would work — but adds a whole bot framework + its own polling loop model for 3 HTTP endpoints this phase calls directly. Its infinite-polling helpers don't fit the beat-scheduled short-poll design (D-02). `[VERIFIED: PyPI]` |
| Cache-lock overlap guard | celery-once / celery-heimdall packages | New dependency for what `cache.add(key, val, timeout)` does in 4 lines; ARCHITECTURE.md already leans on "simple Redis-based lock" thinking for the pricing queue. |
| `CELERY_BEAT_SCHEDULE` in settings | Data migration creating `PeriodicTask`/`IntervalSchedule` rows | The settings dict is synced into the DB by `DatabaseScheduler` on startup anyway — declaring in code is less migration surface and stays greppable. Caveat: entries *removed* from the dict later are NOT auto-deleted from the DB (`[CITED: github.com/celery/django-celery-beat issue #654]`). |

**Installation:**
```bash
# backend/requirements/base.txt — add:
httpx==0.28.1
# then: docker compose build backend celery-worker celery-beat migrate
```

**Version verification (2026-07-14):** `httpx 0.28.1`, `python-telegram-bot 22.8`, `aiogram 3.29.1`, `pyTelegramBotAPI 4.35.0` — all confirmed live against PyPI JSON API this session. Installed pins confirmed by reading `backend/requirements/base.txt`.

## Architecture Patterns

### System Architecture Diagram

```
PRODUCER SIDE (this phase: only the test button; Phase 6+: due-date scans)
──────────────────────────────────────────────────────────────────────────
Settings "Send test notification" button
    │ POST /api/notifications/test/
    ▼
NotificationEvent.objects.create(owner=user, event_type="test", context={...})
    │ post_save signal → transaction.on_commit(...)
    ▼
dispatch_notification.delay(event_id)      ──── queued on "notifications" queue
                                                (worker MUST run -Q celery,notifications)
DISPATCH SIDE (Celery worker)
──────────────────────────────────────────────────────────────────────────
dispatch_notification(event_id)
    ├─ load event + owner's NotificationPreference + UserSettings.locale
    ├─ render_message(event, locale) → RenderedMessage(title, body, link)
    └─ for each channel in {in_app, email, telegram}:
         ├─ preference disabled?            → DeliveryLog(status=skipped)
         ├─ already sent (idempotency)?     → skip (retry safety)
         ├─ InAppChannel  → Notification row (owner-scoped, unread)
         ├─ EmailChannel  → django send_mail → Mailpit/SMTP
         └─ TelegramChannel
              ├─ no TELEGRAM_BOT_TOKEN      → DeliveryLog(status=not_configured)
              ├─ no telegram_chat_id        → DeliveryLog(status=not_configured)
              └─ httpx POST api.telegram.org/bot<token>/sendMessage
                   ├─ ok                    → DeliveryLog(status=sent)
                   ├─ 403 (user blocked)    → DeliveryLog(status=failed_permanent)
                   └─ network error/timeout → DeliveryLog(status=failed) → task retry

TELEGRAM LINKING SIDE
──────────────────────────────────────────────────────────────────────────
Settings "Connect Telegram"
    │ POST /api/notifications/telegram/link-code/  → TelegramLinkCode row
    │ browser opens t.me/<bot_username>?start=<code>
    ▼
User taps "Start" in Telegram  →  Telegram servers hold the update (≤24h)
    ▲                                        │
    │ confirmation sendMessage               ▼
celery-beat (every 30s) → poll_telegram_updates
    ├─ cache.add lock (skip if another poll is running — prevents 409)
    ├─ GET getUpdates(offset=<persisted last_update_id+1>, timeout=0,
    │                  allowed_updates=["message"])
    ├─ for each "/start <code>" private message:
    │     atomically claim unexpired, unused TelegramLinkCode
    │     → UserSettings.telegram_chat_id = message.chat.id
    │     → reply via sendMessage ("linked ✓")
    └─ persist new offset (max update_id + 1)

IN-APP READ SIDE (browser)
──────────────────────────────────────────────────────────────────────────
AppBar bell (authenticated only)
    ├─ GET /api/notifications/unread-count/   (TanStack Query, refetchInterval 30s
    │                                          + refetchOnWindowFocus default)
    └─ dropdown: GET /api/notifications/ (recent N) ── click → PATCH mark read
                                                        → invalidate count+list
```

### Recommended Project Structure

```
backend/apps/notifications/          # NAME IS LOAD-BEARING: CELERY_TASK_ROUTES already
│                                    # routes "apps.notifications.tasks.*" → notifications queue
├── __init__.py
├── apps.py                          # ready() imports signals (UserSettings precedent)
├── models.py                        # NotificationEvent, Notification, NotificationPreference,
│                                    # NotificationDeliveryLog, TelegramLinkCode, TelegramBotState
├── signals.py                       # post_save(NotificationEvent) → on_commit → dispatch task
│                                    # post_save(User) → auto-create NotificationPreference
├── messages.py                      # render_message(event, locale) registry; RenderedMessage dataclass
├── channels.py                      # NotificationChannel Protocol + InApp/Email/Telegram adapters
├── telegram.py                      # TelegramClient (httpx wrapper: get_me/send_message/get_updates)
├── tasks.py                         # dispatch_notification, poll_telegram_updates
├── serializers.py                   # Notification, NotificationPreference serializers
├── views.py / viewsets.py           # NotificationViewSet (+unread-count/mark-read actions),
│                                    # NotificationPreferenceView, telegram link-code/status/unlink,
│                                    # test-notification endpoint
├── admin.py                         # OwnedModelAdmin registrations against admin_site
├── migrations/
└── tests/                           # mirrors apps/accounting/tests/ conventions

frontend/src/
├── features/notifications/          # NotificationBell.tsx (+dropdown), tests
├── features/settings/               # SettingsPage.tsx gains NotificationsSection
│                                    # (toggles + lead time + Connect Telegram + test button)
├── lib/api/useNotifications.ts      # list / unread count / mark read hooks
├── lib/api/useNotificationPreferences.ts
└── i18n/locales/{en,fa}/notifications.json   # new namespace, UI-SPEC copywriting contract
```

### Pattern 1: Event → Dispatcher → Channel Adapters (locked, ARCHITECTURE.md ~line 200)

**What:** Producers only ever create a `NotificationEvent` row. A `post_save` signal queues `dispatch_notification(event_id)` on the `notifications` queue. The task loads preferences, renders one channel-agnostic message, fans out over enabled channels through a common `NotificationChannel` Protocol, and logs every attempt to `NotificationDeliveryLog`.
**When to use:** This is the locked project architecture — implement, don't re-decide. The ONLY change to the sketch this research prescribes is wrapping the `.delay()` call in `transaction.on_commit` (Pitfall 1) and making the task idempotent per channel (Pitfall 2).
**Signal vs explicit call (resolves research question 3):** Use the `post_save` signal — ARCHITECTURE.md explicitly blesses it ("signal is fine here since the side effect, 'notify someone,' is exactly what should always happen"), and it makes the Phase-6 producer contract literally "create a row, done". Register it in `apps.py.ready()` exactly like `apps/users`' UserSettings auto-create signal (established Phase-2 precedent).

### Pattern 2: Sync TelegramClient over httpx (no bot framework)

**What:** A small class wrapping `httpx.Client` with base URL `https://api.telegram.org/bot{token}/`, a ~10s timeout, and three methods: `get_me()`, `send_message(chat_id, text)`, `get_updates(offset, timeout=0, allowed_updates=["message"])`. Response envelope is always `{"ok": bool, "result"?: ..., "description"?: str, "error_code"?: int}` `[CITED: core.telegram.org/bots/api — "Making requests"]`.
**When to use:** All three Telegram-touching code paths (channel send, polling task, token validation). Constructed from `settings.TELEGRAM_BOT_TOKEN`; if the token is empty, callers short-circuit to `not_configured` before ever constructing a client.
**Key verified API facts:**
- `sendMessage` text limit: 1–4096 characters after entities parsing `[CITED: core.telegram.org/bots/api#sendmessage]`. Plain text (no `parse_mode`) is the safe default for this phase — no escaping pitfalls; revisit HTML parse_mode only if formatting is wanted.
- Blocked-bot sends return `ok: false` with `error_code: 403` — permanent, never retry `[VERIFIED: multiple sources incl. official response-envelope docs + community consensus]`.
- `getUpdates`: `offset` "must be greater by one than the highest among the identifiers of previously received updates"; an update is confirmed (deleted server-side) once `getUpdates` is called with a higher offset; unconfirmed updates are kept ≤24 hours; the method "will not work if an outgoing webhook is set up" `[CITED: core.telegram.org/bots/api#getupdates]`.
- Concurrent `getUpdates` calls for the same token → HTTP 409 "Conflict: terminated by other getUpdates request; make sure that only one bot instance is running" `[VERIFIED: WebSearch — consistent across node-telegram-bot-api issue #550, Home Assistant/openHAB communities; not formally documented but universally observed]`.

### Pattern 3: Beat-scheduled short-poll with cache lock + persisted offset

**What:** `poll_telegram_updates` runs every 30s via `CELERY_BEAT_SCHEDULE` (synced into the existing `DatabaseScheduler`'s DB on beat startup — admin-tunable afterward). The task:
1. Returns immediately if `TELEGRAM_BOT_TOKEN` is unset.
2. Acquires `cache.add("notifications:telegram-poll-lock", 1, timeout=60)` — if it fails, another poll is in flight; skip this run (prevents the 409 and duplicate processing).
3. Calls `get_updates(offset=persisted+1, timeout=0)` — **short poll, not long poll**: a 25s long poll would occupy a prefork worker process for most of each interval for no benefit at a 30s cadence.
4. Processes `/start <code>` private messages (deep link delivers exactly the text `/start <payload>` `[CITED: core.telegram.org/bots/features]`); atomically claims the `TelegramLinkCode`; sets `UserSettings.telegram_chat_id`; replies with a confirmation `sendMessage`. A bare `/start` (no code) gets a friendly "use the Connect button in Settings" reply.
5. Persists `max(update_id) + 1` **after** processing the batch, in a singleton `TelegramBotState` DB row (durable across Valkey flushes; single-use link codes make the worst-case re-poll of an already-seen batch harmless).
6. Releases the lock in a `finally:` block.
**When to use:** This is the only consumer of `getUpdates` in the entire system. Never add a second poller (including running a second environment against the same bot token — Pitfall 4).

### Pattern 4: Owner-scoped in-app notifications + polled badge

**What:** `Notification(OwnedModel)`: `title`, `body`, `link` (optional route string), `read_at` (nullable DateTimeField — null means unread), plus inherited `owner/created_at/updated_at`. Exposed via an `OwnedModelViewSet` (list, retrieve) with two extra actions: `GET /api/notifications/unread-count/` (`{"count": n}` via `.filter(read_at__isnull=True).count()`) and `POST /api/notifications/{id}/mark-read/` (sets `read_at=now` if null). Set `Meta.ordering = ["-created_at"]` (deferred-item note: OwnedModel has no default ordering — pagination warns without it).
**Badge refresh (resolves research question 4):** No repo precedent exists — the app-level `QueryClient` uses stock defaults, so `refetchOnWindowFocus` is already on (TanStack v5 default). Prescribe `refetchInterval: 30_000` on the unread-count query only (a count endpoint is one cheap indexed query), keep window-focus refetch, and invalidate both count and list query keys on mark-read — the same `invalidateQueries` convention `useUserSettings.ts` established. Dropdown: fetch first page (existing DRF `PAGE_SIZE=50` is fine; render the most recent ~10, no infinite scroll — no /notifications page this phase per D-04).

### Pattern 5: NotificationPreference mirrors the UserSettings 1:1 pattern

**What (resolves research question 7's model reconciliation):** A **separate `NotificationPreference` model** (per ARCHITECTURE.md's sketch, which reads `event.owner.notification_preference`), NOT new columns on `UserSettings`:
- `user = OneToOneField(User, related_name="notification_preference")` — deliberately the `UserSettings` shape, not `OwnedModel` (OwnedModel's `related_name="+"` would break the dispatcher's reverse access, and a 1:1 singleton isn't list-shaped).
- Fields: `in_app_enabled` (default True), `email_enabled` (default True), `telegram_enabled` (default True — harmless when unlinked: the channel reports `not_configured`), `lead_time_days = PositiveSmallIntegerField(default=3)` with a sane validator range (e.g. 0–30). D-06: lead time is stored/exposed now, consumed by Phase 6.
- Auto-created by a `post_save(User)` signal exactly like `UserSettings` (Plan 02-02 precedent), including the same `update_or_create` factory guard.
- API: `RetrieveUpdateAPIView` at `/api/notifications/preferences/` with `get_object()` returning `self.request.user.notification_preference` — the same IDOR-proof-by-construction, no-ID-in-URL pattern as `/api/users/me/settings/`.
- `telegram_chat_id` **stays on `UserSettings`** where it already exists (verified: `apps/users/models.py` line 73) — moving it buys nothing and costs a migration. Linked/unlinked status is `bool(user.settings.telegram_chat_id)`.

**Existing `UserSettingsSerializer` note:** it exposes only `["locale", "calendar_pref", "default_currency"]` — `telegram_chat_id` is deliberately NOT writable through the settings PATCH endpoint (linking happens only via the polling task; unlink via a dedicated `POST /api/notifications/telegram/unlink/`). Keep it that way — a client-writable chat_id would let a user point notifications at an arbitrary chat without proof of control.

### Pattern 6: Telegram config surface & graceful degradation

**What (resolves research question 6):** Two env vars, both flowing through the existing `env_file: .env` blocks already present on `backend`/`celery-worker`/`celery-beat` compose services (verified — no compose env plumbing changes needed beyond documenting them in `.env.example`):
- `TELEGRAM_BOT_TOKEN` (default `""`) — secret, never committed, never logged (Pitfall 5).
- `TELEGRAM_BOT_USERNAME` (default `""`) — needed to build `t.me/<bot_username>?start=<code>` deep links **without any external API call in the request path** (the project's Celery-only external-I/O discipline; also immune to api.telegram.org being slow/unreachable from Iranian networks). The polling task calls `get_me()` on its first successful run and logs a warning if the username doesn't match — cheap validation without coupling the UI to network reachability.
- `GET /api/notifications/telegram/` returns `{configured: bool, linked: bool, bot_username: str}`; the Settings UI renders the Connect button disabled with an explanatory state when `configured=false`, and the TelegramChannel records `not_configured` delivery logs instead of raising. Every other channel is unaffected — degradation is per-channel by construction.

### Anti-Patterns to Avoid

- **Calling channel code from producers or views:** the test-notification endpoint creates a `NotificationEvent` and returns — it must NOT call channels inline "because it's just a test". The whole point of D-07 is proving the real pipeline.
- **Async bot frameworks inside sync Celery tasks:** `asyncio.run()` per send creates/destroys an event loop per task invocation and breaks httpx/PTB connection pooling assumptions.
- **`autoretry_for=(Exception,)` on the whole dispatch task without per-channel idempotency** (the raw ARCHITECTURE.md sketch has this latent bug): one Telegram timeout would retry the task and re-send the email and re-create the in-app row. See Pitfall 2.
- **Long-polling `getUpdates` (timeout=25) from a beat task:** occupies a worker process needlessly; short poll at a 30s cadence is the right shape for D-02.
- **Exposing `telegram_chat_id` as a writable API field** — linking must only happen through code-claim (proof of chat control).
- **Fetching `getMe` in the HTTP request path** to discover the bot username — external I/O in request path, and hangs the Settings page when api.telegram.org is slow/blocked.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| One-time code randomness | Custom random-string generator | `secrets.token_urlsafe(24)` | CSPRNG; base64url output is exactly Telegram's allowed payload charset; 24 bytes ≈ 192 bits entropy — unguessable. |
| Single-use claim semantics | "read then update" two-step | One atomic `UPDATE ... WHERE code=? AND used_at IS NULL AND expires_at > now` (`queryset.update()` returns rows affected) | Race-free single-use without `select_for_update` ceremony. |
| Task overlap prevention | Custom Redis Lua lock / new lock package | `django.core.cache.cache.add(key, value, timeout)` | Atomic SETNX-equivalent on the existing Valkey cache; Celery's own cookbook pattern. |
| Periodic scheduling | Custom sleep-loop daemon / new compose service | `CELERY_BEAT_SCHEDULE` + already-running `DatabaseScheduler` | Beat infrastructure has been running since Phase 1; entries sync to DB and are admin-tunable. |
| Email transport | Direct smtplib | `django.core.mail.send_mail` | Phase-1 Mailpit/SMTP config is fully env-driven and live-verified. |
| HTTP retries/timeouts to Telegram | Custom retry loops inside channel code | Celery task retry (`retry_backoff=True`, bounded `max_retries`) + httpx timeout | One retry mechanism, observable via DeliveryLog, instead of nested ad-hoc loops. |
| Unread badge push | WebSockets/SSE infra | TanStack Query `refetchInterval` polling | Push infra (channels/ASGI) is a whole new tier for a 30s-latency-tolerant badge; deferred until volume justifies it. |

**Key insight:** every hard sub-problem here (scheduling, locking, transport, randomness, retries) already has a running, live-verified mechanism in this repo or the stdlib — the new code is exactly the domain glue (models, adapters, polling handler) and nothing else.

## Common Pitfalls

### Pitfall 1: Dispatch task races the DB transaction (signal → Celery)
**What goes wrong:** `post_save` fires inside the still-open transaction; the worker can pick up `dispatch_notification(event_id)` before the row is committed → `DoesNotExist`, or worse, dispatching for a transaction that rolls back.
**Why it happens:** Signals run synchronously at `save()` time, not at commit time.
**How to avoid:** In the signal handler: `transaction.on_commit(lambda: dispatch_notification.delay(instance.pk))`.
**Warning signs:** Intermittent `NotificationEvent.DoesNotExist` in worker logs; tests pass with `CELERY_TASK_ALWAYS_EAGER` but production intermittently drops notifications.
**Test implication:** pytest-django wraps tests in transactions that never commit — use the `django_capture_on_commit_callbacks` fixture to assert the task gets queued, or eager-execute captured callbacks.

### Pitfall 2: Task-level autoretry double-sends already-delivered channels
**What goes wrong:** With `autoretry_for=(Exception,)` (as in the ARCHITECTURE.md sketch), a Telegram network failure retries the entire task — the user gets the email twice and two in-app rows.
**Why it happens:** Retry granularity (task) is coarser than failure granularity (channel).
**How to avoid:** Per-channel try/except writing a `NotificationDeliveryLog` row per attempt; before sending on a channel, skip if a `sent` log already exists for `(event, channel)`; then bounded task retry (`max_retries=3`, `retry_backoff=True`) is safe and only re-attempts non-sent channels. Treat Telegram `403` as `failed_permanent` (user blocked the bot — retrying is pointless) and don't count it toward retry-triggering failures.
**Warning signs:** Duplicate emails in Mailpit during a Telegram outage test.

### Pitfall 3: Notifications queue is routed but never consumed (SILENT total failure)
**What goes wrong:** `CELERY_TASK_ROUTES` already sends `apps.notifications.tasks.*` to the `notifications` queue, but `docker-compose.yml`'s worker command is `celery -A config worker -l info` — no `-Q`, so it consumes only the default `celery` queue. Every dispatch task would enqueue successfully and never run: no error anywhere, just nothing happening.
**Why it happens:** Phase 1 established the routing topology ahead of any consumer (documented intent in base.py's comment), but the worker flag was deliberately left for the first consumer phase — this one.
**How to avoid:** Change the compose command to `celery -A config worker -l info -Q celery,notifications` (dev override inherits it). Verify live: `docker compose exec celery-worker celery -A config inspect active_queues` must list both.
**Warning signs:** `dispatch_notification` shows in `celery -A config inspect reserved`/Redis but never logs execution.

### Pitfall 4: Two `getUpdates` consumers → 409 Conflict and lost updates
**What goes wrong:** Telegram terminates a `getUpdates` call when another arrives for the same token: HTTP 409 "terminated by other getUpdates request; make sure that only one bot instance is running". Updates may also be consumed (offset-confirmed) by the *other* consumer and never seen by yours — link codes silently never arrive.
**Why it happens:** Worker concurrency/retries overlapping a slow poll; OR a second environment (a local dev shell, a second compose stack, BotFather webhook leftovers) sharing the same bot token.
**How to avoid:** Cache lock (Pattern 3) makes in-app overlap impossible; document "one bot token per environment" (use a separate @BotFather bot for dev experiments); treat a 409 response as "skip this run, log at warning". Note `getUpdates` also fails while a webhook is set — if a token previously had a webhook, `deleteWebhook` once (manual step documented, not code).
**Warning signs:** 409s in worker logs; `/start` taps that never link.

### Pitfall 5: Bot token leaks into logs and error messages
**What goes wrong:** The Bot API puts the token in the URL path (`/bot<token>/sendMessage`); httpx exception reprs and naive `logger.exception` calls will print the full URL — the token then lives in `docker compose logs` forever.
**How to avoid:** Never log the request URL; catch `httpx.HTTPError` and log `type(exc).__name__` + a redacted endpoint name; never include the client's `repr` in DeliveryLog `detail`. Add a code-review grep: no `TELEGRAM_BOT_TOKEN` interpolation outside `telegram.py`.
**Warning signs:** Grep worker logs for `bot[0-9]+:` matching the token shape.

### Pitfall 6: Offset persistence mistakes replay or drop `/start` messages
**What goes wrong:** Persisting the new offset *before* processing loses a batch on crash (updates were confirmed to Telegram by the *next* poll's offset, but your handler never ran). Never persisting it reprocesses up to 24h of updates on every restart.
**How to avoid:** Persist `max(update_id)+1` in the singleton `TelegramBotState` row *after* the processing loop; make handlers idempotent anyway (single-use code claim is naturally idempotent; the confirmation reply may rarely duplicate — acceptable). Note Telegram itself deletes updates once a *higher offset* arrives, so the DB offset is the source of truth between polls.
**Warning signs:** Users report tapping Start twice before linking works; duplicate "linked" replies.

### Pitfall 7: api.telegram.org unreachable (Iranian networks) hangs tasks or fakes failures elsewhere
**What goes wrong:** api.telegram.org is blocked on Iranian consumer networks; without explicit timeouts a send can hang a worker process for minutes; an over-broad retry policy turns one unreachable channel into a queue backlog.
**How to avoid:** `httpx.Client(timeout=10)` always; `ConnectError`/`TimeoutException` → DeliveryLog `failed` with a short reason; bounded retries; polling task logs one warning and exits cleanly. httpx honors standard `HTTPS_PROXY`/`ALL_PROXY` env vars by default (`trust_env=True`), so a host-level proxy is pure configuration — document this in `.env.example`, don't build proxy plumbing. Per CONTEXT.md: if Telegram is unreachable from the deployment host during the live pass, **document it, never fake the pass**. (This session's probe: api.telegram.org responded HTTP 302 in 0.8s from the dev host — reachable today.)
**Warning signs:** Worker log timeouts; `notifications` queue depth growing.

### Pitfall 8: Beat schedule edits after first deploy
**What goes wrong:** `DatabaseScheduler` syncs `CELERY_BEAT_SCHEDULE` entries into `PeriodicTask` rows on startup, but entries *removed* from the dict persist in the DB, and an admin who edited the row may be surprised when a settings change also updates it.
**How to avoid:** Name the entry stably (`poll-telegram-updates`); treat the DB row as the runtime source of truth for cadence tuning; if the task is ever renamed/removed, delete the old `PeriodicTask` row explicitly (migration or admin).
**Warning signs:** Ghost periodic tasks erroring in beat logs after a refactor. `[CITED: github.com/celery/django-celery-beat issue #654]`

### Pitfall 9: 4096-char sendMessage limit
**What goes wrong:** Bot API rejects text over 4096 chars (after entity parsing) with a 400.
**How to avoid:** Truncate rendered bodies defensively in `TelegramChannel` (title + body well under the limit for this phase's templates; still clamp).

## Code Examples

Verified patterns from official sources and repo precedent:

### Signal → on_commit → dispatch (Pattern 1 + Pitfall 1)
```python
# apps/notifications/signals.py
# Source: Django docs (transaction.on_commit) + ARCHITECTURE.md sketch, corrected
from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import NotificationEvent
from .tasks import dispatch_notification

@receiver(post_save, sender=NotificationEvent)
def queue_dispatch(sender, instance, created, **kwargs):
    if created:
        transaction.on_commit(lambda: dispatch_notification.delay(instance.pk))
```

### Idempotent dispatch task (Pattern 1 + Pitfall 2)
```python
# apps/notifications/tasks.py
# Source: ARCHITECTURE.md lines 237-248, hardened per Pitfalls 1-2
from celery import shared_task

@shared_task(bind=True, max_retries=3, retry_backoff=True)
def dispatch_notification(self, event_id):
    event = NotificationEvent.objects.select_related("owner__settings").get(pk=event_id)
    prefs = event.owner.notification_preference
    message = render_message(event, locale=event.owner.settings.locale)
    any_transient_failure = False
    for name, channel in CHANNELS.items():
        if not prefs.channel_enabled(name):
            log_once(event, name, status="skipped")
            continue
        if NotificationDeliveryLog.objects.filter(
            event=event, channel=name, status="sent"
        ).exists():
            continue  # idempotency: retries never re-send a succeeded channel
        result = channel.send(event.owner, message)  # returns DeliveryResult
        NotificationDeliveryLog.objects.create(
            event=event, channel=name, status=result.status, detail=result.detail
        )
        any_transient_failure |= result.status == "failed"
    if any_transient_failure:
        raise self.retry()
```

### Sync Telegram client (Pattern 2)
```python
# apps/notifications/telegram.py
# Source: core.telegram.org/bots/api (response envelope, getUpdates offset semantics)
import httpx

class TelegramClient:
    def __init__(self, token: str, timeout: float = 10.0):
        self._client = httpx.Client(
            base_url=f"https://api.telegram.org/bot{token}", timeout=timeout
        )

    def send_message(self, chat_id: str, text: str) -> dict:
        resp = self._client.post(
            "/sendMessage", json={"chat_id": chat_id, "text": text[:4096]}
        )
        return resp.json()  # {"ok": bool, "result"|-"description"+"error_code"}

    def get_updates(self, offset: int | None) -> dict:
        params = {"timeout": 0, "allowed_updates": '["message"]'}
        if offset is not None:
            params["offset"] = offset  # confirms all updates with id < offset
        return self._client.get("/getUpdates", params=params).json()

    def get_me(self) -> dict:
        return self._client.get("/getMe").json()
```

### Poll task skeleton with lock + offset (Pattern 3, Pitfalls 4/6)
```python
# apps/notifications/tasks.py
# Source: Celery task cookbook (cache lock) + core.telegram.org/bots/api#getupdates
from django.conf import settings
from django.core.cache import cache

LOCK_KEY = "notifications:telegram-poll-lock"

@shared_task
def poll_telegram_updates():
    if not settings.TELEGRAM_BOT_TOKEN:
        return "not_configured"
    if not cache.add(LOCK_KEY, "1", timeout=60):
        return "locked"  # another poll in flight — prevents Telegram 409
    try:
        state = TelegramBotState.load()  # singleton row
        client = TelegramClient(settings.TELEGRAM_BOT_TOKEN)
        payload = client.get_updates(offset=state.next_offset())
        if not payload.get("ok"):
            return f"error:{payload.get('error_code')}"
        max_id = None
        for update in payload["result"]:
            handle_update(update, client)  # /start <code> claim → link chat_id
            max_id = update["update_id"]
        if max_id is not None:
            state.set_last_update_id(max_id)  # persist AFTER processing
    finally:
        cache.release = cache.delete(LOCK_KEY)
```

### Atomic single-use code claim (Don't Hand-Roll row 2)
```python
# Source: standard Django atomic-claim idiom
from django.utils import timezone

def claim_link_code(code: str, chat_id: str) -> bool:
    claimed = TelegramLinkCode.objects.filter(
        code=code, used_at__isnull=True, expires_at__gt=timezone.now()
    ).update(used_at=timezone.now(), claimed_chat_id=chat_id)
    return claimed == 1  # 0 → invalid/expired/already used
```

### Beat schedule entry (Pattern 3)
```python
# config/settings/base.py
# Source: django-celery-beat docs — DatabaseScheduler syncs beat_schedule into DB
CELERY_BEAT_SCHEDULE = {
    "poll-telegram-updates": {
        "task": "apps.notifications.tasks.poll_telegram_updates",
        "schedule": 30.0,  # seconds; tunable later in Django admin (PeriodicTask row)
    },
}
TELEGRAM_BOT_TOKEN = env("TELEGRAM_BOT_TOKEN", default="")
TELEGRAM_BOT_USERNAME = env("TELEGRAM_BOT_USERNAME", default="")
```

### Compose worker queue fix (Pitfall 3)
```yaml
# docker-compose.yml — celery-worker service
command: ["celery", "-A", "config", "worker", "-l", "info", "-Q", "celery,notifications"]
```

### Unread-count hook with polling badge (Pattern 4)
```typescript
// frontend/src/lib/api/useNotifications.ts
// Source: repo precedent (useUserSettings.ts) + TanStack Query v5 defaults
export function useUnreadNotificationCount() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: async (): Promise<{ count: number }> => {
      const res = await apiFetch("/api/notifications/unread-count/");
      if (!res.ok) throw new Error("Failed to load unread count");
      return res.json();
    },
    enabled: status === "authenticated",   // bell only renders authenticated (D-04)
    refetchInterval: 30_000,               // first refetchInterval use in repo
    // refetchOnWindowFocus: true is the v5 default — kept
  });
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| python-telegram-bot sync API (`Updater` threads) | PTB v20+ fully asyncio (`await bot.send_message`) | v20.0, Jan 2023 (current 22.8) | Sync Celery consumers should NOT adopt PTB anymore — raw HTTP or telebot are the sync options. |
| Manual chat-ID copying for bot linking | Deep-link `t.me/<bot>?start=<payload>` (64-char base64url payload) | Long-standing, still-current official mechanism | D-01's flow is the ecosystem standard; no library required. |
| Static `beat_schedule` file | `django-celery-beat` `DatabaseScheduler` with settings-dict sync | Established (repo already runs it since Phase 1) | Schedule declared in code, tunable in admin at runtime. |
| Per-channel bespoke notify calls | Event → dispatcher → channel-adapter fan-out | Locked in research/ARCHITECTURE.md | This phase implements the locked pattern; Phase 6+ producers create events only. |

**Deprecated/outdated:**
- `python-telegram-bot` v13-era sync examples all over the web: incompatible with current 22.x — do not copy.
- Telegram webhook setup guides are irrelevant here (D-02 locks polling); note only that a previously-set webhook must be deleted before `getUpdates` works.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Telegram's HTTP 409 on concurrent `getUpdates` is not formally documented but is the actual, stable behavior (verified via multiple independent community sources, not official docs) | Pattern 2/3, Pitfall 4 | Low — the lock + single-poller design is correct regardless of the exact error code. |
| A2 | api.telegram.org is blocked on Iranian consumer ISPs (general knowledge; the dev host reached it fine this session — HTTP 302 in 0.8s) | Pitfall 7, Environment | Low — degradation design handles either case; live pass documents reality per CONTEXT.md. |
| A3 | A 403 `sendMessage` error specifically means "bot was blocked by the user" (the error description text varies; 403 also covers e.g. never-started chats) | Pattern 2, Pitfall 2 | Low — all 403s are correctly treated as permanent for that chat_id; the exact description is only log detail. |
| A4 | `celery -A config inspect active_queues` is the right live check that the worker consumes the notifications queue | Pitfall 3 | Trivial — executor verifies command live; alternative checks exist (worker startup banner lists queues). |
| A5 | Rendering message copy per-user-locale from a Python-side en/fa string registry (rather than Django i18n/gettext) is the appropriate weight for 1-2 event types | Pattern 1, structure | Low — swap to gettext later without changing the dispatcher contract; copy itself comes from the UI-SPEC copywriting contract either way. |

## Open Questions

1. **Bell placement & dropdown UX details (RTL mirroring, empty state, mark-all-read?)**
   - What we know: D-04 fixes bell-in-AppBar + badge + dropdown + click-to-read, authenticated only; AppBar currently renders `LanguageToggle` then hamburger menu.
   - What's unclear: exact slot order and dropdown affordances (mark-all-read button? "showing latest 10" footer?).
   - Recommendation: resolve in this phase's UI-SPEC step (the established Phase 2-4 process), not in plans directly; default to bell between LanguageToggle and menu, latest 10, per-item mark-read only (smallest D-04-compliant surface).
2. **Does the live bot token's bot have a prior webhook set?**
   - What we know: `getUpdates` fails while a webhook is set (official docs). A fresh @BotFather bot has none.
   - What's unclear: user's actual bot state at live-verification time.
   - Recommendation: the live-verification plan step includes a one-time `getWebhookInfo`/`deleteWebhook` check via curl before the E2E; not product code.
3. **`NotificationEvent.dedupe_key` enforcement level this phase**
   - What we know: field is architecture-specified; real semantics matter in Phase 6 when scans re-fire; Claude's-discretion item.
   - Recommendation: nullable `CharField` + conditional `UniqueConstraint(fields=["owner", "dedupe_key"], condition=Q(dedupe_key__isnull=False))`; producers may pass null (the test button always does — every click must fire). Phase 6 defines key construction.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker Compose stack (db, valkey, backend, celery-worker, celery-beat, mailpit, frontend, seaweedfs) | Whole phase | ✓ (all Up/healthy, probed this session) | Docker 29.1.3 | — |
| Celery worker + beat services | dispatch + polling | ✓ running (worker needs `-Q` flag change) | celery 5.6.3 | — |
| Mailpit inbox | email channel live verification | ✓ healthy, ports 8025/1025 exposed in dev | v1.30.4 | — |
| api.telegram.org reachability | Telegram channel + polling + live E2E | ✓ from dev host (HTTP 302, 0.8s, probed 2026-07-14) | — | Documented degradation (`not_configured`/`failed` logs); host proxy via `HTTPS_PROXY` env |
| `TELEGRAM_BOT_TOKEN` (+ bot username) | live E2E only (D-03); tests mock | ✗ user-supplied at live-verification time | — | All automated tests mock the Bot API; live Telegram criterion blocks only on the user creating a bot via @BotFather |
| httpx in production image | TelegramClient | ✗ currently dev.txt-only, unpinned | 0.28.1 target | Pin in base.txt + rebuild images (planned task, not a blocker) |
| gsd-sdk CLI | GSD automation | ✗ (documented in CLAUDE.md) | — | Manual file edits + direct subagent invocation (established project fallback) |

**Missing dependencies with no fallback:**
- None. (`TELEGRAM_BOT_TOKEN` gates only the final live pass, by design per D-03.)

**Missing dependencies with fallback:**
- httpx-in-base-image and the worker `-Q` flag — both are ordinary planned changes.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework (backend) | pytest-django (pyproject.toml config, Phase 1) |
| Framework (frontend) | Vitest 3.x + Testing Library (jsdom), `tsc --noEmit` gate |
| Config file | `backend/pyproject.toml` + `backend/conftest.py`; `frontend/vite.config.ts` |
| Quick run command | `docker compose exec backend pytest apps/notifications -x` / `docker compose exec frontend npx vitest run src/features/notifications src/lib/api/useNotifications.test.ts` |
| Full suite command | `docker compose exec backend pytest` / `docker compose exec frontend npm test` + `docker compose exec frontend npx tsc --noEmit` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| NOTIF-01 | Event → dispatcher → in-app `Notification` row created for owner; unread count reflects it; mark-read clears it; cross-owner isolation | unit + integration | `docker compose exec backend pytest apps/notifications/tests/test_dispatch.py apps/notifications/tests/test_notifications_api.py -x` | ❌ Wave 0 |
| NOTIF-01 (UI) | Bell renders badge from unread-count; dropdown lists; click marks read | unit (Vitest, mocked apiFetch) | `docker compose exec frontend npx vitest run src/features/notifications` | ❌ Wave 0 |
| NOTIF-02 | Same event produces exactly one email via Django mail (locmem assertion in unit tests; real Mailpit in live pass) | unit + live | `docker compose exec backend pytest apps/notifications/tests/test_channels.py -k email -x` | ❌ Wave 0 |
| NOTIF-03 | TelegramChannel posts correct sendMessage payload (mocked httpx); 403 → failed_permanent; no chat_id/token → not_configured; poll task links a `/start <code>` update and persists offset | unit + integration (httpx MockTransport / monkeypatched client) | `docker compose exec backend pytest apps/notifications/tests/test_telegram.py apps/notifications/tests/test_polling.py -x` | ❌ Wave 0 |
| NOTIF-04 | Preference toggles gate channels (disabled → skipped log, no send); lead_time_days stored/validated/round-trips through API; auto-created on signup | integration | `docker compose exec backend pytest apps/notifications/tests/test_preferences.py -x` | ❌ Wave 0 |
| Dispatch correctness | on_commit queuing (capture-callbacks), idempotent retry never double-sends, DeliveryLog rows per attempt | unit | `docker compose exec backend pytest apps/notifications/tests/test_dispatch.py -x` | ❌ Wave 0 |
| Linking security | Code single-use (second claim fails), expiry enforced, unlink clears chat_id, chat_id not writable via settings PATCH | integration | `docker compose exec backend pytest apps/notifications/tests/test_linking.py -x` | ❌ Wave 0 |

**Manual-only (live pass, per D-03/D-07 — the phase's final wire plan):** with real `TELEGRAM_BOT_TOKEN` in `.env` and the full stack running: connect Telegram via the real deep link from the Settings page → real `/start` tap → poll task links within ~30s → "Send test notification" → verify (1) bell badge increments in real Chrome, (2) real email in Mailpit UI, (3) **real Telegram message arrives on the user's device** — screenshot/quote evidence, never faked; if api.telegram.org is unreachable from the host, document per CONTEXT.md. Also verify worker consumes the notifications queue live (`celery -A config inspect active_queues`).

### Sampling Rate
- **Per task commit:** `docker compose exec backend pytest apps/notifications -x` (plus targeted Vitest file for frontend tasks)
- **Per wave merge:** full backend pytest + full frontend `npm test` + `tsc --noEmit`
- **Phase gate:** both suites green + live three-channel E2E before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `backend/apps/notifications/tests/` package (test_dispatch, test_channels, test_telegram, test_polling, test_preferences, test_linking, test_notifications_api) — covers NOTIF-01..04; mirrors `apps/accounting/tests` conventions + isolation-suite template from `apps/core/tests/test_isolation.py`
- [ ] Shared fixtures: mocked `TelegramClient` (inject `httpx.MockTransport` or monkeypatch the client factory — no new dependency; `respx` NOT installed), event/preference factories in the app's tests package
- [ ] `frontend/src/features/notifications/` + `useNotifications` test files
- [ ] No framework install needed — pytest-django and Vitest fully operational since Phases 1-2

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (bot token = machine credential) | Env-var only, never committed/logged (Pitfall 5); `getMe` validation in Celery task only |
| V3 Session Management | no (existing JWT/session infra untouched) | — |
| V4 Access Control | yes | `OwnedModel`/`OwnedModelViewSet` for events + notifications (404-not-403 convention); preferences via no-ID-in-URL 1:1 view (UserSettings precedent); unread-count derives from `request.user` only |
| V5 Input Validation | yes | DRF serializers with `choices`/validators (lead_time range); link-code claim is server-side atomic UPDATE, code never trusted beyond exact match; `telegram_chat_id` never client-writable |
| V6 Cryptography | yes (token generation) | `secrets.token_urlsafe(24)` — never `random`; codes expire (~15 min) and are single-use |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Link-code guessing/replay → attach attacker's chat to victim account | Spoofing/Elevation | 192-bit CSPRNG codes, short expiry, atomic single-use claim; claim only via bot-received `/start` (proof of chat control) |
| Client-writable chat_id → exfiltrate notifications to arbitrary chat | Tampering | `telegram_chat_id` excluded from all writable serializers; set only by the polling task; unlink endpoint only nulls it |
| Bot token in logs/repo | Information Disclosure | `.env` only (gitignored, `.env.example` documents the name w/o value); redacted logging; token appears in exactly one module (`telegram.py`) |
| Notification content leaking cross-tenant | Information Disclosure | Owner-scoped queryset by construction; isolation tests per repo template mandatory for `Notification` + `NotificationEvent` |
| Unbounded test-notification spam (email/Telegram abuse via D-07 button) | Denial of Service | Lightweight per-user rate limit on the test endpoint (cache key + short TTL, same idiom as ARCHITECTURE's manual-refresh guidance) — discretion on exact window |
| Task payload trust (event_id from queue) | Tampering | Event IDs originate server-side (signal), never client input; handler loads via ORM and derives owner from the row per core-model task convention |

## Sources

### Primary (HIGH confidence)
- core.telegram.org/bots/api — getUpdates (offset/limit/timeout semantics, 24h retention, webhook mutual exclusion), sendMessage (required params, response envelope `ok/description/error_code`), getMe — fetched this session
- core.telegram.org/bots/features — deep linking: payload charset "A-Z, a-z, 0-9, _ and -", 64-char max, `/start <payload>` message format, base64url recommendation — fetched this session
- core.telegram.org/bots/api#sendmessage — 1-4096 chars after entities parsing (cross-confirmed via telegram.constants.MAX_MESSAGE_LENGTH)
- docs.python-telegram-bot.org (stable, v22.8) — Bot class is async, coroutine methods, `async with bot:` lifecycle — fetched this session
- PyPI JSON API — httpx 0.28.1, python-telegram-bot 22.8, aiogram 3.29.1, pyTelegramBotAPI 4.35.0 — queried live this session
- Repo direct reads: `config/settings/base.py` (CELERY_TASK_ROUTES, EMAIL_*, CACHES), `docker-compose.yml` (worker command lacks `-Q`; env_file on all backend services), `apps/users/models.py` (telegram_chat_id exists), `apps/core/{models,viewsets}.py`, `api/urls.py`, `frontend/src/app/AppBar.tsx`, `features/settings/SettingsPage.tsx`, `lib/api/useUserSettings.ts`, `app/App.tsx` (stock QueryClient), `package.json`, `requirements/{base,dev}.txt`, `.env.example`
- django-celery-beat.readthedocs.io — DatabaseScheduler `update_from_dict` syncs beat_schedule to DB

### Secondary (MEDIUM confidence)
- 409 Conflict on concurrent getUpdates — [node-telegram-bot-api issue #550](https://github.com/yagop/node-telegram-bot-api/issues/550), [Home Assistant community](https://community.home-assistant.io/t/help-on-telegram-extension-error-while-getting-updates-conflict-terminated-by-other-getupdates-request-make-sure-that-only-one-bot-instance-is-running-409/177544), [openHAB community](https://community.openhab.org/t/telegram-exception-getupdates-failed-with-error-code-409/149661), [DEV Community](https://dev.to/endykaufman/nestjs-telegram-bot-fix-error-409-conflict-terminated-by-other-getupdates-request-22g8) — multiple independent sources agree
- [django-celery-beat issue #654](https://github.com/celery/django-celery-beat/issues/654) — removed beat_schedule entries persist in DB
- Celery task cookbook cache-lock pattern (docs.celeryq.dev/en/stable/tutorials/task-cookbook.html)

### Tertiary (LOW confidence)
- Iranian-ISP blocking of api.telegram.org (training knowledge, flagged A2; dev host currently reaches it — probed live)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — every library verified live against PyPI/repo pins; the only new dependency decision (raw httpx over frameworks) rests on the officially-documented async-only nature of PTB v20+
- Architecture: HIGH — pattern is locked upstream (ARCHITECTURE.md); this research only hardened it (on_commit, idempotency, queue flag) against direct repo reads
- Telegram API facts: HIGH for docs-cited items (deep-link limits, offset semantics, response envelope); MEDIUM for community-verified 409 behavior
- Pitfalls: HIGH — Pitfall 3 (unconsumed queue) is a direct repo observation; Pitfalls 1-2 are canonical Django-Celery failure modes with prescriptive fixes

**Research date:** 2026-07-14
**Valid until:** ~2026-08-14 (Telegram Bot API and this stack are slow-moving; re-verify PyPI pins at execution)
