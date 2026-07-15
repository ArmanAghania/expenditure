"""Non-viewset notification endpoints: the 1:1 preference view (this task) and the
Telegram link-code/status/unlink + test-notification views (Task 3).

None of these ever import channel/telegram modules — views only create a
NotificationEvent or read/NULL request.user state and return. Channel fan-out happens
in the dispatcher task off a post_save signal (05-05); calling channel code inline
from a view is the RESEARCH anti-pattern D-07 exists to disprove.
"""
from django.conf import settings
from django.core.cache import cache
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import NotificationEvent, TelegramLinkCode
from .serializers import NotificationPreferenceSerializer

# Per-user 60s window on the D-07 test button (T-05-12: email/Telegram spam vector).
# cache.add returns False when the key already exists (existing Valkey cache; the
# conftest _clear_cache autouse fixture isolates it per test).
TEST_RATE_LIMIT_SECONDS = 60


def _telegram_configured() -> bool:
    """Telegram is usable only when BOTH the bot token and username are set. The
    username is needed to build the t.me deep link; the token to poll for /start."""
    return bool(settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_BOT_USERNAME)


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


class TelegramStatusView(APIView):
    """GET /api/notifications/telegram/ → {configured, linked, bot_username} (D-01).

    NEVER calls the Bot API getMe here — external I/O stays in Celery (RESEARCH
    Pattern 6). bot_username comes from env, so the Settings page renders correctly
    even when the Bot API host is unreachable. `linked` is simply whether the user's
    settings already carry a chat_id."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(
            {
                "configured": _telegram_configured(),
                "linked": bool(request.user.settings.telegram_chat_id),
                "bot_username": settings.TELEGRAM_BOT_USERNAME,
            }
        )


class TelegramLinkCodeView(APIView):
    """POST /api/notifications/telegram/link-code/ → a one-time deep-link code (D-01).

    Defense in depth: the UI disables the button when not configured, but the server
    also refuses (409 {"code": "not_configured"}) so a crafted request can't mint a
    useless code. Multiple outstanding codes are fine — each is single-use and expires
    in 15 min (TelegramLinkCode.issue). The chat_id is only ever claimed later by the
    polling task on a real /start tap — never through any client payload."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if not _telegram_configured():
            return Response(
                {"code": "not_configured"}, status=status.HTTP_409_CONFLICT
            )
        link_code = TelegramLinkCode.issue(request.user)
        return Response(
            {
                "code": link_code.code,
                "deep_link": (
                    f"https://t.me/{settings.TELEGRAM_BOT_USERNAME}"
                    f"?start={link_code.code}"
                ),
                "expires_at": link_code.expires_at,
            },
            status=status.HTTP_201_CREATED,
        )


class TelegramUnlinkView(APIView):
    """POST /api/notifications/telegram/unlink/ → NULL the caller's chat_id (D-01).

    Unlink ONLY ever NULLs — it never accepts a value. This, plus chat_id's absence
    from every writable serializer, is the proof-of-chat-control invariant (T-05-10):
    a user can point notifications at a chat only by proving control via /start."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user_settings = request.user.settings
        user_settings.telegram_chat_id = None
        user_settings.save(update_fields=["telegram_chat_id"])
        return Response({"linked": False})


class TestNotificationView(APIView):
    """POST /api/notifications/test/ → create a NotificationEvent and RETURN (D-07).

    This endpoint deliberately does NOT call channel code inline — the whole point of
    D-07 is proving the REAL pipeline: the post_save signal (05-05) queues
    dispatch_notification on commit, which fans out over the enabled channels. Calling
    channels here would defeat that. Rate limited per user (T-05-12) so the button
    can't be used to spam email/Telegram."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        rate_key = f"notifications:test-rate:{request.user.pk}"
        if not cache.add(rate_key, 1, timeout=TEST_RATE_LIMIT_SECONDS):
            return Response(
                {"code": "rate_limited"},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        NotificationEvent.objects.create(
            owner=request.user, event_type="test", context={}
        )
        return Response({"queued": True}, status=status.HTTP_202_ACCEPTED)
