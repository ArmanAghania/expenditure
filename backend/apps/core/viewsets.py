from django.db.models.deletion import ProtectedError
from rest_framework import permissions, status, viewsets
from rest_framework.response import Response

from .models import ExampleOwnedRecord
from .permissions import IsOwner
from .serializers import ExampleOwnedRecordSerializer


class ProtectedErrorDestroyMixin:
    """DELETE of a row referenced by PROTECT FKs returns 409 {"detail": "in_use"}
    instead of an unhandled ProtectedError 500 (Phase 4 Pitfall 1). The archive
    pattern is the sanctioned removal path for in-use reference data."""

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({"detail": "in_use"}, status=status.HTTP_409_CONFLICT)


class OwnedModelViewSet(viewsets.ModelViewSet):
    """Base for every viewset over an OwnedModel. Subclasses set only
    queryset/serializer_class — scoping and ownership assignment are automatic
    and cannot be forgotten because there is no other way to wire the class."""

    permission_classes = [permissions.IsAuthenticated, IsOwner]

    def get_queryset(self):
        return super().get_queryset().for_user(self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class ExampleOwnedRecordViewSet(OwnedModelViewSet):
    """Temporary Phase-1 fixture viewset proving OwnedModelViewSet works end-to-end
    via a real, routed DRF endpoint. See ExampleOwnedRecord's docstring."""

    queryset = ExampleOwnedRecord.objects.all()
    serializer_class = ExampleOwnedRecordSerializer
