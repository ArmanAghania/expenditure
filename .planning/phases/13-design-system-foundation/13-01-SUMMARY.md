---
phase: 13-design-system-foundation
plan: 01
subsystem: infra
tags: [security, telegram, secrets, logging, celery, httpx, ops]

# Dependency graph
requires:
  - phase: 05-notifications
    provides: "TelegramClient single-interpolation-site + httpx/httpcore WARNING log-seal + empty-default token read"
provides:
  - "Verified log-leak seal for the Telegram bot token (single interpolation site + httpx/httpcore WARNING pin + value-less .env.example)"
  - "Green notifications test suite proving telegram_client() constructs from settings and short-circuits on empty token"
  - "Operator hand-off (human-action checkpoint) for the live BotFather token rotation"
affects: [notifications, ops, deployment]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Secret confined to a single interpolation site (base_url=f\".../bot{token}\")"
    - "Env-var secret with empty default, never committed; .env.example stays value-less"
    - "httpx/httpcore loggers pinned to WARNING to keep token-bearing URLs out of docker logs"

key-files:
  created:
    - .planning/phases/13-design-system-foundation/13-01-SUMMARY.md
  modified: []

key-decisions:
  - "Task 1 is verification-only: the code seal was already intact from Phase 05, so no source edits were required — the plan's value is proving the seal has not regressed."
  - "The live token rotation (BotFather revoke + deployment-env write + Celery restart) is an operator human-action, tracked as a blocking checkpoint, not automatable by the agent."

patterns-established:
  - "Security-remediation plans can be verification-only when the code seal already exists; grep gates + tests prove non-regression, and the live secret action is handed to the operator."

requirements-completed: [OPS-01]

# Metrics
duration: 4min
completed: 2026-07-19
---

# Phase 13 Plan 01: Rotate Leaked Telegram Bot Token (OPS-01) Summary

**Verified the Telegram bot-token log-leak seal is intact (single interpolation site + httpx/httpcore WARNING pin + value-less .env.example, 81 notifications tests green) and handed the live BotFather rotation to the operator as a blocking human-action.**

## Performance

- **Duration:** ~4 min
- **Completed:** 2026-07-19
- **Tasks:** 1 of 2 (Task 2 is a human-action checkpoint — pending operator)
- **Files modified:** 0 source files (verification-only); 1 doc created (this SUMMARY)

## Accomplishments

- **Task 1 — Seal proven intact (no code change needed):** all seven acceptance-criteria gates pass.
  - `backend/apps/notifications/telegram.py` interpolates the token in **exactly one** place (`base_url=f"https://api.telegram.org/bot{token}"`, line 43); zero non-comment `logger`/`print` calls — the module is logging-free by design.
  - `backend/config/settings/base.py` still reads `TELEGRAM_BOT_TOKEN = env("TELEGRAM_BOT_TOKEN", default="")` and the `LOGGING` dict still pins `"httpx": {"level": "WARNING"}` and `"httpcore": {"level": "WARNING"}` with `disable_existing_loggers: False`.
  - `.env.example` line 32 remains commented and value-less (`# TELEGRAM_BOT_TOKEN=`).
- **Existing notifications tests green:** `docker compose exec -T backend pytest apps/notifications/ -x` → **81 passed** (covers `telegram_client()` construction from `settings.TELEGRAM_BOT_TOKEN` and the empty-token short-circuit).
- **Secret-free diff confirmed:** no real token value appears in any tracked file. The only token-shaped string in the repo is a clearly-labeled FAKE fixture in `backend/apps/notifications/tests/test_logging.py` (`123456:THIS-IS-A-FAKE-BOT-TOKEN-abcDEF`).

## Grep Gate Results (Task 1 acceptance criteria)

| Gate | Expected | Actual |
|------|----------|--------|
| `api.telegram.org/bot` interpolation sites in `telegram.py` | 1 | 1 |
| Non-comment `logger`/`print` in `telegram.py` | 0 | 0 |
| `"httpx": {"level": "WARNING"}` in `base.py` | 1 | 1 |
| `"httpcore": {"level": "WARNING"}` in `base.py` | 1 | 1 |
| `TELEGRAM_BOT_TOKEN = env(..., default="")` in `base.py` | 1 | 1 |
| Commented/value-less `# TELEGRAM_BOT_TOKEN=` in `.env.example` | 1 | 1 |
| `pytest apps/notifications/ -x` exit code | 0 | 0 (81 passed) |

## Task Commits

Task 1 required **no source changes** (verification-only — the seal was already correct), so there is no `feat`/`fix` task commit. The only commit is the plan metadata / SUMMARY commit.

**Plan metadata:** `docs(13-01): complete telegram-token-rotation seal verification` — includes this SUMMARY.

## Files Created/Modified

- `.planning/phases/13-design-system-foundation/13-01-SUMMARY.md` — this summary (created)
- No source files modified — the Phase 05 code seal was already intact.

## Decisions Made

- **Verification-only execution.** The plan explicitly anticipated no code change ("The code seal is already correct"). All gates passed, so nothing was edited. The plan's value is proving non-regression before the live rotation.
- **Live rotation is an operator action.** BotFather `/revoke`, deployment-env write, and Celery worker+beat restart have no agent-accessible CLI/API and involve a live bearer secret. Returned as a blocking human-action checkpoint rather than faked or skipped.

## Deviations from Plan

None - plan executed exactly as written. Task 1 was verification-only as anticipated; no seal regression was found, so no auto-fixes were required.

## Issues Encountered

None.

## User Setup Required (PENDING OPERATOR — BLOCKING human-action)

The automatable code seal is done and committed; the **live token rotation is still pending** and must be performed by an operator with @BotFather owner access. Exact steps, in order:

1. **Revoke + reissue:** In Telegram, open **@BotFather → `/revoke`** (or `/token`) for the bot → copy the **NEW** token. This immediately invalidates the leaked one. `TELEGRAM_BOT_USERNAME` is unchanged.
2. **Set new value in EVERY deployment env store:** server `.env`, docker-compose env, any secrets manager / CI env. **Never commit it** — `.env.example` stays value-less.
3. **Restart BOTH `celery-worker` AND `celery-beat`** (each reads `settings` once at boot; restarting only one leaves a stale token — RESEARCH Pitfall 6). Restart any web process that could build `telegram_client()`.
4. **Verify old token is dead:** `curl -s "https://api.telegram.org/bot<OLD_TOKEN>/getMe"` → expect `{"ok":false,"error_code":401}`.
5. **Verify new token is healthy:** `curl -s "https://api.telegram.org/bot<NEW_TOKEN>/getMe"` → expect `{"ok":true,...}`.
6. **Confirm existing linked chat still works:** trigger a notification / send a test `sendMessage` to a known `telegram_chat_id` (chat IDs survive rotation — bot identity unchanged).
7. **Confirm no fresh leak:** `docker compose logs celery-worker | grep -i "api.telegram.org/bot"` → expect no live-token lines.
8. **Defense-in-depth:** purge/rotate historical `docker compose logs` that contain the leaked token.

**Resume signal:** Type "rotated" once the old token returns 401, the new token returns ok, and an existing linked chat still receives a message — or describe any blocker.

## Next Phase Readiness

- Code seal verified and committed; independent of all frontend work in this phase.
- **Blocker:** OPS-01 is not fully closed until the operator completes the live rotation above. The code deliverables are done; the live bearer-credential rotation is a tracked, pending operator human-action.

---
*Phase: 13-design-system-foundation*
*Completed (automatable portion): 2026-07-19*
