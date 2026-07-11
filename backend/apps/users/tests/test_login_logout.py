"""Integration tests for AUTH-02 (login) / AUTH-03 (logout) — RED today, made GREEN by
Plan 01-07's allauth headless login endpoint + the SimpleJWT bridge views
(IssueJWTFromSessionView / CookieTokenRefreshView / LogoutView, 01-RESEARCH.md
Pattern 2) at /api/auth/token/, /api/auth/token/refresh/, and the logout bridge view.
"""
import pytest

# NOTE: `allauth.account.models.EmailAddress` is imported lazily (inside the helpers
# below, not at module scope) because `allauth.account` isn't in INSTALLED_APPS until
# Plan 01-07 wires it up. A module-level import would make Django raise at collection
# time ("doesn't declare an explicit app_label and isn't in an application in
# INSTALLED_APPS"), which aborts collection for every test in this file — a broken RED,
# not a useful one. Deferring the import means only the tests that actually need
# allauth's EmailAddress model fail (at test-run time, with a clear cause), while
# collection itself always succeeds.


def _make_verified_user(django_user_model, email, password):
    from allauth.account.models import EmailAddress

    user = django_user_model.objects.create_user(email=email, password=password, is_active=True)
    EmailAddress.objects.create(user=user, email=email, verified=True, primary=True)
    return user


def _make_unverified_user(django_user_model, email, password):
    from allauth.account.models import EmailAddress

    user = django_user_model.objects.create_user(email=email, password=password, is_active=True)
    EmailAddress.objects.create(user=user, email=email, verified=False, primary=True)
    return user


@pytest.mark.django_db
def test_login_blocked_until_email_verified(api_client, django_user_model):
    _make_unverified_user(django_user_model, email="notverified@example.com", password="not-verified-pw-1")

    resp = api_client.post(
        "/_allauth/browser/v1/auth/login",
        {"email": "notverified@example.com", "password": "not-verified-pw-1"},
        format="json",
    )

    # A mandatory-verification account must never be reported as fully authenticated.
    is_fully_authenticated = resp.status_code == 200 and resp.json().get("meta", {}).get("is_authenticated") is True
    assert not is_fully_authenticated, "login succeeded for an unverified email address"


@pytest.mark.django_db
def test_login_succeeds_after_verification_and_returns_working_access_token(api_client, django_user_model):
    _make_verified_user(django_user_model, email="canlogin@example.com", password="can-login-pw-1")

    login_resp = api_client.post(
        "/_allauth/browser/v1/auth/login",
        {"email": "canlogin@example.com", "password": "can-login-pw-1"},
        format="json",
    )
    assert login_resp.status_code == 200
    assert login_resp.json().get("meta", {}).get("is_authenticated") is True

    token_resp = api_client.post("/api/auth/token/")
    assert token_resp.status_code == 200
    assert "access" in token_resp.json()

    refresh_cookie = token_resp.cookies.get("refresh_token")
    assert refresh_cookie is not None, "no refresh_token cookie set on /api/auth/token/"
    assert refresh_cookie["httponly"]


@pytest.mark.django_db
def test_refresh_extends_session(api_client, django_user_model):
    _make_verified_user(django_user_model, email="refreshme@example.com", password="refresh-pw-1")
    api_client.post(
        "/_allauth/browser/v1/auth/login",
        {"email": "refreshme@example.com", "password": "refresh-pw-1"},
        format="json",
    )
    token_resp = api_client.post("/api/auth/token/")
    refresh_cookie = token_resp.cookies.get("refresh_token")
    assert refresh_cookie is not None
    api_client.cookies["refresh_token"] = refresh_cookie.value

    refresh_resp = api_client.post("/api/auth/token/refresh/")
    assert refresh_resp.status_code == 200
    assert "access" in refresh_resp.json()
    assert refresh_resp.json()["access"] != token_resp.json()["access"]


@pytest.mark.django_db
def test_logout_blacklists_refresh_token_and_clears_cookie(api_client, django_user_model):
    _make_verified_user(django_user_model, email="logoutme@example.com", password="logout-pw-1")
    api_client.post(
        "/_allauth/browser/v1/auth/login",
        {"email": "logoutme@example.com", "password": "logout-pw-1"},
        format="json",
    )
    token_resp = api_client.post("/api/auth/token/")
    refresh_cookie = token_resp.cookies.get("refresh_token")
    assert refresh_cookie is not None
    old_refresh_value = refresh_cookie.value
    api_client.cookies["refresh_token"] = old_refresh_value

    # LogoutView, like every other /api/* endpoint, is JWT-bearer-only (never session)
    # per REST_FRAMEWORK's global DEFAULT_AUTHENTICATION_CLASSES — the access token
    # from /api/auth/token/ must be presented explicitly.
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_resp.json()['access']}")
    logout_resp = api_client.post("/api/auth/logout/")
    assert logout_resp.status_code == 204
    cleared_cookie = logout_resp.cookies.get("refresh_token")
    assert cleared_cookie is not None
    assert cleared_cookie.value == "" or str(cleared_cookie["max-age"]) == "0"

    # A reused (now-blacklisted) refresh token must be rejected, not silently accepted.
    api_client.cookies["refresh_token"] = old_refresh_value
    reuse_resp = api_client.post("/api/auth/token/refresh/")
    assert reuse_resp.status_code == 401
