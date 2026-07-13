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


LIST_URL = "/api/transfers/"


def detail_url(group):
    return f"/api/transfers/{group}/"


def post_body(from_account, to_account, amount="100", **extra):
    return {
        "from_account": from_account.id,
        "to_account": to_account.id,
        "amount": amount,
        "date": "2026-07-13",
        **extra,
    }


@pytest.mark.django_db
class TestTransfersApi:
    def test_post_creates_pair(
        self, api_client, alice, alice_irr_checking, alice_irr_savings
    ):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            post_body(alice_irr_checking, alice_irr_savings, note="to savings"),
            format="json",
        )
        assert resp.status_code == 201, resp.data
        assert "transfer_group" in resp.data
        legs = resp.data["legs"]
        assert len(legs) == 2
        assert [leg["amount"] for leg in legs] == ["-100.000", "100.000"]
        assert {leg["kind"] for leg in legs} == {"transfer"}
        assert {leg["transfer_group"] for leg in legs} == {resp.data["transfer_group"]}
        assert Transaction.objects.count() == 2

    def test_cross_currency_rejected(
        self, api_client, alice, alice_irr_checking, alice_usd
    ):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL, post_body(alice_irr_checking, alice_usd), format="json"
        )
        assert resp.status_code == 400
        assert "currency_mismatch" in str(resp.data)
        assert Transaction.objects.count() == 0

    def test_same_account_rejected(self, api_client, alice, alice_irr_checking):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL, post_body(alice_irr_checking, alice_irr_checking), format="json"
        )
        assert resp.status_code == 400
        assert "same_account" in str(resp.data)

    def test_cross_owner_account_rejected(
        self, api_client, alice, alice_irr_checking, bob_irr
    ):
        api_client.force_authenticate(alice)
        # Bob's account on either side 400s as "does not exist" (scoped FK) --
        # indistinguishable from a nonexistent id.
        resp = api_client.post(
            LIST_URL, post_body(alice_irr_checking, bob_irr), format="json"
        )
        assert resp.status_code == 400
        resp = api_client.post(
            LIST_URL, post_body(bob_irr, alice_irr_checking), format="json"
        )
        assert resp.status_code == 400
        assert Transaction.objects.count() == 0

    def test_amount_must_be_positive(
        self, api_client, alice, alice_irr_checking, alice_irr_savings
    ):
        api_client.force_authenticate(alice)
        for bad_amount in ("0", "-10"):
            resp = api_client.post(
                LIST_URL,
                post_body(alice_irr_checking, alice_irr_savings, amount=bad_amount),
                format="json",
            )
            assert resp.status_code == 400, bad_amount
        assert Transaction.objects.count() == 0

    def test_archived_account_rejected_on_create(
        self, api_client, alice, alice_irr_checking, alice_irr_savings
    ):
        alice_irr_savings.is_archived = True
        alice_irr_savings.save()
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL, post_body(alice_irr_checking, alice_irr_savings), format="json"
        )
        assert resp.status_code == 400
        assert Transaction.objects.count() == 0

    def test_pair_patch(
        self, api_client, alice, alice_irr_checking, alice_irr_savings
    ):
        out_leg, in_leg = services.create_transfer(
            owner=alice,
            from_account=alice_irr_checking,
            to_account=alice_irr_savings,
            amount=Decimal("100"),
            date=TODAY,
        )
        group = out_leg.transfer_group
        api_client.force_authenticate(alice)
        resp = api_client.patch(
            detail_url(group),
            post_body(alice_irr_checking, alice_irr_savings, amount="250"),
            format="json",
        )
        assert resp.status_code == 200, resp.data
        assert resp.data["transfer_group"] == str(group)
        assert [leg["amount"] for leg in resp.data["legs"]] == ["-250.000", "250.000"]

        out_leg.refresh_from_db()
        in_leg.refresh_from_db()
        assert out_leg.amount == Decimal("-250.000")
        assert in_leg.amount == Decimal("250.000")
        assert Transaction.objects.count() == 2

    def test_pair_delete(
        self, api_client, alice, alice_irr_checking, alice_irr_savings
    ):
        out_leg, _ = services.create_transfer(
            owner=alice,
            from_account=alice_irr_checking,
            to_account=alice_irr_savings,
            amount=Decimal("100"),
            date=TODAY,
        )
        api_client.force_authenticate(alice)
        resp = api_client.delete(detail_url(out_leg.transfer_group))
        assert resp.status_code == 204
        assert Transaction.objects.count() == 0

    def test_unowned_group_404(
        self, api_client, alice, bob, alice_irr_checking, alice_irr_savings, bob_irr
    ):
        out_leg, _ = services.create_transfer(
            owner=alice,
            from_account=alice_irr_checking,
            to_account=alice_irr_savings,
            amount=Decimal("100"),
            date=TODAY,
        )
        group = out_leg.transfer_group
        bob_irr_2 = Account.objects.create(
            owner=bob, name="Bob IRR 2", currency="IRR", opening_balance="0"
        )
        api_client.force_authenticate(bob)
        # Body is fully valid for bob -- the 404 comes from the owner-scoped
        # group lookup in the service, not from body validation.
        resp = api_client.patch(
            detail_url(group), post_body(bob_irr, bob_irr_2, amount="50"), format="json"
        )
        assert resp.status_code == 404
        resp = api_client.delete(detail_url(group))
        assert resp.status_code == 404
        # Alice's pair survived bob's attempts.
        assert Transaction.objects.for_user(alice).count() == 2

    def test_malformed_group_404(self, api_client, alice):
        api_client.force_authenticate(alice)
        assert api_client.delete(detail_url("not-a-uuid")).status_code == 404

    def test_unauthenticated_rejected(
        self, api_client, alice_irr_checking, alice_irr_savings
    ):
        resp = api_client.post(
            LIST_URL, post_body(alice_irr_checking, alice_irr_savings), format="json"
        )
        assert resp.status_code == 401
        assert api_client.delete(detail_url(uuid.uuid4())).status_code == 401
