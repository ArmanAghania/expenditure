---
phase: 05-notification-dispatcher-skeleton
plan: 02
subsystem: infra
tags: [celery, valkey, httpx, docker-compose, telegram, queue-routing]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: "celery-worker/celery-beat compose services, DatabaseScheduler, CELERY_TASK_ROUTES notifications→queue mapping, env_file plumbing"
  - phase: 05-01
    provides: "apps.notifications app + migrations (the routed task namespace this queue fix makes consumable)"
provides:
  - "celery-worker now consumes BOTH the default `celery` queue and the `notifications` queue (-Q flag) — routed dispatch tasks will actually run instead of silently vanishing"
  - "httpx==0.28.1 pinned in base requirements and baked into all backend-derived images (backend/celery-worker/celery-beat/migrate)"
  - "Telegram env vars (TELEGRAM_BOT_TOKEN / TELEGRAM_BOT_USERNAME) documented by name in .env.example with degradation + HTTPS_PROXY notes"
affects: [05-03, 05-04, 05-05, 05-06, 05-07, 05-08, 05-09, phase-06-cheques-recurring]

# Tech tracking
tech-stack:
  added: [httpx==0.28.1 (promoted from dev.txt to base)]
  patterns: ["celery worker multi-queue consumption via -Q celery,notifications", "live inspect-based verification of runtime queue topology (not just file edits)"]

key-files:
  created:
    - .planning/phases/05-notification-dispatcher-skeleton/05-02-SUMMARY.md
  modified:
    - backend/requirements/base.txt
    - backend/requirements/dev.txt
    - docker-compose.yml
    - .env.example

key-decisions:
  - "httpx promoted to base.txt (not left in dev.txt) so it exists in the prod-dependency-set images the Celery workers actually run"
  - "Worker command carries -Q celery,notifications explicitly; dev override inherits it (only adds volumes, no command override)"
  - "telegram_chat_id NOT touched — already exists on UserSettings since Phase 1; only the linking flow (later plans) populates it"

patterns-established:
  - "Runtime-topology fixes are live-verified via `celery inspect active_queues`, never trusted from the compose file text alone"

requirements-completed: [NOTIF-01, NOTIF-02, NOTIF-03]

# Metrics
duration: ~12min
completed: 2026-07-15
---

# Phase 5 Plan 02: Worker Queue Fix, httpx Pin & Telegram Env Docs Summary

**celery-worker now live-consumes the routed `notifications` queue (fixing RESEARCH Pitfall 3's silent-total-failure trap), httpx==0.28.1 is baked into all backend images, and the Telegram bot env vars are documented value-free.**

## Performance

- **Duration:** ~12 min
- **Started:** 2026-07-15
- **Completed:** 2026-07-15
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- Closed the RESEARCH Pitfall 3 trap: `CELERY_TASK_ROUTES` already routed `apps.notifications.tasks.*` to a `notifications` queue nobody consumed. The worker command now includes `-Q celery,notifications`, **live-verified** — `celery -A config inspect active_queues` reports the running worker (`celery@491151456c25`) consuming BOTH `celery` and `notifications`.
- Pinned `httpx==0.28.1` into `backend/requirements/base.txt` (removed the bare unpinned line from `dev.txt`), rebuilt backend/celery-worker/celery-beat/migrate images, and confirmed `httpx.__version__ == "0.28.1"` imports cleanly inside BOTH the backend and celery-worker containers.
- Documented `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_USERNAME` in `.env.example` by name only (no token-shaped values — grep confirms), with the graceful-degradation-when-unset behavior and the `HTTPS_PROXY`/`ALL_PROXY` escape hatch for blocked networks.
- Full backend suite stayed green (142 passed) against the rebuilt, recreated stack.

## Task Commits

1. **Task 1: Pin httpx into base requirements; add -Q flag; document env vars** — `e8d267d` (fix)
2. **Task 2: Rebuild images and live-verify queue consumption + httpx availability** — no new file commit (verification-only; the sole file change it could have needed, `docker-compose.yml`, was already committed in Task 1, and no build-context surprise required a fix)

**Plan metadata:** committed by orchestrator (docs: complete plan) — this executor does not touch STATE.md/ROADMAP.md.

## Files Created/Modified
- `backend/requirements/base.txt` — added `httpx==0.28.1` with a rationale comment (sync client for the Telegram Bot API; PTB/aiogram are asyncio-only, wrong shape for prefork Celery)
- `backend/requirements/dev.txt` — removed the bare unpinned `httpx` line (now supplied pinned via base)
- `docker-compose.yml` — celery-worker command changed to `["celery","-A","config","worker","-l","info","-Q","celery,notifications"]` with a comment citing RESEARCH Pitfall 3
- `.env.example` — new `# --- Telegram bot (Phase 5 notifications) ---` section documenting both vars value-free, with degradation and proxy notes

## Decisions Made
None beyond the plan — followed plan as specified. (The three key-decisions in the frontmatter are restatements of the plan's own prescriptions, not new choices.)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None. Build, recreation, live queue inspection, and both-container httpx imports all succeeded on the first attempt. The one pytest warning (`UnorderedObjectListWarning` on `ExampleOwnedRecord`) is a pre-existing Phase 1 deferred-item, out of this plan's scope, and untouched.

## Live Verification Evidence
- `docker compose exec celery-worker celery -A config inspect active_queues` → `celery@491151456c25: OK` listing `{'name': 'celery', ...}` AND `{'name': 'notifications', ...}` (1 node online).
- `docker compose exec backend python -c "import httpx; print(httpx.__version__)"` → `0.28.1`
- `docker compose exec celery-worker python -c "import httpx; assert httpx.__version__=='0.28.1'; print('ok')"` → `0.28.1 ok`
- `docker compose ps celery-worker` → `Up` (not restarting)
- `docker compose exec backend pytest -q` → `142 passed, 1 warning`

## User Setup Required
None for this plan. The documented `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_USERNAME` are only needed for the live E2E in Plan 05-09 (per D-03) — when unset, the Telegram channel degrades to `not_configured` delivery logs and all other channels work.

## Next Phase Readiness
- The dispatch pipeline that later Phase 5 plans build now has a worker that will actually execute `apps.notifications.tasks.*` — the previously-unconsumed queue is consumed and proven so.
- httpx is available in the runtime images the TelegramClient (later plan) will import.
- No blockers.

## Self-Check: PASSED

- All 4 modified files present on disk; SUMMARY present.
- Task 1 commit `e8d267d` present in git history.
- `.planning/STATE.md` and `.planning/ROADMAP.md` deliberately untouched (orchestrator owns those).

---
*Phase: 05-notification-dispatcher-skeleton*
*Completed: 2026-07-15*
