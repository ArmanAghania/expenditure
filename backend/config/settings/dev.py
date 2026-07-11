from .base import *  # noqa: F401,F403

DEBUG = True
AUTH_COOKIE_SECURE = False  # D-03: plain HTTP locally — Secure cookies require HTTPS
ALLOWED_HOSTS = ["*"]
