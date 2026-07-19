import environ
from datetime import timedelta
from pathlib import Path

from celery.schedules import crontab

BASE_DIR = Path(__file__).resolve().parent.parent.parent
env = environ.Env()
environ.Env.read_env(BASE_DIR / ".env")

SECRET_KEY = env("SECRET_KEY", default="dev-insecure-secret-key-change-me")
DEBUG = False  # overridden in dev.py

ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1", "backend"])

# Non-default admin URL path (D-05): the Django admin is never mounted at /admin/ — see
# config/urls.py and apps/core/admin.py's SuperuserAdminSite. No default here on
# purpose: this obscurity-as-defense-in-depth path must never be a value anyone with
# repo access already knows. dev.py supplies its own dev-only convenience default;
# prod.py fails closed (ImproperlyConfigured) if ADMIN_URL is left unset.
ADMIN_URL = env("ADMIN_URL", default=None)

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.sites",
    "rest_framework",
    "django_filters",  # importable module name is plural even though the PyPI
    # package is "django-filter" (singular) — verified against the installed
    # package's actual module path inside the pinned Docker image.
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "allauth",
    "allauth.account",
    "allauth.headless",
    "django_celery_beat",
    "apps.core",
    "apps.users",
    "apps.accounting",
    "apps.notifications",  # LOAD-BEARING name: CELERY_TASK_ROUTES below already routes
    # "apps.notifications.tasks.*" to the notifications queue (Phase 5, Plan 05-01).
    "apps.cheques",
    "apps.recurring",
    "apps.documents",
    "apps.assets",  # LOAD-BEARING name: CELERY_TASK_ROUTES below already routes
    # "apps.assets.tasks.*" to the pricing queue (Phase 1 skeleton, wired in Phase 8).
    "apps.reporting",  # cross-cutting aggregation (net worth) + export; NO Celery
    # routes — export is synchronous (D-08), so no CELERY_TASK_ROUTES entry.
    "apps.goals",  # Phase 11: savings goals (GOAL-*); request-path progress aggregation
    # reusing the assets.valuation primitives — NO Celery routes (all read-path).
    "apps.predictions",  # Phase 11: next-month spend prediction (PRED-*); the monthly
    # snapshot beat below lands on the default `celery` queue (no CELERY_TASK_ROUTES entry).
    "apps.gamification",  # Phase 12: badges/gamification (GAME-*); the daily reconcile
    # beat below lands on the default `celery` queue (beat entry added in plan 12-06).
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

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

AUTH_USER_MODEL = "users.User"
SITE_ID = 1

# --- django-allauth account config (65.x setting names) ---
ACCOUNT_LOGIN_METHODS = {"email"}
ACCOUNT_SIGNUP_FIELDS = ["email*", "password1*", "password2*"]
ACCOUNT_EMAIL_VERIFICATION = "mandatory"  # D-02: required before first login
ACCOUNT_UNIQUE_EMAIL = True
ACCOUNT_EMAIL_CONFIRMATION_EXPIRE_DAYS = 3  # Claude's discretion per CONTEXT.md
ACCOUNT_RATE_LIMITS = {}  # keep allauth's secure-by-default rate limits; don't disable
# users.User (Plan 01-03) has no `username` field at all (`username = None`,
# USERNAME_FIELD="email") — without this, allauth's forms crash with
# FieldDoesNotExist("User has no field named 'username'") trying to introspect a
# username field that was never removed from allauth's own defaults.
ACCOUNT_USER_MODEL_USERNAME_FIELD = None
# Without this (default False), allauth headless's password-reset-with-key endpoint
# changes the password successfully but does NOT establish a session afterward — the
# response reports is_authenticated=False (401) even on a fully successful reset,
# confirmed live via /_allauth/browser/v1/auth/password/reset. Setting this to True
# logs the user in immediately after a successful reset, matching this project's UX
# goal of a smooth reset -> logged-in round trip (the SPA can then immediately call
# /api/auth/token/ to mint the JWT pair, same as a normal login).
ACCOUNT_LOGIN_ON_PASSWORD_RESET = True

# --- allauth headless config ---
HEADLESS_ONLY = False  # keep classic allauth views too (useful during dev/admin)
HEADLESS_CLIENTS = ("browser",)  # session+CSRF client only — matches allauth's own react-spa example
HEADLESS_ADAPTER = "apps.users.adapters.HeadlessAdapter"
# NOTE: allauth headless's own token-strategy setting (the one that would enable its
# native JWT support) is intentionally never set here. That native JWT support returns
# both access and refresh tokens in the JSON response body with no httpOnly-cookie
# support, which would violate the locked "refresh token must be httpOnly, never
# localStorage" decision (RESEARCH.md's named anti-pattern). Instead, allauth's default
# session-based strategy (session+CSRF) is used for the browser client, and
# apps/users/auth_views.py's IssueJWTFromSessionView bridges that authenticated session
# into a real SimpleJWT pair immediately afterward.
FRONTEND_URL = env("FRONTEND_URL", default="http://localhost:5173")
HEADLESS_FRONTEND_URLS = {
    "account_confirm_email": f"{FRONTEND_URL}/verify-email/{{key}}",
    "account_reset_password": f"{FRONTEND_URL}/password/reset",
    "account_reset_password_from_key": f"{FRONTEND_URL}/password/reset/{{key}}",
    "account_signup": f"{FRONTEND_URL}/signup",
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=14),  # Claude's discretion per CONTEXT.md
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
}
AUTH_COOKIE_REFRESH = "refresh_token"
AUTH_COOKIE_SECURE = env.bool("AUTH_COOKIE_SECURE", default=False)  # True in prod.py
AUTH_COOKIE_SAMESITE = "Lax"

# CORS — required the moment frontend/backend are separate Compose services
CORS_ALLOWED_ORIGINS = [FRONTEND_URL]
CORS_ALLOW_CREDENTIALS = True

PASSWORD_RESET_TIMEOUT = 60 * 60 * 24 * 3  # 3 days, Claude's discretion per CONTEXT.md

DATABASES = {
    "default": env.db("DATABASE_URL", default="postgres://expenditure:devpassword-change-me@db:5432/expenditure"),
}

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": env("VALKEY_URL", default="redis://valkey:6379/0"),
    }
}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --- Logging (SECURITY: RESEARCH Pitfall 5 / threat T-05-07) ---
# httpx logs the full request URL at INFO on every call ("HTTP Request: POST <url> ..."),
# and the Telegram Bot API carries the bot token in the URL PATH
# (https://api.telegram.org/bot<token>/...). With the celery worker running at `-l info`
# and no LOGGING config, that INFO line would write the live token into
# `docker compose logs` on every poll (~30s) and every send. Pinning the httpx/httpcore
# loggers to WARNING suppresses the request line regardless of the worker's `-l` flag.
# `disable_existing_loggers: False` keeps Django's own and all app loggers intact.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "loggers": {
        "httpx": {"level": "WARNING"},
        "httpcore": {"level": "WARNING"},
    },
}

# DEFAULT_AUTHENTICATION_CLASSES is JWT-only for /api/*. DRF's session-cookie-based
# auth class is deliberately never added to this list — allauth's own headless views
# handle their session/CSRF auth internally at /_allauth/*; mixing that auth class into
# DRF's list here would reintroduce CSRF on endpoints meant to be pure bearer-token
# calls (RESEARCH.md's named Anti-Pattern).
REST_FRAMEWORK = {
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 50,
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
}

# SeaweedFS object storage (S3-compatible). Uses django-storages 1.14.x's current
# storages.backends.s3.S3Storage class name — the older, deprecated alias is never used.
STORAGES = {
    "default": {
        "BACKEND": "storages.backends.s3.S3Storage",
        "OPTIONS": {
            "access_key": env("AWS_ACCESS_KEY_ID", default="devkey"),
            "secret_key": env("AWS_SECRET_ACCESS_KEY", default="devsecret-change-me"),
            "bucket_name": env("AWS_STORAGE_BUCKET_NAME", default="expenditure-dev"),
            "endpoint_url": env("AWS_S3_ENDPOINT_URL", default="http://seaweedfs:8333"),
            "addressing_style": "path",
            "signature_version": "s3v4",
            "querystring_auth": True,
            # D-11: tighten presigned-GET lifetime from the 3600s default to 600s
            # (~10 min) -- long enough to open+view a receipt, short enough that a
            # leaked URL is not a durable public link. Set via this OPTIONS key, NOT
            # the deprecated top-level settings alias (07-RESEARCH.md).
            "querystring_expire": 600,
        },
    },
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}

CELERY_BROKER_URL = env("VALKEY_URL", default="redis://valkey:6379/0")
CELERY_RESULT_BACKEND = env("VALKEY_URL", default="redis://valkey:6379/0")
CELERY_TASK_ROUTES = {
    # Skeleton established now per ARCHITECTURE.md lines 190-198; no tasks route through
    # these yet in Phase 1, but the topology exists so Phase 4 (notifications) and
    # Phase 6/8/9 (pricing) add queues, not invent the routing convention from scratch.
    "apps.notifications.tasks.*": {"queue": "notifications"},
    "apps.assets.tasks.*": {"queue": "pricing"},
}

# Phase 6 (Pitfall 4): anchor Celery's "due today"/"overdue" day-boundary math to the
# user's day (Iran) rather than UTC. Django's TIME_ZONE stays "UTC" (all datetimes are
# stored/computed in UTC); this only governs how crontab beat schedules and Celery's own
# time reasoning interpret the local day. The reminder scan/overdue-flip tasks must
# themselves compute "today" in this zone (06-04/06-05), since CELERY_TIMEZONE drives the
# beat scheduler, not timezone.localdate() inside a worker.
CELERY_TIMEZONE = "Asia/Tehran"

# Phase 8 (D-09): a price whose last successful fetch is older than this many
# hours (or whose last fetch attempt failed) is surfaced as stale. Age-based,
# not failure-only — configurable here with a sensible default; a user-facing
# control is a later refinement (CONTEXT deferred item).
FX_STALE_THRESHOLD_HOURS = 24

# --- Telegram bot (Phase 5 notifications: D-01/D-03, RESEARCH Pattern 6) ---
# Both read from env with empty-string defaults so the deployment degrades gracefully
# when unset: the Telegram channel logs `not_configured` and every other channel is
# unaffected. TELEGRAM_BOT_TOKEN is a secret -- never committed, never logged (RESEARCH
# Pitfall 5); token interpolation is confined to apps/notifications/telegram.py (05-03).
# TELEGRAM_BOT_USERNAME builds the t.me/<username>?start=<code> deep link with no
# request-path API call.
TELEGRAM_BOT_TOKEN = env("TELEGRAM_BOT_TOKEN", default="")
TELEGRAM_BOT_USERNAME = env("TELEGRAM_BOT_USERNAME", default="")

# D-02: poll Telegram getUpdates every 30s (Plan 05-05). DatabaseScheduler syncs this
# entry into a PeriodicTask DB row on beat startup, tunable in admin afterward. Pitfall 8:
# the entry name `poll-telegram-updates` is STABLE -- entries removed from this dict are
# NOT auto-deleted from the DB and must be dropped explicitly (admin/migration).
CELERY_BEAT_SCHEDULE = {
    "poll-telegram-updates": {
        "task": "apps.notifications.tasks.poll_telegram_updates",
        "schedule": 30.0,  # seconds
    },
    # Phase 6 daily tasks (Pitfall 8: these entry names are STABLE — never rename them, or
    # DatabaseScheduler leaves the old PeriodicTask row orphaned. The task modules are
    # created in 06-05; a beat entry naming an as-yet-unregistered task is a startup
    # warning, never a settings-load error). Both land on the default `celery` queue
    # (no CELERY_TASK_ROUTES entry), which the worker already consumes via -Q celery,notifications.
    "materialize-recurring-occurrences": {
        "task": "apps.recurring.tasks.materialize_recurring_occurrences",
        "schedule": crontab(hour=1, minute=0),
    },
    "dispatch-due-reminders": {
        "task": "apps.recurring.tasks.dispatch_due_reminders",
        "schedule": crontab(hour=8, minute=0),
    },
    # Phase 8 (D-08/Pitfall 8): hourly free-market FX refresh. The entry name below is
    # STABLE — never rename it or DatabaseScheduler orphans the old PeriodicTask row.
    # ~Hourly is ample given the 24h stale threshold; the free-market rate moves intraday.
    # Routed to the `pricing` queue (CELERY_TASK_ROUTES) which the worker now consumes in
    # its -Q list (docker-compose.yml, 08-03).
    "refresh-fx-rates": {
        "task": "apps.assets.tasks.refresh_fx_rates",
        "schedule": crontab(minute=0),
    },
    # Phase 9 (09-05, D-07/Pitfall 8): three INDEPENDENT per-source refreshes + the daily
    # local-index sync, each on the `pricing` queue the worker ALREADY consumes — NO
    # docker-compose change this phase (the -Q pricing fix shipped in 08-03). Per-class
    # cadence (D-07): gold hourly, crypto ~10-min, tse only during بورس trading hours so
    # the market-hours-aware staleness (09-04 ignore_age) reads a weekend/evening last-close
    # as current, not stale. All four entry names are STABLE — never rename them or
    # DatabaseScheduler orphans the old PeriodicTask row (Pitfall 8).
    "refresh-gold-rates": {
        "task": "apps.assets.tasks.refresh_gold_rates",
        "schedule": crontab(minute=30),
    },
    "refresh-crypto-rates": {
        "task": "apps.assets.tasks.refresh_crypto_rates",
        "schedule": crontab(minute="*/10"),
    },
    # Sat–Wed 9:00–12:xx Tehran (CELERY_TIMEZONE) — بورس trading hours only.
    "refresh-tse-rates": {
        "task": "apps.assets.tasks.refresh_tse_rates",
        "schedule": crontab(day_of_week="sat-wed", hour="9-12", minute="*/15"),
    },
    # Daily local TseInstrument index sync feeding the request-path resolve @action (D-11).
    "sync-tse-instruments": {
        "task": "apps.assets.tasks.sync_tse_instruments",
        "schedule": crontab(hour=6, minute=0),
    },
    # Phase 11 (11-01, D-04/Open Q2/Pitfall 8): build the immutable per-category
    # PredictionSnapshot for the current period. Scheduled DAILY (NOT a Gregorian
    # day-1 crontab) — the task derives the current *Jalali* month itself and
    # get_or_creates, so the first write per Jalali period wins and later runs are
    # idempotent no-ops (a Jalali month-start never lines up with a Gregorian day 1).
    # The entry name below is STABLE — never rename it or DatabaseScheduler orphans
    # the old PeriodicTask row (Pitfall 8). Default `celery` queue.
    # The task module lands in a later plan; a beat entry naming an as-yet-
    # unregistered task is a startup warning, never a settings-load error.
    "build-prediction-snapshots": {
        "task": "apps.predictions.tasks.build_prediction_snapshots",
        "schedule": crontab(hour=2, minute=0),  # daily; task derives Jalali period + get_or_creates
    },
    # Phase 12 (12-06, GAME-03/GAME-04/D-05/Pitfall 2): the SINGLE, idempotent daily
    # award engine. Runs DAILY (NOT a Gregorian day-1 crontab) — the task derives the
    # just-closed *Jalali* month itself and awards via get_or_create, so the first run
    # backfills historical one-time badges once and every later run is a no-op. Scheduled
    # AFTER build-prediction-snapshots (hour=2) so the closed period's snapshots are locked
    # before under-budget reads them. The task IGNORES gamification_enabled (always computes
    # — D-05); the flag only hides frontend surfaces. The entry name below is STABLE — never
    # rename it or DatabaseScheduler orphans the old PeriodicTask row (Pitfall 8). Default
    # `celery` queue (no CELERY_TASK_ROUTES entry, same as predictions).
    "reconcile-gamification": {
        "task": "apps.gamification.tasks.reconcile_gamification",
        "schedule": crontab(hour=3, minute=0),  # daily; runs after build-prediction-snapshots
    },
}

# --- Email (D-07: Mailpit in dev, D-08: env-var-driven real SMTP in prod) ---
# Fully env-var-driven so Mailpit (dev) and a real SMTP provider (prod, provider
# choice itself deferred until actual deployment) are both just configuration,
# never a code change.
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = env("EMAIL_HOST", default="mailpit")  # Compose service name in dev
EMAIL_PORT = env.int("EMAIL_PORT", default=1025)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=False)
EMAIL_USE_SSL = env.bool("EMAIL_USE_SSL", default=False)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="noreply@expenditure.local")
