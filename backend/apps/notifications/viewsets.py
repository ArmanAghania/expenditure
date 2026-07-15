"""Read-only, owner-scoped Notification viewset (NOTIF-01).

Deliberately NOT the full-CRUD owned base viewset: clients never create or delete
notification rows -- only InAppChannel writes them during dispatch (05-03 channels.py).
So this composes only ListModelMixin + RetrieveModelMixin + GenericViewSet (POST/DELETE
→ 405) plus two custom actions, keeping the same two owner-scoping overrides the base
uses. Cross-owner access is 404-not-403 by construction via .for_user() scoping
(apps/core/viewsets.py precedent; the @action precedent is TransactionViewSet.summary).
"""
from rest_framework import mixins, permissions, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone

from apps.core.permissions import IsOwner

from .models import Notification
from .serializers import NotificationSerializer


class NotificationViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    """Owner-scoped, read-only in-app notifications. Rows are created ONLY by
    InAppChannel (dispatcher), never through this endpoint."""

    queryset = Notification.objects.all()
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwner]

    def get_queryset(self):
        # super() FIRST preserves owner scoping (the sanctioned override shape);
        # Notification.Meta.ordering = ["-created_at"] gives newest-first.
        return super().get_queryset().for_user(self.request.user)

    @action(detail=False, methods=["get"], url_path="unread-count")
    def unread_count(self, request):
        """D-04 bell badge source: count of the caller's unread rows. Scoped by
        get_queryset(), so bob's rows can never affect alice's count."""
        count = self.get_queryset().filter(read_at__isnull=True).count()
        return Response({"count": count})

    @action(detail=True, methods=["post"], url_path="mark-read")
    def mark_read(self, request, pk=None):
        """Stamp read_at on the caller's own notification. get_object() runs against
        the owner-scoped queryset, so marking another user's row read is 404-not-403.
        Idempotent: a second call leaves the original read_at untouched."""
        notification = self.get_object()
        if notification.read_at is None:
            notification.read_at = timezone.now()
            notification.save(update_fields=["read_at"])
        return Response(NotificationSerializer(notification).data)
