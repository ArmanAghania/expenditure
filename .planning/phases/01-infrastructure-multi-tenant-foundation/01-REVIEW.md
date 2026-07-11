---
phase: 01-infrastructure-multi-tenant-foundation
reviewed: 2026-07-11T00:00:00Z
depth: standard
files_reviewed: 58
files_reviewed_list:
  - .env.example
  - backend/.dockerignore
  - backend/.gitignore
  - backend/api/__init__.py
  - backend/api/urls.py
  - backend/apps/__init__.py
  - backend/apps/core/__init__.py
  - backend/apps/core/admin.py
  - backend/apps/core/apps.py
  - backend/apps/core/management/__init__.py
  - backend/apps/core/management/commands/__init__.py
  - backend/apps/core/management/commands/bootstrap_storage.py
  - backend/apps/core/migrations/__init__.py
  - backend/apps/core/migrations/0001_initial.py
  - backend/apps/core/models.py
  - backend/apps/core/permissions.py
  - backend/apps/core/serializers.py
  - backend/apps/core/tests/__init__.py
  - backend/apps/core/tests/test_isolation.py
  - backend/apps/core/viewsets.py
  - backend/apps/users/__init__.py
  - backend/apps/users/adapters.py
  - backend/apps/users/admin.py
  - backend/apps/users/apps.py
  - backend/apps/users/auth_views.py
  - backend/apps/users/migrations/__init__.py
  - backend/apps/users/models.py
  - backend/apps/users/tests/__init__.py
  - backend/apps/users/tests/factories.py
  - backend/apps/users/tests/test_login_logout.py
  - backend/apps/users/tests/test_password_reset.py
  - backend/apps/users/tests/test_signup.py
  - backend/apps/users/urls.py
  - backend/config/__init__.py
  - backend/config/asgi.py
  - backend/config/celery.py
  - backend/config/settings/__init__.py
  - backend/config/settings/base.py
  - backend/config/settings/dev.py
  - backend/config/settings/prod.py
  - backend/config/urls.py
  - backend/config/wsgi.py
  - backend/conftest.py
  - backend/Dockerfile
  - backend/manage.py
  - backend/pyproject.toml
  - backend/requirements/base.txt
  - backend/requirements/dev.txt
  - backend/requirements/prod.txt
  - docker-compose.override.yml
  - docker-compose.prod.yml
  - docker-compose.yml
  - docker/seaweedfs/s3.json
  - frontend/.dockerignore
  - frontend/Dockerfile
  - frontend/index.html
  - frontend/package.json
  - frontend/src/App.tsx
  - frontend/src/main.tsx
  - frontend/tsconfig.json
  - frontend/vite.config.ts
  - scripts/verify_cold_start.sh
findings:
  critical: 1
  warning: 5
  info: 2
  total: 8
status: issues_found
---

# Phase 01: Code Review Report

**Reviewed:** 2026-07-11T00:00:00Z
**Depth:** standard
**Files Reviewed:** 58
**Status:** issues_found

## Summary

The core multi-tenant isolation pattern (`OwnedQuerySet`/`OwnedManager`/`OwnedModel`/`OwnedModelViewSet`/`IsOwner`) is sound: `for_user()` fails closed for unauthenticated/`None` users, the viewset base makes scoping structurally hard to skip, `perform_create` forces `owner` server-side, the serializer marks `owner` read-only, and `test_isolation.py` correctly asserts 404-not-403 on cross-owner access by ID. The JWT/allauth session bridge (`auth_views.py`) is also correctly scoped: `CookieTokenRefreshView`/`IssueJWTFromSessionView` rely on `simplejwt`'s own empty `permission_classes`/`authentication_classes` on `TokenViewBase`, the refresh cookie is `httponly` + path-scoped to `/api/auth/`, and logout blacklists the refresh token.

The most serious issue is that the "prod" deployment path is non-functional as committed: nothing anywhere (`Dockerfile`, `docker-compose.prod.yml`, `.env.example`) ever sets `DJANGO_SETTINGS_MODULE=config.settings.prod`, so `config/wsgi.py`/`asgi.py`/`celery.py`'s hardcoded `setdefault(..., "config.settings.dev")` fallback is what actually runs even when the prod Compose overlay is used — meaning `DEBUG=True`, `ALLOWED_HOSTS=["*"]`, `HEADLESS_SERVE_SPECIFICATION=True`, and insecure cookies would all still be active. This directly contradicts the plan's own stated design (01-03-PLAN.md: "overridden by `DJANGO_SETTINGS_MODULE=config.settings.prod` env var in the prod Compose overlay"). Several secondary hardening gaps and reproducibility gaps (unpinned deps, no frontend lockfile, incomplete admin FK-scoping on the "add" path) round out the findings below.

## Critical Issues

### CR-01: Prod Compose overlay never actually activates `config.settings.prod` — "prod" boots with dev settings

**File:** `docker-compose.prod.yml:6-8`, `docker-compose.override.yml:15-17`, `backend/Dockerfile` (no `ENV DJANGO_SETTINGS_MODULE`), `backend/config/wsgi.py:5`, `backend/config/asgi.py:5`, `backend/config/celery.py:5`

**Issue:** `manage.py`, `wsgi.py`, `asgi.py`, and `celery.py` all do `os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")`. `setdefault` only takes effect when the env var is *not already set* — but `DJANGO_SETTINGS_MODULE` is never set anywhere in this repo outside of test tooling (`pyproject.toml`'s pytest config, which only applies to `pytest` runs). Neither `docker-compose.yml`, `docker-compose.override.yml`, `docker-compose.prod.yml`, `.env.example`, nor `backend/Dockerfile` ever export `DJANGO_SETTINGS_MODULE=config.settings.prod`. As a result, running `docker compose -f docker-compose.yml -f docker-compose.prod.yml up` still loads `config.settings.dev` for every service (`backend`, `celery-worker`, `celery-beat`, `migrate`) — `DEBUG` stays `True`, `ALLOWED_HOSTS` stays `["*"]` (from `dev.py`), `HEADLESS_SERVE_SPECIFICATION` stays `True` (exposing `/​_allauth/openapi.json`), and `AUTH_COOKIE_SECURE` stays `False`, all in what is meant to be the production configuration.

Compounding this, `docker-compose.prod.yml`/`docker-compose.override.yml` set `environment: { DEBUG: "False", AUTH_COOKIE_SECURE: "True" }` / `{ DEBUG: "True", AUTH_COOKIE_SECURE: "False" }` — these are plain OS environment variables. Neither `base.py`, `dev.py`, nor `prod.py` ever reads a `DEBUG` or `AUTH_COOKIE_SECURE` env var via `env()`/`env.bool()` — `DEBUG` and `AUTH_COOKIE_SECURE` are hardcoded Python literals in each settings module. So even independent of the `DJANGO_SETTINGS_MODULE` bug, these Compose `environment:` blocks are dead configuration that silently does nothing.

This was caught explicitly in the phase's own planning docs (`01-03-PLAN.md` line 303: "`manage.py` defaults `DJANGO_SETTINGS_MODULE` to `config.settings.dev` (overridden by `DJANGO_SETTINGS_MODULE=config.settings.prod` env var in the prod Compose overlay)") but the actual override was never implemented.

**Fix:**
```yaml
# docker-compose.prod.yml
services:
  backend:
    restart: unless-stopped
    environment:
      DJANGO_SETTINGS_MODULE: config.settings.prod

  celery-worker:
    restart: unless-stopped
    environment:
      DJANGO_SETTINGS_MODULE: config.settings.prod

  celery-beat:
    restart: unless-stopped
    environment:
      DJANGO_SETTINGS_MODULE: config.settings.prod
```
Also remove the now-redundant/dead `DEBUG`/`AUTH_COOKIE_SECURE` env entries from both `docker-compose.override.yml` and `docker-compose.prod.yml` (or, if kept for documentation purposes, actually wire `base.py` to read them via `env.bool(...)` so they aren't misleading no-ops). The `migrate` service in `docker-compose.yml` should also receive `DJANGO_SETTINGS_MODULE` from whichever overlay is active, since it currently has no way to run against prod settings either.

## Warnings

### WR-01: Prod settings omit Django's own session/CSRF cookie hardening

**File:** `backend/config/settings/prod.py:1-9`

**Issue:** `prod.py` sets the custom `AUTH_COOKIE_SECURE = True` (governing only the SimpleJWT refresh-token cookie) but never sets `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`, or `SECURE_SSL_REDIRECT`. Django's own `sessionid`/`csrftoken` cookies — which are exactly what `allauth`'s headless browser client and `IssueJWTFromSessionView`'s `SessionAuthentication` depend on — are left at Django's insecure defaults (`Secure` flag off) even under the "prod" settings module. An attacker on the same network path could capture the session cookie used to bootstrap the JWT pair.

**Fix:**
```python
# backend/config/settings/prod.py
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_SSL_REDIRECT = True
```

### WR-02: No safeguard against the insecure default `SECRET_KEY` reaching a real deployment

**File:** `backend/config/settings/base.py:9`, `backend/config/settings/prod.py`

**Issue:** `SECRET_KEY = env("SECRET_KEY", default="dev-insecure-secret-key-change-me")` silently falls back to a well-known, publicly-committed value if the `SECRET_KEY` env var is unset. `prod.py` does not assert/fail-closed against this default ever reaching a production run (e.g. via `django.core.exceptions.ImproperlyConfigured`). Combined with CR-01 (settings module itself not being switched), a real deployment could end up running with this exact known secret key, which is used to sign both Django's session/CSRF machinery and (by SimpleJWT's default `SIGNING_KEY = SECRET_KEY`) every access/refresh JWT.

**Fix:**
```python
# backend/config/settings/prod.py
from django.core.exceptions import ImproperlyConfigured

if SECRET_KEY == "dev-insecure-secret-key-change-me":
    raise ImproperlyConfigured("SECRET_KEY must be set via env var in production.")
```

### WR-03: `OwnedModelAdmin` only scopes cross-owner FK dropdowns on edit, never on create

**File:** `backend/apps/core/admin.py:37-44`

**Issue:** `formfield_for_foreignkey` only restricts `owner_scoped_fk_fields` querysets when `request.resolver_match.kwargs.get("object_id")` is present — i.e. only on the change/edit view of an *existing* object. On the "add" (create) admin view there is no `object_id`, so the FK dropdown for any `owner_scoped_fk_fields` entry is left completely unfiltered, showing every owner's rows. Since every later phase's owned-model admin (Account, Transaction, Cheque, etc., per this class's own docstring) is mandated to inherit this base and declare `owner_scoped_fk_fields`, this gap will proliferate: a superuser creating a new owned row via the admin "add" page can pick an FK target belonging to a *different* owner than the row being created, producing a cross-owner-inconsistent object that `OwnedQuerySet.for_user()` (which only filters on the model's own `owner` column) will not catch, since it isn't designed to validate relational consistency across FKs.

**Fix:** At minimum, document this as a known, enforced-by-process gap; better, add validation in `save_model`/`clean` that rejects a save when a scoped FK's `owner` doesn't match the object's own `owner`:
```python
def save_model(self, request, obj, form, change):
    for field_name in self.owner_scoped_fk_fields:
        related = getattr(obj, field_name, None)
        if related is not None and related.owner_id != obj.owner_id:
            raise ValidationError(f"{field_name} must belong to the same owner.")
    super().save_model(request, obj, form, change)
```

### WR-04: Unpinned dependencies in `requirements/base.txt` undermine reproducible cold starts

**File:** `backend/requirements/base.txt:11-14`

**Issue:** Every dependency in `base.txt` is pinned with `==` except `boto3`, `django-cors-headers`, `argon2-cffi`, and `django-environ`, which have no version constraint at all. A fresh `docker build` (e.g. `scripts/verify_cold_start.sh`'s explicit "cold start" contract) can silently pull different transitive/major versions of these packages over time, risking non-reproducible builds and surprise breakage — directly at odds with the careful version-pinning applied to every other package in the same file.

**Fix:**
```
boto3==1.40.x
django-cors-headers==4.x.x
argon2-cffi==23.x.x
django-environ==0.x.x
```
(pin to the actual versions currently resolved/tested).

### WR-05: Frontend has no lockfile, and the Dockerfile uses `npm install` instead of `npm ci`

**File:** `frontend/package.json`, `frontend/Dockerfile:6`

**Issue:** There is no `package-lock.json` (or any other lockfile) anywhere in `frontend/`, and every dependency in `package.json` uses a caret range (`^19.0.0`, `^6.0.0`, etc.). `frontend/Dockerfile` runs `npm install` rather than `npm ci`. Without a committed lockfile, `npm install` resolves and can install different transitive dependency versions on every image build, making the frontend build fully non-reproducible — again in tension with this phase's cold-start reproducibility goal (`INFRA-01`, verified today only for the backend/infra services).

**Fix:** Run `npm install` locally once to generate `package-lock.json`, commit it, and switch the Dockerfile to:
```dockerfile
COPY package*.json ./
RUN npm ci
```

## Info

### IN-01: The "non-default" `ADMIN_URL` obscurity value is itself committed to source control

**File:** `backend/config/settings/base.py:16`, `.env.example:13`

**Issue:** `ADMIN_URL` defaults to the literal, hardcoded value `"internal-admin-x7q2/"` in `base.py`, and the exact same value is also shown (commented out) in `.env.example`. Since the entire point of moving the admin off `/admin/` (per `apps/core/admin.py`'s own docstring, citing PITFALLS.md's "single most dangerous multi-tenant data-leak vector") is obscurity-as-defense-in-depth, publishing the real default path in a version-controlled file available to anyone with repo access defeats that obscurity for any deployment that forgets to override `ADMIN_URL` via a real `.env`.

**Fix:** Keep the pattern, but make the default itself obviously unusable in a shared repo (e.g. `default=None` with a startup check requiring `ADMIN_URL` to be explicitly set outside of `dev.py`), or add an explicit comment/reminder that every real deployment must override this value.

### IN-02: `gunicorn` runs with implicit single-worker defaults

**File:** `backend/Dockerfile:24`, `docker-compose.yml:73`

**Issue:** Both the Dockerfile's `CMD` and the `backend` service's Compose `command` invoke `gunicorn config.wsgi:application --bind 0.0.0.0:8000` with no `--workers`/`--timeout`/`--worker-class` flags, so gunicorn runs its single-worker synchronous default. Out of scope for this review (performance), but worth a forward-looking note given `docker-compose.prod.yml` exists specifically to represent the eventual real deployment shape.

**Fix:** Add explicit `--workers`/`--timeout` tuning to the prod Compose command when prod deployment is actually activated.

---

_Reviewed: 2026-07-11T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
