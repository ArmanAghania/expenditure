from .base import *  # noqa: F401,F403

DEBUG = False
AUTH_COOKIE_SECURE = True

# Real EMAIL_HOST/EMAIL_HOST_USER/EMAIL_HOST_PASSWORD/EMAIL_USE_TLS values are injected
# via environment variables at deploy time (D-08) — no hardcoded provider assumption
# here. base.py's env()-driven EMAIL_* settings already read from the environment;
# this file intentionally does not override them with a specific provider's defaults.
