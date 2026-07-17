"""Recurring HTTP surface (RECUR-01/RECUR-02, D-01/D-02).

RecurringItemViewSet is owner-scoped CRUD over bills/installments. OccurrenceViewSet
is READ-ONLY (occurrences are materialized by the 06-05 beat task, never created
via the API) plus one `pay` @action: it validates a ConfirmedPaySerializer body
and delegates to the atomic pay_occurrence service. Paying an already-paid
occurrence raises ValueError, which maps to HTTP 409 CONFLICT (T-06-10).

The combined cross-app Upcoming/Due aggregation endpoint is deliberately NOT
here -- it depends on the cheques app and lands in 06-04 to keep this plan free
of that dependency. Route registration also lives in 06-04 (backend/api/urls.py);
this module's own verification is `manage.py check` + the model/service tests.
"""
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed
from rest_framework.response import Response

from apps.core.viewsets import OwnedModelViewSet

from . import services
from .filters import OccurrenceFilterSet, RecurringItemFilterSet
from .models import Occurrence, RecurringItem
from .serializers import (
    ConfirmedPaySerializer,
    OccurrenceSerializer,
    RecurringItemSerializer,
)


class RecurringItemViewSet(OwnedModelViewSet):
    queryset = RecurringItem.objects.all()
    serializer_class = RecurringItemSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_class = RecurringItemFilterSet


class OccurrenceViewSet(OwnedModelViewSet):
    """Read (list/retrieve) + pay only. PUT/PATCH/DELETE are excluded via
    http_method_names; POST-to-list (create) is explicitly rejected so the ONLY
    way an occurrence's status ever changes is the pay @action (T-06-09)."""

    queryset = Occurrence.objects.all()
    serializer_class = OccurrenceSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_class = OccurrenceFilterSet
    # POST is kept for the pay @action; create() below rejects POST-to-list.
    http_method_names = ["get", "post", "head", "options"]

    def create(self, request, *args, **kwargs):
        raise MethodNotAllowed(
            "POST", detail="Occurrences are materialized by the system, not created."
        )

    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        """Mark an unpaid occurrence paid: validate the confirmed payload, then
        create the expense ledger Transaction + flip status atomically. An
        already-paid occurrence raises ValueError -> HTTP 409 (T-06-10)."""
        occurrence = self.get_object()  # owner-scoped -> 404 for cross-owner
        serializer = ConfirmedPaySerializer(
            data=request.data,
            context={
                "request": request,
                # CR-02: enforce account/item currency match server-side.
                "currency": occurrence.recurring_item.currency,
            },
        )
        serializer.is_valid(raise_exception=True)
        try:
            occurrence = services.pay_occurrence(
                occurrence=occurrence, owner=request.user, **serializer.validated_data
            )
        except ValueError:
            return Response(
                {"detail": "invalid_transition"}, status=status.HTTP_409_CONFLICT
            )
        return Response(OccurrenceSerializer(occurrence).data)
