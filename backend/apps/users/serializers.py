from rest_framework import serializers

from .models import UserSettings


class UserSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserSettings
        fields = [
            "locale",
            "calendar_pref",
            "default_currency",
            "gamification_enabled",
        ]
        # No `user`/`id` field exposed -- this is always "my own settings" (see
        # UserSettingsView.get_object()), never addressable by another user's ID.
