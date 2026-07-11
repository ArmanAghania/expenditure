from .base import *  # noqa: F401,F403

DEBUG = False
AUTH_COOKIE_SECURE = True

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
