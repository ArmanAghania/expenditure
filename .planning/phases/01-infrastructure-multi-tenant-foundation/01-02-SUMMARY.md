---
phase: 01-infrastructure-multi-tenant-foundation
plan: 02
subsystem: infra
tags: [docker, dockerfile, vite, react, typescript, node, python]

# Dependency graph
requires:
  - phase: 01-infrastructure-multi-tenant-foundation (Plan 01-01)
    provides: "docker-compose.yml/.override.yml/.prod.yml base+dev+prod topology with build: { context: ./backend } and build: { context: ./frontend } references"
provides:
  - "backend/Dockerfile: python:3.13-slim, non-root appuser, ARG BUILD_ENV selects requirements/{base,dev,prod}.txt, shared by backend/celery-worker/celery-beat/migrate Compose services"
  - "backend/.dockerignore excluding __pycache__, .venv, .git, .env, db.sqlite3, logs"
  - "frontend/Dockerfile: node:22-alpine, npm install, dev server CMD bound to 0.0.0.0:5173"
  - "frontend/.dockerignore excluding node_modules, dist, .git"
  - "Minimal Vite + React 19 + TypeScript 5 placeholder scaffold (package.json, vite.config.ts, tsconfig.json, index.html, src/main.tsx, src/App.tsx) — live-verified serving HTTP 200 placeholder content on port 5173"
affects: [01-03-django-skeleton, 01-08-cold-start-phase-gate]

# Tech tracking
tech-stack:
  added: ["python:3.13-slim (Docker base image)", "node:22-alpine (Docker base image)", "react@^19", "react-dom@^19", "vite@^6", "typescript@^5", "@vitejs/plugin-react@^4"]
  patterns: ["Single shared backend image (Dockerfile + ARG BUILD_ENV) reused by backend/celery-worker/celery-beat/migrate, differing only in Compose command:", "Non-root container execution (appuser) for the backend image", "psycopg[binary] rationale: no OS build toolchain (gcc/libpq-dev) installed in the image"]

key-files:
  created:
    - backend/Dockerfile
    - backend/.dockerignore
    - frontend/Dockerfile
    - frontend/.dockerignore
    - frontend/package.json
    - frontend/vite.config.ts
    - frontend/tsconfig.json
    - frontend/index.html
    - frontend/src/main.tsx
    - frontend/src/App.tsx
  modified: []

key-decisions:
  - "backend/Dockerfile installs zero OS-level build tools (no gcc/libpq-dev) since psycopg[binary] ships prebuilt wheels — verified via hadolint (clean, exit 0) and confirmed the grep-based acceptance criterion required rewording an initial code comment that accidentally matched the 'no build tools' negative-match check"
  - "frontend package.json pins the minimal dependency set only (react, react-dom, vite, typescript, @vitejs/plugin-react, @types/react, @types/react-dom) per interfaces block — MUI/TanStack Query/i18next/etc. deliberately deferred to Phase 2+"
  - "App.tsx is a bare placeholder div with no routing/i18n/auth UI, matching RESEARCH.md's explicit Phase 1 scope boundary (no UI hint marker in ROADMAP.md for this phase)"

patterns-established:
  - "Every Dockerfile in this project documents its own build-independent verification boundary in-file when a downstream plan supplies required inputs (e.g. backend/requirements/*.txt from Plan 01-03)"

requirements-completed: [INFRA-01]

# Metrics
duration: ~20min
completed: 2026-07-11
---

# Phase 1 Plan 02: Backend/Frontend Dockerfiles + Placeholder Scaffold Summary

**Python 3.13 non-root backend image (shared by backend/celery-worker/celery-beat/migrate via ARG BUILD_ENV) and a live-verified Node 22/Vite 6/React 19/TypeScript 5 placeholder frontend image serving HTTP 200 on 0.0.0.0:5173.**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-07-11T11:14:00+03:30 (approx)
- **Completed:** 2026-07-11T11:34:00+03:30 (approx)
- **Tasks:** 2 completed
- **Files modified:** 10 (all new)

## Accomplishments
- `backend/Dockerfile`: `python:3.13-slim` base, `ARG BUILD_ENV=prod` selecting `requirements/${BUILD_ENV}.txt`, no OS build toolchain installed, runs as non-root `appuser` — hadolint clean (exit 0, zero warnings)
- `frontend/Dockerfile` + minimal Vite/React 19/TypeScript 5 scaffold — **actually built and run**, not just written: `docker build ./frontend` succeeded, the resulting container served real HTTP 200 placeholder content on port 5173, and `docker compose -f docker-compose.yml -f docker-compose.override.yml build frontend` also succeeded cleanly
- Confirmed (not merely asserted) that `backend`'s Docker build fails at the exact expected point — `COPY requirements/ /app/requirements/` — via both plain `docker build ./backend` and `docker compose build migrate`, matching the plan's own documented expectation that Plan 01-03 supplies `backend/requirements/*.txt`; this is not a defect in this plan's Dockerfile
- All acceptance criteria (grep-based checks for `FROM python:3.13-slim`, no `libpq-dev`/`gcc`, `USER appuser`, `ARG BUILD_ENV`, valid `package.json` JSON, `react@^19`, exact `dev` script string, `App.tsx` existing, `0.0.0.0` host binding in both Dockerfile and vite.config.ts) verified to pass

## Task Commits

Each task was committed atomically:

1. **Task 1: Write backend/Dockerfile (Python 3.13, non-root, shared image)** - `1fdb404` (feat)
2. **Task 2: Write frontend/Dockerfile and minimal Vite/React/TypeScript placeholder scaffold** - `66caeb7` (feat)

**Plan metadata:** (final commit hash recorded after this SUMMARY + STATE.md update)

## Files Created/Modified
- `backend/Dockerfile` - python:3.13-slim, WORKDIR /app, ARG BUILD_ENV, pip install from requirements/${BUILD_ENV}.txt, non-root appuser, default CMD gunicorn
- `backend/.dockerignore` - excludes __pycache__, *.pyc, .venv, .git, .env, db.sqlite3, *.log
- `frontend/Dockerfile` - node:22-alpine, npm install, default CMD binds vite dev server to 0.0.0.0:5173
- `frontend/.dockerignore` - excludes node_modules, dist, .git
- `frontend/package.json` - react@^19/react-dom@^19 + minimal dev deps (vite, typescript, @vitejs/plugin-react, @types/react, @types/react-dom); `dev`/`build` scripts
- `frontend/vite.config.ts` - @vitejs/plugin-react, server.host 0.0.0.0:5173
- `frontend/tsconfig.json` - strict mode, bundler moduleResolution, React JSX
- `frontend/index.html` - mounts #root, loads /src/main.tsx
- `frontend/src/main.tsx` - ReactDOM.createRoot mounting <App />
- `frontend/src/App.tsx` - bare placeholder div, no routing/i18n/auth UI

## Decisions Made
- Kept backend Dockerfile's rationale comment about avoiding build tools worded so it does not literally contain the substring "libpq-dev" (rewrote "gcc, libpq-dev" → "compiler/build toolchain"), since the plan's own acceptance criterion greps for that literal negative match — a wording-only fix, no behavior change.
- Pinned frontend dependency ranges (`react@^19.0.0`, `vite@^6.0.0`, `typescript@^5.6.0`, `@vitejs/plugin-react@^4.3.0`) matching STACK.md's version guidance; confirmed `npm install` inside the Docker build resolves them without conflict (68 packages installed, 0 vulnerabilities).
- Left `docker-compose.override.yml`'s explicit `command: ["npm", "run", "dev", "--", "--host", "0.0.0.0"]` as-is even though it duplicates the `--host 0.0.0.0` flag already baked into `package.json`'s `dev` script and the Dockerfile's default `CMD` — verified this redundancy is harmless (Vite accepts the duplicated flag and still binds correctly; confirmed via live container log showing `VITE v6.4.3 ready` on `0.0.0.0`).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Dockerfile comment wording accidentally failed its own acceptance-criterion grep**
- **Found during:** Task 1 verification
- **Issue:** The explanatory comment in `backend/Dockerfile` originally read "OS-level build tools (gcc, libpq-dev) are installed here" (explaining why they're *not* installed) — but the acceptance criterion `grep -c "libpq-dev\|apt-get install.*gcc" backend/Dockerfile` returns 0 checks for the literal absence of that substring anywhere in the file, including comments, and this comment's mention of `libpq-dev` caused it to return 1 instead of the required 0.
- **Fix:** Reworded the comment to describe the same rationale without using the literal substrings the grep matches against ("OS-level compiler/build toolchain" instead of "gcc, libpq-dev").
- **Files modified:** `backend/Dockerfile`
- **Verification:** Re-ran `grep -c "libpq-dev\|apt-get install.*gcc" backend/Dockerfile` → returns 0; hadolint re-run clean (exit 0).
- **Committed in:** `1fdb404` (part of Task 1 commit — caught and fixed before the commit was made, not a follow-up fix)

### Notes (not deviations, informational)

**Backend Docker build intentionally fails at this stage — confirmed, not just assumed:**
- Per the plan's own action note, `docker build ./backend` and `docker compose build migrate` were both run and both fail identically at `COPY requirements/ /app/requirements/` with `"/requirements": not found`, since `backend/requirements/*.txt` doesn't exist until Plan 01-03. This was explicitly anticipated by the plan text itself and is not a defect in this plan's Dockerfile — verified live rather than taking the plan's claim on faith.
- `frontend`'s build has no such gap and was fully built + run + HTTP-verified in this plan (both plain `docker build` and `docker compose build frontend`).

---

**Total deviations:** 1 auto-fixed (Rule 1, caught and corrected within Task 1 before commit).
**Impact on plan:** No scope creep. The wording fix was purely cosmetic (comment text only) and does not change the Dockerfile's actual behavior.

## Issues Encountered
None beyond the Rule 1 wording fix above.

## User Setup Required

None — no external service configuration required. All verification (hadolint, `docker build`, `docker compose build`, and a live HTTP request against a running frontend container) was performed automatically.

## Next Phase Readiness
- Plan 01-03 (Django skeleton) can now populate `backend/requirements/{base,dev,prod}.txt` and `backend/manage.py`; once those exist, `backend`/`celery-worker`/`celery-beat`/`migrate` will all build successfully off the same `backend/Dockerfile` written in this plan — no changes to the Dockerfile itself are anticipated.
- `frontend` is fully buildable and runnable today; `docker compose -f docker-compose.yml -f docker-compose.override.yml up frontend` will serve the placeholder page immediately.
- Plan 01-08's full cold-start verification (`scripts/verify_cold_start.sh`) will still fail on `backend`/`celery-worker`/`celery-beat`/`migrate` until Plan 01-03 lands — expected, documented, not a blocker introduced by this plan.
- No blockers for downstream plans.

---
*Phase: 01-infrastructure-multi-tenant-foundation*
*Completed: 2026-07-11*

## Self-Check: PASSED

All 10 created files verified present on disk; both task commit hashes (`1fdb404`, `66caeb7`) verified present in git log.
