"""Declarative query-param filtering for /api/recurring-items/ + /api/occurrences/.

Mirrors apps/cheques/filters.py: explicit declared choice filters with
`Meta.fields = []`. The Recurring UI splits bill/installment via ?kind= and the
occurrence list filters by ?recurring_item= and the 3-state ?status= chip.
"""
import django_filters as filters

from .models import KIND_CHOICES, OCCURRENCE_STATUS_CHOICES, Occurrence, RecurringItem


class RecurringItemFilterSet(filters.FilterSet):
    kind = filters.ChoiceFilter(choices=KIND_CHOICES)

    class Meta:
        model = RecurringItem
        fields = []


class OccurrenceFilterSet(filters.FilterSet):
    recurring_item = filters.NumberFilter(field_name="recurring_item_id")
    status = filters.ChoiceFilter(choices=OCCURRENCE_STATUS_CHOICES)

    class Meta:
        model = Occurrence
        fields = []
