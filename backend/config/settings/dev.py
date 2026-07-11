from .base import *  # noqa: F401,F403

DEBUG = True
AUTH_COOKIE_SECURE = False  # D-03: plain HTTP locally — Secure cookies require HTTPS
ALLOWED_HOSTS = ["*"]

# Exposes /_allauth/openapi.json — used during Plan 01-07 implementation to verify the
# exact allauth headless response envelope (signup/login/pending-verification shapes)
# against the live, generated spec rather than assumption. Harmless to leave on in dev.
HEADLESS_SERVE_SPECIFICATION = True
