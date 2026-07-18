from decimal import Decimal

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


# --- Phase 11 shared scaffolding (Wave 0 gap) -------------------------------
# Reusable multi-currency + stale-asset fixtures every goals/predictions test
# needs. Model imports are LAZY (inside the fixture bodies) — conftest.py is
# imported at collection time, potentially before Django's app registry is
# ready, so importing app models at module top-level would raise
# AppRegistryNotReady. This mirrors the `_clear_cache` fixture above (which
# imports django.core.cache lazily for the same reason). Money is Decimal-only,
# never float (CLAUDE.md), and every row is owner-scoped so the fixtures compose
# for both apps/goals/tests and apps/predictions/tests.

# 1 USD = 500,000 IRR / 1 gold18k unit = 60,000,000,000 IRR (mirrors the constants
# apps/reporting/tests/test_net_worth.py already uses, so hand-computed figures line up).
MULTICURRENCY_USD_RATE = Decimal("500000")
STALE_GOLD_RATE = Decimal("60000000000")


@pytest.fixture
def multicurrency_user(alice):
    """`alice`, wired as a multi-currency user for goal/prediction conversion tests.

    Provides:
    - `UserSettings.default_currency = "USD"` (aggregate figures must pivot to it),
    - one IRR account (`irr_account`, opening 1,000,000) and one USD account
      (`usd_account`, opening 2) — so summing across them REQUIRES per-leg
      conversion (Pitfall 3: per-currency legs are never blended),
    - a FRESH `freemarket_fx` USD snapshot so `rate_as_of("USD", FX_SLUG, None)`
      returns `MULTICURRENCY_USD_RATE` (500,000) and is NOT stale.

    The created accounts + rate are attached to the returned user for convenience
    (`user.irr_account`, `user.usd_account`, `user.usd_rate`); the user is also
    fully usable via `Account.objects.for_user(user)`.
    """
    from django.contrib.auth import get_user_model
    from django.utils import timezone

    from apps.accounting.models import Account
    from apps.assets import catalog
    from apps.assets.valuation import FX_SLUG, rate_as_of
    from apps.users.models import UserSettings

    UserSettings.objects.update_or_create(
        user=alice, defaults={"default_currency": "USD"}
    )
    # Re-read so the reverse `settings` relation (used by net_worth/goal_progress
    # via `user.settings.default_currency`) reflects the write.
    user = get_user_model().objects.get(pk=alice.pk)

    irr_account = Account.objects.create(
        owner=user, name="IRR account", currency="IRR", opening_balance=Decimal("1000000")
    )
    usd_account = Account.objects.create(
        owner=user, name="USD account", currency="USD", opening_balance=Decimal("2")
    )
    catalog.upsert_rate(
        slug=FX_SLUG,
        symbol="USD",
        rate=MULTICURRENCY_USD_RATE,
        fetched_at=timezone.now(),  # fresh → not stale
        ok=True,
    )
    # Smoke assertion: the fresh USD rate resolves to the known Decimal.
    assert rate_as_of("USD", FX_SLUG, None) == MULTICURRENCY_USD_RATE

    user.irr_account = irr_account
    user.usd_account = usd_account
    user.usd_rate = MULTICURRENCY_USD_RATE
    return user


@pytest.fixture
def stale_priced_asset(alice):
    """An owned, STALE price-kind Asset that STILL contributes its last-known value.

    A gold holding (10 × `gold18k`) whose `PriceSource.last_successful_fetch_at`
    is aged past `FX_STALE_THRESHOLD_HOURS` (last attempt still succeeded), so
    `catalog.catalog_is_stale(...)` is True — yet `value_irr(asset)` returns the
    last-known `10 × STALE_GOLD_RATE` (never None from staleness alone, ASSET-06 /
    Pitfall 4). Owned by `alice` so it composes with `multicurrency_user` (same
    owner) when a test links a stale asset into a goal.
    """
    from datetime import timedelta

    from django.utils import timezone

    from apps.assets import catalog, valuation
    from apps.assets.models import Asset

    asset = Asset.objects.create(
        owner=alice, kind="gold", symbol="gold18k", quantity=Decimal("10"), name="Gold bar"
    )
    # Aged success (25h > the 24h default threshold) → age-based stale, last-known kept.
    catalog.upsert_rate(
        slug="gold",
        symbol="gold18k",
        rate=STALE_GOLD_RATE,
        fetched_at=timezone.now() - timedelta(hours=25),
        ok=True,
    )
    # Both load-bearing conditions asserted in the fixture (D-02 / Pitfall 4):
    assert catalog.catalog_is_stale(slug="gold", symbol="gold18k") is True
    assert valuation.value_irr(asset) == Decimal("10") * STALE_GOLD_RATE

    asset.expected_value_irr = Decimal("10") * STALE_GOLD_RATE
    return asset
