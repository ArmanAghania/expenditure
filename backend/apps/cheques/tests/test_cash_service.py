"""cash_cheque atomic service + ConfirmedCashSerializer tests (CHEQ-03 / D-01/D-02).

The load-bearing test here is the atomicity proof (mirrors Phase 4's transfer
rollback): forcing a mid-block failure AFTER the ledger Transaction has been
created must leave ZERO orphan Transaction rows and the cheque still pending --
the cross-app write and the FSM advance are all-or-nothing.

Uses the shared `alice`/`bob` fixtures from backend/conftest.py.
"""
from datetime import date
from decimal import Decimal
from unittest import mock

import pytest
from rest_framework.test import APIRequestFactory

from apps.accounting.models import Account, Category, IncomeSource, Transaction
from apps.cheques import services
from apps.cheques.models import Cheque
from apps.cheques.serializers import ConfirmedCashSerializer

TODAY = date(2026, 7, 17)


@pytest.fixture
def alice_account(alice):
    return Account.objects.create(
        owner=alice, name="IRR Checking", currency="IRR", opening_balance="0"
    )


@pytest.fixture
def alice_expense_cat(alice):
    return Category.objects.create(
        owner=alice, name="Rent", category_type="expense"
    )


@pytest.fixture
def alice_income_cat(alice):
    return Category.objects.create(
        owner=alice, name="Salary", category_type="income"
    )


@pytest.fixture
def alice_source(alice):
    return IncomeSource.objects.create(owner=alice, name="Employer")


def _cheque(owner, direction="issued", status_pending=True, **overrides):
    defaults = dict(
        owner=owner,
        direction=direction,
        counterparty="ACME Corp",
        amount=Decimal("1500.000"),
        currency="IRR",
        due_date=TODAY,
    )
    defaults.update(overrides)
    return Cheque.objects.create(**defaults)


@pytest.mark.django_db
class TestCashChequeService:
    def test_issued_cheque_cashes_to_negative_expense(
        self, alice, alice_account, alice_expense_cat
    ):
        cheque = _cheque(alice, direction="issued")
        result = services.cash_cheque(
            cheque=cheque,
            owner=alice,
            account=alice_account,
            category=alice_expense_cat,
            amount=Decimal("1500.000"),
            date=TODAY,
        )
        assert Transaction.objects.count() == 1
        txn = Transaction.objects.get()
        assert txn.kind == "expense"
        assert txn.amount == Decimal("-1500.000")  # signed negative
        assert txn.owner == alice
        assert txn.account == alice_account
        assert txn.category == alice_expense_cat
        assert txn.income_source is None

        # Re-fetch via a fresh query rather than refresh_from_db(): Django's
        # refresh_from_db does a direct setattr which a protected FSMField
        # rejects (django-fsm-2 quirk) -- production code never refreshes a
        # protected field, it serializes the in-memory instance.
        persisted = Cheque.objects.get(pk=result.pk)
        assert persisted.status == "cashed"
        assert persisted.transaction_id == txn.id

    def test_received_cheque_cashes_to_positive_income_with_source(
        self, alice, alice_account, alice_income_cat, alice_source
    ):
        cheque = _cheque(alice, direction="received")
        services.cash_cheque(
            cheque=cheque,
            owner=alice,
            account=alice_account,
            category=alice_income_cat,
            amount=Decimal("2000.000"),
            date=TODAY,
            income_source=alice_source,
        )
        txn = Transaction.objects.get()
        assert txn.kind == "income"
        assert txn.amount == Decimal("2000.000")  # signed positive
        assert txn.income_source == alice_source
        assert Cheque.objects.get(pk=cheque.pk).status == "cashed"

    def test_cash_is_atomic_zero_orphans_on_mid_block_failure(
        self, alice, alice_account, alice_expense_cat
    ):
        # Force cheque.save() (the LAST step, after Transaction.objects.create
        # and cheque.cash()) to raise. @transaction.atomic must roll the whole
        # block back: the just-created ledger Transaction is erased and the
        # cheque is still pending. THE load-bearing atomicity proof.
        cheque = _cheque(alice, direction="issued")

        with mock.patch.object(
            Cheque, "save", side_effect=RuntimeError("forced mid-block failure")
        ):
            with pytest.raises(RuntimeError, match="forced mid-block failure"):
                services.cash_cheque(
                    cheque=cheque,
                    owner=alice,
                    account=alice_account,
                    category=alice_expense_cat,
                    amount=Decimal("1500.000"),
                    date=TODAY,
                )

        assert Transaction.objects.count() == 0  # zero orphans
        persisted = Cheque.objects.get(pk=cheque.pk)
        assert persisted.status == "pending"
        assert persisted.transaction_id is None


@pytest.mark.django_db
class TestConfirmedCashSerializer:
    def _ctx(self, user, direction=None):
        request = APIRequestFactory().post("/")
        request.user = user
        ctx = {"request": request}
        if direction is not None:
            ctx["direction"] = direction
        return ctx

    def test_valid_issued_payload(self, alice, alice_account, alice_expense_cat):
        s = ConfirmedCashSerializer(
            data={
                "account": alice_account.id,
                "category": alice_expense_cat.id,
                "amount": "1500.000",
                "date": "2026-07-17",
            },
            context=self._ctx(alice, direction="issued"),
        )
        assert s.is_valid(), s.errors
        assert s.validated_data["amount"] == Decimal("1500.000")

    def test_amount_must_be_positive(self, alice, alice_account, alice_expense_cat):
        s = ConfirmedCashSerializer(
            data={
                "account": alice_account.id,
                "category": alice_expense_cat.id,
                "amount": "0",
                "date": "2026-07-17",
            },
            context=self._ctx(alice, direction="issued"),
        )
        assert not s.is_valid()
        assert "amount" in s.errors

    def test_cross_owner_account_rejected(
        self, alice, bob, alice_expense_cat
    ):
        bob_account = Account.objects.create(
            owner=bob, name="Bob IRR", currency="IRR", opening_balance="0"
        )
        s = ConfirmedCashSerializer(
            data={
                "account": bob_account.id,
                "category": alice_expense_cat.id,
                "amount": "1500.000",
                "date": "2026-07-17",
            },
            context=self._ctx(alice, direction="issued"),
        )
        assert not s.is_valid()
        assert "account" in s.errors

    def test_received_requires_income_source(
        self, alice, alice_account, alice_income_cat
    ):
        s = ConfirmedCashSerializer(
            data={
                "account": alice_account.id,
                "category": alice_income_cat.id,
                "amount": "2000.000",
                "date": "2026-07-17",
            },
            context=self._ctx(alice, direction="received"),
        )
        assert not s.is_valid()
        assert "income_source" in s.errors

    def test_issued_forbids_income_source(
        self, alice, alice_account, alice_expense_cat, alice_source
    ):
        s = ConfirmedCashSerializer(
            data={
                "account": alice_account.id,
                "category": alice_expense_cat.id,
                "income_source": alice_source.id,
                "amount": "1500.000",
                "date": "2026-07-17",
            },
            context=self._ctx(alice, direction="issued"),
        )
        assert not s.is_valid()
        assert "income_source" in s.errors
