from rest_framework import generics, permissions

from .models import UserSettings
from .serializers import UserSettingsSerializer


class UserSettingsView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /api/users/me/settings/ -- always operates on request.user's own
    UserSettings row, never addressable by ID. Reuses Phase 1's JWT bearer auth
    (REST_FRAMEWORK's global DEFAULT_AUTHENTICATION_CLASSES already applies here --
    no authentication_classes override, unlike auth_views.py's one deliberate
    session-auth exception for IssueJWTFromSessionView)."""

    serializer_class = UserSettingsSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user.settings
