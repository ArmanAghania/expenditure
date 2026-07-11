from .base import *  # noqa: F401,F403

DEBUG = True
AUTH_COOKIE_SECURE = False  # D-03: plain HTTP locally — Secure cookies require HTTPS
ALLOWED_HOSTS = ["*"]

# Dev-only convenience default so a fresh cold start doesn't require setting ADMIN_URL
# just to run locally — base.py deliberately has no default (IN-01) so this literal
# value is never mistaken for something safe to reuse in a real deployment; prod.py
# has its own explicit, unrelated fail-closed check instead of falling back to this.
if ADMIN_URL is None:  # noqa: F405
    ADMIN_URL = "internal-admin-x7q2-dev-only/"

# Exposes /_allauth/openapi.json — used during Plan 01-07 implementation to verify the
# exact allauth headless response envelope (signup/login/pending-verification shapes)
# against the live, generated spec rather than assumption. Harmless to leave on in dev.
HEADLESS_SERVE_SPECIFICATION = True
