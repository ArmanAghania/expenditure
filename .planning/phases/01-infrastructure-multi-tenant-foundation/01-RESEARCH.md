# Phase 1: Infrastructure & Multi-Tenant Foundation - Research

**Researched:** 2026-07-11
**Domain:** Docker Compose service topology + cold-start reliability; django-allauth headless + DRF SimpleJWT auth wiring; row-level multi-tenant enforcement (model/manager/viewset/admin layers); Mailpit/SMTP email delivery; SeaweedFS object storage bootstrap
**Confidence:** HIGH for Docker Compose health-check/dependency patterns, Decimal/OwnedModel patterns, and version numbers (verified against PyPI); MEDIUM for the exact allauth-headless↔SimpleJWT bridging pattern (no single canonical source demonstrates this precise combination — synthesized from official allauth docs + community JWT-cookie patterns); MEDIUM-LOW for exact SeaweedFS S3 identity-config JSON schema (partially verified)

## Summary

Phase 1 has five concrete deliverables backed by well-trodden (if not always perfectly pre-packaged) patterns: (1) a Docker Compose base+override+prod file trio with real `service_healthy`/`service_completed_successfully` gating so a cold `docker compose up` reaches "all healthy" deterministically, including a one-off `migrate` service that runs Django migrations *before* `celery-beat`/`celery-worker` start (django-celery-beat's `DatabaseScheduler` needs its tables to exist); (2) `django-allauth` 65.18 in **headless "browser" client** mode (session-cookie + CSRF — the pattern used by allauth's own official React SPA example) purely for the signup/login/logout/password-reset/email-verification handshake, bridged into `djangorestframework-simplejwt` 5.5.1 via a small custom endpoint that mints the JWT pair immediately after allauth reports the user fully authenticated — **allauth's own built-in JWT token strategy is a distinct, incompatible alternative that does not support httpOnly cookies and should NOT be used**, since the project's locked stack decision is SimpleJWT + httpOnly refresh cookie; (3) an `OwnedModel` abstract base + `OwnedQuerySet.for_user()` + a mandatory `OwnedModelViewSet` base class that every domain viewset must subclass, making owner-scoping structurally hard to forget rather than an easily-missed `.filter()` call; (4) a superuser-only, non-default-path Django admin (`AdminSite` subclass overriding `has_permission`) plus an `OwnedModelAdmin` base that scopes foreign-key dropdowns to prevent cross-owner mix-ups even though the admin operator is a trusted superuser; (5) Mailpit for dev email (with a documented `mailpit readyz` health-check binary) and fully env-var-driven `EMAIL_BACKEND`/`EMAIL_HOST`/`EMAIL_PORT` settings so swapping in a real SMTP provider later is a config-only change.

The single highest-uncertainty area is the exact request/response shape of allauth's headless JSON envelope and precisely how `ACCOUNT_EMAIL_VERIFICATION="mandatory"` surfaces a "verify your email before you can log in" state to a headless client (confirmed to exist and block login, but the exact HTTP status/body shape was not independently re-verified via a live instance this session — treat as MEDIUM confidence, verify against `HEADLESS_SERVE_SPECIFICATION`'s generated OpenAPI doc at implementation time, which is trivial to enable and inspect). SeaweedFS's S3-identity config file schema is likewise a synthesis from partial docs and should be verified against the actual `weed s3 -h` / `-s3.config` flag output when the container is first run, not assumed from this document alone.

**Primary recommendation:** Build Phase 1 exactly as a foundation phase — no feature UI beyond what's needed to prove signup/login/logout/reset/isolation work end-to-end (Phase 1 has no `UI hint: yes` marker in ROADMAP.md, unlike Phases 2/3/4/10/11; verify auth flows via API client / integration tests, and stand up only a bare health-checked Vite/React placeholder container so `docker compose up` satisfies INFRA-01's "Django, React, PostgreSQL, Valkey, Celery, object storage all reporting healthy" success criterion — full auth *screens* belong to Phase 2+ once RTL/i18n exists).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| User signup / email verification / password reset | API / Backend (django-allauth headless) | Frontend Server — none (SPA, no SSR) | Account lifecycle logic (token generation, email dispatch, expiry) must live server-side; a thin frontend only renders forms and calls the headless JSON API. |
| Login session → JWT issuance | API / Backend (custom bridge view) | Browser (stores access token in memory) | JWT minting requires server-side signing key access; the browser only ever holds the short-lived access token in JS memory, never persists it. |
| Refresh token storage | Browser (httpOnly cookie, JS-invisible) | API / Backend (sets/reads/rotates/blacklists the cookie) | httpOnly cookies are the standard XSS-mitigation for refresh tokens; the browser tier "owns" the cookie only in the sense of transporting it — it can never read or write its value directly. |
| Row-level data isolation (owner scoping) | API / Backend (DRF viewset + manager) | Database (FK constraint as backstop, not primary enforcement) | Enforcement must happen before a query ever reaches Postgres — a scoped `QuerySet`/`get_queryset()` is the correct layer; Postgres FK/NOT NULL constraints only prevent orphaned rows, not cross-owner reads. |
| Django admin access & scoping | API / Backend (Django admin app) | — | Admin is server-rendered, not part of the SPA; superuser-gating and FK-dropdown scoping are pure backend concerns (custom `AdminSite`/`ModelAdmin`). |
| Object storage (SeaweedFS) bootstrap | Database / Storage tier | API / Backend (bucket-creation bootstrap script) | SeaweedFS is infrastructure or storage tier; Django only talks to it through `django-storages`' S3 client — no business logic lives in the storage tier itself. |
| Outbound email (Mailpit / SMTP) | API / Backend (Django email backend) | CDN/Static — none | Dev/prod SMTP relay is purely a backend integration; Mailpit itself is a dev-only sink, not part of the runtime app boundary. |
| Docker Compose orchestration / health gating | Infrastructure (Compose file, not app code) | — | Health checks and `depends_on` conditions are deployment-topology concerns, not application-tier responsibilities — but they directly gate whether the API/Backend tier can even start correctly. |

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Django | 5.2.16 (5.2.x LTS line; do not use 6.0.7) [VERIFIED: pypi.org/pypi/django/json — latest 5.2.x release] | Backend framework | LTS, supported to Apr 2028; project-level stack decision already locked in STACK.md. |
| djangorestframework | 3.17.1 [VERIFIED: pypi.org/pypi/djangorestframework/json] | API layer | Locked stack decision; mature permission/queryset-scoping ecosystem. |
| django-allauth | 65.18.0, released 2026-05-29 [VERIFIED: pypi.org/pypi/django-allauth/json + docs.allauth.org release notes] | Account lifecycle (signup, email verification, password reset) | Headless mode is purpose-built for SPA clients; officially confirmed to support Django 5.2 and 6.0. |
| djangorestframework-simplejwt | 5.5.1 [VERIFIED: pypi.org/pypi/djangorestframework-simplejwt/json] | JWT issuance/refresh for the actual DRF API (not the allauth handshake) | Locked stack decision; supports Django 4.2+, DRF 3.14+. |
| PostgreSQL | 17.x | Primary datastore | Locked stack decision. |
| valkey/valkey | 8.1.x | Cache + Celery broker | Locked stack decision (Valkey, not Redis — licensing). |
| celery | 5.6.3 [VERIFIED: pypi.org/pypi/celery/json] | Background jobs (worker + beat present from Phase 1, even with minimal task load) | Fixed constraint. |
| django-celery-beat | 2.9.0 [VERIFIED: pypi.org/pypi/django-celery-beat/json] (STACK.md said 2.7.x — bump to 2.9.0, current) | DB-backed periodic schedule | `DatabaseScheduler` requires its own migrations to exist before `celery beat` starts — see Pitfall below. |
| chrislusf/seaweedfs (Docker image) | verify current tag at implementation time (`weed server -s3` all-in-one mode recommended for Phase 1 dev) [CITED: github.com/seaweedfs/seaweedfs wiki + official docker-compose examples] | S3-compatible object storage | Locked stack decision; use the single-process `server` command, not the split master/volume/filer/s3/webdav 6-service topology, to minimize cold-start coordination surface for local dev (see Pitfall 9 in PITFALLS.md — SeaweedFS's multi-process bootstrap is explicitly flagged as a cold-start risk). |
| axllent/mailpit | pin a specific tag (e.g. `v1.22.x` — verify current at implementation time) [CITED: mailpit.axllent.org/docs/install/docker] | Dev email capture | Ships a built-in `mailpit readyz` health-check subcommand — use it directly, don't hand-roll an HTTP probe. |
| django-storages | 1.14.6 [VERIFIED: pypi.org/pypi/django-storages/json] | S3-compatible file storage backend | Use the current `storages.backends.s3.S3Storage` class name (the `S3Boto3Storage` name still works as an alias but is the older name). |
| boto3 | current (pin at install time; version drifts frequently) | S3 client under django-storages | No fixed version needed beyond "current" per STACK.md's own guidance. |
| psycopg | 3.3.4, `psycopg[binary]` for Docker images [VERIFIED: pypi.org/pypi/psycopg/json] | PostgreSQL driver | Avoids needing build tools in the container image. |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| drf-spectacular | 0.30.0 [VERIFIED: pypi.org/pypi/drf-spectacular/json] | OpenAPI schema generation | Add from Phase 1 so every subsequent phase's endpoints are documented/typed from day one. |
| django-filter | 25.2 [VERIFIED: pypi.org/pypi/django-filter/json] | Queryset filtering | Not strictly needed for Phase 1's auth endpoints, but wire the dependency in now since Phase 3+ needs it immediately. |
| argon2-cffi | current | Stronger password hasher than Django's default PBKDF2 | Add `django.contrib.auth.hashers.Argon2PasswordHasher` as the first entry in `PASSWORD_HASHERS` — a one-line hardening change with no downside, relevant since this is a financial app. `[ASSUMED]` — not verified this session, but this is standard, widely-documented Django guidance. |
| corsheaders (django-cors-headers) | current | CORS handling for the SPA↔API split (needed even same-origin in dev if Vite dev server runs on a different port than Django) | Required the moment frontend (Vite, e.g. `:5173`) and backend (Django, e.g. `:8000`) run as separate Compose services — `CORS_ALLOW_CREDENTIALS=True` + explicit `CORS_ALLOWED_ORIGINS` (never `*`) so cookies (session/CSRF/refresh) are actually sent cross-port. `[ASSUMED]` — standard practice, not independently re-verified this session. |
| pytest-django + factory_boy | current | Test infrastructure | Needed immediately for the two-user isolation test and auth flow tests (see Validation Architecture). |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| allauth headless "browser" client (session+CSRF) bridged to SimpleJWT | allauth headless "app" client (`X-Session-Token` header, no cookies) | Avoids CSRF entirely for the handshake, but is less-demonstrated for a same-site SPA (allauth's own official example app uses the browser client) and still requires the same custom JWT-bridge step; revisit if CSRF handling proves annoying in practice. |
| allauth headless "browser" client bridged to SimpleJWT | allauth's own native JWT token strategy (`HEADLESS_TOKEN_STRATEGY` = JWT) | Simpler (no bridge view needed) but tokens are returned in the JSON response body only — no documented httpOnly cookie support — directly conflicts with the project's locked "refresh token must be httpOnly, never readable by JS" decision. Not viable given that constraint. |
| SeaweedFS single-process `server -s3` mode | Full master+volume+filer+s3(+webdav) 5-6 service topology | Full topology is what SeaweedFS's own official `docker/seaweedfs-compose.yml` demonstrates and is more representative of a "real" deployment, but multiplies cold-start coordination surface — acceptable to defer to a later hardening phase once storage needs actually grow past a single dev node. |
| Custom `OwnedModelViewSet` base class | `django-scopes` (thread-local scope enforcement library) | `django-scopes` enforces scoping even more strongly (raises if a query is made without an active scope) but is an additional dependency with its own learning curve; the custom base-viewset approach documented here achieves the same practical guarantee (can't-forget-to-scope) using only DRF's own extension points, at zero extra dependency cost. Revisit `django-scopes` only if the custom pattern proves leaky in practice. |

**Installation:**
```bash
pip install "django==5.2.*" "djangorestframework==3.17.*" drf-spectacular django-filter
pip install "django-allauth[headless]==65.18.*"
pip install "djangorestframework-simplejwt==5.5.*"
pip install celery==5.6.* "django-celery-beat==2.9.*"
pip install django-storages boto3
pip install "psycopg[binary]==3.3.*"
pip install django-cors-headers argon2-cffi

# Dev
pip install ruff mypy django-stubs pytest-django factory_boy
```

**Version verification:** All core versions above were confirmed against the PyPI JSON API on 2026-07-11 (`pypi.org/pypi/<pkg>/json`). Re-verify at actual implementation time if more than a few weeks pass, since `django-allauth` and `django-celery-beat` both ship frequent minor releases.

## Architecture Patterns

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│  Browser (React SPA, Vite dev server in Phase 1 — placeholder only) │
│    - holds JWT access token in memory only (never localStorage)      │
│    - httpOnly refresh_token cookie (JS cannot read it)                │
│    - csrftoken cookie (readable by JS, sent back as X-CSRFToken       │
│      header — used ONLY for calls to /_allauth/browser/* )            │
└───────────────┬───────────────────────────────┬───────────────────────┘
                │ 1. POST /_allauth/browser/v1/  │ 3. Bearer <access>
                │    auth/{signup,login,...}     │    to /api/*
                │    (session cookie + CSRF)     │    (JWTAuthentication)
                ▼                                 ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Django + DRF (backend container)                  │
│  ┌──────────────────────┐   2. POST /api/auth/token/                │
│  │ allauth.headless      │───────────────►┌─────────────────────┐   │
│  │ (browser client)      │  (IsAuthenticated  │ IssueJWTFromSession │   │
│  │ - signup/login/logout │   via allauth's    │ View (custom)       │   │
│  │ - email verify         │   session cookie)  │ → mints SimpleJWT   │   │
│  │ - password reset        │                   │   access+refresh    │   │
│  └──────────────────────┘                     │ → sets refresh as   │   │
│                                                 │   httpOnly cookie   │   │
│                                                 └─────────────────────┘   │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │ OwnedModelViewSet (base class ALL domain viewsets inherit)     │  │
│  │  get_queryset() → qs.for_user(request.user)                    │  │
│  │  perform_create() → serializer.save(owner=request.user)        │  │
│  │  permission_classes = [IsAuthenticated, IsOwner]                │  │
│  └───────────────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────┐   ┌──────────────────────────────┐   │
│  │ Django admin (superuser-   │   │ Email: django.core.mail →    │   │
│  │ only AdminSite subclass,   │   │ SMTP backend → Mailpit (dev) │   │
│  │ non-default URL path,      │   │ or real SMTP (prod, env-var  │   │
│  │ OwnedModelAdmin FK scoping)│   │ driven)                       │   │
│  └───────────────────────────┘   └──────────────────────────────┘   │
└───────────┬────────────────────────────────┬─────────────────────────┘
            │ ORM                             │ boto3 (S3 API)
┌───────────▼───────────────┐   ┌─────────────▼──────────────────────┐
│ PostgreSQL                 │   │ SeaweedFS (weed server -s3, single │
│ - owner-scoped tables      │   │ process: master+volume+filer+s3)   │
│ - django_celery_beat_*     │   │ - bucket bootstrapped by an        │
│   tables (created by       │   │   idempotent management command    │
│   `migrate` one-off service│   │   run before backend starts        │
│   BEFORE beat/worker start)│   └────────────────────────────────────┘
└─────────────────────────────┘
┌─────────────────────────────────────────────────────────────────────┐
│ Valkey (Celery broker/result backend) ←→ celery-worker, celery-beat  │
│ (beat uses django_celery_beat.schedulers:DatabaseScheduler)          │
└─────────────────────────────────────────────────────────────────────┘
```

### Recommended Project Structure

```
backend/
├── config/
│   ├── settings/
│   │   ├── base.py
│   │   ├── dev.py            # imports base, DEBUG=True, relaxed cookie Secure flag
│   │   └── prod.py           # imports base, Secure cookies, no bind-mount assumptions
│   ├── celery.py
│   └── urls.py               # mounts admin (non-default path), _allauth/, api/
├── apps/
│   ├── core/
│   │   ├── models.py          # OwnedModel, OwnedQuerySet, OwnedManager
│   │   ├── permissions.py     # IsOwner
│   │   ├── viewsets.py        # OwnedModelViewSet
│   │   └── admin.py           # OwnedModelAdmin, SuperuserAdminSite
│   ├── users/
│   │   ├── models.py          # custom User (email as USERNAME_FIELD) if not using default
│   │   ├── auth_views.py      # IssueJWTFromSessionView, CookieTokenRefreshView, LogoutView
│   │   └── tests/
│   │       ├── test_signup.py
│   │       ├── test_login_logout.py
│   │       ├── test_password_reset.py
│   │       └── test_cross_user_isolation.py
│   └── ... (later apps)
├── scripts/
│   └── bootstrap_storage.py   # management command: idempotent SeaweedFS bucket creation
└── manage.py

frontend/
└── src/  (Phase 1: minimal Vite/React placeholder only — health-checked, no auth screens yet)

docker-compose.yml             # base: all services + healthchecks
docker-compose.override.yml    # dev: bind mounts, runserver/vite dev server, exposed ports
docker-compose.prod.yml        # prod overlay: gunicorn, restart policies, no bind mounts
docker/
└── seaweedfs/
    └── s3.json                # S3 identity/credentials config for weed server -s3.config=
```

### Pattern 1: Docker Compose cold-start reliability via health-gated dependencies

**What:** Every stateful service gets a real readiness healthcheck; every dependent service uses `depends_on: { condition: service_healthy }` (not bare `depends_on`); Django migrations run in a dedicated one-off `migrate` service that `celery-worker`/`celery-beat`/`backend` all wait on via `condition: service_completed_successfully`.

**When to use:** Always, for this project — Pitfall 9 (PITFALLS.md) explicitly names Compose cold-start races as a common, easy-to-miss failure mode that "works on warm restart, fails on cold start."

**Example:**
```yaml
# docker-compose.yml (base)
services:
  db:
    image: postgres:17-alpine
    environment:
      POSTGRES_DB: ${POSTGRES_DB:-expenditure}
      POSTGRES_USER: ${POSTGRES_USER:-expenditure}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?POSTGRES_PASSWORD must be set}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-expenditure} -d ${POSTGRES_DB:-expenditure}"]
      interval: 5s
      timeout: 5s
      retries: 10
      start_period: 5s

  valkey:
    image: valkey/valkey:8.1-alpine
    volumes:
      - valkey_data:/data
    healthcheck:
      test: ["CMD", "valkey-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 10

  seaweedfs:
    image: chrislusf/seaweedfs:latest   # pin an exact tag at implementation time
    command: >
      server -s3 -dir=/data -ip.bind=0.0.0.0
      -master.volumeSizeLimitMB=1024
      -s3.config=/etc/seaweedfs/s3.json
    volumes:
      - seaweedfs_data:/data
      - ./docker/seaweedfs/s3.json:/etc/seaweedfs/s3.json:ro
    healthcheck:
      # /cluster/status is the master's documented health/status endpoint
      test: ["CMD", "wget", "--spider", "-q", "http://localhost:9333/cluster/status"]
      interval: 5s
      timeout: 5s
      retries: 15
      start_period: 10s

  mailpit:
    image: axllent/mailpit:latest   # pin an exact tag at implementation time
    volumes:
      - mailpit_data:/data
    environment:
      MP_DATABASE: /data/mailpit.db
    healthcheck:
      # mailpit ships a built-in readiness subcommand — use it directly
      test: ["CMD", "/mailpit", "readyz"]
      interval: 5s
      timeout: 5s
      retries: 10
      start_period: 5s

  migrate:
    build: { context: ./backend }
    command: ["python", "manage.py", "migrate", "--noinput"]
    env_file: .env
    depends_on:
      db: { condition: service_healthy }
      valkey: { condition: service_healthy }
    restart: "no"

  backend:
    build: { context: ./backend }
    command: ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000"]
    env_file: .env
    depends_on:
      db: { condition: service_healthy }
      valkey: { condition: service_healthy }
      seaweedfs: { condition: service_healthy }
      mailpit: { condition: service_healthy }
      migrate: { condition: service_completed_successfully }
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8000/healthz/')"]
      interval: 10s
      timeout: 5s
      retries: 10
      start_period: 15s

  celery-worker:
    build: { context: ./backend }
    command: ["celery", "-A", "config", "worker", "-l", "info"]
    env_file: .env
    depends_on:
      db: { condition: service_healthy }
      valkey: { condition: service_healthy }
      migrate: { condition: service_completed_successfully }

  celery-beat:
    build: { context: ./backend }
    command: ["celery", "-A", "config", "beat", "-l", "info",
              "--scheduler", "django_celery_beat.schedulers:DatabaseScheduler"]
    env_file: .env
    depends_on:
      db: { condition: service_healthy }
      valkey: { condition: service_healthy }
      migrate: { condition: service_completed_successfully }

volumes:
  postgres_data:
  valkey_data:
  seaweedfs_data:
  mailpit_data:
```
`[VERIFIED: Docker Compose official multi-file/health-check behavior — docker compose v5.0.1 confirmed installed in this environment and supports service_healthy/service_completed_successfully conditions]`

```yaml
# docker-compose.override.yml (dev — auto-loaded)
services:
  backend:
    command: ["python", "manage.py", "runserver", "0.0.0.0:8000"]
    volumes: ["./backend:/app"]
    environment: { DEBUG: "True", AUTH_COOKIE_SECURE: "False" }
    ports: ["8000:8000"]
  celery-worker:
    volumes: ["./backend:/app"]
  celery-beat:
    volumes: ["./backend:/app"]
  db:
    ports: ["5432:5432"]
  mailpit:
    ports: ["8025:8025", "1025:1025"]
  frontend:
    build: { context: ./frontend }
    command: ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
    volumes: ["./frontend:/app", "/app/node_modules"]
    ports: ["5173:5173"]
    healthcheck:
      test: ["CMD", "wget", "--spider", "-q", "http://localhost:5173/"]
      interval: 5s
      retries: 10
```

```yaml
# docker-compose.prod.yml (explicit -f overlay, unused today per D-03/D-04 but present)
services:
  backend:
    restart: unless-stopped
    environment: { DEBUG: "False", AUTH_COOKIE_SECURE: "True" }
  celery-worker: { restart: unless-stopped }
  celery-beat: { restart: unless-stopped }
  db: { restart: unless-stopped }
  valkey: { restart: unless-stopped }
  seaweedfs: { restart: unless-stopped }
  # mailpit is intentionally NOT included in prod — EMAIL_* env vars point at a real
  # SMTP relay instead (see Pattern 5).
```

### Pattern 2: django-allauth headless (browser client) bridged to SimpleJWT

**What:** allauth's headless "browser" client (session cookie + CSRF) handles signup/login/logout/email-verification/password-reset. Immediately after allauth reports the user as fully authenticated, the SPA calls one custom endpoint that mints a SimpleJWT access/refresh pair and sets the refresh token as an httpOnly cookie. All *subsequent* DRF API calls use JWT bearer auth, not the allauth session.

**When to use:** This exact combination — required by the locked stack decision (SimpleJWT + httpOnly refresh cookie, never allauth's own JWT strategy, never localStorage).

**Known gotcha (this is the specific "allauth headless + SimpleJWT" gotcha the phase brief asked about):** allauth headless ships its **own native JWT token strategy** (`allauth.headless.contrib.rest_framework.authentication.JWTTokenAuthentication`, configured via `HEADLESS_TOKEN_STRATEGY`). It is tempting to reach for this instead of SimpleJWT since it's "already there," but its documented behavior returns both access and refresh tokens in the JSON response body (`meta` payload) with **no documented httpOnly-cookie support** — using it directly would violate the project's XSS-mitigation requirement. Do not enable allauth's JWT token strategy; leave `HEADLESS_TOKEN_STRATEGY` at its default (`SessionTokenStrategy`) and only use `HEADLESS_CLIENTS = ("browser",)`. `[CITED: docs.allauth.org/en/dev/headless/token-strategies/jwt-tokens.html]`

**Settings:**
```python
# settings/base.py
INSTALLED_APPS = [
    # ...
    "django.contrib.sites",
    "django.contrib.admin",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "allauth",
    "allauth.account",
    "allauth.headless",
    "apps.core",
    "apps.users",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "allauth.account.middleware.AccountMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

AUTHENTICATION_BACKENDS = [
    "django.contrib.auth.backends.ModelBackend",
    "allauth.account.auth_backends.AuthenticationBackend",
]

SITE_ID = 1  # required by allauth `[ASSUMED — standard, extremely well-documented allauth requirement, not re-verified this session]`

# --- allauth account config (65.x setting names) ---
ACCOUNT_LOGIN_METHODS = {"email"}                       # `[CITED: docs.allauth.org/en/dev/account/configuration.html]`
ACCOUNT_SIGNUP_FIELDS = ["email*", "password1*", "password2*"]  # `[CITED: same]`
ACCOUNT_EMAIL_VERIFICATION = "mandatory"                # D-02: required before first login `[CITED: same]`
ACCOUNT_UNIQUE_EMAIL = True
ACCOUNT_EMAIL_CONFIRMATION_EXPIRE_DAYS = 3              # default; Claude's discretion per CONTEXT.md to change
ACCOUNT_RATE_LIMITS = {}  # keep allauth's secure-by-default rate limits; don't disable

# --- headless config ---
HEADLESS_ONLY = False           # keep classic allauth views too (useful during dev/admin)
HEADLESS_CLIENTS = ("browser",) # session+CSRF client only — matches allauth's own react-spa example
FRONTEND_URL = env("FRONTEND_URL", default="http://localhost:5173")
HEADLESS_FRONTEND_URLS = {
    "account_confirm_email": f"{FRONTEND_URL}/verify-email/{{key}}",
    "account_reset_password": f"{FRONTEND_URL}/password/reset",
    "account_reset_password_from_key": f"{FRONTEND_URL}/password/reset/{{key}}",
    "account_signup": f"{FRONTEND_URL}/signup",
}  # `[CITED: docs.allauth.org/en/dev/headless/configuration.html]`

# --- DRF / SimpleJWT (for /api/*, NOT for /_allauth/*) ---
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
}
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=14),   # Claude's discretion per CONTEXT.md
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
}
AUTH_COOKIE_REFRESH = "refresh_token"
AUTH_COOKIE_SECURE = env.bool("AUTH_COOKIE_SECURE", default=False)  # True in prod overlay (D-03: plain HTTP locally)
AUTH_COOKIE_SAMESITE = "Lax"

# CORS — required the moment frontend/backend are separate Compose services
CORS_ALLOWED_ORIGINS = [FRONTEND_URL]
CORS_ALLOW_CREDENTIALS = True
```

**Custom bridge views:**
```python
# apps/users/auth_views.py
from django.conf import settings
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView
from rest_framework_simplejwt.exceptions import TokenError, InvalidToken

REFRESH_COOKIE_KWARGS = dict(
    httponly=True,
    secure=settings.AUTH_COOKIE_SECURE,
    samesite=settings.AUTH_COOKIE_SAMESITE,
    path="/api/auth/",
)

class IssueJWTFromSessionView(APIView):
    """Call this immediately after allauth headless reports full authentication
    (signup-with-already-verified-email is rare; normally called right after a
    successful /_allauth/browser/v1/auth/login or post-email-verification retry).
    Relies on allauth's Django session cookie — NOT used for any other endpoint."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh = RefreshToken.for_user(request.user)
        response = Response({"access": str(refresh.access_token)})
        response.set_cookie(
            settings.AUTH_COOKIE_REFRESH, str(refresh),
            max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
            **REFRESH_COOKIE_KWARGS,
        )
        return response

class CookieTokenRefreshView(TokenRefreshView):
    """Reads the refresh token from the httpOnly cookie instead of the request body."""
    def post(self, request, *args, **kwargs):
        raw = request.COOKIES.get(settings.AUTH_COOKIE_REFRESH)
        if not raw:
            return Response({"detail": "No refresh cookie."}, status=401)
        serializer = self.get_serializer(data={"refresh": raw})
        try:
            serializer.is_valid(raise_exception=True)
        except (TokenError, InvalidToken):
            return Response({"detail": "Invalid or expired refresh token."}, status=401)
        data = serializer.validated_data
        response = Response({"access": data["access"]})
        if "refresh" in data:  # present because ROTATE_REFRESH_TOKENS=True
            response.set_cookie(
                settings.AUTH_COOKIE_REFRESH, data["refresh"],
                max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
                **REFRESH_COOKIE_KWARGS,
            )
        return response

class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw = request.COOKIES.get(settings.AUTH_COOKIE_REFRESH)
        if raw:
            try:
                RefreshToken(raw).blacklist()
            except (TokenError, InvalidToken):
                pass
        response = Response(status=204)
        response.delete_cookie(settings.AUTH_COOKIE_REFRESH, path="/api/auth/")
        return response
```

```python
# config/urls.py
urlpatterns = [
    path(settings.ADMIN_URL, admin_site.urls),         # non-default path, see Pattern 4
    path("_allauth/", include("allauth.headless.urls")),
    path("api/auth/token/", IssueJWTFromSessionView.as_view()),
    path("api/auth/token/refresh/", CookieTokenRefreshView.as_view()),
    path("api/auth/logout/", LogoutView.as_view()),
    path("api/", include("api.urls")),
    path("healthz/", healthz_view),  # trivial DB-connectivity check for the backend Compose healthcheck
]
```

**Frontend handshake (documented for the planner; Phase 1 needs no polished UI per ROADMAP.md's lack of a "UI hint" marker, but the flow must work end-to-end):**
1. `GET /_allauth/browser/v1/auth/session` once on app load — establishes/reads the Django session and sets the `csrftoken` cookie.
2. `POST /_allauth/browser/v1/auth/signup` (or `/auth/login`) with `X-CSRFToken` header read from the `csrftoken` cookie.
3. If `ACCOUNT_EMAIL_VERIFICATION="mandatory"` and the email isn't verified yet, allauth responds indicating a pending `verify_email` flow rather than completing login — confirm the exact response shape via `HEADLESS_SERVE_SPECIFICATION=True`'s generated `/_allauth/openapi.json` at implementation time. `[ASSUMED — behavior confirmed to exist and block login per docs.allauth.org, exact response envelope not independently re-verified this session]`
4. Once allauth reports full authentication, immediately call `POST /api/auth/token/` (step 2 in the diagram) to mint the JWT pair.
5. All subsequent `/api/*` calls use `Authorization: Bearer <access_token>` (held in memory, e.g. a JS module variable or a state-management store — never `localStorage`).
6. On 401 from an access-token expiry, call `POST /api/auth/token/refresh/` (cookie sent automatically) to get a new access token; on refresh failure, treat as logged out.

### Pattern 3: OwnedModel + scoped manager + mandatory base viewset (structural multi-tenancy enforcement)

**What:** An abstract `OwnedModel` base, a `QuerySet.for_user()` scoping method, and — critically — a base `OwnedModelViewSet` that every domain viewset (Account, Transaction, Cheque, etc., in later phases) MUST subclass. This makes "forgot to scope the queryset" structurally difficult rather than relying on every developer remembering `.filter(owner=request.user)` in every view.

**When to use:** Every model and viewset touching user-owned data, starting now (Phase 1 establishes the pattern even though the only owned model that might exist yet is minimal — the pattern itself is the deliverable).

**Example:**
```python
# apps/core/models.py
from django.conf import settings
from django.db import models

class OwnedQuerySet(models.QuerySet):
    def for_user(self, user):
        if user is None or not getattr(user, "is_authenticated", False):
            return self.none()
        return self.filter(owner=user)

class OwnedManager(models.Manager.from_queryset(OwnedQuerySet)):
    pass

class OwnedModel(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
        related_name="+", db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = OwnedManager()

    class Meta:
        abstract = True
```
```python
# apps/core/permissions.py
from rest_framework.permissions import BasePermission

class IsOwner(BasePermission):
    """Object-level defense-in-depth on top of queryset scoping — blocks any
    direct-object-ID access attempt that somehow bypasses get_queryset()."""
    def has_object_permission(self, request, view, obj):
        return getattr(obj, "owner_id", None) == request.user.id
```
```python
# apps/core/viewsets.py
from rest_framework import viewsets, permissions
from .permissions import IsOwner

class OwnedModelViewSet(viewsets.ModelViewSet):
    """Base for every viewset over an OwnedModel. Subclasses set only
    `queryset`/`serializer_class` — scoping and ownership assignment are automatic."""
    permission_classes = [permissions.IsAuthenticated, IsOwner]

    def get_queryset(self):
        return super().get_queryset().for_user(self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)
```
```python
# example future usage (Phase 3+, shown here so the pattern's payoff is clear):
class Account(OwnedModel):
    name = models.CharField(max_length=100)
    currency = models.CharField(max_length=3)

class AccountViewSet(OwnedModelViewSet):
    queryset = Account.objects.all()
    serializer_class = AccountSerializer
    # no get_queryset/perform_create override needed or possible to "forget"
```
**Enforcement in CI:** add a lint/review rule (or a simple test) asserting every `ModelViewSet` subclass touching an `OwnedModel`-derived queryset inherits from `OwnedModelViewSet` — e.g., a test that introspects `apps.*.views` modules and fails if any `viewsets.ModelViewSet` subclass (not `OwnedModelViewSet`) has a `queryset` whose model subclasses `OwnedModel`.

**Celery task convention (establish now, apply from Phase 4+ onward):** any future task touching owned data must accept `user_id` explicitly and re-derive/re-validate ownership inside the task body — e.g. `Account.objects.for_user(User.objects.get(pk=user_id)).get(pk=account_id)` — never trust a bare `object_id` alone, per Pitfall 7 in PITFALLS.md.

### Pattern 4: Superuser-only Django admin at a non-default path with owner-scoped FK dropdowns

**What:** A custom `AdminSite` subclass that gates access to `is_superuser` (not just `is_staff`), mounted at a non-default URL, plus an `OwnedModelAdmin` base that scopes foreign-key choice widgets to prevent an admin operator from cross-wiring one user's data onto another's records — directly implementing D-05/D-06 and closing Pitfall 7's "admin panel is the most dangerous multi-tenant leak vector" warning.

**Example:**
```python
# apps/core/admin.py
from django.contrib import admin

class SuperuserAdminSite(admin.AdminSite):
    site_header = "Expenditure Ops"

    def has_permission(self, request):
        return bool(request.user and request.user.is_active and request.user.is_superuser)

admin_site = SuperuserAdminSite(name="ops_admin")


class OwnedModelAdmin(admin.ModelAdmin):
    """Base for admin registrations of OwnedModel subclasses. Access is already
    superuser-gated by SuperuserAdminSite; this adds a second layer so FK dropdowns
    for owner-scoped relations never show cross-owner options when editing an
    existing object, and every list view surfaces the owner column explicitly."""
    owner_scoped_fk_fields: tuple[str, ...] = ()

    def get_list_display(self, request):
        base = super().get_list_display(request)
        return tuple(base) + ("owner",) if "owner" not in base else base

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        formfield = super().formfield_for_foreignkey(db_field, request, **kwargs)
        object_id = request.resolver_match.kwargs.get("object_id")
        if db_field.name in self.owner_scoped_fk_fields and object_id:
            obj = self.get_object(request, object_id)
            if obj is not None:
                formfield.queryset = formfield.queryset.filter(owner=obj.owner)
        return formfield
```
```python
# config/settings/base.py
ADMIN_URL = env("ADMIN_URL", default="ops-panel/")  # Claude's discretion per CONTEXT.md — pick a slug
```
```python
# config/urls.py
from apps.core.admin import admin_site
urlpatterns = [
    path(settings.ADMIN_URL, admin_site.urls),
    # do NOT also include django.contrib.admin.site.urls at /admin/
]
```
**Confidence:** MEDIUM — the `SuperuserAdminSite.has_permission` override is a standard, well-documented Django extension point (HIGH confidence); the `formfield_for_foreignkey` owner-scoping pattern is a reasonable synthesis directly addressing Pitfall 7's named leak vector but is not itself drawn from a single canonical source — validate the exact UX (especially the *add*-view case, where there's no existing object to derive `owner` from yet) during implementation.

### Pattern 5: Mailpit (dev) / env-var-driven SMTP (prod)

**What:** Fully env-var-driven `EMAIL_*` settings so Mailpit (dev) and a real SMTP provider (prod, provider deferred per D-08) are both just configuration, never code changes.

**Example:**
```python
# settings/base.py
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = env("EMAIL_HOST", default="mailpit")       # Compose service name in dev
EMAIL_PORT = env.int("EMAIL_PORT", default=1025)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=False)
EMAIL_USE_SSL = env.bool("EMAIL_USE_SSL", default=False)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="noreply@expenditure.local")
```
```env
# .env (dev — committed as .env.example, real .env gitignored)
EMAIL_HOST=mailpit
EMAIL_PORT=1025
EMAIL_USE_TLS=False

# .env (prod overlay — placeholder values, real ones injected at deploy time, per D-08)
# EMAIL_HOST=smtp.provider.example
# EMAIL_PORT=587
# EMAIL_HOST_USER=...
# EMAIL_HOST_PASSWORD=...
# EMAIL_USE_TLS=True
```
Mailpit's web UI (port 8025, dev-only, exposed via `docker-compose.override.yml`) lets a developer visually inspect verification/reset emails; its REST API (`GET http://mailpit:8025/api/v1/messages`) is used by the automated test suite to assert an email was actually sent without needing a real inbox (see Validation Architecture).

### Pattern 6: SeaweedFS bucket bootstrap (no manual one-time step)

**What:** An idempotent Django management command that creates the S3 bucket on every cold start, run as part of the `migrate` one-off service's command chain — directly closing Pitfall 9's warning against "manual one-time README step for object storage bucket bootstrap."

**Example:**
```python
# apps/core/management/commands/bootstrap_storage.py
import boto3
from botocore.exceptions import ClientError
from django.conf import settings
from django.core.management.base import BaseCommand

class Command(BaseCommand):
    help = "Idempotently create the object-storage bucket if it doesn't exist."

    def handle(self, *args, **options):
        client = boto3.client(
            "s3",
            endpoint_url=settings.AWS_S3_ENDPOINT_URL,
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
        )
        bucket = settings.AWS_STORAGE_BUCKET_NAME
        try:
            client.create_bucket(Bucket=bucket)
            self.stdout.write(self.style.SUCCESS(f"Created bucket '{bucket}'"))
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "")
            if code in ("BucketAlreadyOwnedByYou", "BucketAlreadyExists"):
                self.stdout.write(f"Bucket '{bucket}' already exists, skipping")
            else:
                raise
```
```yaml
# docker-compose.yml — extend the migrate service's command
migrate:
  command: ["sh", "-c", "python manage.py migrate --noinput && python manage.py bootstrap_storage"]
```
```python
# settings/base.py — django-storages 1.14.x current class name
STORAGES = {
    "default": {
        "BACKEND": "storages.backends.s3.S3Storage",
        "OPTIONS": {
            "access_key": env("AWS_ACCESS_KEY_ID"),
            "secret_key": env("AWS_SECRET_ACCESS_KEY"),
            "bucket_name": env("AWS_STORAGE_BUCKET_NAME", default="expenditure-media"),
            "endpoint_url": env("AWS_S3_ENDPOINT_URL", default="http://seaweedfs:8333"),
            "addressing_style": "path",
            "signature_version": "s3v4",
            "querystring_auth": True,
        },
    },
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
```
```json
// docker/seaweedfs/s3.json — S3 identity config for `weed server -s3.config=`
// [ASSUMED — schema synthesized from partial SeaweedFS S3-auth docs; verify against
// `weed s3 -h` / actual container startup logs before relying on this exact shape]
{
  "identities": [
    {
      "name": "expenditure-dev",
      "credentials": [{"accessKey": "devkey", "secretKey": "devsecret-change-me"}],
      "actions": ["Admin", "Read", "Write"]
    }
  ]
}
```

### Anti-Patterns to Avoid

- **Using allauth's built-in JWT token strategy instead of SimpleJWT:** returns tokens in the JSON body with no httpOnly-cookie support — violates the project's XSS-mitigation requirement. Use the browser-client + custom-bridge pattern (Pattern 2) instead.
- **Protecting `/api/*` DRF views with `SessionAuthentication`:** mixes two different auth mechanisms inconsistently and reintroduces CSRF requirements on endpoints that are supposed to be pure JWT-bearer. Keep `SessionAuthentication` scoped to allauth's own `_allauth/browser/*` endpoints only (handled internally by allauth, not by DRF's `DEFAULT_AUTHENTICATION_CLASSES`).
- **Storing the JWT refresh token in `localStorage` or a non-httpOnly cookie:** directly contradicts the locked stack decision; XSS would allow token exfiltration.
- **A bare `depends_on: [db]` without `condition: service_healthy`:** only waits for container start, not Postgres readiness — the single most common cause of cold-start-only failures per Pitfall 9.
- **Running `celery beat` before Django migrations apply:** `django_celery_beat`'s tables must exist before `DatabaseScheduler` starts; sequence via the `migrate` one-off service, not by hoping `celery-beat`'s own startup is slow enough.
- **A manual "run this once" README step for SeaweedFS bucket creation:** breaks on every fresh clone/new machine/CI run — automate it (Pattern 6).
- **Letting any individual viewset write its own `get_queryset`/`perform_create` for owned models:** even a correct one-off override is a maintenance risk; always inherit `OwnedModelViewSet` instead so there's exactly one place the scoping logic lives.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Email/password signup, verification token generation & expiry, password-reset token generation & expiry | A custom token+email flow | `django-allauth` headless | Token generation/expiry/rate-limiting for these flows is exactly what allauth exists to solve; hand-rolling reintroduces timing-attack and token-reuse risks that are already handled. |
| JWT signing/verification, refresh-token rotation & blacklisting | Custom JWT encode/decode + a manual "used tokens" table | `djangorestframework-simplejwt` (`ROTATE_REFRESH_TOKENS` + `token_blacklist` app) | SimpleJWT's rotation/blacklist implementation is battle-tested; a hand-rolled equivalent is a classic source of subtle security bugs (token replay, clock-skew edge cases). |
| Per-request "does this row belong to the current user" checks | Ad hoc `.filter(owner=request.user)` sprinkled across every view | `OwnedModel` + `OwnedQuerySet.for_user()` + `OwnedModelViewSet` | A missing filter is invisible with one user and produces zero test failures until a second user exists (Pitfall 7) — centralizing the check in a base class makes the safe path the *only* path. |
| Cold-start service ordering | Custom `wait-for-it.sh`/retry-loop scripts in entrypoints | Compose's native `depends_on: condition: service_healthy` / `service_completed_successfully` | Native Compose health-gating is simpler, already installed (Compose v2/v5 in this environment), and avoids yet another shell script to maintain. |
| Password hashing | Any custom hashing scheme | Django's `PASSWORD_HASHERS` (Argon2 first) | Never hand-roll cryptographic primitives — Django's hasher framework is the standard, audited approach. |

**Key insight:** every "don't hand-roll" item in this phase maps to a security-sensitive primitive (auth tokens, password hashes, tenant isolation) where a subtly-wrong custom implementation fails silently rather than loudly — exactly the class of bug this phase's own multi-tenant-from-day-one philosophy exists to prevent.

## Common Pitfalls

### Pitfall 1: Compose cold-start races (bare `depends_on`, unautomated storage bootstrap)
**What goes wrong:** `docker compose up` succeeds on a warm restart but intermittently fails on a genuinely cold `down -v && up` because Django/Celery connect to Postgres/Valkey before they're ready to accept connections, or SeaweedFS's process isn't fully up when the backend first calls it.
**Why it happens:** Compose's default `depends_on` only waits for container *start*, not service *readiness*.
**How to avoid:** Every stateful service gets a real healthcheck; every dependent uses `condition: service_healthy`; migrations run in a dedicated one-off service other services wait on via `condition: service_completed_successfully` (Pattern 1).
**Warning signs:** Failures only reproduce with `docker compose down -v && docker compose up`, never on a simple restart.

### Pitfall 2: Mixing allauth's session/CSRF auth with DRF's JWT auth inconsistently
**What goes wrong:** A developer protects a `/api/*` view with `SessionAuthentication` "just to get something working quickly," which then requires CSRF tokens on JSON API calls that were designed to be pure bearer-token calls — or conversely, tries to call `/_allauth/browser/*` endpoints with a `Bearer` header and wonders why CSRF checks still fail.
**Why it happens:** Two authentication mechanisms are active in the same Django project for two different endpoint families; it's easy to blur the line, especially under time pressure.
**How to avoid:** Keep `DEFAULT_AUTHENTICATION_CLASSES` on DRF's side JWT-only; never add `SessionAuthentication` to that list. allauth's own headless views already handle their own auth internally — don't route them through DRF's authentication classes at all.
**Warning signs:** CSRF-related 403s on `/api/*` calls, or 401s on `/_allauth/*` calls despite a valid access token.

### Pitfall 3: Missing tenant scoping in Django admin FK dropdowns
**What goes wrong:** Even with superuser-only admin access, an `Account` foreign-key dropdown on a `Transaction`'s admin change form shows every user's accounts, not just the transaction's own owner's — creating a real risk of the operator (today: the one real user; later: a genuine admin) accidentally cross-wiring one user's transaction onto another user's account.
**Why it happens:** Django admin's default `formfield_for_foreignkey` has no concept of "scope this to the object being edited's owner" — it shows the full unfiltered queryset by default.
**How to avoid:** `OwnedModelAdmin.formfield_for_foreignkey` override (Pattern 4); explicitly declare which FK fields are owner-scoped per `ModelAdmin` subclass.
**Warning signs:** Any `ModelAdmin` for an `OwnedModel`-derived model that doesn't inherit `OwnedModelAdmin`.

### Pitfall 4: `django_celery_beat` tables don't exist when `celery beat` first starts
**What goes wrong:** `celery beat --scheduler django_celery_beat.schedulers:DatabaseScheduler` crashes or silently fails to load schedule entries if its migrations haven't run yet — a real risk on a cold start where `celery-beat` and the `migrate` one-off service might otherwise race.
**Why it happens:** `django-celery-beat` is a normal Django app with its own migrations; nothing about the `celery beat` command itself waits for `manage.py migrate` to complete.
**How to avoid:** `celery-beat` (and `celery-worker`) depend on the `migrate` service via `condition: service_completed_successfully`, never directly on `db`'s healthcheck alone (Pattern 1).
**Warning signs:** `celery-beat` container logs showing `relation "django_celery_beat_periodictask" does not exist` on first boot.

### Pitfall 5: Treating "email was sent" as untestable without a real inbox
**What goes wrong:** Password-reset and email-verification tests get skipped or reduced to "trust me it works" because there's no real email account to check.
**Why it happens:** Developers don't realize Mailpit exposes a REST API, not just a web UI.
**How to avoid:** Assert against Mailpit's HTTP API (`GET http://mailpit:8025/api/v1/messages`) in integration tests to confirm an email was actually sent and contains the expected verification/reset link pattern (see Validation Architecture).
**Warning signs:** Auth-flow tests that only assert an HTTP 200 from the signup/reset-request endpoint, never checking that an email was actually dispatched.

## Code Examples

### Two-user data-isolation integration test (concrete structure)
```python
# apps/users/tests/test_cross_user_isolation.py
import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.accounts.models import Account  # or whatever the first OwnedModel is

User = get_user_model()


@pytest.mark.django_db
class TestCrossUserIsolation:
    def setup_method(self):
        self.alice = User.objects.create_user(email="alice@example.com", password="pw-strong-1", is_active=True)
        self.bob = User.objects.create_user(email="bob@example.com", password="pw-strong-2", is_active=True)
        self.alice_obj = Account.objects.create(owner=self.alice, name="Alice Checking", currency="IRR")
        self.bob_obj = Account.objects.create(owner=self.bob, name="Bob Checking", currency="IRR")

    def test_list_returns_only_own_rows(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.get("/api/accounts/")
        returned_ids = {row["id"] for row in resp.data["results"]}
        assert returned_ids == {self.alice_obj.id}

    def test_cannot_retrieve_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.get(f"/api/accounts/{self.bob_obj.id}/")
        assert resp.status_code == 404  # 404, not 403 — don't confirm the row exists at all

    def test_cannot_update_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.patch(f"/api/accounts/{self.bob_obj.id}/", {"name": "hijacked"}, format="json")
        assert resp.status_code == 404
        self.bob_obj.refresh_from_db()
        assert self.bob_obj.name == "Bob Checking"

    def test_cannot_delete_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.delete(f"/api/accounts/{self.bob_obj.id}/")
        assert resp.status_code == 404
        assert Account.objects.filter(pk=self.bob_obj.id).exists()
```

### Auth flow test asserting an actual email was sent (via Mailpit's API)
```python
# apps/users/tests/test_password_reset.py
import httpx
import pytest
from rest_framework.test import APIClient

MAILPIT_API = "http://mailpit:8025/api/v1"  # Compose service name; adjust for local (non-container) test runs


@pytest.mark.django_db
def test_password_reset_sends_email(django_user_model):
    user = django_user_model.objects.create_user(
        email="reset-me@example.com", password="orig-pw-1", is_active=True,
    )
    client = APIClient()
    resp = client.post(
        "/_allauth/browser/v1/auth/password/request",
        {"email": user.email}, format="json",
    )
    assert resp.status_code in (200, 401)  # allauth returns 200/401 depending on flow state; verify exact code at impl time

    messages = httpx.get(f"{MAILPIT_API}/messages").json()
    assert messages["messages_count"] >= 1
    latest = messages["messages"][0]
    assert user.email in latest["To"][0]["Address"]
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|---------------|--------|
| `dj-rest-auth` gluing allauth to DRF | allauth's own **headless mode** (native JSON API, no gluing package needed) | Headless mode became a first-class allauth feature well before this project's 65.x pin | Removes an entire dependency (and its own config-drift risk) that older Django+allauth+DRF tutorials still show. |
| `S3Boto3Storage` as the django-storages class name | `storages.backends.s3.S3Storage` (current name; old name kept as alias) | django-storages 1.14.x | Cosmetic but worth using the current name in new code — the alias may be removed in a future major version. |
| `DEFAULT_FILE_STORAGE` single-string setting | `STORAGES` dict setting | Django 4.2+ (applies to 5.2) | Must use the dict form; the old single-string setting is deprecated/removed. |
| Hand-written `wait-for-it.sh`/retry-loop entrypoint scripts | Native Compose `depends_on: condition: service_healthy` / `service_completed_successfully` | Long-standing Compose feature, still commonly under-used in tutorials | Removes an entire class of shell-script maintenance and is more reliable than a fixed-count retry loop. |

**Deprecated/outdated:**
- Older allauth settings (`ACCOUNT_EMAIL_REQUIRED`, `ACCOUNT_USERNAME_REQUIRED`, `ACCOUNT_AUTHENTICATION_METHOD` as individual booleans/strings) have been superseded by `ACCOUNT_SIGNUP_FIELDS` and `ACCOUNT_LOGIN_METHODS` in current (65.x) allauth — do not follow older blog posts/tutorials that still reference the old setting names.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Exact HTTP status/response envelope allauth headless returns for a "login blocked, email not yet verified" state | Pattern 2 | Frontend handshake logic (step 3) may need adjustment; low risk since it's easily inspected via `HEADLESS_SERVE_SPECIFICATION`'s generated OpenAPI doc during implementation, not a structural risk. |
| A2 | SeaweedFS S3 identity-config JSON schema (`identities`/`credentials`/`actions` keys) | Pattern 6 | If the schema is wrong, the S3 gateway simply won't authenticate — caught immediately on first `docker compose up`, not a silent/late-discovered failure. |
| A3 | `SITE_ID = 1` and `django.contrib.sites` requirement for allauth | Pattern 2 | Extremely standard, long-standing allauth requirement; if somehow no longer required in 65.x, it's a harmless no-op setting either way. |
| A4 | CORS/CSRF cross-port cookie behavior for `localhost:5173` (frontend) ↔ `localhost:8000` (backend) in dev — same "site," different "origin" | Pattern 2, Supporting stack (corsheaders) | If `SameSite=Lax`/`Strict` behaves unexpectedly across ports, cookies may not transmit in dev; low risk, immediately visible as a broken login flow during first manual test, not a silent data-integrity issue. |
| A5 | `argon2-cffi` addition to `PASSWORD_HASHERS` | Supporting stack | Purely additive hardening; if skipped, Django's default PBKDF2 hasher is still secure, just less future-proof — no functional risk either way. |

**None of these are compliance/retention/performance-target claims** — all are technical integration details that self-reveal immediately on first `docker compose up` / first manual auth-flow test, not silent-failure risks.

## Open Questions

1. **Exact allauth headless response shape for pending email verification**
   - What we know: `ACCOUNT_EMAIL_VERIFICATION="mandatory"` blocks login until verified; official docs confirm this behavior exists.
   - What's unclear: The precise JSON status code / body shape returned to a headless client in this state.
   - Recommendation: Enable `HEADLESS_SERVE_SPECIFICATION=True` (dev only) early in implementation and inspect `/_allauth/openapi.json`/`.html` directly rather than guessing from documentation excerpts.

2. **UserSettings / default-currency / locale model — does it belong in Phase 1?**
   - What we know: ARCHITECTURE.md's build-order narrative mentions "UserSettings (default currency, locale, calendar pref)" as part of the `users` app, but ROADMAP.md maps `LOCALE-04` (default currency) explicitly to Phase 2, and Phase 1's own requirement set (INFRA-01, AUTH-01–05) doesn't include it.
   - What's unclear: Whether Phase 1 should create a minimal `UserSettings`/`Profile` model now (empty/placeholder) as a natural 1:1 extension of the custom User, versus deferring the whole concept to Phase 2.
   - Recommendation: Defer to Phase 2 unless the planner finds a structural reason (e.g., needing a `User` vs `AUTH_USER_MODEL` decision now) to stub it early — don't let Phase 1 scope-creep into Phase 2's territory.

3. **Custom User model (email as `USERNAME_FIELD`) vs. Django's default `User` + `ACCOUNT_LOGIN_METHODS={"email"}`**
   - What we know: allauth's `ACCOUNT_LOGIN_METHODS = {"email"}` works with Django's default auth `User` model (username field still exists internally but login is by email) — a custom user model is not strictly required.
   - What's unclear: Whether the project wants a custom `User` model now (harder to retrofit later if skipped) purely for cleanliness (e.g., dropping the unused `username` field entirely).
   - Recommendation: Given Django's well-known "always start with a custom user model, even if it initially looks like the default" guidance (changing `AUTH_USER_MODEL` after the first migration is genuinely painful), plan for a custom `User` model in Phase 1 even if its fields are minimal today.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker Engine | All Compose services | ✓ | 29.1.3 | — |
| Docker Compose (v2 CLI plugin) | Multi-file base+override+prod merge, `service_healthy`/`service_completed_successfully` conditions | ✓ | v5.0.1 | — |
| Python 3 (host, for tooling scripts only — not the container runtime) | Local dev scripts | ✓ | 3.14.2 | Container's own Python (pinned separately in the Dockerfile) is what actually matters for reproducibility |
| Node.js / npm (host) | Not required — frontend build happens inside the `frontend` Compose container | ✗ (not installed on host) | — | No fallback needed; this project's frontend tooling runs entirely inside Docker, so host Node/npm absence is a non-issue for Phase 1 |
| git | Version control | ✓ (`.git` present in project root) | — | — |

**Missing dependencies with no fallback:** None identified for Phase 1 — all required tooling (Docker/Compose) is present and current.

**Missing dependencies with fallback:** Host Node/npm absence is fully mitigated by containerized frontend tooling; no action needed.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | pytest + pytest-django (none installed yet — greenfield) |
| Config file | none yet — see Wave 0 gaps |
| Quick run command | `docker compose exec backend pytest -x -q` |
| Full suite command | `docker compose exec backend pytest` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| INFRA-01 | `docker compose up` reaches all-healthy from a cold start | smoke/e2e (shell script, not pytest) | `bash scripts/verify_cold_start.sh` (runs `docker compose down -v && docker compose up -d --wait`) | ❌ Wave 0 |
| AUTH-01 | Signup with email+password creates an inactive-until-verified user and sends a verification email | integration | `pytest apps/users/tests/test_signup.py -x` | ❌ Wave 0 |
| AUTH-02 | Login succeeds only after verification; access token works; refresh extends the session | integration | `pytest apps/users/tests/test_login_logout.py -x` | ❌ Wave 0 |
| AUTH-03 | Logout blacklists the refresh token and clears the cookie; a reused refresh token is rejected | integration | `pytest apps/users/tests/test_login_logout.py -k logout -x` | ❌ Wave 0 |
| AUTH-04 | Password-reset-request sends an email (verified via Mailpit API); reset-with-key changes the password | integration | `pytest apps/users/tests/test_password_reset.py -x` | ❌ Wave 0 |
| AUTH-05 | Two users never see/modify/delete each other's owned rows via the API | integration | `pytest apps/users/tests/test_cross_user_isolation.py -x` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `docker compose exec backend pytest -x -q`
- **Per wave merge:** `docker compose exec backend pytest` (full suite) + `bash scripts/verify_cold_start.sh`
- **Phase gate:** Full suite green + cold-start script green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `pyproject.toml` `[tool.pytest.ini_options]` (or `pytest.ini`) — `DJANGO_SETTINGS_MODULE`, test discovery paths
- [ ] `backend/conftest.py` — shared `APIClient` fixture, `django_db` marker defaults
- [ ] `apps/users/tests/__init__.py` + the four test files listed above
- [ ] `scripts/verify_cold_start.sh` — cold-start smoke script (`docker compose down -v`, `up -d --wait`, assert all services report `healthy`/`running`, then `down`)
- [ ] Framework install: `pip install pytest-django factory_boy httpx` (httpx needed in the test dependency set specifically for the Mailpit API assertions, separate from its use as the backend's own outbound HTTP client per STACK.md)
- [ ] `factory_boy` factories for `User` (and whatever the first `OwnedModel` example is, e.g. a minimal `Account` stub if Phase 1 needs one purely to exercise the isolation test — confirm with the planner whether Phase 1 creates a throwaway/example `OwnedModel` or whether the isolation test waits until Phase 3's real `Account` model exists)

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-------------------|
| V2 Authentication | yes | django-allauth (signup/verify/reset) + SimpleJWT (session tokens) — never hand-rolled; Django's `AUTH_PASSWORD_VALIDATORS` + Argon2 hasher |
| V3 Session Management | yes | Short-lived (15 min) JWT access token in memory; httpOnly+SameSite=Lax(dev)/Strict-consider(prod)+Secure(prod) refresh cookie; rotation + blacklist on refresh; explicit logout blacklisting |
| V4 Access Control | yes | `OwnedModel`/`OwnedQuerySet`/`OwnedModelViewSet` (queryset-level) + `IsOwner` (object-level, defense in depth) + superuser-only non-default-path admin |
| V5 Input Validation | yes | DRF serializers + allauth's own signup/email/password field validation |
| V6 Cryptography | yes | Never hand-roll — Django `PASSWORD_HASHERS` (Argon2 first), SimpleJWT's own signing (HMAC via `SECRET_KEY` by default) |

### Known Threat Patterns for This Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|----------------------|
| IDOR — guessing another user's object ID in a URL path | Information Disclosure / Elevation of Privilege | `OwnedModelViewSet.get_queryset()` scoping (404, not 403, on cross-owner access — don't confirm existence) + `IsOwner` permission as a second layer |
| JWT theft via XSS (refresh token) | Spoofing / Information Disclosure | httpOnly refresh cookie (never `localStorage`); access token held in memory only |
| CSRF on allauth's session-based handshake endpoints | Tampering | Django's `CsrfViewMiddleware` remains globally enabled; SPA reads `csrftoken` cookie and sends `X-CSRFToken` header on `_allauth/browser/*` POSTs only |
| Django admin as a cross-tenant data-leak vector (unscoped FK dropdowns) | Information Disclosure / Tampering | Superuser-only `AdminSite` + `OwnedModelAdmin.formfield_for_foreignkey` scoping (Pattern 4) |
| Email enumeration via signup/password-reset responses (does this email already exist?) | Information Disclosure | allauth's `mandatory` email verification mode is documented to make the "email already registered" vs. "new signup" cases indistinguishable in the response — confirm this holds in headless mode specifically at implementation time |
| Brute-force / credential-stuffing on login | Spoofing | allauth's built-in `ACCOUNT_RATE_LIMITS` (secure-by-default) — do not disable; consider `django-axes` or `django-ratelimit` as an additional layer if the rate limits prove insufficient (not required for Phase 1) |
| Celery task trusting a bare object ID for owned data (future phases) | Elevation of Privilege | Convention established now (Pattern 3): tasks must accept `user_id` and re-derive ownership via `for_user()`, never trust an unscoped `object_id` |

## Sources

### Primary (HIGH confidence)
- PyPI JSON API (`pypi.org/pypi/<pkg>/json`) — direct version verification for django (5.2.16), djangorestframework (3.17.1), django-allauth (65.18.0), djangorestframework-simplejwt (5.5.1), celery (5.6.3), django-celery-beat (2.9.0), django-storages (1.14.6), psycopg (3.3.4), jdatetime (5.3.0), drf-spectacular (0.30.0), django-filter (25.2)
- [docs.allauth.org/en/dev/headless/index.html](https://docs.allauth.org/en/dev/headless/index.html) — headless mode architecture
- [docs.allauth.org/en/dev/headless/configuration.html](https://docs.allauth.org/en/dev/headless/configuration.html) — HEADLESS_* settings
- [docs.allauth.org/en/dev/headless/token-strategies/jwt-tokens.html](https://docs.allauth.org/en/dev/headless/token-strategies/jwt-tokens.html) — allauth's native JWT strategy (confirmed no httpOnly cookie support — the key gotcha)
- [docs.allauth.org/en/dev/account/configuration.html](https://docs.allauth.org/en/dev/account/configuration.html) — ACCOUNT_EMAIL_VERIFICATION, ACCOUNT_LOGIN_METHODS, ACCOUNT_SIGNUP_FIELDS
- [github.com/pennersr/django-allauth/blob/main/examples/react-spa/README.org](https://github.com/pennersr/django-allauth/blob/main/examples/react-spa/README.org) — official React SPA integration pattern (browser client, session+CSRF)
- [github.com/pennersr/django-allauth allauth/headless/account/urls.py and allauth/headless/urls.py (raw source)] — exact headless URL patterns and app/browser client prefixing
- [mailpit.axllent.org/docs/install/docker](https://mailpit.axllent.org/docs/install/docker/) — official Compose service definition
- [mailpit.axllent.org/docs/integration/healthcheck](https://mailpit.axllent.org/docs/integration/healthcheck/) — `mailpit readyz`/`livez` health-check subcommand and Dockerfile HEALTHCHECK usage
- [github.com/seaweedfs/seaweedfs/wiki/Getting-Started](https://github.com/seaweedfs/seaweedfs/wiki/Getting-Started) — `weed server -s3` all-in-one mode, `/cluster/status` health endpoint
- [github.com/seaweedfs/seaweedfs/blob/master/docker/seaweedfs-compose.yml](https://github.com/seaweedfs/seaweedfs/blob/master/docker/seaweedfs-compose.yml) — official (full-topology) reference compose file
- Docker Compose official multi-file merge / health-check condition behavior (`service_healthy`, `service_completed_successfully`) — confirmed supported by installed Compose v5.0.1 in this environment
- Project-level research already completed: `.planning/research/STACK.md`, `ARCHITECTURE.md`, `PITFALLS.md`, `SUMMARY.md` — architecture/pitfalls patterns reused directly (OwnedModel, admin leak vector, Compose cold-start race)

### Secondary (MEDIUM confidence)
- [codestudy.net — How to Store JWT Tokens in HttpOnly Cookies with DRF + SimpleJWT](https://www.codestudy.net/blog/how-to-store-jwt-tokens-in-httponly-cookies-with-drf-djangorestframework-simplejwt-package/) — custom cookie-setting view pattern, cross-referenced against SimpleJWT's own `TokenRefreshView` structure
- WebSearch synthesis (multiple sources) on Mailpit docker-compose examples, Django EMAIL_BACKEND wiring — cross-verified against Mailpit's own official docs page

### Tertiary (LOW confidence, needs validation)
- SeaweedFS S3 identity-config (`s3.json`) exact schema — partially verified only; confirm against `weed s3 -h` output or actual container logs at implementation time
- Exact allauth headless JSON response envelope for a pending/mandatory email-verification state — confirmed to exist and block login, but exact shape not independently re-verified this session; use `HEADLESS_SERVE_SPECIFICATION=True`'s generated OpenAPI spec during implementation

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all core versions directly verified against PyPI JSON API this session
- Architecture (Compose topology, OwnedModel pattern, admin scoping): HIGH-MEDIUM — Compose health-gating and OwnedModel pattern are well-established Django/Compose practice; admin FK-scoping and the allauth-headless↔SimpleJWT bridge are reasoned syntheses without a single canonical demonstrated example
- Pitfalls: HIGH — directly inherited from project-level PITFALLS.md (Pitfall 7 admin leak vector, Pitfall 9 Compose cold-start races), which was independently researched and cross-verified against multiple sources

**Research date:** 2026-07-11
**Valid until:** ~30 days for Django/DRF/Celery version pins (stable LTS-track libraries); ~7-14 days specifically for `django-allauth` and `django-celery-beat` version pins, which both ship frequent minor releases — re-verify immediately before implementation if this research is more than two weeks old

---
*Phase: 01-infrastructure-multi-tenant-foundation*
*Research completed: 2026-07-11*
