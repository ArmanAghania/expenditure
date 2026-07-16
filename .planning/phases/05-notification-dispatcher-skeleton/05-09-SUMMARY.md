---
phase: 05-notification-dispatcher-skeleton
plan: 09
subsystem: testing
tags: [notifications, celery, telegram, email, mailpit, playwright, live-e2e, valkey]

# Dependency graph
requires:
  - phase: 05-notification-dispatcher-skeleton
    plan: 05
    provides: "dispatch_notification fan-out + post_save on_commit signal + poll_telegram_updates linking poller + beat schedule"
  - phase: 05-notification-dispatcher-skeleton
    plan: 07
    provides: "NotificationBell (badge + four-state dropdown, D-04 read/navigate matrix) in the AppBar"
  - phase: 05-notification-dispatcher-skeleton
    plan: 08
    provides: "Settings NotificationsSection (toggles, lead time, Telegram connect/waiting/linked flow, Send-test button)"
  - phase: 05-notification-dispatcher-skeleton
    plan: 04
    provides: "notifications REST endpoints (preferences, telegram status/link-code/unlink, test, unread-count, list, mark-read)"
  - phase: 05-notification-dispatcher-skeleton
    plan: 02
    provides: "celery-worker consuming -Q celery,notifications; httpx in base image"
provides:
  - "Live-verified proof that the full notification pipeline delivers on all three channels (in-app + email + Telegram) for a real event through the unmocked stack"
  - "NOTIF-01..04 marked Complete in REQUIREMENTS.md on genuine live evidence + human device-receipt confirmation"
  - "Preference-gating proven live (email OFF => DeliveryLog email=skipped, no Mailpit email) with the other channels unaffected"
affects: [phase-06-cheques-recurring]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Live-E2E via host Chrome (playwright-core channel=chrome) against the running Docker Compose stack; throwaway account created + verified via real Mailpit, deleted after the pass"
    - "Two-human-checkpoint live flow: human-action (tap Start in Telegram) + human-verify (device receipt) surfaced to the orchestrator, never faked"
    - "Redacted worker-log evidence (bot<REDACTED>) per threat T-05-26 — token value never quoted in committed artifacts"

key-files:
  created:
    - .planning/phases/05-notification-dispatcher-skeleton/05-09-SUMMARY.md
    - .planning/phases/05-notification-dispatcher-skeleton/deferred-items.md
  modified:
    - .planning/REQUIREMENTS.md

key-decisions:
  - "Test account's saved locale was en (the live UI language toggle PATCHes UserSettings.locale), so all server-rendered notification copy (in-app title, email subject, Telegram body) rendered in English — matching the owner-locale-at-dispatch rule"
  - "Link code re-issued once through the real Connect Telegram endpoint after the first 15-min TTL expired during the human relay — exercised the real flow rather than a shell shortcut"
  - "httpx library-level request logging leaks the bot token in URLs at INFO — logged to deferred-items.md (pre-existing, app-wide logging change, out of this live-verification plan's scope), not fixed inline"

patterns-established:
  - "Live three-channel verification with DeliveryLog status as the machine-checkable delivery contract"

requirements-completed: [NOTIF-01, NOTIF-02, NOTIF-03, NOTIF-04]

# Metrics
duration: ~40min active (excl. human-checkpoint wait time)
completed: 2026-07-16
---

# Phase 5 Plan 09: Live Three-Channel Notification E2E Summary

**The entire notification pipeline proven live against the running Docker Compose stack — a real signup drove a real test event through browser → API → on_commit signal → Valkey → worker → all three channels, with the in-app badge, a real Mailpit email, and a real Telegram message (human-confirmed on device) each backed by a DeliveryLog `sent`; preference gating, 429 rate-limiting, and fa/RTL all verified — closing NOTIF-01..04.**

## Performance

- **Duration:** ~40 min active execution (plus two human-checkpoint waits)
- **Completed:** 2026-07-16
- **Tasks:** 6 (Tasks 1–2, 4, 6 automated; Tasks 3 & 5 human checkpoints)
- **Files modified:** 1 (REQUIREMENTS.md) + 2 planning docs created (this SUMMARY, deferred-items.md)

## Accomplishments

- **Task 1 — Full-stack preflight + Telegram gate:** Backend `pytest` **205 passed**; frontend `npm test` **259 passed**; `tsc --noEmit` clean; `makemigrations --check` no changes. Worker consumes both `celery` **and** `notifications` queues; `poll-telegram-updates` PeriodicTask count=1. Telegram preflight: `getMe` ok (id 8868561835, `@expenditurenotifbot`, username matches env); `getWebhookInfo` url empty (getUpdates polling clean, no deleteWebhook needed). Token value never echoed into any artifact.
- **Task 2 — Live E2E part 1:** Real signup `notif-e2e-1784153496@example.com` → real Mailpit verification email → login (fresh account defaulted to server locale `fa`; toggled UI to `en` for stable assertions, which PATCHed `UserSettings.locale`). Bell rendered with **no badge** (`MuiBadge-invisible`, 0 unread) and empty dropdown "No notifications yet". Settings NotificationsSection rendered per UI-SPEC §2 (three toggles ON, "Not linked" chip, Connect Telegram enabled). Clicked Connect → captured deep link `https://t.me/expenditurenotifbot?start=<32-char code>` from the real link-code POST response; waiting caption + spinner shown.
- **Task 3 — Human tap Start (checkpoint:human-action):** First code expired during the relay; re-issued a fresh code through the real Connect endpoint (bound to the same account). User tapped Start on `?start=xKXYfa7…`. Poller claimed it at 04:03:23 (`processed:1`); `UserSettings.telegram_chat_id=89779164` set; link code `used_at` stamped.
- **Task 4 — Live E2E part 2 (criteria 1, 2, 4):** Linked chip + Unlink action rendered live; chat_id + used_at cross-checked in DB. **Test event #1** fired from the real Send-test button (HTTP 202, "Test notification sent — check your enabled channels." Snackbar): in-app badge → **1** in real Chrome, dropdown row present with unread dot, clicking marked it read (badge cleared) and the dropdown **stayed open** (link null); real Mailpit email subject **`Expenditure: Test notification`**; Telegram `sendMessage` 200 OK. All three DeliveryLog rows `sent`. **429:** rapid second click returned 429 with the rate-limit Snackbar. **Preference gating (criterion 4):** toggled Email OFF + saved, cleared the `notifications:test-rate:28` Valkey key, fired **test event #2** → DeliveryLog `email=skipped`, `in_app=sent`, `telegram=sent`; **no new Mailpit email** (count stayed 1); badge re-incremented; Email restored ON. **fa/RTL:** `<html dir=rtl>`, badge renders Persian **«۱»**, heading «اعلان‌ها» and Persian-aria-label bell present.
- **Task 5 — Human device receipt (checkpoint:human-verify):** User confirmed **"approved"** — the English linking confirmation and **both** test notifications arrived on their phone, each exactly once (no duplicates → dispatcher idempotency holds on the real device).
- **Task 6 — Cleanup + requirements:** Deleted the throwaway user; cascade removed 16 rows (1 user, 1 UserSettings, 1 NotificationPreference, 2 events, 2 notifications, 6 delivery logs, 2 link codes, 1 EmailAddress). Zero residue (all `notif-e2e-*` counts = 0). `TelegramBotState` offset row preserved (operational state). NOTIF-01..04 flipped to Complete (checkboxes + traceability). Final suites re-run: backend **205 passed**, frontend **259 passed**.

## Live Evidence (machine-checkable)

DeliveryLog per event (post-run, before cleanup):
```
event 1 -> [('email', 'sent'),    ('in_app', 'sent'), ('telegram', 'sent')]
event 2 -> [('email', 'skipped'), ('in_app', 'sent'), ('telegram', 'sent')]
```
Mailpit test-subject count: 1 before gated send, **1 after** (email gating held — no email for event 2).
Telegram: 3× `POST .../bot<REDACTED>/sendMessage "HTTP/1.1 200 OK"` (1 linking confirmation + 2 test), telegram DeliveryLogs both `sent`.
Linking: worker `poll_telegram_updates … succeeded … 'processed:1'` at 04:03:23; `telegram_chat_id=89779164`.

## ROADMAP Phase-5 success criteria

1. **In-app delivery** — PROVEN live (badge 1, dropdown row, mark-read stay-open in real Chrome; `in_app=sent`).
2. **Email delivery** — PROVEN live (real Mailpit `Expenditure: Test notification`; `email=sent`).
3. **Telegram delivery** — PROVEN live (real bot, real deep-link linking, `sendMessage` 200 OK, `telegram=sent`, human-confirmed on device).
4. **Preference gating on the next event** — PROVEN live (Email OFF → `email=skipped`, no Mailpit email, other channels unaffected).

## Files Created/Modified

- `.planning/REQUIREMENTS.md` — NOTIF-01..04 checkboxes → `[x]`; traceability rows → "Complete (Plan 05-09)"
- `.planning/phases/05-notification-dispatcher-skeleton/deferred-items.md` — httpx token-in-logs observation (out of scope, deferred)

## Decisions Made

- Toggling the live UI language PATCHes `UserSettings.locale`; the account settled on `en`, so all server-rendered copy rendered English — consistent with the owner-locale-at-dispatch rule (UI-SPEC §Numeral & Locale). Verified rather than assumed.
- Re-issued the link code through the real Connect flow (not a shell shortcut) after the 15-min TTL lapsed during the human relay — kept the verification honest end-to-end.

## Deviations from Plan

**None affecting delivery.** Two operational notes:
- **[Rule 3 — Blocking] Link code TTL expired during the human relay.** Re-issued a fresh code via the real Connect Telegram endpoint for the same account; no source change, expected D-01 15-min-TTL behavior. Handled at the human-action checkpoint.
- **Test locators (throwaway scripts only):** initial dropdown-row/language-toggle selectors matched the wrong element (`text=Test notification` also matched the Send-test button; Persian toggle aria-label is «فا» not "FA"); corrected in the session scratchpad. No product code involved. The persisted browser session lapsed to `/login` during badge-poll reloads; scripts were made to re-login from saved credentials — a test-harness robustness fix, not a product issue.

## Threat Flags

| Flag | File | Description |
|------|------|-------------|
| threat_flag: info-disclosure | (runtime) celery-worker logs | httpx logs the full Telegram bot token in request URLs at INFO on every poll/send. Pre-existing library behavior (since 05-05), out of this plan's scope; logged to `deferred-items.md`. All evidence in this SUMMARY and quoted logs are redacted (`bot<REDACTED>`) per threat T-05-26. Recommended future fix: raise the `httpx`/`httpcore` logger level or scrub the URL. |

## Known Stubs

None. This plan wrote no product code — it verified the already-built pipeline live and updated requirement status.

## Issues Encountered

- First link code expired before the human could tap (resolved: re-issued via the real endpoint).
- Browser session cookies lapsed during repeated reloads (resolved: scripts re-login from saved credentials; storage_state persisted between stages).

## Next Phase Readiness

- The "create a `NotificationEvent` row, done" producer contract is now **live-proven end-to-end**. Phase 6 (cheques/recurring reminders) can emit events with confidence that all three channels and preference gating work against the real stack.
- Residual security item (httpx token-in-logs) tracked in `deferred-items.md` for a future logging-config fix.

## Self-Check

- REQUIREMENTS.md NOTIF-01..04 show `[x]` and "Complete (Plan 05-09)" (verified below).
- Throwaway data fully removed (all `notif-e2e-*` counts = 0).
- `.planning/STATE.md` and `.planning/ROADMAP.md` deliberately untouched (orchestrator owns those).

## Self-Check: PASSED

- Files present: `05-09-SUMMARY.md`, `deferred-items.md`.
- REQUIREMENTS.md: 4 `[x] **NOTIF-0N**` checkboxes; 4 traceability rows "Complete (Plan 05-09)".
- Throwaway data residue: 0 rows (`notif-e2e-*`).
- Backend 205 / frontend 259 green post-cleanup; STATE.md/ROADMAP.md untouched.

---
*Phase: 05-notification-dispatcher-skeleton*
*Completed: 2026-07-16*
