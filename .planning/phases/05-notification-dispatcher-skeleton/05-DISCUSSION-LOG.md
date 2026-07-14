# Phase 5: Notification Dispatcher Skeleton - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-14
**Phase:** 5-notification-dispatcher-skeleton
**Areas discussed:** Telegram linking UX, Telegram live verification, Telegram update transport, In-app notification surface, Preferences shape, Test event source

---

## Telegram linking UX

| Option | Description | Selected |
|--------|-------------|----------|
| Deep-link code flow | t.me/<bot>?start=<code> button in Settings; bot links chat_id automatically | ✓ |
| Manual chat-ID entry | User pastes their chat ID into a Settings field | |
| Let me describe it differently | Freeform | |

**User's choice:** Deep-link code flow.

---

## Telegram live verification

| Option | Description | Selected |
|--------|-------------|----------|
| Real bot, real message | User supplies a @BotFather token via env; live E2E proves an actual Telegram message | ✓ |
| Stubbed API this phase | Adapter built + unit-tested against mocks; real send deferred to Phase 6 | |

**User's choice:** Real bot, real message.
**Notes:** Iranian-context caveat surfaced: Telegram API must be reachable from the host network; if not, document rather than fake the pass.

---

## Telegram update transport

| Option | Description | Selected |
|--------|-------------|----------|
| Polling via Celery | Periodic getUpdates task (~30-60s); no public HTTPS needed | ✓ |
| Webhook endpoint | Instant updates; requires publicly-reachable TLS deployment | |
| You decide | Claude's discretion | |

**User's choice:** Polling via Celery.

---

## In-app notification surface

| Option | Description | Selected |
|--------|-------------|----------|
| Bell + badge + dropdown | AppBar bell with unread badge; dropdown of recent notifications; click marks read | ✓ |
| Bell + dedicated page | Badge navigates to a full /notifications route | |
| Let me describe it differently | Freeform | |

**User's choice:** Bell + badge + dropdown.

---

## Preferences shape

| Option | Description | Selected |
|--------|-------------|----------|
| Per-channel toggles + one global lead time | 3 switches + "N days before" setting in Settings | ✓ |
| Per-event-type × channel matrix now | Full matrix up front despite only one event type existing | |
| Let me describe it differently | Freeform | |

**User's choice:** Per-channel toggles + one global lead time.

---

## Test event source

| Option | Description | Selected |
|--------|-------------|----------|
| User-facing test button | Permanent "Send test notification" in Settings; full-pipeline event | ✓ |
| Management command / admin only | Dev-side only | |
| Both | Button + management command | |

**User's choice:** User-facing test button.

---

## Claude's Discretion

- Delivery retry policy / NotificationDeliveryLog semantics
- Dedupe-key construction (matters more in Phase 6)
- Badge refresh mechanism and dropdown pagination
- Notification copy (bilingual, via UI-SPEC process)
- Notification retention
- Home of telegram_chat_id (UserSettings vs dedicated model)

## Deferred Ideas

- Per-event-type × channel matrix + per-type lead times (Phase 6+)
- Webhook-based Telegram updates (public deployment only)
- Dedicated /notifications page
- Quiet hours / DND windows (v2 note)
