---
phase: 01-infrastructure-multi-tenant-foundation
fixed_at: 2026-07-11T17:34:37Z
review_path: .planning/phases/01-infrastructure-multi-tenant-foundation/01-REVIEW.md
iteration: 1
findings_in_scope: 8
fixed: 8
skipped: 0
status: all_fixed
---

# Phase 01: Code Review Fix Report

**Fixed at:** 2026-07-11T17:34:37Z
**Source review:** .planning/phases/01-infrastructure-multi-tenant-foundation/01-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 8 (1 critical, 5 warnings, 2 info — fix_scope: all)
- Fixed: 8
- Skipped: 0

## Fixed Issues

### CR-01: Prod Compose overlay never actually activates `config.settings.prod`

**Files modified:** `docker-compose.override.yml`, `docker-compose.prod.yml`
**Commit:** c892479
**Applied fix:** Added `DJANGO_SETTINGS_MODULE: config.settings.prod` to `backend`,
`celery-worker`, `celery-beat`, and `migrate` in `docker-compose.prod.yml`; added
`DJANGO_SETTINGS_MODULE: config.settings.dev` to `backend` in
`docker-compose.override.yml` for explicit symmetry. Removed the dead
`DEBUG`/`AUTH_COOKIE_SECURE` Compose `environment:` entries from both files since
neither was ever actually read via `env()`/`env.bool()` by any settings module —
they were pure no-ops.

**Live verification:** Brought up the full stack with
`docker compose -f docker-compose.yml -f docker-compose.prod.yml up` (db, valkey,
seaweedfs, mailpit, migrate, backend, celery-worker, celery-beat). Confirmed inside
the running `backend` container: `os.environ["DJANGO_SETTINGS_MODULE"] ==
"config.settings.prod"`, `settings.DEBUG == False`, `settings.ALLOWED_HOSTS ==
["localhost", "127.0.0.1", "backend"]` (prod-safe, not dev's `["*"]`),
`settings.HEADLESS_SERVE_SPECIFICATION` not set (dev-only). Also confirmed
`celery-worker`/`celery-beat` both report `DJANGO_SETTINGS_MODULE=config.settings.prod`.

### WR-01: Prod settings omit Django's own session/CSRF cookie hardening

**Files modified:** `backend/config/settings/prod.py`
**Commit:** 622b89a
**Applied fix:** Added `SESSION_COOKIE_SECURE = True`, `CSRF_COOKIE_SECURE = True`,
`SECURE_SSL_REDIRECT = True` to `prod.py`.

**Live verification:** Under `DJANGO_SETTINGS_MODULE=config.settings.prod`, confirmed
`settings.SESSION_COOKIE_SECURE == True`, `settings.CSRF_COOKIE_SECURE == True`,
`settings.SECURE_SSL_REDIRECT == True`.

### WR-02: No safeguard against the insecure default `SECRET_KEY` reaching a real deployment

**Files modified:** `backend/config/settings/prod.py`
**Commit:** ca884d6
**Applied fix:** Added a fail-closed check at the top of `prod.py` that raises
`django.core.exceptions.ImproperlyConfigured` if `SECRET_KEY` still equals the
committed dev default (`"dev-insecure-secret-key-change-me"`).

**Live verification:** Running the backend container under
`DJANGO_SETTINGS_MODULE=config.settings.prod` with no `SECRET_KEY` override raises
`ImproperlyConfigured: "SECRET_KEY must be set via env var in production."` at
settings-import time; providing a real `SECRET_KEY` value lets settings import cleanly.

### WR-03: `OwnedModelAdmin` only scopes cross-owner FK dropdowns on edit, never on create

**Files modified:** `backend/apps/core/admin.py`
**Commit:** c4becc7
**Applied fix:** Added a `save_model` override (per the review's suggested fix) that
unconditionally rejects — on both the add and edit admin views — any save where an
`owner_scoped_fk_fields` relation's owner does not match the object's own owner,
raising `django.core.exceptions.ValidationError`. `formfield_for_foreignkey`'s
existing edit-view queryset scoping was left in place as the first-layer UX
convenience; `save_model` is now the unconditional second layer that also covers the
add-view gap the review flagged (there is no existing object at widget-render time
on "add", so `formfield_for_foreignkey` alone can never close that gap).

**Verification:** Full backend test suite (`docker compose run backend pytest`)
passes 12/12 with this change in place alongside all other Phase 1 fixes.

### WR-04: Unpinned dependencies in `requirements/base.txt` undermine reproducible cold starts

**Files modified:** `backend/requirements/base.txt`
**Commit:** 15054f1
**Applied fix:** Pinned `boto3`, `django-cors-headers`, `argon2-cffi`, and
`django-environ` to the exact versions resolved inside the actual built Docker image
(confirmed via `pip freeze` inside the container before pinning):
`boto3==1.43.46`, `django-cors-headers==4.9.0`, `argon2-cffi==25.1.0`,
`django-environ==0.14.0`.

**Verification:** Rebuilt the backend image from scratch against the pinned
requirements file (both `requirements/dev.txt`-based and `requirements/prod.txt`-based
builds) and ran the full backend test suite — 12/12 passed. Also did a full
`docker compose -f docker-compose.yml -f docker-compose.prod.yml build`, which
succeeded and resolved to the exact same pinned versions.

### WR-05: Frontend has no lockfile, and the Dockerfile uses `npm install` instead of `npm ci`

**Files modified:** `frontend/package-lock.json` (new file), `frontend/Dockerfile`
**Commit:** f7332c0
**Applied fix:** Generated `frontend/package-lock.json` via a disposable
`node:22-alpine` container (`npm install --package-lock-only`, since npm isn't
available on the host) and committed it. Switched `frontend/Dockerfile`'s `RUN npm
install` to `RUN npm ci`.

**Verification:** `docker compose build frontend` with the new Dockerfile succeeds
against the committed lockfile (`npm ci` reports "added 69 packages... found 0
vulnerabilities").

### IN-01: The "non-default" `ADMIN_URL` obscurity value is itself committed to source control

**Files modified:** `backend/config/settings/base.py`, `backend/config/settings/dev.py`,
`backend/config/settings/prod.py`, `.env.example`
**Commit:** 157f418
**Applied fix:** Removed the literal default from `base.py` entirely
(`ADMIN_URL = env("ADMIN_URL", default=None)`). `dev.py` now supplies its own
differently-named, clearly-labeled dev-only convenience fallback
(`"internal-admin-x7q2-dev-only/"`) so local cold starts still work without any
`.env` changes. `prod.py` raises `ImproperlyConfigured` if `ADMIN_URL` is left unset,
rather than ever silently falling back to a value that has appeared in this repo.
Updated `.env.example`'s comment to stop showing the literal default value and
instead instruct real deployments to pick their own private path.

**Live verification:** `DJANGO_SETTINGS_MODULE=config.settings.prod` with no
`ADMIN_URL` set raises `ImproperlyConfigured` at settings-import time; setting
`ADMIN_URL` lets it through with the given value (confirmed `settings.ADMIN_URL`
equals the injected value, e.g. `final-verify-admin-path/`, in the full end-to-end
prod-overlay run). `DJANGO_SETTINGS_MODULE=config.settings.dev` with no `ADMIN_URL`
set falls back to the dev-only literal as expected.

### IN-02: `gunicorn` runs with implicit single-worker defaults

**Files modified:** `docker-compose.prod.yml`
**Commit:** 2b57ac8
**Applied fix:** Added an explicit `command:` override for the `backend` service in
`docker-compose.prod.yml`: `gunicorn config.wsgi:application --bind 0.0.0.0:8000
--workers 4 --timeout 60`. Scoped to the prod overlay only, since that's the only
path where prod settings genuinely apply now that CR-01 is fixed — the dev/base
command is left untouched.

**Live verification:** In the full end-to-end prod-overlay run, `docker compose top
backend` shows 4 running gunicorn worker processes, each with
`--workers 4 --timeout 60` in the command line.

## Skipped Issues

None — all 8 in-scope findings (1 critical, 5 warnings, 2 info) were fixed.

---

_Fixed: 2026-07-11T17:34:37Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
