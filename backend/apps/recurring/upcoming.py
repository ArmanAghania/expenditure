"""Combined Upcoming/Due dashboard aggregation (D-03/D-09).

The single cross-app read of the phase: it imports BOTH `apps.cheques.Cheque`
and this app's `Occurrence` (06-04 depends on both apps, so the import is
legitimate here -- 06-03's viewsets deliberately stay cheque-free) and folds
them into one owner-scoped dashboard payload.

Two invariants the response contract enforces:

1. NEVER blend currencies (D-03). `expected` is a per-currency dict keyed by
   currency, so a cross-currency total cannot exist by construction (mirrors
   accounting._group_by_currency's structural grouping).

2. The overdue/upcoming partition uses an Asia/Tehran `today` boundary, NOT the
   UTC request-path date. The request path runs under Django's TIME_ZONE="UTC"
   (CELERY_TIMEZONE="Asia/Tehran" only affects the Celery workers), so a bare
   `timezone.localdate()` would classify a late-Tehran-evening due date a day
   early relative to 06-05's `dispatch_due_reminders` reminder scan -- the
   dashboard and the reminder MUST agree on which dates are overdue. So `today`
   is computed once, in Tehran, and reused for all three partitions.

Pending cheques never touch a balance (D-03) -- they only ever appear here as
Expected figures / due rows until cashed via the cheque cash @action.
"""
from datetime import timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.cheques.models import Cheque

from .models import Occurrence

# The request path runs under Django TIME_ZONE="UTC"; anchor "today" explicitly
# in Asia/Tehran so this agrees with 06-05's reminder scan (checker WARNING 3).
TEHRAN = ZoneInfo("Asia/Tehran")
UPCOMING_HORIZON_DAYS = 30  # UI-SPEC §Dashboard: a rolling +30-day horizon.


class UpcomingView(APIView):
    """GET /api/upcoming/ -- the combined Due/Upcoming dashboard payload across
    cheques and occurrences, owner-scoped and never currency-blended."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        # ONE Tehran-anchored boundary for all three partitions below.
        today = timezone.now().astimezone(TEHRAN).date()
        horizon = today + timedelta(days=UPCOMING_HORIZON_DAYS)

        cheques = Cheque.objects.for_user(user)
        occurrences = Occurrence.objects.for_user(user).select_related(
            "recurring_item"
        )

        pending_cheques = list(cheques.filter(status="pending"))
        bounced_cheques = list(cheques.filter(status="bounced"))

        # -- expected: per-currency incoming/outgoing from pending cheques.
        # Structural per-currency dict -> a blended cross-currency total is
        # impossible by construction (D-03). Money stays Decimal, out as str.
        expected = {}
        for chq in pending_cheques:
            bucket = expected.setdefault(
                chq.currency, {"incoming": Decimal("0"), "outgoing": Decimal("0")}
            )
            if chq.direction == "received":
                bucket["incoming"] += chq.amount
            else:  # issued -> money owed out
                bucket["outgoing"] += chq.amount
        expected = {
            currency: {"incoming": str(v["incoming"]), "outgoing": str(v["outgoing"])}
            for currency, v in expected.items()
        }

        # -- overdue: due_date strictly before the Tehran `today`, plus bounced
        # cheques (follow-up visibility). Oldest-due first.
        overdue = [
            self._cheque_row(c) for c in pending_cheques if c.due_date < today
        ]
        overdue += [self._cheque_row(c) for c in bounced_cheques]
        overdue += [
            self._occurrence_row(o)
            for o in occurrences.exclude(status="paid").filter(due_date__lt=today)
        ]
        overdue.sort(key=lambda row: row["due_date"])

        # -- upcoming: today <= due_date <= today+30d, ascending due_date.
        upcoming = [
            self._cheque_row(c)
            for c in pending_cheques
            if today <= c.due_date <= horizon
        ]
        upcoming += [
            self._occurrence_row(o)
            for o in occurrences.exclude(status="paid").filter(
                due_date__gte=today, due_date__lte=horizon
            )
        ]
        upcoming.sort(key=lambda row: row["due_date"])

        return Response(
            {"expected": expected, "overdue": overdue, "upcoming": upcoming}
        )

    @staticmethod
    def _cheque_row(cheque):
        # `name` = counterparty, `kind` = direction (issued|received).
        return {
            "type": "cheque",
            "kind": cheque.direction,
            "id": cheque.id,
            "name": cheque.counterparty,
            "amount": str(cheque.amount),
            "currency": cheque.currency,
            "due_date": cheque.due_date.isoformat(),
            "status": cheque.status,
        }

    @staticmethod
    def _occurrence_row(occurrence):
        # `name`/`kind`/`currency` come from the parent RecurringItem.
        item = occurrence.recurring_item
        return {
            "type": "occurrence",
            "kind": item.kind,
            "id": occurrence.id,
            # WR-02: carry the parent item id so the dashboard resolves the
            # occurrence -> item by id (occurrence ids are global) instead of by
            # name -- two items sharing a name no longer collide into a dead
            # "Mark paid" control.
            "recurring_item": item.id,
            "name": item.name,
            "amount": str(occurrence.expected_amount),
            "currency": item.currency,
            "due_date": occurrence.due_date.isoformat(),
            "status": occurrence.status,
        }
