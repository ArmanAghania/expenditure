"""Transfer pair tests (TXN-03 / D-01).

Service-level tests prove the atomic pair semantics of
apps/accounting/services.py -- most importantly the forced mid-pair failure
rollback (THE load-bearing test of the phase: a transfer is both legs or
neither, money conservation can never be violated by a partial write).
API-level tests (appended in Task 2) cover the /api/transfers/ wire contract.

Uses the shared api_client/alice/bob fixtures from backend/conftest.py plus
local account fixtures. Money assertions use exact Decimals / 3-place strings
per the project-wide Decimal-as-string wire convention.
"""
import uuid
from datetime import date
from decimal import Decimal
from unittest import mock

import pytest

from apps.accounting import services
from apps.accounting.models import Account, Transaction

TODAY = date(2026, 7, 13)


@pytest.fixture
def alice_irr_checking(alice):
    return Account.objects.create(
        owner=alice, name="IRR Checking", currency="IRR", opening_balance="0"
    )


@pytest.fixture
def alice_irr_savings(alice):
    return Account.objects.create(
        owner=alice, name="IRR Savings", currency="IRR", opening_balance="0"
    )


@pytest.fixture
def alice_usd(alice):
    return Account.objects.create(
        owner=alice, name="USD Cash", currency="USD", opening_balance="0"
    )


@pytest.fixture
def bob_irr(bob):
    return Account.objects.create(
        owner=bob, name="Bob IRR", currency="IRR", opening_balance="0"
    )


@pytest.mark.django_db
class TestTransferService:
    def test_create_transfer_creates_signed_pair(
        self, alice, alice_irr_checking, alice_irr_savings
    ):
        out_leg, in_leg = services.create_transfer(
            owner=alice,
            from_account=alice_irr_checking,
            to_account=alice_irr_savings,
            amount=Decimal("100.000"),
            date=TODAY,
            note="move to savings",
        )
        assert Transaction.objects.count() == 2

        assert out_leg.account == alice_irr_checking
        assert out_leg.amount == Decimal("-100.000")
        assert in_leg.account == alice_irr_savings
        assert in_leg.amount == Decimal("100.000")

        for leg in (out_leg, in_leg):
            assert leg.kind == "transfer"
            assert leg.owner == alice
            assert leg.date == TODAY
            assert leg.note == "move to savings"

        assert out_leg.transfer_group is not None
        assert out_leg.transfer_group == in_leg.transfer_group

    def test_create_transfer_is_atomic(
        self, alice, alice_irr_checking, alice_irr_savings
    ):
        """THE load-bearing test of the phase (D-01): a forced failure between
        the two leg writes must roll back the first leg -- zero rows persist."""
        original_create = Transaction.objects.create
        calls = {"n": 0}

        def fail_on_second_create(*args, **kwargs):
            calls["n"] += 1
            if calls["n"] == 2:
                raise RuntimeError("forced mid-pair failure")
            return original_create(*args, **kwargs)

        with mock.patch.object(
            Transaction.objects, "create", side_effect=fail_on_second_create
        ):
            with pytest.raises(RuntimeError, match="forced mid-pair failure"):
                services.create_transfer(
                    owner=alice,
                    from_account=alice_irr_checking,
                    to_account=alice_irr_savings,
                    amount=Decimal("100.000"),
                    date=TODAY,
                )

        # The first leg WAS written inside the atomic block (two create calls
        # were attempted) -- the rollback must have erased it.
        assert calls["n"] == 2
        assert Transaction.objects.count() == 0

    def test_update_transfer_rewrites_both_legs(
        self, alice, alice_irr_checking, alice_irr_savings, alice_usd
    ):
        out_leg, in_leg = services.create_transfer(
            owner=alice,
            from_account=alice_irr_checking,
            to_account=alice_irr_savings,
            amount=Decimal("100.000"),
            date=TODAY,
        )
        group = out_leg.transfer_group

        # New destination account (currency validation is the serializer's
        # job upstream; the service trusts its inputs).
        new_to = Account.objects.create(
            owner=alice, name="IRR Wallet", currency="IRR", opening_balance="0"
        )
        new_out, new_in = services.update_transfer(
            owner=alice,
            transfer_group=group,
            from_account=alice_irr_checking,
            to_account=new_to,
            amount=Decimal("250"),
            date=date(2026, 7, 14),
            note="updated",
        )

        assert Transaction.objects.count() == 2
        assert new_out.pk == out_leg.pk  # legs are rewritten, not recreated
        assert new_in.pk == in_leg.pk
        assert new_out.transfer_group == group
        assert new_in.transfer_group == group

        new_out.refresh_from_db()
        new_in.refresh_from_db()
        assert new_out.amount == Decimal("-250.000")
        assert new_out.account == alice_irr_checking
        assert new_in.amount == Decimal("250.000")
        assert new_in.account == new_to
        for leg in (new_out, new_in):
            assert leg.date == date(2026, 7, 14)
            assert leg.note == "updated"

    def test_update_transfer_unknown_group_raises(
        self, alice, alice_irr_checking, alice_irr_savings
    ):
        with pytest.raises(Transaction.DoesNotExist):
            services.update_transfer(
                owner=alice,
                transfer_group=uuid.uuid4(),
                from_account=alice_irr_checking,
                to_account=alice_irr_savings,
                amount=Decimal("10"),
                date=TODAY,
            )

    def test_delete_transfer_removes_both_legs(
        self, alice, alice_irr_checking, alice_irr_savings
    ):
        out_leg, _ = services.create_transfer(
            owner=alice,
            from_account=alice_irr_checking,
            to_account=alice_irr_savings,
            amount=Decimal("100.000"),
            date=TODAY,
        )
        services.delete_transfer(owner=alice, transfer_group=out_leg.transfer_group)
        assert Transaction.objects.count() == 0

        with pytest.raises(Transaction.DoesNotExist):
            services.delete_transfer(owner=alice, transfer_group=uuid.uuid4())

    def test_service_reads_are_owner_scoped(
        self, alice, bob, alice_irr_checking, alice_irr_savings, bob_irr
    ):
        out_leg, _ = services.create_transfer(
            owner=alice,
            from_account=alice_irr_checking,
            to_account=alice_irr_savings,
            amount=Decimal("100.000"),
            date=TODAY,
        )
        group = out_leg.transfer_group

        with pytest.raises(Transaction.DoesNotExist):
            services.update_transfer(
                owner=bob,
                transfer_group=group,
                from_account=bob_irr,
                to_account=bob_irr,
                amount=Decimal("50"),
                date=TODAY,
            )
        with pytest.raises(Transaction.DoesNotExist):
            services.delete_transfer(owner=bob, transfer_group=group)

        # Alice's pair is untouched by bob's attempts.
        assert Transaction.objects.for_user(alice).count() == 2
        assert Transaction.objects.for_user(alice).filter(
            transfer_group=group, amount=Decimal("-100.000")
        ).exists()
