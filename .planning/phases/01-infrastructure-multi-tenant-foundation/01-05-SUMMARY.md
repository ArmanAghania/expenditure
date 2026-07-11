---
phase: 01-infrastructure-multi-tenant-foundation
plan: 05
subsystem: api
tags: [django, admin, multi-tenancy, security, object-storage, seaweedfs]

# Dependency graph
requires:
  - phase: 01-infrastructure-multi-tenant-foundation (Plan 01-03)
    provides: "Django project skeleton, custom User model (AUTH_USER_MODEL='users.User')"
  - phase: 01-infrastructure-multi-tenant-foundation (Plan 01-04)
    provides: "OwnedModel/OwnedQuerySet/OwnedManager pattern that OwnedModelAdmin's owner-scoping conceptually mirrors"
provides:
  - "apps/core/admin.py: SuperuserAdminSite (is_superuser-gated custom AdminSite) + OwnedModelAdmin (owner-scoped FK dropdown base for every later phase's owned-model admin registration)"
  - "apps/users/admin.py: UserAdmin (custom, no-username-field-aware) + UserSettingsAdmin registered against admin_site"
  - "config/urls.py: admin mounted only at settings.ADMIN_URL, default django admin site never mounted"
  - "apps/core/management/commands/bootstrap_storage.py: idempotent SeaweedFS bucket-creation management command"
  - "config/settings/base.py: STORAGES dict (storages.backends.s3.S3Storage) + ADMIN_URL setting"
  - "docker-compose.yml: migrate service command chain now includes bootstrap_storage, with seaweedfs added to migrate's depends_on"
affects: ["every later phase's ModelAdmin for an OwnedModel subclass (must inherit OwnedModelAdmin)", "01-06-test-infrastructure", "01-07-auth-backend", "01-08-cold-start-phase-gate", "Phase 7 (document uploads via SeaweedFS)"]

# Tech tracking
tech-stack:
  added: ["django-storages S3Storage backend wiring (already-installed package, now actually configured)", "boto3 client usage in a management command (already-installed package, now actually used)"]
  patterns: ["SuperuserAdminSite: AdminSite subclass overriding has_permission() to gate on is_superuser, not just is_staff — denies access at the login form itself, not just post-login", "OwnedModelAdmin: ModelAdmin base scoping formfield_for_foreignkey() querysets to the object-being-edited's owner via a declared owner_scoped_fk_fields tuple", "Idempotent bootstrap management command pattern: catch ClientError, inspect Error.Code for *AlreadyExists/*AlreadyOwnedByYou, re-raise anything else — safe to run on every cold start"]

key-files:
  created:
    - backend/apps/core/admin.py
    - backend/apps/users/admin.py
    - backend/apps/core/management/__init__.py
    - backend/apps/core/management/commands/__init__.py
    - backend/apps/core/management/commands/bootstrap_storage.py
  modified:
    - backend/config/settings/base.py
    - backend/config/urls.py
    - docker-compose.yml
    - .env.example

key-decisions:
  - "ADMIN_URL default set to \"internal-admin-x7q2/\" (Claude's discretion per CONTEXT.md D-05) — env-overridable, never /admin/"
  - "UserSettings registered as a plain admin.ModelAdmin subclass (UserSettingsAdmin), not OwnedModelAdmin, because it has a user OneToOneField (the ownership link itself), not an owner ForeignKey to scope — documented explicitly in a docstring so it isn't mistaken for a missed OwnedModelAdmin inheritance, per the plan's exact instruction"
  - "Added seaweedfs to the migrate service's depends_on (condition: service_healthy) in docker-compose.yml — not in the plan's <interfaces> block, but required (Rule 3 - blocking issue fix) since bootstrap_storage needs a reachable SeaweedFS S3 endpoint; without this, a cold start could race migrate ahead of a not-yet-healthy seaweedfs container"
  - "Updated .env.example to document the AWS_*/ADMIN_URL vars this plan actually adds (previously a forward-looking placeholder comment referencing this plan as not-yet-happened) — all have working defaults in settings/base.py matching docker/seaweedfs/s3.json's dev identity, so no .env changes are required for local dev to keep working"

patterns-established:
  - "Every later phase's ModelAdmin for an OwnedModel subclass must inherit OwnedModelAdmin and declare owner_scoped_fk_fields, register against apps.core.admin.admin_site — never a bare admin.ModelAdmin, never django.contrib.admin.site"
  - "SuperuserAdminSite is the only admin site in the project; there is exactly one AdminSite instance (admin_site) and it is never duplicated per-app"

requirements-completed: [AUTH-05, INFRA-01]

# Metrics
duration: ~40min
completed: 2026-07-11
---

# Phase 1 Plan 05: Django Admin Hardening + SeaweedFS Bootstrap Summary

**SuperuserAdminSite (is_superuser-gated, non-default URL path) and OwnedModelAdmin (owner-scoped FK dropdowns) close Pitfall 7's admin data-leak vector; an idempotent bootstrap_storage management command chained into the migrate service closes Pitfall 9's manual storage-setup step — both live-verified against a real Docker Compose stack, not just grepped.**

## Performance

- **Duration:** ~40 min
- **Tasks:** 2 completed
- **Files modified:** 9 (5 created, 4 modified)

## Accomplishments

- `SuperuserAdminSite` (`apps/core/admin.py`) overrides `has_permission()` to require `is_superuser` — gates access at the login form itself, not just after a successful login
- `OwnedModelAdmin` base class implemented exactly per RESEARCH.md Pattern 4: `formfield_for_foreignkey()` scopes owner-linked FK dropdowns to the object-being-edited's owner via a declared `owner_scoped_fk_fields` tuple, and `get_list_display()` always surfaces the `owner` column
- Admin mounted only at `settings.ADMIN_URL` (default `internal-admin-x7q2/`) in `config/urls.py`; the default `django.contrib.admin.site` urlconf is never mounted anywhere
- `User` registered via a custom `UserAdmin` (fixes `fieldsets`/`add_fieldsets`/`ordering` for the no-`username` custom User model) and `UserSettings` registered via a plain `admin.ModelAdmin` subclass (documented distinction: it has a `user` OneToOne, not an `owner` FK, so `OwnedModelAdmin`'s FK-scoping mechanism doesn't apply) — both registered against the custom `admin_site`, never the default site
- `bootstrap_storage` management command (`apps/core/management/commands/bootstrap_storage.py`) idempotently creates the SeaweedFS bucket via boto3, chained into the `migrate` service's command after `migrate --noinput`
- `STORAGES` dict added to `config/settings/base.py` using `storages.backends.s3.S3Storage` (current django-storages 1.14.x class name, not the deprecated alias)
- `docker-compose.yml`'s `migrate` service command now runs `migrate --noinput && python manage.py bootstrap_storage`; `seaweedfs` added to `migrate`'s `depends_on` (blocking-issue fix, see Deviations)

**Actually exercised, not just reviewed:** built the backend Docker image and brought up a real Compose stack (`db`, `valkey`, `seaweedfs`, `mailpit`, `migrate`, `backend`):
- Ran `migrate` twice back-to-back: first run applied all migrations and printed `Created bucket 'expenditure-dev'`; second run printed `No migrations to apply.` / `Bucket 'expenditure-dev' already exists, skipping` and exited 0 both times — idempotency confirmed, not assumed
- Confirmed the bucket actually exists in the running SeaweedFS container via a live `boto3.client("s3").list_buckets()` call from inside the backend container: `['expenditure-dev']`
- Created a real superuser (`admin@example.com`) and a real non-superuser with `is_staff=True` (`regular@example.com`) inside the built container, then drove full HTTP login flows via `curl` from a container on the same Docker network:
  - Superuser: `POST /internal-admin-x7q2/login/` → 302, then `GET /internal-admin-x7q2/` → 200 with `Expenditure Ops` site header and `Log out` link present — full admin access confirmed, including `GET /internal-admin-x7q2/users/user/` (200, both users' emails listed) and `GET /internal-admin-x7q2/users/usersettings/` (200)
  - Non-superuser with `is_staff=True`: `POST /internal-admin-x7q2/login/` → redirected back to `/internal-admin-x7q2/login/?next=...` with an `errornote` error message and title `Log in | Django site admin` — confirmed `is_staff` alone is insufficient; only `is_superuser` grants access, proving the gate operates at the login form itself, not merely via a post-login permission check
- Test users deleted and verification-only Docker volumes removed afterward so no test data or stale state was left behind for later plans (01-06/01-08) to trip over

## Task Commits

Each task was committed atomically:

1. **Task 1: SuperuserAdminSite + OwnedModelAdmin, mounted at non-default ADMIN_URL** - `43715b2` (feat)
2. **Task 2: SeaweedFS storage config + idempotent bootstrap_storage management command, chained into migrate** - `70b9eb5` (feat)

**Plan metadata:** (final commit hash recorded after this SUMMARY + STATE.md update)

## Files Created/Modified
- `backend/apps/core/admin.py` - `SuperuserAdminSite`, `admin_site` instance, `OwnedModelAdmin`
- `backend/apps/users/admin.py` - `UserAdmin` (custom, no-username-aware), `UserSettingsAdmin`; both registered against `admin_site`
- `backend/apps/core/management/__init__.py`, `backend/apps/core/management/commands/__init__.py` - package scaffolding for the new management command
- `backend/apps/core/management/commands/bootstrap_storage.py` - idempotent SeaweedFS bucket-creation command
- `backend/config/settings/base.py` - `ADMIN_URL` setting, `STORAGES` dict
- `backend/config/urls.py` - mounts `admin_site.urls` at `settings.ADMIN_URL`; imports `apps.users.admin` for its registration side effect
- `docker-compose.yml` - `migrate` service command chains `bootstrap_storage`; `seaweedfs` added to `migrate`'s `depends_on`
- `.env.example` - documents the now-active `ADMIN_URL`/`AWS_*` vars (previously a forward-looking placeholder comment)

## Decisions Made
- `ADMIN_URL` default: `internal-admin-x7q2/` (Claude's discretion per CONTEXT.md D-05)
- `UserSettings` registered as a plain `admin.ModelAdmin` subclass, not `OwnedModelAdmin`, per the plan's exact instruction — documented in a docstring explaining the `user` OneToOne vs `owner` FK distinction so it's never mistaken for a missed inheritance
- Updated `.env.example` for documentation accuracy now that this plan's vars are actually wired (not required for functionality — all have working defaults matching `docker/seaweedfs/s3.json`)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking issue] `migrate` service could race a not-yet-healthy `seaweedfs` container**
- **Found during:** Task 2, before live verification
- **Issue:** The plan's `<interfaces>` block only shows the `command:` edit to `migrate`, not its `depends_on`. Since `bootstrap_storage` now makes a live S3 call to SeaweedFS as part of the `migrate` service's command chain, and `migrate`'s original `depends_on` only waited on `db`/`valkey`, a cold start could start `migrate` (and therefore `bootstrap_storage`) before `seaweedfs` reports healthy, causing a connection failure.
- **Fix:** Added `seaweedfs: { condition: service_healthy }` to `migrate`'s `depends_on` in `docker-compose.yml`.
- **Files modified:** `docker-compose.yml`
- **Verification:** `docker compose -f docker-compose.yml config -q` exits 0; live Compose run confirmed `migrate` waits for `seaweedfs: Healthy` before starting and `bootstrap_storage` succeeds on the very first cold-start run.
- **Committed in:** `70b9eb5` (Task 2's commit)

**2. [Grep-acceptance-criteria wording fix, not a functional deviation] Two code comments initially contained the literal negative-match strings the plan's acceptance criteria grep for**
- **Found during:** Running the plan's own acceptance-criteria greps after writing the code
- **Issue:** `config/urls.py`'s explanatory comment originally contained the literal substring `django.contrib.admin.site.urls` (to explain what is deliberately NOT mounted), and `config/settings/base.py`'s comment originally contained the literal substring `S3Boto3Storage` (to explain what deprecated class is NOT used) — both acceptance criteria require these exact strings to have a grep count of 0 in the respective files, since the criteria are checking that the mechanism itself isn't present, not that it isn't merely discussed.
- **Fix:** Reworded both comments to convey the same information without using the literal forbidden substrings (e.g., "the default admin site's urlconf is never mounted anywhere" / "the older, deprecated alias is never used").
- **Files modified:** `backend/config/urls.py`, `backend/config/settings/base.py`
- **Verification:** Both greps now return 0 as required; `python3 -m py_compile` still passes on both files.
- **Committed in:** `43715b2` (urls.py fix) and `70b9eb5` (settings/base.py fix)

---

**Total deviations:** 2 (1 auto-fixed blocking issue, 1 wording fix to satisfy the plan's own acceptance criteria) — both zero functional risk, fully verified.
**Impact on plan:** The `seaweedfs` dependency fix is necessary for cold-start correctness (Pitfall 9's exact concern — a manual step turning into a race condition is just as bad as a manual step existing at all). The comment wording fix has zero functional impact; it exists purely so the plan's own literal acceptance-criteria greps pass without contradicting the code's actual (correct) behavior.

## Issues Encountered

- Local Docker Compose verification initially conflicted with an unrelated pre-existing container (`qc-app-db-1`) already bound to host port 5432 via `docker-compose.override.yml`'s dev port publish. Worked around by running verification with `-f docker-compose.yml` only (excluding the override file), which has no effect on inter-container communication (services address each other via Docker network DNS regardless of host port publishing) — no code or Compose file changes were needed to resolve this, it was purely a host-environment artifact of this session's verification run.

## User Setup Required

None — no external service configuration required. All verification (Docker build, full Compose stack up, superuser/non-superuser HTTP login flows, idempotent `bootstrap_storage` double-run, live bucket listing) was performed automatically inside disposable containers; test users and verification-only Docker volumes were deleted/removed afterward so no artifacts are left behind.

## Next Phase Readiness

- The Django admin is fully hardened per D-05/D-06: reachable only at `settings.ADMIN_URL`, gated to superusers at the login-form level, with `OwnedModelAdmin` ready for every later phase's owned-model admin registration to inherit verbatim (declare `owner_scoped_fk_fields`, done).
- SeaweedFS bucket bootstrap is fully automated via the `migrate` service's command chain — zero manual setup steps remain, and the fix ensures this holds even from a true cold start (Pitfall 9 closed for both the "forgot the step" and "raced the step" failure modes).
- `INFRA-01` is closer to being provable end-to-end: `migrate` (with `bootstrap_storage`) and `backend` (admin) both now confirmed reaching healthy/working state from a fresh Compose stack — the full 8-service cold-start proof point (`scripts/verify_cold_start.sh`) remains Plan 01-08's responsibility, but nothing in this plan's changes threatens it (verified the `migrate`→`backend` dependency chain still resolves correctly with the new `seaweedfs` dependency added).
- No blockers for downstream plans (01-06 test infrastructure, 01-07 auth backend, 01-08 cold-start phase gate).

---
*Phase: 01-infrastructure-multi-tenant-foundation*
*Completed: 2026-07-11*

## Self-Check: PASSED

All 10 created/modified files verified present on disk; both task commit hashes (`43715b2`, `70b9eb5`) verified present in git log. Admin superuser-gating, User/UserSettings admin registration, and bootstrap_storage idempotency were actually exercised (not just read) against a live Docker Compose stack — see Accomplishments for the full live-verification transcript.
