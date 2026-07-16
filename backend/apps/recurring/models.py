from django.db import models

from apps.core.models import OwnedModel
from apps.users.models import CURRENCY_CHOICES

# Module-level X_CHOICES convention (apps/accounting/models.py).
KIND_CHOICES = [
    ("bill", "Bill"),
    ("installment", "Installment"),
]

OCCURRENCE_STATUS_CHOICES = [
    ("unpaid", "Unpaid"),
    ("paid", "Paid"),
    ("overdue", "Overdue"),
]


class RecurringItem(OwnedModel):
    """A monthly-cadence bill or installment template (RECUR-01, D-05/D-11).

    D-11: cadence is monthly, anchored on `next_due_date`, which the materialize
    beat task (06-05) rolls forward one Jalali month at a time. Dates are stored
    Gregorian in `DateField`s (never `DateTimeField`); Jalali conversion happens
    only at the API/UI display boundary (D-10).

    D-05 termination: when BOTH `installment_count` and `end_date` are null the
    item is open-ended (a standing bill); otherwise it stops after a fixed count
    or a hard end date. `is_active` is server-managed -- it auto-completes to
    False when the last occurrence is materialized (06-05), never set by a
    client.

    Money uses the repo-wide 20/3 Decimal precision ceiling, never Float
    (PITFALLS Pitfall 1). `category` is the
    EXPENSE category the generated ledger Transaction uses: recurring
    bills/installments are always expenses (UI-SPEC §4c).
    """

    kind = models.CharField(max_length=12, choices=KIND_CHOICES)
    name = models.CharField(max_length=200)
    amount = models.DecimalField(max_digits=20, decimal_places=3)  # expected per-period
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)
    linked_account = models.ForeignKey(
        "accounting.Account",
        on_delete=models.PROTECT,
        related_name="recurring_items",
    )
    category = models.ForeignKey(  # expense category the generated txn uses
        "accounting.Category",
        on_delete=models.PROTECT,
        related_name="recurring_items",
    )
    start_date = models.DateField()  # first period's due date (Gregorian)
    # Monthly cadence anchor (D-11); the materialize task rolls this forward.
    next_due_date = models.DateField(db_index=True)
    # Termination (D-05): open-ended when both null; else fixed count or end date.
    installment_count = models.PositiveSmallIntegerField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)  # auto-completes to False when done

    class Meta:
        ordering = ["next_due_date", "-id"]  # explicit ordering (Phase-1 deferred item)

    def __str__(self):
        return f"{self.kind} {self.name} ({self.amount} {self.currency})"


class Occurrence(OwnedModel):
    """A single per-period status row for a RecurringItem (RECUR-02, D-05).

    One Occurrence per (recurring_item, period). `period` is the natural dedupe
    key -- a Jalali "YYYY-MM" string (e.g. "1404-07") -- and the per-period
    uniqueness constraint (see Meta) makes materialization idempotent: the
    06-05 beat task can re-run without ever double-creating a period's row.

    `status` is a PLAIN CharField, NOT an FSM: only 3 states with no side-effects
    on transition (the ledger write lives in the pay service, not here), and
    `overdue` is a time-derived flip -- the FSM library earns its keep on Cheque
    (side-effect on bounce) but is overkill here. `transaction` back-links the
    ledger row the pay service creates; `on_delete=SET_NULL` so deleting the
    Transaction never cascade-deletes occurrence history.
    """

    recurring_item = models.ForeignKey(
        RecurringItem,
        on_delete=models.CASCADE,
        related_name="occurrences",
    )
    period = models.CharField(max_length=7)  # Jalali "YYYY-MM" natural dedupe key
    due_date = models.DateField(db_index=True)  # Gregorian
    expected_amount = models.DecimalField(max_digits=20, decimal_places=3)
    status = models.CharField(  # plain CharField, NOT FSM -- simple 3-state, no side-effects
        max_length=10, choices=OCCURRENCE_STATUS_CHOICES, default="unpaid"
    )
    transaction = models.OneToOneField(  # set on pay (D-01)
        "accounting.Transaction",
        on_delete=models.SET_NULL,
        related_name="occurrence",
        null=True,
        blank=True,
    )

    class Meta:
        ordering = ["due_date", "-id"]
        constraints = [
            models.UniqueConstraint(  # idempotent materialization key
                fields=["recurring_item", "period"], name="uniq_recurring_period"
            ),
        ]

    def __str__(self):
        return f"{self.recurring_item_id}:{self.period} ({self.status})"
