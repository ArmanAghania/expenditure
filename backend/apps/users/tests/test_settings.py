"""Integration tests for GET/PATCH /api/users/me/settings/ (UserSettingsView),
covering LOCALE-01 (locale persistence), LOCALE-03 (calendar_pref), and LOCALE-04
(curated default_currency choices). Uses APIClient.force_authenticate() per
test_isolation.py's own stated convention -- settings-scoping/validation logic is
orthogonal to the real JWT auth flow (already covered by test_login_logout.py).
"""
import pytest

SETTINGS_URL = "/api/users/me/settings/"


@pytest.mark.django_db
class TestUserSettingsView:
    def test_get_returns_own_settings(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.get(SETTINGS_URL)
        assert resp.status_code == 200
        assert set(resp.data.keys()) == {
            "locale",
            "calendar_pref",
            "default_currency",
            "gamification_enabled",
        }

    def test_patch_locale_persists(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.patch(SETTINGS_URL, {"locale": "en"}, format="json")
        assert resp.status_code == 200
        alice.settings.refresh_from_db()
        assert alice.settings.locale == "en"

    def test_patch_default_currency_persists(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.patch(
            SETTINGS_URL, {"default_currency": "XAU"}, format="json"
        )
        assert resp.status_code == 200
        alice.settings.refresh_from_db()
        assert alice.settings.default_currency == "XAU"

    def test_invalid_locale_rejected(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.patch(SETTINGS_URL, {"locale": "xx"}, format="json")
        assert resp.status_code == 400

    def test_invalid_default_currency_rejected(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.patch(
            SETTINGS_URL, {"default_currency": "GBP"}, format="json"
        )
        assert resp.status_code == 400

    def test_requires_authentication(self, api_client):
        resp = api_client.get(SETTINGS_URL)
        assert resp.status_code == 401

    def test_new_user_has_settings_row_via_signal(self, django_user_model):
        user = django_user_model.objects.create_user(
            email="fresh-signal-test@example.com",
            password="pw-12345",
            is_active=True,
        )
        assert user.settings is not None
        assert user.settings.locale == "fa"
        assert user.settings.calendar_pref == "jalali"
        assert user.settings.default_currency == "IRR"
