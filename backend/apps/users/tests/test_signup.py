"""Integration test for AUTH-01 (signup) — RED today, made GREEN by Plan 01-07's
allauth headless signup endpoint + mandatory email verification wiring.

Exercises the real HTTP contract from 01-RESEARCH.md Pattern 2 (allauth headless
"browser" client) rather than any Django-internal shortcut, and confirms an actual
verification email was dispatched via Mailpit's REST API (Pitfall 5: don't treat
"email was sent" as untestable without a real inbox).
"""
import httpx
import pytest

MAILPIT_MESSAGES_URL = "http://mailpit:8025/api/v1/messages"


@pytest.mark.django_db
def test_signup_creates_inactive_until_verified_user_and_sends_email(api_client):
    resp = api_client.post(
        "/_allauth/browser/v1/auth/signup",
        {
            # allauth headless's SignupInput always takes a single "password" field
            # (never "password1"/"password2" double-entry) regardless of
            # ACCOUNT_SIGNUP_FIELDS — confirmed live via /_allauth/openapi.json's
            # generated `Signup` schema (RESEARCH.md Open Question 1).
            "email": "newsignup@example.com",
            "password": "s3cure-signup-pw-1",
        },
        format="json",
    )

    # ACCOUNT_EMAIL_VERIFICATION="mandatory" (CONTEXT.md D-02): signup must NOT
    # immediately grant a fully-authenticated session — allauth headless is expected
    # to report a pending email-verification flow rather than a plain, fully
    # authenticated 200.
    assert resp.status_code in (200, 401), (
        f"unexpected signup status {resp.status_code}: "
        f"{getattr(resp, 'data', resp.content)}"
    )
    if resp.status_code == 200:
        body = resp.json()
        assert body.get("meta", {}).get("is_authenticated") is not True, (
            "signup response reports a fully-authenticated session even though "
            "ACCOUNT_EMAIL_VERIFICATION is mandatory — verification is being skipped"
        )

    # Confirm a real verification email was actually dispatched — never trust a bare
    # 200/401 from the signup endpoint alone.
    messages = httpx.get(MAILPIT_MESSAGES_URL).json()
    assert messages["messages_count"] >= 1
    latest = messages["messages"][0]
    assert "newsignup@example.com" in latest["To"][0]["Address"]
