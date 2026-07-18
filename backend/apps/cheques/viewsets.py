"""Cheque HTTP surface (CHEQ-01/02/03, D-04).

CRUD over pending cheques (owner-scoped by OwnedModelViewSet) plus one @action
per FSM transition: cash / bounce / cancel. An illegal transition (e.g. cashing
an already-cancelled cheque) raises django-fsm's TransitionNotAllowed, which
each action maps to HTTP 409 CONFLICT (T-06-05). `cash` additionally validates a
ConfirmedCashSerializer body and delegates to the atomic cash_cheque service.

Route registration lives in 06-04 (backend/api/urls.py); HTTP-level
isolation/409/balance proofs land there too. This module's own verification is
`manage.py check` + the model/service tests.
"""
from zoneinfo import ZoneInfo

from django.db import transaction
from django.utils import timezone
from django_fsm import TransitionNotAllowed
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.viewsets import OwnedModelViewSet

# IN-03: the request path runs under TIME_ZONE="UTC", but the net-worth trend
# anchors "today" in Asia/Tehran (reporting.services.TEHRAN). Stamp resolved_on in
# the same zone so a bounce/cancel near the UTC/Tehran day boundary is not dated a
# day off from the trend's day axis.
TEHRAN = ZoneInfo("Asia/Tehran")


def _tehran_today():
    return timezone.now().astimezone(TEHRAN).date()

from . import services
from .filters import ChequeFilterSet
from .models import Cheque
from .serializers import ChequeSerializer, ConfirmedCashSerializer


class ChequeViewSet(OwnedModelViewSet):
    queryset = Cheque.objects.all()
    serializer_class = ChequeSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_class = ChequeFilterSet

    def get_queryset(self):
        # D-09: N+1-free list-row attachment summary (owner scoping preserved by
        # super()).
        return super().get_queryset().prefetch_related("attachments")

    def destroy(self, request, *args, **kwargs):
        """WR-04: only a `pending` cheque may be deleted. A `cashed` cheque has a
        real ledger Transaction behind it (on_delete=SET_NULL merely nulls the
        back-link -- the money stays moved), so deleting it would orphan that row
        and a create-based Undo would re-materialize a fresh PENDING cheque with
        no transaction link, letting the user cash it AGAIN and double-count the
        entry. Terminal-state cheques therefore cannot round-trip through delete;
        return 409 (the frontend also hides the button for non-pending rows)."""
        cheque = self.get_object()
        if cheque.status != "pending":
            return Response(
                {"detail": "delete_not_allowed"}, status=status.HTTP_409_CONFLICT
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    def cash(self, request, pk=None):
        """Mark a pending cheque cashed: validate the confirmed payload, then
        create the ledger Transaction + advance the FSM atomically. The
        cheque's direction is passed into serializer context so income_source is
        required for a received cheque and forbidden for an issued one."""
        cheque = self.get_object()  # owner-scoped -> 404 (not 403) for cross-owner
        serializer = ConfirmedCashSerializer(
            data=request.data,
            context={
                "request": request,
                "direction": cheque.direction,
                "currency": cheque.currency,  # CR-02: enforce account/cheque currency match
            },
        )
        serializer.is_valid(raise_exception=True)
        try:
            cheque = services.cash_cheque(
                cheque=cheque, owner=request.user, **serializer.validated_data
            )
        except TransitionNotAllowed:
            return Response(
                {"detail": "invalid_transition"}, status=status.HTTP_409_CONFLICT
            )
        return Response(ChequeSerializer(cheque).data)

    @action(detail=True, methods=["post"])
    def bounce(self, request, pk=None):
        """Mark a pending cheque bounced. WR-01: the NotificationEvent
        `bounce()` creates and the status advance `save()` persists MUST commit
        together -- otherwise (in autocommit mode) the event's on_commit dispatch
        would fire the "bounced" notification even if the subsequent save failed,
        notifying the user of a bounce that never persisted. Wrapping both in one
        atomic block binds the on_commit dispatch to the same commit as the
        status change (mirrors the atomic cash_cheque service)."""
        cheque = self.get_object()
        try:
            with transaction.atomic():
                cheque.bounce()  # emits one deduped cheque_bounced NotificationEvent
                # D-04: record the terminal-transition date INSIDE the same atomic
                # block as the NotificationEvent+save, so resolved_on and the event
                # commit together (no linked transaction here -> use today's date,
                # Tehran-anchored to match the trend's day axis, IN-03).
                cheque.resolved_on = _tehran_today()
                cheque.save()
        except TransitionNotAllowed:
            return Response(
                {"detail": "invalid_transition"}, status=status.HTTP_409_CONFLICT
            )
        return Response(ChequeSerializer(cheque).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        cheque = self.get_object()
        try:
            with transaction.atomic():
                cheque.cancel()
                # D-04: record the terminal-transition date (no linked transaction
                # here -> use today's date, Tehran-anchored to match the trend's day
                # axis, IN-03) before persisting the status advance.
                cheque.resolved_on = _tehran_today()
                cheque.save()
        except TransitionNotAllowed:
            return Response(
                {"detail": "invalid_transition"}, status=status.HTTP_409_CONFLICT
            )
        return Response(ChequeSerializer(cheque).data)
