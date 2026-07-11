import pytest
from rest_framework.test import APIClient


@pytest.fixture(autouse=True)
def _use_real_email_backend(settings):
    """Django's test-environment bootstrap (`django.test.utils.setup_test_environment`,
    invoked once per session by pytest-django's `django_db`/`db` fixtures)
    unconditionally overrides `EMAIL_BACKEND` to
    `django.core.mail.backends.locmem.EmailBackend`, which stashes messages in the
    in-memory `django.core.mail.outbox` list instead of actually delivering them
    anywhere. This project's auth tests intentionally verify *real* Mailpit dispatch
    over SMTP (Pitfall 5 in RESEARCH.md: never treat "email was sent" as untestable
    without a real inbox) — so the real, configured SMTP backend is restored for the
    duration of every test via pytest-django's `settings` fixture (itself a safely
    reverted `override_settings` wrapper)."""
    settings.EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"


@pytest.fixture(autouse=True)
def _clear_cache():
    """allauth's rate-limiting (ACCOUNT_RATE_LIMITS, e.g. the 3-minute
    EMAIL_CONFIRMATION_COOLDOWN keyed per-email) lives in Django's cache backend
    (Valkey), not the database — so it is NOT reset by pytest-django's per-test
    transaction rollback the way model state is. Without clearing it, two test runs
    within the cooldown window using the same hardcoded test email (e.g.
    test_signup.py/test_password_reset.py) would silently skip sending the second
    confirmation/reset email, making the assertion against Mailpit flaky depending on
    how recently the suite last ran. Clearing before every test keeps each test's
    rate-limit state isolated, matching the DB's own per-test isolation guarantee."""
    from django.core.cache import cache

    cache.clear()
    yield


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def alice(django_user_model):
    return django_user_model.objects.create_user(
        email="alice@example.com", password="alice-pw-1", is_active=True
    )


@pytest.fixture
def bob(django_user_model):
    return django_user_model.objects.create_user(
        email="bob@example.com", password="bob-pw-1", is_active=True
    )
