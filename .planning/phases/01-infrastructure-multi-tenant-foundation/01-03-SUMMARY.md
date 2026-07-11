---
phase: 01-infrastructure-multi-tenant-foundation
plan: 03
subsystem: auth
tags: [django, drf, celery, custom-user-model, postgresql, redis]

# Dependency graph
requires:
  - phase: 01-infrastructure-multi-tenant-foundation (Plan 01-01)
    provides: "docker-compose.yml base topology with build: { context: ./backend } references for migrate/backend/celery-worker/celery-beat"
  - phase: 01-infrastructure-multi-tenant-foundation (Plan 01-02)
    provides: "backend/Dockerfile (ARG BUILD_ENV selecting requirements/{base,dev,prod}.txt)"
provides:
  - "backend/requirements/{base,dev,prod}.txt with exact pinned versions from RESEARCH.md, including redis==5.2.1 (redis-py) for the Valkey-backed cache/Celery broker"
  - "backend/manage.py + config/ package: settings split base/dev/prod, AUTH_USER_MODEL='users.User' set before any migration exists, celery.py Celery app, urls.py stub (/healthz/ only), wsgi.py/asgi.py"
  - "apps/users/models.py: custom User (email USERNAME_FIELD, no username) + custom UserManager(BaseUserManager) with email-based create_user/create_superuser + UserSettings (default_currency/locale/calendar_pref/telegram_chat_id)"
  - "apps/users/migrations/0001_initial.py — generated (not hand-written) via manage.py makemigrations users, run inside the pinned Django 5.2.16 Docker image"
  - "apps/core registered as an empty Django app, ready for Plan 01-04's OwnedModel base class"
affects: [01-04-core-multi-tenancy-owned-model, 01-05-storage-admin-scoping, 01-06-test-infrastructure, 01-07-auth-backend, 01-08-cold-start-phase-gate]

# Tech tracking
tech-stack:
  added: ["django==5.2.16", "djangorestframework==3.17.1", "django-allauth[headless]==65.18.0", "djangorestframework-simplejwt==5.5.1", "django-celery-beat==2.9.0", "celery==5.6.3", "django-storages==1.14.6", "psycopg[binary]==3.3.4", "drf-spectacular==0.30.0", "django-filter==25.2", "boto3", "django-cors-headers", "argon2-cffi", "django-environ", "redis==5.2.1"]
  patterns: ["Custom AUTH_USER_MODEL established before any migration exists anywhere in the project", "Custom UserManager required whenever username is removed from AbstractUser", "base/dev/prod settings split via `from .base import *`", "Celery app instantiated in config/celery.py, imported from config/__init__.py so shared_task works project-wide"]

key-files:
  created:
    - backend/requirements/base.txt
    - backend/requirements/dev.txt
    - backend/requirements/prod.txt
    - backend/manage.py
    - backend/config/__init__.py
    - backend/config/settings/__init__.py
    - backend/config/settings/base.py
    - backend/config/settings/dev.py
    - backend/config/settings/prod.py
    - backend/config/celery.py
    - backend/config/urls.py
    - backend/config/wsgi.py
    - backend/config/asgi.py
    - backend/.gitignore
    - backend/apps/__init__.py
    - backend/apps/users/__init__.py
    - backend/apps/users/apps.py
    - backend/apps/users/models.py
    - backend/apps/users/migrations/__init__.py
    - backend/apps/users/migrations/0001_initial.py
    - backend/apps/core/__init__.py
    - backend/apps/core/apps.py
  modified: []

key-decisions:
  - "Generated apps/users/migrations/0001_initial.py by running `manage.py makemigrations users` inside the built backend Docker image (Django 5.2.16, the exact pinned version), not with the locally-installed Django 5.2.11, so the migration's dependency graph matches what the container will actually run"
  - "Live-verified (not just grepped) that the plan-checker's two blockers are genuinely fixed: built the backend Docker image, ran `manage.py migrate` against a throwaway sqlite DB inside the container, then called `User.objects.create_user(email=..., password=...)` and `create_superuser(email=..., password=...)` in a Django shell — both succeeded, confirming the custom UserManager works end-to-end, not merely that the class exists"
  - "Confirmed via `docker compose build migrate backend celery-worker celery-beat` that all four services now build successfully off backend/Dockerfile now that backend/requirements/*.txt exists — resolving the documented expected failure point from Plan 01-02's SUMMARY"

patterns-established:
  - "INSTALLED_APPS/MIDDLEWARE/settings shape in config/settings/base.py is locked exactly per the plan's <interfaces> block — Plans 01-04 (rest_framework/django_filter), 01-05 (ADMIN_URL/STORAGES), 01-07 (SIMPLE_JWT/ACCOUNT_*/EMAIL_*) all extend this file additively, not restructure it"
  - "config/urls.py deliberately stays a bare /healthz/ stub — admin/api/auth routes are added by later plans, never this one"

requirements-completed: [AUTH-05, INFRA-01]

# Metrics
duration: ~35min
completed: 2026-07-11
---

# Phase 1 Plan 03: Django Project Skeleton + Custom User Model Summary

**Django 5.2.16 project skeleton (base/dev/prod settings split, Celery app, /healthz/-only urls stub) plus a custom User model with a required custom UserManager — live-verified end-to-end inside the built backend Docker image (migrate + create_user/create_superuser both succeeded), closing both plan-checker blockers (UserManager and the missing redis pin) with real proof, not just grep matches.**

## Performance

- **Duration:** ~35 min
- **Started:** 2026-07-11T07:48:00Z (approx)
- **Completed:** 2026-07-11T07:59:49Z
- **Tasks:** 3 completed
- **Files modified:** 22 (all new)

## Accomplishments
- `backend/requirements/{base,dev,prod}.txt` pinned exactly per RESEARCH.md's Standard Stack table, including the plan-checker-flagged `redis==5.2.1` pin required by `CACHES["default"]`'s `RedisCache` backend and Celery's `redis://valkey:6379/0` broker/result-backend URLs
- `backend/manage.py` + `config/` package: `AUTH_USER_MODEL = "users.User"` set in `config/settings/base.py` before any migration exists anywhere in the project (per RESEARCH.md Open Question 3); `dev.py`/`prod.py` both extend `base.py` via `from .base import *`; `config/celery.py` creates `Celery("expenditure")` with the notifications/pricing queue-routing skeleton already wired; `config/urls.py` exposes only `/healthz/`
- `apps/users/models.py`: custom `User(AbstractUser)` with `username = None`, `email` as `USERNAME_FIELD`, and the plan-checker-mandated custom `UserManager(BaseUserManager)` whose `create_user`/`create_superuser` accept `email` (not `username`); `UserSettings` 1:1 model created alongside it
- `apps/core` registered as an empty Django app (`CoreConfig`), ready for Plan 01-04's `OwnedModel` base class
- **Actually built the backend Docker image** (`docker build ./backend --build-arg BUILD_ENV=dev`) and confirmed it succeeds now that `requirements/` exists — resolving the exact failure point Plan 01-02's SUMMARY documented as expected
- **Actually ran `manage.py makemigrations users` inside the container** (Django 5.2.16, the pinned version, not the locally-installed 5.2.11) so `apps/users/migrations/0001_initial.py`'s dependency graph matches what production/dev containers will use; re-ran `makemigrations users --check --dry-run` and confirmed exit 0 (no drift) both inside the container and locally
- **Actually tested `create_user()`/`create_superuser()` work**, not just grepped for the class definitions: ran `manage.py migrate` against a throwaway sqlite DB inside the built container, then in a Django shell called `User.objects.create_user(email="test@example.com", password="testpass123")` and `User.objects.create_superuser(email="admin@example.com", password="adminpass123")` — both succeeded, `check_password()` verified, `is_staff`/`is_superuser` correctly set on the superuser, confirming the plan-checker's exact concern (AbstractUser's inherited manager requiring a `username` positional arg) is genuinely resolved
- Confirmed via `docker compose build migrate backend celery-worker celery-beat` that all four Compose services building off `backend/Dockerfile` now succeed end-to-end

## Task Commits

Each task was committed atomically:

1. **Task 1: Pin backend/requirements/{base,dev,prod}.txt with exact verified versions** - `bc656c0` (feat)
2. **Task 2: Django project skeleton — manage.py, config/ package, settings split, celery.py, urls stub** - `dccc5e3` (feat)
3. **Task 3: Custom User + custom UserManager + UserSettings models, apps.core registered** - `9536fcc` (feat)

**Plan metadata:** (final commit hash recorded after this SUMMARY + STATE.md update)

## Files Created/Modified
- `backend/requirements/base.txt` - Pinned core stack (Django 5.2.16, DRF 3.17.1, allauth[headless] 65.18.0, SimpleJWT 5.5.1, celery 5.6.3, django-celery-beat 2.9.0, psycopg[binary] 3.3.4, redis 5.2.1, etc.)
- `backend/requirements/dev.txt` - Extends base.txt with pytest-django, factory_boy, httpx, ruff, django-stubs, mypy
- `backend/requirements/prod.txt` - Extends base.txt with gunicorn
- `backend/manage.py` - Defaults `DJANGO_SETTINGS_MODULE` to `config.settings.dev`
- `backend/config/__init__.py` - Imports celery app so `shared_task` works project-wide
- `backend/config/settings/base.py` - Shared settings: INSTALLED_APPS skeleton, AUTH_USER_MODEL, DATABASES/CACHES from env, PASSWORD_HASHERS (Argon2 first), CELERY_* queue-routing skeleton
- `backend/config/settings/dev.py` / `prod.py` - Both extend base.py, differ only in DEBUG/AUTH_COOKIE_SECURE/ALLOWED_HOSTS
- `backend/config/celery.py` - `Celery("expenditure")` app instance
- `backend/config/urls.py` - Stub with only `/healthz/`
- `backend/config/wsgi.py` / `asgi.py` - Standard entrypoints
- `backend/.gitignore` - Excludes `__pycache__/`, `*.pyc`, `.env`, `db.sqlite3`, `staticfiles/`
- `backend/apps/users/models.py` - Custom `User`/`UserManager`/`UserSettings`
- `backend/apps/users/apps.py` - `UsersConfig`
- `backend/apps/users/migrations/0001_initial.py` - Generated migration (User + UserSettings)
- `backend/apps/core/apps.py` - `CoreConfig` (empty app, no models yet)

## Decisions Made
- Regenerated the initial migration inside the built Docker image (Django 5.2.16) after an initial local-only attempt (Django 5.2.11) to guarantee the committed migration file exactly matches what the pinned container version will produce — deleted the locally-generated file before regenerating it via `docker run`.
- Used a throwaway sqlite database (bind-mounted only inside the container's `/tmp`) for the live `migrate` + `create_user`/`create_superuser` verification, rather than requiring a live Postgres connection — this proves the ORM/manager logic works without needing the full Compose stack up, and no test artifacts were left in the repo (verified via `git status --short` after each run).
- Confirmed `docker compose build migrate backend celery-worker celery-beat` all succeed now that `backend/requirements/*.txt` exists, closing out the documented expected-failure note from Plan 01-02's SUMMARY.

## Deviations from Plan

None - plan executed exactly as written. The `<interfaces>` block's corrected `UserManager` code and the `redis==5.2.1` pin (the plan-checker's two flagged blockers) were both implemented verbatim and additionally live-verified beyond what grep-based acceptance criteria alone would prove.

## Issues Encountered
- Local Django (5.2.11, globally installed on the host) differs from the pinned 5.2.16 used in the Docker image. The first `makemigrations users` run locally produced a migration header stamped with the wrong Django version; this was deleted and regenerated inside the actual pinned Docker image before committing, ensuring the committed migration matches the version the containers will run in production/dev.

## User Setup Required

None - no external service configuration required. All verification (docker build, migrate, create_user/create_superuser shell test) was performed automatically inside disposable containers; no host-level Python environment changes were made.

## Next Phase Readiness
- `backend/`, `celery-worker`, `celery-beat`, and `migrate` Compose services now all build successfully off `backend/Dockerfile` — the documented gap from Plan 01-02 is closed.
- `AUTH_USER_MODEL = "users.User"` is set and has its initial migration committed before any other migration references it, satisfying RESEARCH.md's Open Question 3 guidance to avoid ever retrofitting a custom user model after first migration.
- `apps.core` is registered and ready for Plan 01-04 to add `OwnedModel`/`OwnedQuerySet`/`OwnedManager`.
- Plan 01-08's full cold-start verification (`scripts/verify_cold_start.sh`) can now reasonably be expected to succeed once Plan 01-04 through 01-07 complete the remaining app logic (admin scoping, auth backend) — no blockers introduced by this plan.
- No blockers for downstream plans.

---
*Phase: 01-infrastructure-multi-tenant-foundation*
*Completed: 2026-07-11*

## Self-Check: PASSED

All 22 created files verified present on disk; all 3 task commit hashes (`bc656c0`, `dccc5e3`, `9536fcc`) verified present in git log.
