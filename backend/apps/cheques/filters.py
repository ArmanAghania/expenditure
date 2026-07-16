"""Declarative query-param filtering for /api/cheques/ (CHEQ-01/02/03).

Mirrors apps/accounting/filters.py: explicit declared choice filters with
`Meta.fields = []`. The Cheques UI splits issued/received via ?direction= and
filters the 4-state chip via ?status=.
"""
import django_filters as filters

from .models import CHEQUE_STATUS_CHOICES, DIRECTION_CHOICES, Cheque


class ChequeFilterSet(filters.FilterSet):
    direction = filters.ChoiceFilter(choices=DIRECTION_CHOICES)
    status = filters.ChoiceFilter(choices=CHEQUE_STATUS_CHOICES)

    class Meta:
        model = Cheque
        fields = []
