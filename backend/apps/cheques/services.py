"""Cheque cash operation (D-01/D-02).

The load-bearing cross-app boundary of this phase: cashing a cheque creates a
REAL Phase-4 ledger `Transaction` (so balances and reports move), links it back
to the cheque, and advances the protected FSM -- all inside ONE database
transaction. A mid-block failure rolls back the whole thing: no orphan
Transaction row, cheque left pending. This mirrors apps/accounting/services.py's
transfer-pair atomicity guarantee.

There is deliberately NO generic `create_transaction` service in the repo, so
this creates the Transaction directly via `Transaction.objects.create`, deriving
the sign from the cheque's direction:
  issued cheque cashed   -> expense (money leaves)  -> negative amount
  received cheque cleared -> income  (money arrives) -> positive amount, income_source

Inputs are trusted here (positive Decimal amount, owned FKs, income_source
required for received): validation lives upstream in ConfirmedCashSerializer +
the viewset's direction rule.
"""
from django.db import transaction

from apps.accounting.models import Transaction


@transaction.atomic
def cash_cheque(*, cheque, owner, account, category, amount, date, income_source=None, note=""):
    """Create the confirmed ledger Transaction, link it, and advance the FSM --
    all-or-nothing (D-01). `amount` is the confirmed POSITIVE magnitude; the
    sign derives from direction alone (mirrors TransactionSerializer's sign
    rule). Raises TransitionNotAllowed if the cheque is not pending, which rolls
    back the just-created Transaction."""
    kind = "expense" if cheque.direction == "issued" else "income"
    signed = -amount if kind == "expense" else amount
    txn = Transaction.objects.create(
        owner=owner,
        kind=kind,
        account=account,
        category=category,
        income_source=income_source,
        amount=signed,
        date=date,
        note=note,
    )
    cheque.transaction = txn
    # D-04: record the terminal-transition date from the SAME confirmed ledger
    # date we booked the Transaction with -- recoverable/exact, so the cheque's
    # pending history is reconstructable to the exact day (RESEARCH §Event-Log a).
    cheque.resolved_on = date
    cheque.cash()  # FSM guard pending->cashed; raises TransitionNotAllowed otherwise
    cheque.save()
    return cheque
