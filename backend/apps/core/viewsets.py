from rest_framework import permissions, viewsets

from .permissions import IsOwner


class OwnedModelViewSet(viewsets.ModelViewSet):
    """Base for every viewset over an OwnedModel. Subclasses set only
    queryset/serializer_class — scoping and ownership assignment are automatic
    and cannot be forgotten because there is no other way to wire the class."""

    permission_classes = [permissions.IsAuthenticated, IsOwner]

    def get_queryset(self):
        return super().get_queryset().for_user(self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)
