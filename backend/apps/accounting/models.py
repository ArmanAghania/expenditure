from django.db import models

from apps.core.models import OwnedModel
from apps.users.models import CURRENCY_CHOICES

CATEGORY_TYPE_CHOICES = [
    ("expense", "Expense"),
    ("income", "Income"),
]


class Account(OwnedModel):
    """A bank/cash/other holding container. `opening_balance` is set at creation
    and is never edited afterward (D-01) -- Phase 4 will define "current balance"
    as opening_balance + sum(transactions) on top of this same stored field,
    with no migration required. `currency` reuses Phase 2's curated 4-option
    CURRENCY_CHOICES verbatim (D-02) -- XAU/gold is a deliberate allowed value
    even though unusual for a spendable account; do not remove it."""

    name = models.CharField(max_length=100)
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)
    # max_digits=20/decimal_places=3 is the storage precision ceiling across all
    # 4 currencies (IRR needs 0 places, USD/EUR need 2, XAU needs 3 per
    # 03-UI-SPEC.md's display table) -- never FloatField (PITFALLS.md Pitfall 1).
    # Display-layer rounding to each currency's own decimal-place count happens
    # in formatMoney(), not here.
    opening_balance = models.DecimalField(max_digits=20, decimal_places=3)
    is_archived = models.BooleanField(default=False)

    class Meta:
        ordering = ["name"]  # closes Phase 1's deferred UnorderedObjectListWarning item

    def __str__(self):
        return self.name


class Category(OwnedModel):
    """Flat (no hierarchy, per D-03/REFINE-01) named grouping, split into
    expense and income lists via `category_type` rather than two separate
    models/tables -- one CRUD surface, filtered by `category_type` query param
    at the API layer (see viewsets.py), avoids duplicating near-identical
    model/serializer/viewset code for two lists that differ only by a label."""

    name = models.CharField(max_length=100)
    category_type = models.CharField(max_length=10, choices=CATEGORY_TYPE_CHOICES)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name
