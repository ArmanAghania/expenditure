from django_filters.rest_framework import DjangoFilterBackend

from apps.core.viewsets import OwnedModelViewSet

from .models import Account, Category
from .serializers import AccountSerializer, CategorySerializer


class AccountViewSet(OwnedModelViewSet):
    queryset = Account.objects.all()
    serializer_class = AccountSerializer


class CategoryViewSet(OwnedModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["category_type"]
