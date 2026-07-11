from rest_framework.permissions import BasePermission


class IsOwner(BasePermission):
    """Object-level defense-in-depth on top of queryset scoping — blocks any
    direct-object-ID access attempt that somehow bypasses get_queryset()."""

    def has_object_permission(self, request, view, obj):
        return getattr(obj, "owner_id", None) == request.user.id
