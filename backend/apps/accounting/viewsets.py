from django_filters.rest_framework import DjangoFilterBackend

from apps.core.viewsets import OwnedModelViewSet

from .models import Account, Category, IncomeSource
from .serializers import AccountSerializer, CategorySerializer, IncomeSourceSerializer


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
