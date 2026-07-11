"""Thin DRF routing layer over domain apps (ARCHITECTURE.md: `api/` mounts
viewsets from `apps.*`, it does not itself contain business logic)."""

from django.urls import path
from rest_framework.routers import DefaultRouter

from apps.core.viewsets import ExampleOwnedRecordViewSet
from apps.users.views import UserSettingsView

router = DefaultRouter()
router.register(
    "_internal/example-owned-records",
    ExampleOwnedRecordViewSet,
    basename="example-owned-record",
)

urlpatterns = router.urls + [
    path("users/me/settings/", UserSettingsView.as_view(), name="user-settings"),
]
