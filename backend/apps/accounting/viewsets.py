import uuid
from decimal import Decimal

from django.db.models import DecimalField, OuterRef, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from apps.core.viewsets import OwnedModelViewSet, ProtectedErrorDestroyMixin

from . import services
from .filters import TransactionFilterSet
from .models import Account, Category, IncomeSource, Transaction
from .serializers import (
    AccountSerializer,
    CategorySerializer,
    IncomeSourceSerializer,
    TransactionSerializer,
    TransferSerializer,
)


def _group_by_currency(rows, *, id_key, out_id, name_key, negate):
    """Shapes a values().annotate(Sum) queryset into the D-06/D-07 response:
    {currency: [{out_id: id, "name": name, "total": "<positive decimal str>"}]}.

    Per-currency grouping is STRUCTURAL — the dict is keyed by currency, so a
    blended cross-currency total cannot exist by construction (T-04-19).
    Expense sums are negative under signed storage; negate=True flips them to
    positive magnitudes. Everything stays Decimal/str — zero float math.
    Insertion order is preserved: the queryset already sorts each currency's
    rows largest-magnitude first (spend: ascending signed total = most-negative
    first; income: descending total).
    """
    grouped = {}
    for row in rows:
        total = -row["total"] if negate else row["total"]
        grouped.setdefault(row["account__currency"], []).append(
            {out_id: row[id_key], "name": row[name_key], "total": str(total)}
        )
    return grouped


class AccountViewSet(ProtectedErrorDestroyMixin, OwnedModelViewSet):
    queryset = Account.objects.all()
    serializer_class = AccountSerializer

    def get_queryset(self):
        # The sanctioned get_queryset override shape (04-03 precedent): super()
        # FIRST (owner scoping preserved), then a display annotation only.
        # D-02: current_balance = opening_balance + SUM(transactions.amount) —
        # signed storage means one SUM, transfer legs included. Instances
        # serialized outside this queryset (create/update responses) miss the
        # annotation; AccountSerializer.get_current_balance carries the
        # aggregate fallback for those.
        # Django strips Meta.ordering from aggregated querysets (the same
        # mechanism behind Pitfall 4), so re-assert it explicitly — without
        # this the account list is unordered and pagination nondeterministic.
        return (
            super()
            .get_queryset()
            .annotate(
                txn_sum=Coalesce(
                    Sum("transactions__amount"),
                    Value(Decimal("0")),
                    output_field=DecimalField(max_digits=20, decimal_places=3),
                )
            )
            .order_by("name")
        )


class CategoryViewSet(ProtectedErrorDestroyMixin, OwnedModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["category_type"]


class IncomeSourceViewSet(ProtectedErrorDestroyMixin, OwnedModelViewSet):
    queryset = IncomeSource.objects.all()
    serializer_class = IncomeSourceSerializer


class TransactionViewSet(OwnedModelViewSet):
    queryset = Transaction.objects.all()
    serializer_class = TransactionSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_class = TransactionFilterSet

    def get_queryset(self):
        # The ONE sanctioned get_queryset override on an OwnedModelViewSet:
        # it calls super() FIRST (preserving owner scoping) and only adds a
        # display annotation. Each transfer leg gets its peer leg's account
        # name via a scalar subquery (no N+1); NULL for non-transfers, since
        # transfer_group IS NULL never matches the correlated filter.
        peer_account_name = Subquery(
            Transaction.objects.filter(transfer_group=OuterRef("transfer_group"))
            .exclude(pk=OuterRef("pk"))
            .values("account__name")[:1]
        )
        return (
            super()
            .get_queryset()
            .annotate(transfer_peer_account_name=peer_account_name)
            # D-09: N+1-free list-row attachment summary.
            .prefetch_related("attachments")
        )

    # Pitfall 3 guard: a transfer is an atomic PAIR of rows -- mutating one leg
    # through this generic endpoint would silently create/destroy money. The
    # serializer's validate() also rejects kind="transfer" on update paths;
    # these hooks are defense-in-depth and the only guard on DELETE (which has
    # no serializer).
    def perform_update(self, serializer):
        if serializer.instance.kind == "transfer":
            raise ValidationError({"detail": "use_transfer_endpoint"})
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        if instance.kind == "transfer":
            raise ValidationError({"detail": "use_transfer_endpoint"})
        super().perform_destroy(instance)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        """TXN-05/INCOME-02 reporting aggregation, grouped per currency
        (D-06/D-07 — never blended/converted; Phase 10 owns exchange rates).

        Reuses the exact same FilterSet as the list via filter_queryset(), so
        ?account= yields the per-account report and the frontend feeds it the
        identical query string as the list (D-09's shared filter state). The
        kind filters inherently exclude transfers (D-01). The explicit
        .order_by() AFTER .values().annotate() is load-bearing: Transaction's
        Meta.ordering would otherwise leak date/id into GROUP BY (Pitfall 4).
        """
        qs = self.filter_queryset(self.get_queryset())
        spend = (
            qs.filter(kind="expense")
            .values("account__currency", "category_id", "category__name")
            .annotate(total=Sum("amount"))
            .order_by("account__currency", "total")  # most-negative first — Pitfall 4
        )
        income = (
            qs.filter(kind="income")
            .values("account__currency", "income_source_id", "income_source__name")
            .annotate(total=Sum("amount"))
            .order_by("account__currency", "-total")
        )
        return Response(
            {
                "spend_by_category": _group_by_currency(
                    spend,
                    id_key="category_id",
                    out_id="category",
                    name_key="category__name",
                    negate=True,
                ),
                "income_by_source": _group_by_currency(
                    income,
                    id_key="income_source_id",
                    out_id="income_source",
                    name_key="income_source__name",
                    negate=False,
                ),
            }
        )


class TransferViewSet(viewsets.ViewSet):
    """Pair-level transfer endpoint (TXN-03/D-01), addressed by transfer_group.

    Deliberately NOT an OwnedModelViewSet: a transfer is not itself a model --
    it is an atomic PAIR of Transaction rows. Every mutation delegates to
    apps/accounting/services.py (ARCHITECTURE.md thin-api mandate: 'create a
    transfer' is one function); this class never queries Transaction rows
    directly. Ownership scoping lives inside the services via .for_user(),
    so an unowned/unknown group surfaces as DoesNotExist -> 404 here
    (404-not-403 convention).
    """

    permission_classes = [permissions.IsAuthenticated]

    def create(self, request):
        serializer = TransferSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        out_leg, in_leg = services.create_transfer(
            owner=request.user, **serializer.validated_data
        )
        return Response(
            self._pair_payload(out_leg, in_leg), status=status.HTTP_201_CREATED
        )

    def partial_update(self, request, pk=None):
        """Pair-level PATCH: requires the FULL body (same fields as POST) --
        both legs are rewritten from the complete new state, since a partial
        pair rewrite has no coherent meaning (which leg would keep old
        values?). The frontend's transfer edit dialog always submits the
        whole form (04-UI-SPEC.md §2e)."""
        group = self._parse_group(pk)
        serializer = TransferSerializer(
            data=request.data, context={"request": request, "is_update": True}
        )
        serializer.is_valid(raise_exception=True)
        try:
            out_leg, in_leg = services.update_transfer(
                owner=request.user, transfer_group=group, **serializer.validated_data
            )
        except Transaction.DoesNotExist:
            raise NotFound
        return Response(self._pair_payload(out_leg, in_leg))

    def destroy(self, request, pk=None):
        group = self._parse_group(pk)
        try:
            services.delete_transfer(owner=request.user, transfer_group=group)
        except Transaction.DoesNotExist:
            raise NotFound
        return Response(status=status.HTTP_204_NO_CONTENT)

    @staticmethod
    def _parse_group(pk):
        # A malformed (non-UUID) group id is indistinguishable from a
        # nonexistent one: 404, never a 500 from an unparseable filter value.
        try:
            return uuid.UUID(str(pk))
        except (ValueError, TypeError):
            raise NotFound

    @staticmethod
    def _pair_payload(out_leg, in_leg):
        return {
            "transfer_group": str(out_leg.transfer_group),
            "legs": TransactionSerializer([out_leg, in_leg], many=True).data,
        }
