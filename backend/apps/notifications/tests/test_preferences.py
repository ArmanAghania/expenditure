"""Integration tests for GET/PATCH /api/notifications/preferences/
(NotificationPreferenceView), covering NOTIF-04 / D-05: per-channel toggles + one
global lead time, at a no-ID-in-URL 1:1 endpoint (UserSettings precedent).

Mirrors apps/users/tests/test_settings.py: PATCH-persist-refresh, invalid → 400,
unauthenticated → 401, and the IDOR-by-construction guarantee (each user only ever
reaches their own row — there is no ID in the URL to guess).
"""
import pytest

PREFERENCES_URL = "/api/notifications/preferences/"


@pytest.mark.django_db
class TestNotificationPreferenceView:
    def test_get_defaults(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.get(PREFERENCES_URL)
        assert resp.status_code == 200
        assert resp.data == {
            "in_app_enabled": True,
            "email_enabled": True,
            "telegram_enabled": True,
            "lead_time_days": 3,
        }

    def test_patch_persists(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.patch(
            PREFERENCES_URL,
            {"email_enabled": False, "lead_time_days": 7},
            format="json",
        )
        assert resp.status_code == 200
        alice.notification_preference.refresh_from_db()
        assert alice.notification_preference.email_enabled is False
        assert alice.notification_preference.lead_time_days == 7

    def test_lead_time_over_30_rejected(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.patch(
            PREFERENCES_URL, {"lead_time_days": 31}, format="json"
        )
        assert resp.status_code == 400
        alice.notification_preference.refresh_from_db()
        assert alice.notification_preference.lead_time_days == 3

    def test_lead_time_negative_rejected(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.patch(
            PREFERENCES_URL, {"lead_time_days": -1}, format="json"
        )
        assert resp.status_code == 400

    def test_unauthenticated_401(self, api_client):
        assert api_client.get(PREFERENCES_URL).status_code == 401

    def test_no_id_in_url_no_cross_user_access(self, api_client, alice, bob):
        # Bob PATCHes his own preferences at the same URL; alice's row is untouched.
        api_client.force_authenticate(bob)
        resp = api_client.patch(
            PREFERENCES_URL, {"in_app_enabled": False}, format="json"
        )
        assert resp.status_code == 200
        bob.notification_preference.refresh_from_db()
        alice.notification_preference.refresh_from_db()
        assert bob.notification_preference.in_app_enabled is False
        assert alice.notification_preference.in_app_enabled is True
