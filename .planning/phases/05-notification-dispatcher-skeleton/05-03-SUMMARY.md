---
phase: 05-notification-dispatcher-skeleton
plan: 03
subsystem: backend
tags: [django, notifications, telegram, httpx, channels, i18n, tdd]

# Dependency graph
requires:
  - phase: 05-notification-dispatcher-skeleton
    plan: 01
    provides: "Notification/NotificationDeliveryLog models, CHANNEL_CHOICES/DELIVERY_STATUS_CHOICES, NotificationPreference.channel_enabled, UserSettings.telegram_chat_id + .locale"
  - phase: 05-notification-dispatcher-skeleton
    plan: 02
    provides: "httpx==0.28.1 pinned into requirements/base.txt (baked into backend/worker images)"
  - phase: 01-foundation
    provides: "conftest autouse _use_real_email_backend + _clear_cache fixtures; Mailpit/SMTP email wiring; TELEGRAM_BOT_TOKEN settings surface"
provides:
  - "TelegramClient sync httpx wrapper (get_me/send_message/get_updates) + telegram_client() factory — the single mockable Bot-API seam"
  - "render_message(event, locale) -> RenderedMessage en/fa registry (test-event copy verbatim from UI-SPEC)"
  - "Three NotificationChannel adapters (InApp/Email/Telegram) + CHANNELS registry returning DeliveryResult, with per-channel graceful degradation and redacted error details"
affects: [05-04, 05-05, 05-08]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "First external HTTP client in the repo (httpx.Client with injected MockTransport test seam; token confined to base URL, zero logging)"
    - "First Protocol-based adapter fan-out set (NotificationChannel + DeliveryResult dataclass)"
    - "First server-side per-locale copy registry (Python dict, A5 — swappable for gettext without changing the dispatcher contract)"

key-files:
  created:
    - backend/apps/notifications/telegram.py
    - backend/apps/notifications/messages.py
    - backend/apps/notifications/channels.py
    - backend/apps/notifications/tests/test_telegram.py
    - backend/apps/notifications/tests/test_channels.py
  modified: []

key-decisions:
  - "Acceptance greps expect literal text[:4096] and \"timeout\": 0 — matched the RESEARCH code example verbatim instead of named constants so the plan's greps pass exactly and the clamp/short-poll semantics stay greppable"
  - "TelegramChannel guard order short-circuits (not_configured) on empty token and empty chat_id BEFORE constructing telegram_client(), so an unconfigured deployment never interpolates an empty token"
  - "DeliveryResult.detail carries only exception TYPE names or a short error_code= string — never the SMTP host, Bot API URL, or client repr (Pitfall 5 / T-05-07)"
  - "Channel Protocol signature is send(user, message, event); the current three adapters need only user+message but event is carried for future context-aware channels"

patterns-established:
  - "httpx.MockTransport injected via a transport kwarg is the repo's test seam for external HTTP (respx NOT installed, not added)"
  - "monkeypatch the module-level telegram_client factory (imported by name into channels.py) as the stable mock seam for Telegram sends"
  - "Email unit tests re-override settings.EMAIL_BACKEND to locmem to defeat conftest's autouse real-SMTP fixture"

requirements-completed: []

# Metrics
duration: ~25min
completed: 2026-07-15
---

# Phase 5 Plan 03: Telegram Client, Message Registry & Channel Adapters Summary

**The three no-repo-analog service modules the dispatcher fans out over — a sync httpx TelegramClient with a token-confined base URL and 4096-clamp, an en/fa message registry rendering the test-event copy byte-identical to the UI-SPEC, and a Protocol-based InApp/Email/Telegram adapter set with per-channel graceful degradation and redacted error details — all built test-first against mocked HTTP with zero real network.**

## Performance

- **Duration:** ~25 min active (environment wall-clock spanned a date rollover; epoch diff is not representative)
- **Completed:** 2026-07-15
- **Tasks:** 3, each TDD (RED → GREEN) — 6 commits
- **Files:** 5 created, 0 modified
- **Tests:** 20 new (7 TelegramClient + 4 render + 8 adapter + 1 registry-order); full `apps/notifications` suite 29 passed; full backend suite 162 passed

## Accomplishments

- **Task 1 — `telegram.py`:** `TelegramClient` over `httpx.Client` with `get_me`/`send_message`/`get_updates`, a 10s timeout, a 4096-char clamp, and short-poll `getUpdates` params (`timeout=0`, `allowed_updates='["message"]'`). Token interpolated only in the base URL; module has zero logging by design. `telegram_client()` factory is the single construction seam channels/tasks use and tests monkeypatch. A static source assertion in the test proves no URL/repr leak shape appears in the module.
- **Task 2 — `messages.py`:** `RenderedMessage` frozen dataclass + `MESSAGES` en/fa registry + `render_message(event, locale)`. Test-event title/body render **byte-identical to the UI-SPEC `[backend]` rows in both locales** (verified at runtime, U+200C ZWNJ in the Persian compound words preserved). Unknown `event_type` raises `ValueError` naming the type; unknown locale falls back to `en` (never crashes a dispatch).
- **Task 3 — `channels.py`:** `NotificationChannel` Protocol + `DeliveryResult` + three adapters + `CHANNELS` registry (dict order `in_app`/`email`/`telegram` = dispatch order). InApp creates an owner-scoped unread `Notification` row; Email wraps `send_mail` with subject `Expenditure: {title}`; Telegram short-circuits to `not_configured` without a token or chat_id, posts `{title}\n\n{body}`, maps 403 → `failed_permanent`, and network errors → `failed`. All failure details are exception type names only.

## Task Commits

1. **Task 1 RED** — failing TelegramClient tests: `0b7b200` (test)
2. **Task 1 GREEN** — TelegramClient + factory: `acaffd0` (feat)
3. **Task 2 RED** — failing render_message tests: `2c5b2db` (test)
4. **Task 2 GREEN** — en/fa message registry: `9ce25c8` (feat)
5. **Task 3 RED** — failing channel-adapter tests: `cb6d22e` (test)
6. **Task 3 GREEN** — InApp/Email/Telegram adapters + CHANNELS: `8ae0221` (feat)

## Verification

- `docker compose exec -T backend pytest apps/notifications -q` → **29 passed**
- Full backend suite → **162 passed** (1 pre-existing deferred `UnorderedObjectListWarning` on `ExampleOwnedRecord`, out of scope)
- `grep -rn "api.telegram.org" backend/apps | grep -v telegram.py | grep -cv tests` → **0**
- Token confinement: `TELEGRAM_BOT_TOKEN` interpolation outside `telegram.py` (non-test) → **0**
- Acceptance greps: `text[:4096]` → 1, `"timeout": 0` → 1, `CHANNELS` ≥ 1, `failed_permanent` ≥ 1, `type(exc).__name__` ≥ 1, fa title / en body prefix → 1 each

## Decisions Made

- **Matched the RESEARCH code example's literals (`text[:4096]`, `"timeout": 0`) instead of named constants.** My first GREEN pass used `MAX_MESSAGE_LENGTH` / `_POLL_TIMEOUT` constants (cleaner in isolation), but the plan's acceptance greps assert those literal substrings and they keep the clamp/short-poll semantics greppable. Inlining the literals is the RESEARCH-verbatim form and satisfies both.
- **Telegram guard order is token → chat_id → construct client.** Short-circuiting before `telegram_client()` means an unconfigured deployment never builds a client with an empty token; the test asserts the factory is never called in the not-configured cases via a sentinel that raises.
- **`DeliveryResult.detail` is redaction-safe by construction** — only `type(exc).__name__` or a static `error_code=` string. Tests assert host/URL fragments never appear in the detail (Pitfall 5 / threat T-05-07).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Docstring/comment prose tripped the leak-shape greps (self-inflicted false positives)**
- **Found during:** Task 1 GREEN and Task 3 GREEN
- **Issue:** (a) `telegram.py`'s security docstring literally contained the string `resp.url`, failing the test's static "no URL leak shape" assertion. (b) `channels.py`'s Pitfall-7 comment literally contained `api.telegram.org`, failing the plan-level `grep -rn "api.telegram.org" ... returns 0` verification.
- **Fix:** Reworded both to describe the concept ("request or response URLs"; "an unreachable Bot API host") without the forbidden literals. No behavioral change — the assertions/greps exist to catch real leaks in code, and the prose meaning is preserved. Same class as Plan 05-01's docstring-grep deviation.
- **Files modified:** `backend/apps/notifications/telegram.py`, `backend/apps/notifications/channels.py`
- **Committed in:** `acaffd0` (Task 1 GREEN), `8ae0221` (Task 3 GREEN)

---

**Total deviations:** 1 class, auto-fixed (cosmetic docstring/comment wording; zero behavioral change).
**Impact on plan:** None — all three modules implemented exactly as specified; token confined; copy verbatim; degradation per-channel.

## TDD Gate Compliance

All three tasks followed RED → GREEN with the expected commit sequence:
- Task 1: `test(05-03)` `0b7b200` → `feat(05-03)` `acaffd0`
- Task 2: `test(05-03)` `2c5b2db` → `feat(05-03)` `9ce25c8`
- Task 3: `test(05-03)` `cb6d22e` → `feat(05-03)` `8ae0221`

Each RED run failed for the right reason (`ModuleNotFoundError`/`ImportError` on the not-yet-written module), not a syntax/collection error unrelated to the feature. No REFACTOR commits were needed (implementations were minimal and clean at GREEN). No unexpected-GREEN-in-RED occurred.

## Known Stubs

None. `get_me` is implemented but not yet consumed — that is by design (the Plan 05-04/05 poll task calls it for a one-time bot-username sanity check); it is a complete, tested method, not a stub.

## Threat Flags

None. The three modules implement exactly the surface in the plan's threat register (T-05-07 token-in-logs, T-05-08 worker-hang, T-05-09 spoofed-content) and add no new network endpoints, auth paths, or trust-boundary surface. No external HTTP is issued anywhere outside `telegram.py`, and no request/view code calls these adapters (the dispatcher task in 05-04/05 does).

## Next Phase Readiness

- **05-04/05 (dispatcher + polling tasks):** consume `CHANNELS` (iterate in order, check `prefs.channel_enabled(name)` + DeliveryLog idempotency before `channel.send(owner, message, event)`), `render_message(event, owner.settings.locale)`, and `telegram_client()` / its `get_updates`+`get_me` for the poll loop. `DeliveryResult.status` values map 1:1 to `DELIVERY_STATUS_CHOICES`.
- The `telegram_client` factory and `httpx.MockTransport`/monkeypatch seams established here are the test patterns 05-04/05 will reuse for the dispatch and poll task tests.

## Self-Check: PASSED

All 5 created files present on disk; all 6 task commits present in git history.

---
*Phase: 05-notification-dispatcher-skeleton*
*Completed: 2026-07-15*
