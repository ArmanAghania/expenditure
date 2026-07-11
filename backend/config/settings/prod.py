from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F401,F403

DEBUG = False
AUTH_COOKIE_SECURE = True

# Fail closed if the publicly-committed dev default ever reaches a real deployment —
# base.py's SECRET_KEY = env("SECRET_KEY", default="dev-insecure-secret-key-change-me")
# silently falls back to this well-known value if the env var is unset. This is also
# SimpleJWT's default SIGNING_KEY, so a real deployment running with this key would
# sign/verify every session and JWT with a secret anyone with repo access already has.
if SECRET_KEY == "dev-insecure-secret-key-change-me":
    raise ImproperlyConfigured("SECRET_KEY must be set via env var in production.")

# base.py has no ADMIN_URL default at all (IN-01) specifically so this obscurity path
# can never silently fall back to a value anyone with repo access already knows. Fail
# closed rather than let config/urls.py's `path(settings.ADMIN_URL, ...)` blow up with
# a confusing TypeError deep in Django's own URL resolution.
if ADMIN_URL is None:  # noqa: F405
    raise ImproperlyConfigured("ADMIN_URL must be explicitly set via env var in production.")

# Django's own session/CSRF cookies (sessionid/csrftoken) — used by allauth's headless
# browser client and IssueJWTFromSessionView's SessionAuthentication — are left at
# Django's insecure defaults unless explicitly hardened here; AUTH_COOKIE_SECURE above
# only governs the custom SimpleJWT refresh-token cookie.
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_SSL_REDIRECT = True

# Real EMAIL_HOST/EMAIL_HOST_USER/EMAIL_HOST_PASSWORD/EMAIL_USE_TLS values are injected
# via environment variables at deploy time (D-08) — no hardcoded provider assumption
# here. base.py's env()-driven EMAIL_* settings already read from the environment;
# this file intentionally does not override them with a specific provider's defaults.
