"""Regression test for the CSRF bug found in Phase 2 Plan 02-06 Task 3's
plan-checker review: `IssueJWTFromSessionView` (backend/apps/users/auth_views.py,
mounted at POST /api/auth/token/) uses DRF's `SessionAuthentication`, which
enforces Django's CSRF check via `enforce_csrf(request)` on every
session-authenticated POST. Every OTHER test of this view in this test suite
(test_login_logout.py) uses the `api_client` fixture -- `rest_framework.test.APIClient`,
which defaults to `enforce_csrf_checks=False` -- so none of them would ever have
caught a missing/mismatched X-CSRFToken header the way a real browser's
CsrfViewMiddleware would. This file uses Django's own `Client(enforce_csrf_checks=True)`
instead, which is the only way to genuinely exercise that check, proving both that
the header is required (missing header -> 403) and that the frontend's
`allauthClient.ts` -> `getCsrfToken()` -> `LoginPage.tsx` fix is actually correct
(matching header -> 200).
"""
import pytest
from django.test import Client


def _make_verified_user(django_user_model, email, password):
    from allauth.account.models import EmailAddress

    user = django_user_model.objects.create_user(email=email, password=password, is_active=True)
    EmailAddress.objects.create(user=user, email=email, verified=True, primary=True)
    return user


@pytest.mark.django_db
def test_token_bridge_403s_without_csrf_header_under_real_csrf_enforcement(django_user_model):
    _make_verified_user(django_user_model, email="csrfmissing@example.com", password="csrf-missing-pw-1")
    client = Client(enforce_csrf_checks=True)

    # Prime the CSRF cookie exactly the way the frontend's ensureCsrfCookie()
    # does: a harmless GET through allauth headless's browser_view, which
    # calls get_token(request) on every request (GET included).
    session_resp = client.get("/_allauth/browser/v1/auth/session")
    csrftoken = session_resp.cookies["csrftoken"].value
    assert csrftoken

    login_resp = client.post(
        "/_allauth/browser/v1/auth/login",
        {"email": "csrfmissing@example.com", "password": "csrf-missing-pw-1"},
        content_type="application/json",
        HTTP_X_CSRFTOKEN=csrftoken,
    )
    assert login_resp.status_code == 200
    assert login_resp.json().get("meta", {}).get("is_authenticated") is True

    # The bug this test regresses against: calling the JWT bridge WITHOUT the
    # X-CSRFToken header must be rejected under real CSRF enforcement, even
    # though the session is genuinely authenticated. This is exactly what
    # happened when LoginPage.tsx called apiFetch() (a pure Bearer-token
    # client that never attaches this header) for this one bootstrap call.
    resp = client.post("/api/auth/token/")
    assert resp.status_code == 403


@pytest.mark.django_db
def test_token_bridge_succeeds_with_matching_csrf_header_under_real_csrf_enforcement(django_user_model):
    _make_verified_user(django_user_model, email="csrfpresent@example.com", password="csrf-present-pw-1")
    client = Client(enforce_csrf_checks=True)

    session_resp = client.get("/_allauth/browser/v1/auth/session")
    csrftoken = session_resp.cookies["csrftoken"].value
    assert csrftoken

    login_resp = client.post(
        "/_allauth/browser/v1/auth/login",
        {"email": "csrfpresent@example.com", "password": "csrf-present-pw-1"},
        content_type="application/json",
        HTTP_X_CSRFTOKEN=csrftoken,
    )
    assert login_resp.status_code == 200
    assert login_resp.json().get("meta", {}).get("is_authenticated") is True

    # Django's own login() call rotates the CSRF token on every successful
    # authentication (django.middleware.csrf.rotate_token, called to prevent
    # session-fixation/CSRF-token-fixation) -- the login response sets a NEW
    # csrftoken cookie, distinct from the pre-login one used above. A real
    # browser's cookie jar picks this rotated value up automatically (and so
    # does frontend/allauthClient.ts's getCsrfToken(), which reads
    # document.cookie fresh at call time) -- this test does the same via
    # client.cookies, which reflects the rotated Set-Cookie.
    rotated_csrftoken = client.cookies["csrftoken"].value
    assert rotated_csrftoken != csrftoken

    # With a matching (rotated) X-CSRFToken header -- exactly what
    # LoginPage.tsx's fixed direct-fetch call now sends via allauthClient.ts's
    # getCsrfToken() -- the same request succeeds under real CSRF enforcement.
    resp = client.post("/api/auth/token/", HTTP_X_CSRFTOKEN=rotated_csrftoken)
    assert resp.status_code == 200
    assert "access" in resp.json()
