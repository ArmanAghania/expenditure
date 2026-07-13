from django.db.models import OuterRef, Subquery
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.exceptions import ValidationError

from apps.core.viewsets import OwnedModelViewSet

from .filters import TransactionFilterSet
from .models import Account, Category, IncomeSource, Transaction
from .serializers import (
    AccountSerializer,
    CategorySerializer,
    IncomeSourceSerializer,
    TransactionSerializer,
)


class AccountViewSet(OwnedModelViewSet):
    queryset = Account.objects.all()
    serializer_class = AccountSerializer


class CategoryViewSet(OwnedModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["category_type"]


class IncomeSourceViewSet(OwnedModelViewSet):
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
        return super().get_queryset().annotate(
            transfer_peer_account_name=peer_account_name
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
