import environ
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
env = environ.Env()
environ.Env.read_env(BASE_DIR / ".env")

SECRET_KEY = env("SECRET_KEY", default="dev-insecure-secret-key-change-me")
DEBUG = False  # overridden in dev.py

ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1", "backend"])

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.sites",
    # third-party apps added by Plan 01-04 (rest_framework, django_filter) and
    # Plan 01-07 (allauth, allauth.account, allauth.headless, rest_framework_simplejwt,
    # rest_framework_simplejwt.token_blacklist, corsheaders) — this plan leaves the
    # INSTALLED_APPS list intentionally minimal, not empty, so later diffs are additive.
    "apps.core",
    "apps.users",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    # corsheaders.middleware.CorsMiddleware and allauth.account.middleware.AccountMiddleware
    # are inserted by Plan 01-07 at the correct positions (Cors first, Account after Auth).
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

CELERY_BROKER_URL = env("VALKEY_URL", default="redis://valkey:6379/0")
CELERY_RESULT_BACKEND = env("VALKEY_URL", default="redis://valkey:6379/0")
CELERY_TASK_ROUTES = {
    # Skeleton established now per ARCHITECTURE.md lines 190-198; no tasks route through
    # these yet in Phase 1, but the topology exists so Phase 4 (notifications) and
    # Phase 6/8/9 (pricing) add queues, not invent the routing convention from scratch.
    "apps.notifications.tasks.*": {"queue": "notifications"},
    "apps.assets.tasks.*": {"queue": "pricing"},
}
