"""Goals domain model (GOAL-01/GOAL-02).

A `Goal` is a savings target (amount + deadline, both in the owner's
`default_currency` at create time — D-01) linked to many accounts and/or assets
via owner-scoped M2M (D-02). Progress (plan 11-03) = Σ linked balances/values
pivoted to `default_currency` ÷ target; the SAME account/asset MAY belong to
several goals (overlap allowed — no exclusivity constraint).

Money is Decimal only (never float, CLAUDE.md); `currency` is snapshotted on the
row so a later `default_currency` change does not reinterpret the stored target
(RESEARCH Open Q5). `deadline` is a Gregorian `DateField` at rest — Jalali
conversion happens only at the display boundary.
"""
from django.db import models

from apps.core.models import OwnedModel
from apps.users.models import CURRENCY_CHOICES


class Goal(OwnedModel):
    name = models.CharField(max_length=100)
    target = models.DecimalField(max_digits=20, decimal_places=3)  # default_currency (D-01)
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)  # snapshot (Open Q5)
    deadline = models.DateField()  # Gregorian at rest
    accounts = models.ManyToManyField(
        "accounting.Account", related_name="goals", blank=True
    )
    assets = models.ManyToManyField("assets.Asset", related_name="goals", blank=True)

    class Meta:
        ordering = ["deadline", "-id"]

    def __str__(self):
        return self.name
