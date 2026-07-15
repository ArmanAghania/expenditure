"""Thin DRF routing layer over domain apps (ARCHITECTURE.md: `api/` mounts
viewsets from `apps.*`, it does not itself contain business logic)."""

from django.urls import path
from rest_framework.routers import DefaultRouter

from apps.accounting.viewsets import (
    AccountViewSet,
    CategoryViewSet,
    IncomeSourceViewSet,
    TransactionViewSet,
    TransferViewSet,
)
from apps.core.viewsets import ExampleOwnedRecordViewSet
from apps.notifications.views import (
    NotificationPreferenceView,
    TelegramLinkCodeView,
    TelegramStatusView,
    TelegramUnlinkView,
    TestNotificationView,
)
from apps.notifications.viewsets import NotificationViewSet
from apps.users.views import UserSettingsView

router = DefaultRouter()
router.register(
    "_internal/example-owned-records",
    ExampleOwnedRecordViewSet,
    basename="example-owned-record",
)
router.register("accounts", AccountViewSet, basename="account")
router.register("categories", CategoryViewSet, basename="category")
router.register("income-sources", IncomeSourceViewSet, basename="income-source")
router.register("transactions", TransactionViewSet, basename="transaction")
router.register("transfers", TransferViewSet, basename="transfer")
router.register("notifications", NotificationViewSet, basename="notification")

# CAUTION: DRF's detail-route regex `[^/.]+` matches literal strings like
# "preferences"/"telegram"/"test", so these literal notification sub-paths MUST be
# listed BEFORE router.urls or `/api/notifications/preferences/` would resolve to
# NotificationViewSet.retrieve(pk="preferences"). Router-generated @action routes
# (unread-count, {pk}/mark-read) are safe — the router already orders list-routes
# ahead of the greedy {pk} detail route.
urlpatterns = [
    path("users/me/settings/", UserSettingsView.as_view(), name="user-settings"),
    path(
        "notifications/preferences/",
        NotificationPreferenceView.as_view(),
        name="notification-preferences",
    ),
    path(
        "notifications/telegram/",
        TelegramStatusView.as_view(),
        name="telegram-status",
    ),
    path(
        "notifications/telegram/link-code/",
        TelegramLinkCodeView.as_view(),
        name="telegram-link-code",
    ),
    path(
        "notifications/telegram/unlink/",
        TelegramUnlinkView.as_view(),
        name="telegram-unlink",
    ),
    path("notifications/test/", TestNotificationView.as_view(), name="notification-test"),
] + router.urls
