# Phase 5: Notification Dispatcher Skeleton - Context

**Gathered:** 2026-07-14
**Status:** Ready for planning

<domain>
## Phase Boundary

A single, reusable notification pipeline exists so every future reminder-producing feature (Phase 6 cheques/bills, Phase 11 goals/predictions, Phase 12 gamification) only ever has to create a `NotificationEvent` — never touch channel code. This phase delivers the dispatcher (Event → Dispatcher → Channel Adapters per research/ARCHITECTURE.md), all three channels (in-app, email, Telegram), user-facing notification preferences, the in-app notification UI, Telegram account linking, and a user-facing test-notification mechanism that proves the whole pipeline end-to-end. No real due-date producers exist yet — those arrive in Phase 6 and will simply create events.

</domain>

<decisions>
## Implementation Decisions

### Telegram Account Linking
- **D-01:** Deep-link code flow: the Settings notifications section shows a "Connect Telegram" button that opens `t.me/<bot>?start=<one-time-code>`; the user taps Start in Telegram; the bot handler links their `chat_id` to the account via the one-time code. No manual chat-ID copying. Include a visible linked/unlinked status and an unlink action.
- **D-02:** Bot updates are received by **polling via Celery** (a periodic task calling `getUpdates` every ~30–60s to process `/start <code>` messages) — no public HTTPS webhook required, which keeps the self-hosted local Docker Compose deployment fully functional without public exposure. Webhook support can replace polling in a later deployment-hardening phase if ever needed.
- **D-03:** This phase's live verification uses a **real Telegram bot** (user creates one via @BotFather and supplies the token via env var, e.g. `TELEGRAM_BOT_TOKEN` — never committed). The live E2E must prove an actual Telegram message arrives, matching this project's live-verification culture. Tests mock the Bot API; the live pass uses the real one.

### In-App Notification Surface
- **D-04:** Bell icon in the AppBar with an unread-count badge; clicking opens a dropdown listing recent notifications; clicking a notification marks it read. No dedicated /notifications page this phase (can be added later when volume justifies it). The bell appears only for authenticated users.

### Notification Preferences (NOTIF-04)
- **D-05:** Per-channel on/off toggles (in-app, email, Telegram) plus **one global lead time** ("remind me N days before due dates"). Lives as a notifications section on the existing Settings page. No per-event-type × channel matrix this phase — that granularity waits until multiple real event types exist (Phase 6+). Preferences take effect on the next generated event (per the ROADMAP success criterion), not retroactively.
- **D-06:** The lead-time setting is stored now and consumed by Phase 6's due-date scan (`dispatch_due_reminders`) — this phase stores and exposes it but nothing reads it yet except as display/validation; that is expected and correct, not dead code to be removed.

### Test Event Source
- **D-07:** A user-facing **"Send test notification" button** in the Settings notifications section — creates a real `NotificationEvent` that flows through the full pipeline (in-app + email + Telegram, honoring the user's channel preferences). This is a permanent self-service "did I set my channels up right?" feature (especially for verifying Telegram linking), not throwaway scaffolding. It doubles as this phase's live-verification vehicle for all three ROADMAP success criteria.

### Claude's Discretion
- Delivery retry policy and `NotificationDeliveryLog` semantics (research architecture already sketches per-channel attempt logging — exact retry counts/backoff are implementation detail).
- Dedupe-key semantics on `NotificationEvent` (architecture specifies the field; exact key construction matters more in Phase 6 when scans can re-fire).
- Badge refresh mechanism (polling interval vs refetch-on-focus via TanStack Query) and dropdown pagination/count.
- Exact copy for notification templates, Settings section, and the test notification — following the UI-SPEC copywriting-contract process as usual (bilingual en/fa).
- Notification retention (whether/when old read notifications get pruned) — fine to leave unbounded this phase.
- One channel-agnostic message template per event type (title + body + optional deep link), per the research architecture — not per (event type × channel).
- Whether `telegram_chat_id` lives on `UserSettings` (as research sketches) or a dedicated model — planner's choice guided by PATTERNS.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Context & Scope
- `.planning/PROJECT.md` — core value; Telegram-bot notifications are a standard expectation in the Iranian context, not an add-on
- `.planning/REQUIREMENTS.md` — this phase covers NOTIF-01, NOTIF-02, NOTIF-03, NOTIF-04
- `.planning/ROADMAP.md` — Phase 5 goal, success criteria, dependency position (depends on Phase 1 only; deliberately BEFORE Phase 6's cheques/recurring per research consensus so reminder-producing features are born onto an existing pipeline)

### Research (architecture already decided — implement, don't re-decide)
- `.planning/research/ARCHITECTURE.md` §"Notification Delivery Architecture" (line ~200) — the locked Event → Dispatcher → Channel Adapters pattern: `NotificationEvent` (owner, event_type, context payload, dedupe_key) + `NotificationPreference` + `NotificationDeliveryLog`; `dispatch_notification(event_id)` Celery task queued on event creation; `NotificationChannel` Protocol with InApp/Email/Telegram adapters (code sketch at line ~216); one channel-agnostic template per event type
- `.planning/research/ARCHITECTURE.md` §"Celery queues" (line ~195) — notifications get their own queue, never blocked behind slow price-fetch I/O
- `.planning/research/ARCHITECTURE.md` line ~178 — `dispatch_due_reminders` daily scan is Phase 6's producer; this phase only builds what it will call
- `.planning/research/PITFALLS.md` — general conventions still apply (no float money, Gregorian storage)

### Existing Code (Phase 1-4 foundation this phase builds on)
- `backend/apps/core/models.py` + `viewsets.py` — `OwnedModel`/`OwnedModelViewSet` chain: `NotificationEvent`, `NotificationPreference`, and the in-app notification rows are all owner-scoped
- `backend/config/settings/base.py` + `docker-compose*.yml` — Celery app, Valkey broker, celery-worker/celery-beat services already run from Phase 1; this phase adds the notifications queue and periodic polling task to that existing infrastructure
- `backend/apps/users/models.py` — `UserSettings` (existing 1:1 settings pattern; candidate home for `telegram_chat_id`)
- Email: Mailpit (dev) / env-var SMTP (prod) fully wired since Phase 1 (Plan 01-07) — the EmailChannel adapter uses Django's existing email backend config as-is
- `frontend/src/app/AppBar.tsx` — the bell icon + badge integrates into the existing authenticated AppBar (nav menu order per Phase 4's UI-SPEC §1)
- `frontend/src/features/settings/SettingsPage.tsx` — the notifications preferences section + Connect Telegram + test button extend this existing screen's conventions (RHF, dirty-gate, Snackbar)
- `frontend/src/lib/api/` — `apiFetch`/TanStack Query hook conventions (`useUserSettings.ts`, `useTransactions.ts`) for the new notifications/preferences hooks
- `backend/apps/accounting/tests/` — isolation + API test conventions to extend for the new models

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- Celery worker + beat + Valkey broker (Phase 1) — running since day one; this phase is their first real consumer beyond infrastructure.
- Mailpit/SMTP email wiring (Phase 1) — EmailChannel needs zero new email infrastructure; dev live-verification reads the real Mailpit inbox like Phases 1-4 did.
- `OwnedModel` chain, `ApiMutationError`, Snackbar/dirty-gate/distinct-states house style, bilingual i18n namespace process — all established.

### Established Patterns
- Every reminder-producing feature creates a `NotificationEvent` and nothing else (CLAUDE.md's locked architectural decision) — this phase is where that contract becomes real code.
- Live-verification culture: final wire plan drives the real stack (real Chrome, real Mailpit, and per D-03 a real Telegram bot) before flipping requirements.

### Integration Points
- Phase 6's `dispatch_due_reminders` scan will create events and read the D-05 lead-time preference — the event-creation API surface this phase exposes must be a clean one-liner for producers.
- The AppBar bell and Settings section slot into existing Phase 2/4 frontend composition.
- `TELEGRAM_BOT_TOKEN` env var joins the existing `.env`/compose env plumbing (fail gracefully when unset: Telegram channel reports "not configured", other channels unaffected).

</code_context>

<specifics>
## Specific Ideas

- The test-notification button is deliberately a permanent product feature (channel-setup self-verification), not dev scaffolding — it should look and feel like a first-class part of the Settings notifications section.
- Iranian-context note: Telegram API reachability from the deployment environment matters for the live pass (the user will supply a real bot token; if Telegram is unreachable from the host network, document it rather than faking the pass).
- Polling (not webhook) chosen specifically to keep the self-hosted, non-publicly-exposed Docker Compose deployment fully functional.

</specifics>

<deferred>
## Deferred Ideas

- Per-event-type × channel preference matrix and per-type lead times — revisit in/after Phase 6 when multiple real event types exist.
- Webhook-based Telegram updates — only if a publicly-reachable deployment materializes.
- Dedicated /notifications page with full history — when notification volume justifies it.
- Quiet hours / do-not-disturb windows — not requested; note for possible v2.

</deferred>

---

*Phase: 05-notification-dispatcher-skeleton*
*Context gathered: 2026-07-14*
