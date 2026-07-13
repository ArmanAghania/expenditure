"""Transfer pair operations (D-01).

ALL transfer mutations go through these functions -- the generic transaction
endpoint rejects kind='transfer' rows (Pitfall 3). ARCHITECTURE.md's thin-api
mandate: 'create a transfer' is one function.

A transfer between two of the user's own accounts is an atomic PAIR of
Transaction rows (out leg negative on the source account, in leg positive on
the destination) sharing one `transfer_group` UUID. Every function here runs
inside one database transaction: both legs or neither -- any exception rolls
back the whole pair, so money conservation can never be violated by a partial
write.

Ownership: every read goes through `.for_user(owner)` (never a raw owner
filter) -- an unowned/nonexistent group surfaces as Transaction.DoesNotExist,
which the API layer maps to 404 per the 404-not-403 convention.

Inputs are trusted here (positive Decimal amount, owned same-currency
accounts): validation lives upstream in TransferSerializer.
"""
import uuid

from django.db import transaction

from .models import Transaction


@transaction.atomic
def create_transfer(*, owner, from_account, to_account, amount, date, note=""):
    """Creates the D-01 pair. Both legs or neither -- any exception rolls
    back both. amount is a positive Decimal (validated upstream)."""
    group = uuid.uuid4()
    out_leg = Transaction.objects.create(
        owner=owner,
        kind="transfer",
        account=from_account,
        amount=-amount,
        date=date,
        note=note,
        transfer_group=group,
    )
    in_leg = Transaction.objects.create(
        owner=owner,
        kind="transfer",
        account=to_account,
        amount=amount,
        date=date,
        note=note,
        transfer_group=group,
    )
    return out_leg, in_leg


@transaction.atomic
def update_transfer(*, owner, transfer_group, from_account, to_account, amount, date, note=""):
    """Rewrites BOTH legs of the pair from the new values (pair-level PATCH).

    Locks the pair with select_for_update() so a concurrent update/delete of
    the same group serializes instead of interleaving. Raises
    Transaction.DoesNotExist for an unowned/unknown/incomplete group.
    """
    legs = list(
        Transaction.objects.for_user(owner)
        .select_for_update()
        .filter(transfer_group=transfer_group)
    )
    if len(legs) != 2:
        raise Transaction.DoesNotExist(
            f"Transfer pair {transfer_group} not found for owner."
        )

    out_leg = next(leg for leg in legs if leg.amount < 0)
    in_leg = next(leg for leg in legs if leg.amount > 0)

    out_leg.account = from_account
    out_leg.amount = -amount
    in_leg.account = to_account
    in_leg.amount = amount
    for leg in (out_leg, in_leg):
        leg.date = date
        leg.note = note
        leg.save()
    return out_leg, in_leg


@transaction.atomic
def delete_transfer(*, owner, transfer_group):
    """Deletes both legs of the pair. Raises Transaction.DoesNotExist for an
    unowned/unknown group (the API layer maps this to 404)."""
    legs = Transaction.objects.for_user(owner).filter(transfer_group=transfer_group)
    if legs.count() != 2:
        raise Transaction.DoesNotExist(
            f"Transfer pair {transfer_group} not found for owner."
        )
    legs.delete()
