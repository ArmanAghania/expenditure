"""Occurrence pay operation (D-01/D-02).

Mirrors apps/cheques/services.py's cash_cheque atomic boundary: paying an
occurrence creates a REAL Phase-4 ledger `Transaction` (so balances and reports
move), links it back to the occurrence, and flips its status to "paid" -- all
inside ONE database transaction. A mid-block failure rolls the whole thing back:
no orphan Transaction row, occurrence left unpaid.

Recurring bills/installments are ALWAYS expenses (UI-SPEC §4c), so -- unlike
cash_cheque which signs by cheque direction -- the Transaction is always an
expense with a negative signed amount and no income_source.

Inputs are trusted here (positive Decimal amount, owned FKs): validation lives
upstream in ConfirmedPaySerializer + the viewset.
"""
from django.db import transaction

from apps.accounting.models import Transaction


@transaction.atomic
def pay_occurrence(*, occurrence, owner, account, category, amount, date, note=""):
    """Create the confirmed expense ledger Transaction, link it, and mark the
    occurrence paid -- all-or-nothing (D-01). `amount` is the confirmed POSITIVE
    magnitude; the sign is always negative (expense). Raises ValueError
    ("already_paid") if the occurrence is already paid -- the viewset maps this
    to HTTP 409 -- guarding against a double-pay that would create a duplicate
    ledger Transaction (T-06-10)."""
    if occurrence.status == "paid":
        raise ValueError("already_paid")
    txn = Transaction.objects.create(
        owner=owner,
        kind="expense",
        account=account,
        category=category,
        amount=-amount,  # expense -> negative signed amount (D-01)
        date=date,
        note=note,
    )
    occurrence.transaction = txn
    occurrence.status = "paid"
    occurrence.save(update_fields=["status", "transaction"])
    return occurrence
