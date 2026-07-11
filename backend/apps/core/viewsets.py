from rest_framework import permissions, viewsets

from .models import ExampleOwnedRecord
from .permissions import IsOwner
from .serializers import ExampleOwnedRecordSerializer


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
