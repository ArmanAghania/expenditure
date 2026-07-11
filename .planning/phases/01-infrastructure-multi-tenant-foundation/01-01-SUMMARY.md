---
phase: 01-infrastructure-multi-tenant-foundation
plan: 01
subsystem: infra
tags: [docker-compose, seaweedfs, mailpit, postgres, valkey, healthcheck]

# Dependency graph
requires: []
provides:
  - "docker-compose.yml base topology (db, valkey, seaweedfs, mailpit, migrate, backend, celery-worker, celery-beat) with health-gated depends_on"
  - "docker-compose.override.yml dev overlay (bind mounts, exposed ports, frontend dev service)"
  - "docker-compose.prod.yml prod overlay skeleton (restart policies, secure cookie flag, no mailpit, no host-exposed stateful ports)"
  - "docker/seaweedfs/s3.json S3 identity config, live-verified against a running SeaweedFS 4.39 container"
  - ".env.example documenting db vars this compose file consumes"
  - "scripts/verify_cold_start.sh cold-start smoke test using Compose's native --wait"
affects: [01-02-dockerfiles-frontend-scaffold, 01-03-django-skeleton, 01-05-storage-bootstrap, 01-08-cold-start-phase-gate]

# Tech tracking
tech-stack:
  added: ["chrislusf/seaweedfs:4.39 (Docker image)", "axllent/mailpit:v1.30.4 (Docker image)", "postgres:17-alpine", "valkey/valkey:8.1-alpine"]
  patterns: ["Compose base+override+prod three-file structure", "condition-gated depends_on (service_healthy / service_completed_successfully) on every stateful/dependent service", "one-off migrate service gating backend/celery-worker/celery-beat startup"]

key-files:
  created:
    - docker-compose.yml
    - docker-compose.override.yml
    - docker-compose.prod.yml
    - docker/seaweedfs/s3.json
    - .env.example
    - .gitignore
    - scripts/verify_cold_start.sh
  modified: []

key-decisions:
  - "Pinned chrislusf/seaweedfs:4.39 and axllent/mailpit:v1.30.4 as the current exact tags (verified pullable and functional at implementation time, replacing RESEARCH.md's placeholder :latest examples)"
  - "s3.json identities/credentials/actions schema from RESEARCH.md Pattern 6 verified working as-is (no changes needed) against a live SeaweedFS 4.39 container: boto3 create_bucket/list_buckets succeeded with the devkey/devsecret-change-me identity"
  - "Added .gitignore (not in original files_modified list) because docker-compose.yml's env_file: .env directive requires a real .env to exist for `docker compose config` to validate — real .env is gitignored, .env.example is committed"

patterns-established:
  - "Every stateful service (db, valkey, seaweedfs, mailpit) gets a real healthcheck; every dependent service uses condition-gated depends_on, never bare list-form depends_on"
  - "frontend service exists only in docker-compose.override.yml, never in the base file (prod builds it as a static-asset build stage, not a running container)"

requirements-completed: [INFRA-01]

# Metrics
duration: ~25min
completed: 2026-07-11
---

# Phase 1 Plan 01: Docker Compose Foundation Summary

**Three-file Docker Compose topology (base/dev-override/prod-overlay) with real healthchecks and condition-gated depends_on on every stateful service, closing Pitfall 9 (cold-start races); SeaweedFS 4.39 + Mailpit v1.30.4 image tags and the s3.json identity schema were live-verified against running containers rather than trusted from research alone.**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-07-11T07:36:00Z (approx, first live container verification)
- **Completed:** 2026-07-11T07:41:00Z (approx, last commit 023ae82 at 2026-07-11T11:09:45+03:30 local)
- **Tasks:** 3 completed
- **Files modified:** 7 (6 planned + .gitignore added as a Rule 3 fix)

## Accomplishments
- `docker-compose.yml` base file with `db`/`valkey`/`seaweedfs`/`mailpit`/`migrate`/`backend`/`celery-worker`/`celery-beat`, every stateful service health-gated, `migrate` inserted between DB readiness and app/worker/beat startup
- Live-verified `db`, `valkey`, `seaweedfs`, `mailpit` all reach genuine Docker `Healthy` status via `docker compose -f docker-compose.yml up -d --wait` from a true cold start (`down -v` first) — the plan's core `must_haves` truth, proven directly rather than assumed
- Live-verified the SeaweedFS S3 identity config (`docker/seaweedfs/s3.json`) against a running `chrislusf/seaweedfs:4.39` container: `boto3` `create_bucket`/`list_buckets` succeeded using the `devkey`/`devsecret-change-me` credentials — RESEARCH.md's `[ASSUMED]` schema needed zero changes
- `docker-compose.override.yml` (dev) and `docker-compose.prod.yml` (prod overlay) both merge cleanly with the base file; dev exposes debug ports and bind mounts, prod sets restart policies + secure cookie flag with no email-catcher service and no host-exposed stateful ports
- `scripts/verify_cold_start.sh`: `down -v` → `up -d --wait` → success/failure branching with log dump on failure → trap-based `down` cleanup, syntactically valid and structurally ready for Plan 01-08's real end-to-end run

## Task Commits

Each task was committed atomically:

1. **Task 1: Write docker-compose.yml base file with health-gated service topology** - `5c01a12` (feat)
2. **Task 2: Write docker-compose.override.yml (dev) and docker-compose.prod.yml (prod overlay)** - `b4eada0` (feat)
3. **Task 3: Write scripts/verify_cold_start.sh cold-start smoke test** - `023ae82` (feat)

**Plan metadata:** (final commit hash recorded after this SUMMARY + STATE.md/ROADMAP.md update)

## Files Created/Modified
- `docker-compose.yml` - Base service topology: db, valkey, seaweedfs, mailpit, migrate (one-off), backend, celery-worker, celery-beat, all health-gated
- `docker-compose.override.yml` - Dev overlay: bind mounts, exposed ports, runserver/vite dev commands, frontend dev service
- `docker-compose.prod.yml` - Prod overlay skeleton: restart policies, secure cookie flag, no email-catcher service, no exposed stateful ports
- `docker/seaweedfs/s3.json` - S3 identity/credentials config for `weed server -s3.config=`, live-verified
- `.env.example` - Documents POSTGRES_DB/POSTGRES_USER/POSTGRES_PASSWORD (only vars this compose file consumes); notes which later plans add the rest
- `.gitignore` - Added so `.env` (needed locally for `docker compose config` to validate `env_file: .env`) stays untracked
- `scripts/verify_cold_start.sh` - Cold-start smoke test using Compose's native `--wait`, executable

## Decisions Made
- Pinned exact current image tags (`chrislusf/seaweedfs:4.39`, `axllent/mailpit:v1.30.4`) after confirming both pull successfully and function correctly — RESEARCH.md had flagged both as needing live verification rather than trusting a guessed/placeholder tag.
- Kept the `docker/seaweedfs/s3.json` schema exactly as RESEARCH.md's `[ASSUMED]` Pattern 6 proposed, since live testing against SeaweedFS 4.39 confirmed it works without modification (bucket creation + listing succeeded via boto3 with the configured identity).
- Left an explicit insertion-point comment in `migrate`'s `command:` for Plan 01-05 to later extend it to also run `bootstrap_storage`, per the plan's interface note.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking issue] Added `.gitignore` to allow `docker compose config` to validate**
- **Found during:** Task 1
- **Issue:** `docker-compose.yml`'s `migrate`/`backend`/`celery-worker`/`celery-beat` services reference `env_file: .env` (per RESEARCH.md Pattern 1). With no `.env` file and no `.gitignore` in place, `docker compose -f docker-compose.yml config -q` failed with `env file /Users/arman/Projects/expenditure/.env not found`, blocking Task 1's own acceptance criterion.
- **Fix:** Created `.gitignore` (ignoring `.env`, plus standard Python/Node/Django/OS entries) and a local `.env` (copied from `.env.example`, gitignored, not committed) so both real development use and `docker compose config` validation work correctly.
- **Files modified:** `.gitignore` (new, committed); `.env` (new, gitignored, not committed)
- **Verification:** `docker compose -f docker-compose.yml config -q` exits 0 after the fix.
- **Committed in:** `5c01a12` (part of Task 1 commit)

### Notes (not deviations, informational)

**Acceptance-criterion mismatch in Task 2 (db port check), not a code defect:**
- Task 2's acceptance criteria included: `docker compose -f docker-compose.yml -f docker-compose.override.yml config | grep -A2 "db:" | grep -c "5432:5432"` returns 1.
- On the installed Compose v5.0.1, `docker compose config` always normalizes port mappings to long-form YAML (`target: 5432` / `published: "5432"` on separate lines), never emitting the `"5432:5432"` short-form string — so this literal grep pattern returns 0 regardless of whether the port is actually published.
- Verified the underlying intent directly instead: `docker compose -f docker-compose.yml config` (base only, no override) has zero `ports:` entries under `db`, while `docker compose -f docker-compose.yml -f docker-compose.override.yml config` shows `db` with `published: "5432"` present — confirming the port is exposed only via the dev override, exactly as required. This is a plan-authoring assumption about Compose's text output format, not a defect in the compose files themselves.

---

**Total deviations:** 1 auto-fixed (Rule 3), plus 1 informational note on a plan acceptance-criterion output-format mismatch (intent independently verified as correct).
**Impact on plan:** No scope creep. The `.gitignore` addition was necessary for the plan's own stated verification command to run at all. The port-format note reflects a Compose CLI text-output detail, not a functional gap — the actual dev/prod port-exposure behavior is correct and was independently confirmed.

## Issues Encountered
- Attempting to also verify `db`+dev-override port exposure end-to-end (`docker compose up -d --wait db valkey seaweedfs mailpit` with the override auto-loaded) hit a host port conflict on `5432:5432` from an unrelated pre-existing project's Postgres container (`qc-app-db-1`, not part of this project). This is an environment/host condition, not a bug in the Expenditure compose files — resolved by re-running the same cold-start `--wait` verification against the base file alone (no port publish), which succeeded and confirmed all four stateful services reach real `Healthy` status from a true cold start.

## User Setup Required

None - no external service configuration required. (A local `.env` was created automatically from `.env.example` for verification; the user should keep using it or regenerate as needed — it is gitignored.)

## Next Phase Readiness
- Plan 01-02 (Dockerfiles/frontend scaffold) can now build directly against this compose topology — `backend`/`celery-worker`/`celery-beat`/`frontend` all already reference `./backend`/`./frontend` build contexts that don't exist yet; that's expected and exactly what 01-02 supplies.
- Plan 01-03 (Django app) will populate `./backend` so `migrate`/`backend`/`celery-*` can actually build and run; until then, `scripts/verify_cold_start.sh` is expected to fail on those services specifically (documented in the script itself), which is normal per the plan.
- Plan 01-05 has a clear insertion point already left in `migrate`'s command for adding `bootstrap_storage`.
- No blockers for downstream plans.

---
*Phase: 01-infrastructure-multi-tenant-foundation*
*Completed: 2026-07-11*

## Self-Check: PASSED

All 7 created files verified present on disk; all 3 task commit hashes (`5c01a12`, `b4eada0`, `023ae82`) verified present in git log.
