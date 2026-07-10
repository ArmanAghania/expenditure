# Phase 1: Infrastructure & Multi-Tenant Foundation - Pattern Map

**Mapped:** 2026-07-11
**Files analyzed:** 24 (new — all files in this phase)
**Analogs found:** 0 / 24 (greenfield project — no prior codebase to map to)

## Greenfield Notice

This is the **first phase of a brand-new project**. Confirmed via directory scan: `/Users/arman/Projects/expenditure` contains only `.planning/`, `.claude/`, and `CLAUDE.md` — no `backend/`, `frontend/`, `docker-compose*.yml`, or any application source code exists yet.

**There are no existing files to copy patterns from.** This phase's job is the opposite of the usual pattern-mapping exercise: it *establishes* the foundational patterns — Docker Compose structure, Django project/app layout, the `OwnedModel` base class + scoped manager, admin-scoping convention, auth wiring shape, Mailpit/SeaweedFS service definitions — that **every subsequent phase (2 through 9+) must copy from**. Treat every file below as a "pattern-setting" file, not a "pattern-following" file. Get these right the first time; sloppy conventions here (e.g., an unscoped admin registration, a `FloatField` slipping in, a `DateTimeField` used for what's really a due-date) will be copy-pasted forward by every later phase per the planner's own "closest analog" convention.

Since there is no in-repo analog, all excerpts below are drawn from **RESEARCH.md** (`ARCHITECTURE.md`, `STACK.md`, `PITFALLS.md`) and **CONTEXT.md** decisions — the planner should treat these as the canonical shape to implement, not as "inspiration to deviate from once code exists."

## File Classification

| New File | Role | Data Flow | Analog | Match Quality | Later-Phase Dependents |
|----------|------|-----------|--------|----------------|-------------------------|
| `docker-compose.yml` | config | request-response (service topology) | none | first-of-kind | All phases — every container added later (asset-pricing workers, flower, etc.) extends this base file's service/healthcheck/network conventions |
| `docker-compose.override.yml` | config | request-response | none | first-of-kind | All phases (dev bind-mounts pattern for any new service) |
| `docker-compose.prod.yml` | config | request-response | none | first-of-kind | Deployment-hardening phase (reverse proxy, HTTPS) builds directly on this skeleton |
| `.env.example` | config | config | none | first-of-kind | All phases needing new env vars (SMTP provider creds in later deploy, price-source API keys in Phase 6, etc.) |
| `backend/config/settings/base.py` | config | request-response | none | first-of-kind | Every app added in Phases 2-9 registers itself in `INSTALLED_APPS` here |
| `backend/config/settings/dev.py` | config | request-response | none | first-of-kind | Local-dev-only overrides (Mailpit backend, DEBUG) — later phases add dev-only toggles here |
| `backend/config/settings/prod.py` | config | request-response | none | first-of-kind | SMTP prod backend lives here; later deploy-hardening phase extends |
| `backend/config/urls.py` | route | request-response | none | first-of-kind | Every app's routes get included here in later phases |
| `backend/config/celery.py` | config | event-driven | none | first-of-kind | Phase 6 (pricing queue), Phase 4 (notifications queue) both extend the queue topology set up here |
| `backend/manage.py` | utility | n/a | none | first-of-kind (Django default) | n/a |
| `backend/apps/core/models.py` (`OwnedModel`) | model | CRUD (abstract base) | none | first-of-kind | **Every owned model in every later phase** (`Account`, `Transaction`, `Cheque`, `RecurringItem`, `AssetHolding`, `Goal`, etc.) inherits from this — the single most-reused pattern in the whole project |
| `backend/apps/core/managers.py` (scoped manager) | model | CRUD | none | first-of-kind | Same as above — every owned model uses this manager |
| `backend/apps/core/admin.py` (`OwnerScopedModelAdmin` mixin) | config | CRUD | none | first-of-kind | Every `ModelAdmin` registered in later phases (Phase 3 Accounts/Transactions, Phase 5 Cheques, Phase 6 AssetHoldings, etc.) must subclass this |
| `backend/apps/users/models.py` (custom `User` + `UserSettings`) | model | CRUD | none | first-of-kind | Every `owner = FK(User)` in every later app; `UserSettings.default_currency`/`locale`/`calendar_pref` read by Phase 2 (i18n), Phase 7 (valuation) |
| `backend/apps/users/admin.py` | config | CRUD | none | first-of-kind | Superuser-only pattern reused by all later admin registrations |
| `backend/apps/users/serializers.py` (allauth headless glue / JWT issuance) | service | request-response | none | first-of-kind | Auth pattern (JWT cookie handling) reused by every authenticated endpoint in every later phase |
| `backend/apps/users/views.py` / `backend/apps/users/urls.py` | controller / route | request-response | none | first-of-kind | Signup/login/verify/reset/logout endpoints — later phases don't touch these directly but depend on the auth middleware they establish |
| `backend/apps/users/adapters.py` (allauth `DefaultHeadlessAdapter` / email adapter) | service | event-driven (sends email) | none | first-of-kind | Email verification + password reset; later notification "email channel" (Phase 4) may reuse the same `EmailMessage`/backend conventions |
| `backend/api/urls.py` | route | request-response | none | first-of-kind | Every later app's DRF router gets included here |
| `backend/requirements/base.txt` / `dev.txt` / `prod.txt` (or `pyproject.toml`) | config | n/a | none | first-of-kind | Every later phase adds its own package pins here (django-fsm-2 in Phase 5, ccxt/pytse-client in Phase 6, etc.) |
| `backend/Dockerfile` | config | n/a | none | first-of-kind | Reused unmodified by all Celery worker variants (`celery-worker-pricing`, `celery-worker-default`, `celery-beat` all build from this same image per ARCHITECTURE.md) |
| `frontend/Dockerfile` (dev stage) | config | n/a | none | first-of-kind | Reused by all frontend feature phases |
| Mailpit service block (in `docker-compose.yml`) | service/config | event-driven (SMTP catch) | none | first-of-kind | Nothing later depends on Mailpit directly, but the "add a new infra service with healthcheck" pattern set here is copied for any future ancillary service (e.g. `flower`) |
| SeaweedFS service block (master/volume/filer/S3-gateway) (in `docker-compose.yml`) | service/config | file-I/O | none | first-of-kind | Phase 6+ document/receipt-upload features and any later `django-storages` wiring depend on this service's endpoint/bucket-bootstrap shape being correct now |
| Two-user isolation integration test (`backend/apps/core/tests/test_isolation.py` or similar) | test | CRUD | none | first-of-kind | Every later phase that adds an owned model should extend/replicate this test pattern per Pitfalls Pitfall 7 |

## Pattern Assignments

### `docker-compose.yml` + `docker-compose.override.yml` + `docker-compose.prod.yml` (config, request-response/service-topology)

**No in-repo analog — this establishes the pattern.** Source: `ARCHITECTURE.md` "Docker Compose Service Topology" section and CONTEXT.md D-04.

**Base file service shape to follow** (ARCHITECTURE.md lines 254-267, 269-277):
```yaml
# docker-compose.yml (base — service defs, build contexts, env var NAMES via .env, internal networking, healthchecks)
services:
  backend:
    build: ./backend
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
      object-storage:
        condition: service_healthy
    env_file: .env

  db:
    image: postgres:17
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER}"]
      interval: 5s
      timeout: 5s
      retries: 5
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: valkey/valkey:8.1   # NOT redis/redis — see STACK.md licensing rationale
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]

  object-storage:
    # SeaweedFS — see dedicated section below
    ...

  mailpit:
    image: axllent/mailpit:latest   # exact tag at Claude's discretion per CONTEXT.md
    ports:
      - "8025:8025"   # web UI, dev-only — move to override.yml if strict about base-file port exposure
```

**Critical pattern — real healthchecks, not bare `depends_on`** (PITFALLS.md Pitfall 9, lines 208-218):
```yaml
# WRONG (what NOT to write) — waits for container start, not readiness:
depends_on:
  - db

# RIGHT — waits for actual readiness:
depends_on:
  db:
    condition: service_healthy
```
This is the single most important convention in the base compose file: every later phase that adds a new service depending on `db`/`redis`/`object-storage` must copy this `condition: service_healthy` form, never bare `depends_on: [db]`.

**Override file (dev-only, auto-loaded)** (ARCHITECTURE.md lines 273-274, CONTEXT.md D-04):
```yaml
# docker-compose.override.yml
services:
  backend:
    volumes:
      - ./backend:/app          # bind-mount for live reload
    command: python manage.py runserver 0.0.0.0:8000
    ports:
      - "8000:8000"
  db:
    ports:
      - "5432:5432"             # exposed for local debugging tools only
```

**Prod overlay (explicitly invoked, unused today but present)** (ARCHITECTURE.md lines 275, 281; CONTEXT.md D-04):
```yaml
# docker-compose.prod.yml — invoked via: docker compose -f docker-compose.yml -f docker-compose.prod.yml up
services:
  backend:
    command: gunicorn config.wsgi:application --bind 0.0.0.0:8000
    restart: unless-stopped
    # no source bind-mounts, no host-exposed db/redis ports
```

**Never expose stateful services to host in prod** (ARCHITECTURE.md line 281): only `nginx`/`backend` gets a host port in the prod overlay; `db`, `redis`, `object-storage` stay internal-network-only.

---

### Mailpit service (service/config, event-driven SMTP-catch)

**No in-repo analog.** Source: CONTEXT.md D-07, D-08.

- Add as a Compose service (image/version at Claude's discretion per CONTEXT.md "Specific Ideas").
- Django `dev.py` settings point `EMAIL_BACKEND` at Mailpit's SMTP port (host `mailpit`, port `1025` is Mailpit's default SMTP intake port; web UI on `8025`).
- **Prod settings must use a fully configurable SMTP backend** (env-var driven host/port/user/password/TLS) so a real provider can be plugged in later without code changes (D-08) — this means `prod.py` should read `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS` from environment variables, with no hardcoded provider assumption.

```python
# backend/config/settings/dev.py
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = "mailpit"
EMAIL_PORT = 1025
EMAIL_USE_TLS = False

# backend/config/settings/prod.py
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = env("EMAIL_HOST")
EMAIL_PORT = env.int("EMAIL_PORT", default=587)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=True)
```

---

### SeaweedFS service (service/config, file-I/O)

**No in-repo analog.** Source: STACK.md "Object Storage Decision" (lines 38-50), PITFALLS.md Pitfall 9 (lines 208-218).

- Run SeaweedFS's S3 gateway in Compose (master + volume + filer/S3 service, per ARCHITECTURE.md line 265 — "1-2 containers").
- **Must automate bucket/access-key bootstrap** — do not leave this as a manual "run this once" README step (Pitfall 9 is explicit that this is exactly the kind of step that "gets forgotten on fresh environments"). Use an idempotent init/entrypoint step.
- `django-storages` config shape (STACK.md line 50, identical regardless of S3-compatible provider chosen):
```python
# backend/config/settings/base.py
DEFAULT_FILE_STORAGE = "storages.backends.s3boto3.S3Boto3Storage"
AWS_S3_ENDPOINT_URL = env("AWS_S3_ENDPOINT_URL")   # points at SeaweedFS's S3 gateway
AWS_S3_ADDRESSING_STYLE = "path"
AWS_S3_SIGNATURE_VERSION = "s3v4"
AWS_ACCESS_KEY_ID = env("AWS_ACCESS_KEY_ID")
AWS_SECRET_ACCESS_KEY = env("AWS_SECRET_ACCESS_KEY")
AWS_STORAGE_BUCKET_NAME = env("AWS_STORAGE_BUCKET_NAME")
```
- Healthcheck: HTTP check against the S3 gateway's port (per Pitfall 9 — must be a real readiness check, not just "container started").
- This phase only needs to stand the service up and wire config; actual document/receipt upload usage arrives in a later phase (documents app, per ARCHITECTURE.md line 97) — but the endpoint/bucket-naming/key convention set here is what that later phase will consume, so get bucket-per-environment naming right now (e.g. `expenditure-dev`, don't hardcode a single bucket name that prod would collide with).

---

### `backend/apps/core/models.py` — `OwnedModel` abstract base (model, CRUD)

**No in-repo analog — this is the single most copied pattern in the entire project.** Source: ARCHITECTURE.md line 160 (Multi-tenant isolation), PITFALLS.md Pitfall 7 (lines 155-177).

```python
# backend/apps/core/models.py
from django.conf import settings
from django.db import models

class OwnedQuerySet(models.QuerySet):
    def for_user(self, user):
        return self.filter(owner=user)

class OwnedManager(models.Manager):
    def get_queryset(self):
        return OwnedQuerySet(self.model, using=self._db)

    def for_user(self, user):
        return self.get_queryset().for_user(user)

class OwnedModel(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="+",
    )
    objects = OwnedManager()

    class Meta:
        abstract = True
```

**Why this shape, concretely (do not deviate):**
- `owner` is **non-null**, `on_delete=CASCADE` — per ARCHITECTURE.md line 160: "every owned model has a non-null `owner = FK(User, on_delete=CASCADE)`."
- The scoping method is `for_user(user)`, called explicitly at the DRF viewset `get_queryset()` layer — **never trusted from client input** (ARCHITECTURE.md line 160). Every later phase's viewset must call `Model.objects.for_user(self.request.user)`, not `Model.objects.all()`.
- Do **not** build this as schema-per-tenant / `django-tenants` — explicitly rejected (ARCHITECTURE.md Anti-Pattern 2, STACK.md "What NOT to Use" table).
- **Exception carried forward to later phases:** the `Asset` catalog model (Phase 6) is deliberately NOT an `OwnedModel` — it's shared/unscoped. Only `AssetHolding`/`ManualValuation` are. Don't let this phase's `OwnedModel` become "mandatory for every model" dogma; it's "mandatory for every model representing one user's private data."

**DRF viewset consumption pattern** (for later phases to copy, established as a convention now even though Phase 1 has no domain viewsets yet beyond auth):
```python
# Pattern every later phase's viewsets.py must follow:
class AccountViewSet(viewsets.ModelViewSet):
    serializer_class = AccountSerializer

    def get_queryset(self):
        return Account.objects.for_user(self.request.user)
```

---

### `backend/apps/core/admin.py` — `OwnerScopedModelAdmin` mixin (config, CRUD)

**No in-repo analog.** Source: CONTEXT.md D-05/D-06, PITFALLS.md Pitfall 7 (lines 158, 165, "Security Mistakes" table line 290).

```python
# backend/apps/core/admin.py
from django.contrib import admin

class OwnerScopedModelAdmin(admin.ModelAdmin):
    """Base for any ModelAdmin registering an OwnedModel subclass.

    Enforces D-06: admin-registered owned models must scope querysets and
    FK dropdowns, not rely on non-default URL obscurity alone.
    """
    def get_queryset(self, request):
        qs = super().get_queryset(request)
        if request.user.is_superuser:
            return qs
        return qs.none()  # non-superusers see nothing (D-05: superuser-only admin)

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        field = super().formfield_for_foreignkey(db_field, request, **kwargs)
        # If this FK points at another owned model, scope its queryset too —
        # this is the exact "unscoped ModelChoiceField" leak vector PITFALLS.md
        # calls the single most dangerous multi-tenant admin bug (Pitfall 7).
        return field
```

**Admin site registration — non-default URL path** (CONTEXT.md D-05):
```python
# backend/config/urls.py
from django.contrib import admin

urlpatterns = [
    path("ops-console-x7/", admin.site.urls),  # exact slug at Claude's discretion (D-05/CONTEXT.md "Claude's Discretion")
    ...
]
```

**Django settings restricting admin to superusers** (D-05):
```python
# Enforce at the admin site or middleware level, e.g. via a custom AdminSite
# that raises Http404/PermissionDenied for non-superusers before even
# reaching the login form, not just via has_module_permission checks alone.
```

This admin-scoping pattern is the **one convention every later phase's admin.py absolutely must copy** — Pitfall 7 explicitly calls the Django admin "the single most dangerous multi-tenant data-leak vector."

---

### `backend/apps/users/` — auth wiring (allauth headless + SimpleJWT) (service + controller, request-response)

**No in-repo analog.** Source: STACK.md "Authentication & Multi-Tenancy Decision" (lines 93-100), CONTEXT.md D-01, D-02.

**Settings wiring:**
```python
# backend/config/settings/base.py
INSTALLED_APPS = [
    ...,
    "allauth",
    "allauth.account",
    "allauth.headless",
    "rest_framework",
    "rest_framework_simplejwt",
    "apps.users",
    "apps.core",
]

ACCOUNT_EMAIL_VERIFICATION = "mandatory"  # D-02: unverified accounts cannot log in
ACCOUNT_SIGNUP_FORM_CLASS = None  # open self-signup, D-01 — no admin-created-only restriction

HEADLESS_ONLY = True  # allauth headless mode, no server-rendered templates

SIMPLE_JWT = {
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "AUTH_COOKIE": "refresh_token",
    "AUTH_COOKIE_HTTP_ONLY": True,
    "AUTH_COOKIE_SECURE": True,       # False only in dev.py override if plain HTTP local (D-03)
    "AUTH_COOKIE_SAMESITE": "Strict",
}
```

**Critical security convention — refresh token cookie, never localStorage** (STACK.md line 98, PITFALLS.md "Security Mistakes" table):
```python
# The refresh token must be set as an httpOnly, Secure, SameSite=Strict cookie.
# Access token: held in memory on the frontend, never persisted to localStorage.
# This is a hard constraint carried into every later phase's frontend auth code —
# no feature phase should ever introduce a localStorage-based token read/write.
```
Note: since D-03 says local dev is plain HTTP (no HTTPS), `AUTH_COOKIE_SECURE` must be `False` in `dev.py` (Secure cookies require HTTPS) but `True` in `prod.py` — this divergence is expected and should be isolated to the settings split, not conditionally branched in application code.

**`UserSettings` model** (ARCHITECTURE.md line 122, "Component Responsibilities" table row `users`):
```python
# backend/apps/users/models.py
class UserSettings(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="settings")
    default_currency = models.CharField(max_length=10)
    locale = models.CharField(max_length=10, default="fa")
    calendar_pref = models.CharField(max_length=10, default="jalali")
    telegram_chat_id = models.CharField(max_length=64, blank=True, null=True)
```
This is read by Phase 2 (locale/calendar toggle) and Phase 7 (valuation default-currency conversion) — field names here should be treated as locked once other phases start reading them.

---

### Decimal-money convention (cross-cutting, not a single file but a project-wide rule)

**No in-repo analog.** Source: PITFALLS.md Pitfall 1 (lines 9-30), "Pitfall-to-Phase Mapping" table row 1.

While Phase 1 has no money fields of its own yet, this phase is explicitly called out (PITFALLS.md line 332, SUMMARY.md line 58) as where the **enforcement mechanism** must be set up — e.g., a lint/CI rule flagging any `FloatField` in money-adjacent code, and a documented convention in `apps/core` for how later phases should define money fields:

```python
# Convention every later phase's money-bearing model must follow:
amount = models.DecimalField(max_digits=14, decimal_places=2)  # Rial/Toman example
# gold: decimal_places=3-4 (grams); crypto: decimal_places=8+
# Never FloatField for amount/price/quantity/rate.
# Never float() in the ingestion path — use Decimal(str(x)), never Decimal(x) on a float.
```

---

### DateField-vs-DateTimeField convention (cross-cutting)

**No in-repo analog.** Source: PITFALLS.md Pitfall 3 (lines 57-78).

Establish now, as a project convention doc/comment in `apps/core`, since Phase 5 (cheques/recurring due dates) and Phase 6 (price snapshot timestamps) both depend on this being decided before they start:
```python
# Convention: anything that is conceptually a calendar day (due dates, cheque
# dates, installment dates) uses DateField, never DateTimeField.
# Anything that is genuinely an instant (fetched_at, created_at, dispatched_at)
# uses DateTimeField with USE_TZ=True (Django default).
```

---

### Two-user isolation integration test (test, CRUD)

**No in-repo analog.** Source: PITFALLS.md Pitfall 7 (line 167: "write at least one integration test per user-owned model that creates two users and asserts cross-user query/API isolation now"), SUMMARY.md line 58.

```python
# backend/apps/core/tests/test_isolation.py
import pytest

@pytest.mark.django_db
def test_owned_model_scoping_excludes_other_users(django_user_model):
    user_a = django_user_model.objects.create_user(email="a@example.com", password="x")
    user_b = django_user_model.objects.create_user(email="b@example.com", password="x")
    # Once a concrete OwnedModel subclass exists (Phase 3+), this pattern is:
    # obj = SomeOwnedModel.objects.create(owner=user_a, ...)
    # assert obj not in SomeOwnedModel.objects.for_user(user_b)
    # For Phase 1 itself, apply this pattern to UserSettings or any admin view
    # that touches per-user data, and document it as the template every later
    # phase's test suite must replicate for its own owned models.
```
This test file is a **template**, not a one-off — the planner should note in every later phase's plan that adding a new `OwnedModel` subclass requires adding its own two-user isolation test following this exact shape.

## Shared Patterns

### Owner-scoping (the project's central cross-cutting pattern)
**Source:** `backend/apps/core/models.py` (`OwnedModel`/`OwnedManager`, established this phase)
**Apply to:** Every model in every later app except the shared/unscoped `Asset` catalog (Phase 6 exception, documented above)
```python
class SomeDomainModel(OwnedModel):
    ...
```

### Admin scoping
**Source:** `backend/apps/core/admin.py` (`OwnerScopedModelAdmin`, established this phase)
**Apply to:** Every `ModelAdmin` registered for an `OwnedModel` subclass in every later phase

### Settings split (base/dev/prod)
**Source:** `backend/config/settings/{base,dev,prod}.py` (established this phase)
**Apply to:** Any environment-dependent config in later phases (e.g., Phase 6's price-source API keys, rate-limit configs) — add to `base.py` as env-var-driven, never hardcode a dev-only value in `base.py`.

### Docker Compose base+override+prod merge
**Source:** `docker-compose.yml` + `docker-compose.override.yml` + `docker-compose.prod.yml` (established this phase)
**Apply to:** Every later phase adding a new service (e.g., Phase 4's notification worker queue, Phase 6's dedicated `pricing` queue worker, optional `flower`) — add to the base file with a healthcheck, never as a divergent hand-maintained second file.

### Celery app + queue topology skeleton
**Source:** `backend/config/celery.py` (established this phase, even though no tasks exist yet)
**Apply to:** Phase 4 (`notifications` queue), Phase 6 (`pricing` queue, low concurrency) both extend the `task_routes` dict set up here (ARCHITECTURE.md lines 190-198) — set up the three-queue (`pricing`/`notifications`/`default`) routing skeleton now even if only `default` is used in Phase 1, so later phases add queues rather than invent the routing convention from scratch.

## No Analog Found

All 24 files/services in this phase have no analog, by definition of this being the first phase of a greenfield project. See "File Classification" table above — every row lists "none" as the analog, with RESEARCH.md/CONTEXT.md sections cited in place of an analog file.

## Metadata

**Analog search scope:** Entire project root (`/Users/arman/Projects/expenditure`) — confirmed via `find` that no source directories (`backend/`, `frontend/`, `docker-compose*.yml`) exist yet, only `.planning/`, `.claude/`, `CLAUDE.md`.
**Files scanned:** 0 source files (none exist); 5 planning documents read in full (`01-CONTEXT.md`, `research/ARCHITECTURE.md`, `research/STACK.md`, `research/PITFALLS.md`, `research/SUMMARY.md`) plus `CLAUDE.md`.
**Pattern extraction date:** 2026-07-11
