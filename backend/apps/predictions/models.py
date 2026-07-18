"""Prediction models (PRED-01/PRED-02).

The single stored artifact of the predictions app: an APPEND-ONLY, immutable
per-(owner, period, category) next-month spend forecast. Mirrors the
append-only shape of `apps/assets/models.py:144-159` (ValuationSnapshot) and the
per-period idempotency key of `apps/recurring/models.py:103-109` (Occurrence's
`uniq_recurring_period`).

Immutability is expressed structurally as a UniqueConstraint on
(owner, period, category): the monthly beat (11-05) only ever
`get_or_create`s against it — the FIRST write per Jalali period wins and every
later run of the daily beat within that period is a no-op. A snapshot is NEVER
`.update()`d — it is the locked source of truth the SpendForecast view reads
back (PRED-02). Money is Decimal-only (CLAUDE.md), dates are stored as a Jalali
"YYYY-MM" string only at this period-bucket boundary (the natural dedupe key,
mirroring `Occurrence.period`)."""
from django.db import models

from apps.core.models import OwnedModel
from apps.users.models import CURRENCY_CHOICES


class PredictionSnapshot(OwnedModel):
    """A locked, per-category monthly spend forecast for one Jalali period.

    `predicted_amount` is stored already pivoted to the owner's
    `default_currency` at compute time (D-03/Pitfall 3 — every per-currency leg
    is converted before it ever reaches this row; the currency it was locked in
    travels on the row so a later default-currency change never reinterprets a
    past forecast). Expense categories only (income is excluded from the
    forecast — D-03)."""

    period = models.CharField(max_length=7)  # Jalali "YYYY-MM" bucket (dedupe key)
    category = models.ForeignKey(
        "accounting.Category",
        on_delete=models.PROTECT,
        related_name="prediction_snapshots",
    )
    predicted_amount = models.DecimalField(max_digits=20, decimal_places=3)
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)

    class Meta:
        ordering = ["-period", "-id"]
        constraints = [
            models.UniqueConstraint(  # the immutability key — get_or_create only
                fields=["owner", "period", "category"],
                name="uniq_prediction_period_category",
            ),
        ]

    def __str__(self):
        return (
            f"{self.owner_id}:{self.period}:{self.category_id} = "
            f"{self.predicted_amount} {self.currency}"
        )
