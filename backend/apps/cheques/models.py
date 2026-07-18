from django.db import models
from django_fsm import FSMField, transition

from apps.core.models import OwnedModel
from apps.users.models import CURRENCY_CHOICES

# Module-level X_CHOICES convention (apps/accounting/models.py).
DIRECTION_CHOICES = [
    ("issued", "Issued"),
    ("received", "Received"),
]

CHEQUE_STATUS_CHOICES = [
    ("pending", "Pending"),
    ("cashed", "Cashed"),
    ("bounced", "Bounced"),
    ("cancelled", "Cancelled"),
]


class Cheque(OwnedModel):
    """A single issued/received cheque tracked through a centrally-enforced
    lifecycle (CHEQ-01/02/03, D-04).

    D-04: `status` is a django-fsm-2 `FSMField(protected=True)` -- direct
    assignment (`cheque.status = "cashed"`) raises AttributeError, so the ONLY
    way status changes is one of the three @transition methods below. Clients
    can never PATCH it (the serializer also marks it read-only); every
    transition is exposed as a distinct DRF @action. This is the project's
    first FSM.

    Money is `DecimalField(max_digits=20, decimal_places=3)` -- the repo-wide
    precision ceiling, never Float (PITFALLS Pitfall 1). Due dates are stored
    Gregorian in a `DateField` (never `DateTimeField`); Jalali conversion
    happens only at the API/UI display boundary (D-10).

    `counterparty` is a single free-text field (the payee for an issued cheque,
    the payer for a received one) whose label flips by direction in the UI.

    `transaction` back-links the ledger row the atomic cash service creates
    (D-01). `on_delete=SET_NULL` so deleting the Transaction later doesn't
    cascade-delete the cheque; a `cashed` cheque with a nulled transaction is a
    recoverable inconsistency the UI can surface, not silent data loss.
    """

    direction = models.CharField(max_length=10, choices=DIRECTION_CHOICES)
    counterparty = models.CharField(max_length=200)
    amount = models.DecimalField(max_digits=20, decimal_places=3)  # never Float
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)
    # Gregorian; Jalali only at the UI boundary (D-10). Never DateTimeField.
    due_date = models.DateField(db_index=True)
    linked_account = models.ForeignKey(
        "accounting.Account",
        on_delete=models.PROTECT,
        related_name="cheques",
        null=True,
        blank=True,
    )
    cheque_number = models.CharField(max_length=32, blank=True, default="")
    bank_name = models.CharField(max_length=100, blank=True, default="")
    note = models.CharField(max_length=500, blank=True, default="")
    status = FSMField(default="pending", protected=True, choices=CHEQUE_STATUS_CHOICES)
    # D-04: Gregorian date the cheque left `pending` (cashed/bounced/cancelled).
    # Set on the pending->terminal transition; one field suffices because the
    # FSM is terminal and `status` already records WHICH terminal state. Server-
    # set only (never a writable serializer field). Makes the "which cheques were
    # pending as-of date D" set reconstructable for NETW-02. Jalali only at the
    # UI boundary (D-10).
    resolved_on = models.DateField(null=True, blank=True, db_index=True)
    transaction = models.OneToOneField(
        "accounting.Transaction",
        on_delete=models.SET_NULL,
        related_name="cheque",
        null=True,
        blank=True,
    )

    class Meta:
        ordering = ["due_date", "-id"]  # explicit ordering (Phase-1 deferred item)

    def __str__(self):
        return f"{self.direction} cheque {self.amount} {self.currency} ({self.status})"

    # --- FSM transitions (D-04) -----------------------------------------------
    # A @transition changes state IN MEMORY only; the caller must .save()
    # afterward (the atomic cash service does this inside its transaction block).

    @transition(field=status, source="pending", target="cashed")
    def cash(self):
        """Side-effect-free guard on the pending->cashed edge. The atomic
        `cash_cheque` service sets `self.transaction` BEFORE calling this, then
        saves -- so the ledger Transaction and the status advance persist
        together or not at all."""
        pass

    @transition(field=status, source="pending", target="bounced")
    def bounce(self):
        """D-04: emit exactly one follow-up-reminder NotificationEvent on bounce.

        Producer contract (locked boundary): create a NotificationEvent row and
        nothing else -- never import a channel adapter. `get_or_create` keyed on
        the dedupe_key makes a re-run idempotent (no duplicate event). The
        NotificationEvent post_save signal defers dispatch to
        transaction.on_commit, so if the surrounding block rolls back the
        notification is cancelled too.

        Imported inside the method to avoid a module-level cross-app import
        cycle. Money is serialized as str, never float (CLAUDE.md).
        """
        from apps.notifications.models import NotificationEvent

        NotificationEvent.objects.get_or_create(
            owner=self.owner,
            dedupe_key=f"cheque:{self.pk}:bounced",
            defaults={
                "event_type": "cheque_bounced",
                "context": {
                    "cheque_id": self.pk,
                    "amount": str(self.amount),
                    "currency": self.currency,
                    "counterparty": self.counterparty,
                },
            },
        )

    @transition(field=status, source="pending", target="cancelled")
    def cancel(self):
        """Side-effect-free guard on the pending->cancelled edge."""
        pass
