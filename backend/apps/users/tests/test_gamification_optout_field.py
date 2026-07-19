"""Round-trip tests for the GAME-04 / D-05 gamification opt-out flag on
UserSettings, exposed via GET/PATCH /api/users/me/settings/ (UserSettingsView).

Guards RESEARCH.md Pitfall 6: a new UserSettings field is invisible to the API
until it is added to UserSettingsSerializer's explicit `fields` whitelist — miss
that and the toggle silently resets on reload. These tests prove the flag defaults
True (opt-in-by-default), persists a PATCH to False across a fresh re-GET, and stays
scoped to the requester (User A's PATCH never leaks into User B's settings).

Mirrors test_settings.py's force_authenticate convention. UserSettings is a PLAIN
OneToOne model, so the reverse `settings` accessor is cached on the in-memory user —
persistence is asserted via a fresh re-GET (and refresh_from_db), never the cached
attribute, per the Phase-10/reporting reverse-accessor lesson.
"""
import pytest

SETTINGS_URL = "/api/users/me/settings/"


@pytest.mark.django_db
class TestGamificationOptOutField:
    def test_default_is_true_for_fresh_user(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.get(SETTINGS_URL)
        assert resp.status_code == 200
        assert resp.data["gamification_enabled"] is True

    def test_patch_false_persists_across_reget(self, api_client, alice):
        api_client.force_authenticate(alice)
        patch = api_client.patch(
            SETTINGS_URL, {"gamification_enabled": False}, format="json"
        )
        assert patch.status_code == 200
        assert patch.data["gamification_enabled"] is False

        # DB-level persistence (not the cached reverse accessor).
        alice.settings.refresh_from_db()
        assert alice.settings.gamification_enabled is False

        # A fresh re-GET must NOT silently reset the toggle (Pitfall 6).
        reget = api_client.get(SETTINGS_URL)
        assert reget.status_code == 200
        assert reget.data["gamification_enabled"] is False

    def test_patch_is_scoped_to_requester(self, api_client, alice, bob):
        api_client.force_authenticate(alice)
        resp = api_client.patch(
            SETTINGS_URL, {"gamification_enabled": False}, format="json"
        )
        assert resp.status_code == 200

        # Bob's own settings are untouched (still default True).
        bob.settings.refresh_from_db()
        assert bob.settings.gamification_enabled is True

        api_client.force_authenticate(bob)
        bob_get = api_client.get(SETTINGS_URL)
        assert bob_get.status_code == 200
        assert bob_get.data["gamification_enabled"] is True
