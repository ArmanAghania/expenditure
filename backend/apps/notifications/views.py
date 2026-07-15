"""Non-viewset notification endpoints: the 1:1 preference view (this task) and the
Telegram link-code/status/unlink + test-notification views (Task 3).

None of these ever import channel/telegram modules — views only create a
NotificationEvent or read/NULL request.user state and return. Channel fan-out happens
in the dispatcher task off a post_save signal (05-05); calling channel code inline
from a view is the RESEARCH anti-pattern D-07 exists to disprove.
"""
from rest_framework import generics, permissions

from .serializers import NotificationPreferenceSerializer


class NotificationPreferenceView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /api/notifications/preferences/ — D-05 channel toggles + lead time.

    No ID in the URL: always operates on request.user's own preference row
    (UserSettingsView precedent), so it is IDOR-proof by construction. No
    lazy-create fallback here — the 05-01 post_save(User) signal + backfill migration
    guarantee the row exists; a missing row would be a data-integrity bug, not a
    case to paper over here."""

    serializer_class = NotificationPreferenceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user.notification_preference
