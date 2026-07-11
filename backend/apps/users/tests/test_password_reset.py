"""Integration test for AUTH-04 (password reset) — RED today, made GREEN by Plan
01-07's allauth headless password-reset-request / reset-with-key endpoints.

Adapted from 01-RESEARCH.md's exact Mailpit-based email assertion code example
(lines 853-879): asserts a real reset email was dispatched via Mailpit's REST API,
then extracts the real reset key from the dispatched email body to prove the full
request -> email -> reset-with-key -> password-changed round trip, not just that the
request endpoint returned 200.
"""
import re

import httpx
import pytest

MAILPIT_MESSAGES_URL = "http://mailpit:8025/api/v1/messages"
MAILPIT_MESSAGE_DETAIL_URL = "http://mailpit:8025/api/v1/message/{message_id}"


@pytest.mark.django_db
def test_password_reset_request_sends_email_via_mailpit(api_client, django_user_model):
    user = django_user_model.objects.create_user(
        email="reset-me@example.com", password="orig-pw-1", is_active=True,
    )
    resp = api_client.post(
        "/_allauth/browser/v1/auth/password/request",
        {"email": user.email}, format="json",
    )
    assert resp.status_code in (200, 401)  # allauth returns 200/401 depending on flow state

    messages = httpx.get(MAILPIT_MESSAGES_URL).json()
    assert messages["messages_count"] >= 1
    latest = messages["messages"][0]
    assert user.email in latest["To"][0]["Address"]


@pytest.mark.django_db
def test_password_reset_with_key_changes_password(api_client, django_user_model):
    user = django_user_model.objects.create_user(
        email="reset-with-key@example.com", password="orig-pw-2", is_active=True,
    )
    api_client.post(
        "/_allauth/browser/v1/auth/password/request",
        {"email": user.email}, format="json",
    )

    # Extract the real reset key from the actual dispatched email body — never
    # assume/hardcode a key, since it's a real allauth-generated token.
    messages = httpx.get(MAILPIT_MESSAGES_URL).json()
    assert messages["messages_count"] >= 1
    latest_id = messages["messages"][0]["ID"]
    full_message = httpx.get(MAILPIT_MESSAGE_DETAIL_URL.format(message_id=latest_id)).json()
    body = (full_message.get("Text") or "") + (full_message.get("HTML") or "")
    match = re.search(r"/password/reset/([^\s\"'<]+)", body)
    assert match is not None, "no password-reset key link found in the dispatched email"
    reset_key = match.group(1)

    reset_resp = api_client.post(
        "/_allauth/browser/v1/auth/password/reset",
        {"key": reset_key, "password": "brand-new-pw-3"},
        format="json",
    )
    # This user was created directly via create_user() and never got a verified
    # EmailAddress (unlike test_login_logout.py's _make_verified_user helper). Per
    # D-02's mandatory-verification policy, ACCOUNT_LOGIN_ON_PASSWORD_RESET's
    # auto-login attempt after a successful reset is correctly blocked by the same
    # mandatory-email-verification gate that blocks a normal unverified login (401,
    # not 200) — confirmed live. The password change itself succeeds either way,
    # which is what actually matters here and is asserted below via check_password().
    assert reset_resp.status_code in (200, 401), (
        f"unexpected reset status {reset_resp.status_code}: {reset_resp.content}"
    )

    user.refresh_from_db()
    assert user.check_password("brand-new-pw-3")
