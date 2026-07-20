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
from apps.assets.viewsets import AssetViewSet
from apps.cheques.viewsets import ChequeViewSet
from apps.core.viewsets import ExampleOwnedRecordViewSet
from apps.documents.viewsets import AttachmentViewSet
from apps.gamification.views import AchievementsView
from apps.goals.viewsets import GoalViewSet
from apps.notifications.views import (
    NotificationPreferenceView,
    TelegramLinkCodeView,
    TelegramStatusView,
    TelegramUnlinkView,
    TestNotificationView,
)
from apps.notifications.viewsets import NotificationViewSet
from apps.predictions.views import SpendForecastView
from apps.recurring.upcoming import UpcomingView
from apps.recurring.viewsets import OccurrenceViewSet, RecurringItemViewSet
from apps.reporting.views import ExportView, NetWorthView, TrendView, YearWheelView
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
router.register("cheques", ChequeViewSet, basename="cheque")
router.register("recurring-items", RecurringItemViewSet, basename="recurring-item")
router.register("occurrences", OccurrenceViewSet, basename="occurrence")
router.register("attachments", AttachmentViewSet, basename="attachment")
router.register("assets", AssetViewSet, basename="asset")
router.register("goals", GoalViewSet, basename="goal")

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
    # The tse ticker-resolve action is mapped explicitly at the NO-trailing-slash
    # URL so it matches the LOCKED 09-02 frontend wire contract
    # (`GET /api/assets/tse/resolve?q=…`) DIRECTLY — without the DefaultRouter's
    # trailing-slash 301 redirect hop. Must precede router.urls (which also
    # exposes the slash variant) so the literal path wins. Local-only (D-11).
    path(
        "assets/tse/resolve",
        AssetViewSet.as_view({"get": "resolve"}),
        name="asset-tse-resolve",
    ),
    # upcoming/ is a literal path; keep it before router.urls by convention (it
    # is not shadowed by any {pk} detail route, but the ordering rule is uniform).
    path("upcoming/", UpcomingView.as_view(), name="upcoming"),
    # Net-worth aggregate (NETW-01) — a literal path, before router.urls by the
    # file's ordering convention. 10-04/10-05 add trend/ + export/ alongside it.
    path("reporting/net-worth/", NetWorthView.as_view(), name="net-worth"),
    # Net-worth historical trend (NETW-02) — reconstructed on demand with as-of
    # rates; `range` is whitelisted in the view (bad value -> 400). Literal path,
    # before router.urls; adjacent to the net-worth path.
    path(
        "reporting/net-worth/trend/",
        TrendView.as_view(),
        name="net-worth-trend",
    ),
    # CSV export (EXPORT-01, D-08) — a synchronous owner-scoped ZIP-of-CSVs.
    # Literal path, before router.urls; adjacent to the other reporting paths.
    path("reporting/export/", ExportView.as_view(), name="reporting-export"),
    # YearWheel feed (UISC-01, D-01) — READ-ONLY income[12]/spend[12] for the
    # current Jalali year, converted to default_currency server-side and null-
    # degrading (D-01a). Literal path, before router.urls; adjacent to the other
    # reporting paths. Year/currency derived server-side (no untrusted param).
    path("reporting/year-wheel/", YearWheelView.as_view(), name="year-wheel"),
    # Predicted-vs-actual (PRED-02) — the /spend-forecast screen's read. Literal
    # path, before router.urls by the file's ordering convention; the period is
    # derived server-side (no untrusted param) and the snapshot is the locked
    # source of truth (D-04).
    path("predictions/current/", SpendForecastView.as_view(), name="spend-forecast"),
    # Achievements read (GAME-01/03) — the /achievements screen + widget's single
    # owner-scoped read. Literal path, before router.urls by the file's ordering
    # convention; user/period derived server-side (no untrusted param), payload
    # lists earned + locked catalog badges. Matches the 12-07 useAchievements hook.
    path(
        "gamification/achievements/",
        AchievementsView.as_view(),
        name="achievements",
    ),
] + router.urls
