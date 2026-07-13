"""Declarative query-param filtering for /api/transactions/ (TXN-06).

Amount filters operate on ABSOLUTE magnitude (Pitfall 5's filter half): the
user thinks "between 100 and 500" regardless of sign, storage is signed
(expense negative, income positive). Q-expressions -- no Abs() annotation, so
no alias-collision risk when both bounds are supplied. NumberFilter parses
through forms.DecimalField, so `value` is always a Decimal, never a float.

Date params are Gregorian ISO (YYYY-MM-DD) exclusively -- the frontend
converts Jalali picker values before the wire (04-02's date boundary).
An unparseable date is a 400 via DjangoFilterBackend, never a silent
unfiltered result (Pitfall 6).
"""
import django_filters as filters
from django.db.models import Q

from .models import TRANSACTION_KIND_CHOICES, Transaction


class TransactionFilterSet(filters.FilterSet):
    date_from = filters.DateFilter(field_name="date", lookup_expr="gte")
    date_to = filters.DateFilter(field_name="date", lookup_expr="lte")
    account = filters.NumberFilter(field_name="account_id")
    category = filters.NumberFilter(field_name="category_id")
    income_source = filters.NumberFilter(field_name="income_source_id")
    kind = filters.ChoiceFilter(choices=TRANSACTION_KIND_CHOICES)
    amount_min = filters.NumberFilter(method="filter_amount_min")
    amount_max = filters.NumberFilter(method="filter_amount_max")

    def filter_amount_min(self, queryset, name, value):
        # abs(amount) >= value  <=>  amount >= value OR amount <= -value
        return queryset.filter(Q(amount__gte=value) | Q(amount__lte=-value))

    def filter_amount_max(self, queryset, name, value):
        # abs(amount) <= value  <=>  -value <= amount <= value
        return queryset.filter(amount__gte=-value, amount__lte=value)

    class Meta:
        model = Transaction
        fields = []
