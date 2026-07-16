"""pay_occurrence atomic service + ConfirmedPaySerializer tests (RECUR-02, D-01/D-02).

The load-bearing test is the atomicity proof (mirrors cheques' cash_cheque
rollback): forcing a mid-block failure AFTER the ledger Transaction is created
must leave ZERO orphan Transaction rows and the occurrence still unpaid -- the
cross-app expense write and the status flip are all-or-nothing.

Recurring bills/installments are ALWAYS expenses (UI-SPEC §4c): the generated
Transaction is kind="expense" with a negative signed amount and no income_source.

Uses the shared `alice`/`bob` fixtures from backend/conftest.py.
"""
from datetime import date
from decimal import Decimal
from unittest import mock

import pytest
from rest_framework.test import APIRequestFactory

from apps.accounting.models import Account, Category, Transaction
from apps.recurring import services
from apps.recurring.models import Occurrence
from apps.recurring.serializers import ConfirmedPaySerializer
from apps.recurring.tests.conftest import (
    AccountFactory,
    ExpenseCategoryFactory,
    OccurrenceFactory,
)

TODAY = date(2026, 7, 17)


@pytest.fixture
def alice_account(alice):
    return AccountFactory(owner=alice)


@pytest.fixture
def alice_expense_cat(alice):
    return ExpenseCategoryFactory(owner=alice)


@pytest.mark.django_db
class TestPayOccurrenceService:
    def test_pay_creates_negative_expense_and_marks_paid(
        self, alice, alice_account, alice_expense_cat
    ):
        occ = OccurrenceFactory(owner=alice)
        result = services.pay_occurrence(
            occurrence=occ,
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
        assert txn.income_source is None  # occurrences are expense-only

        persisted = Occurrence.objects.get(pk=result.pk)
        assert persisted.status == "paid"
        assert persisted.transaction_id == txn.id

    def test_paying_already_paid_is_rejected_and_creates_no_transaction(
        self, alice, alice_account, alice_expense_cat
    ):
        occ = OccurrenceFactory(owner=alice, status="paid")
        with pytest.raises(ValueError, match="already_paid"):
            services.pay_occurrence(
                occurrence=occ,
                owner=alice,
                account=alice_account,
                category=alice_expense_cat,
                amount=Decimal("1500.000"),
                date=TODAY,
            )
        assert Transaction.objects.count() == 0

    def test_pay_is_atomic_zero_orphans_on_mid_block_failure(
        self, alice, alice_account, alice_expense_cat
    ):
        # Force Occurrence.save() (the LAST step, after Transaction.objects.create)
        # to raise. @transaction.atomic must roll the whole block back: the
        # just-created ledger Transaction is erased and the occurrence stays
        # unpaid. THE load-bearing atomicity proof.
        occ = OccurrenceFactory(owner=alice)

        with mock.patch.object(
            Occurrence, "save", side_effect=RuntimeError("forced mid-block failure")
        ):
            with pytest.raises(RuntimeError, match="forced mid-block failure"):
                services.pay_occurrence(
                    occurrence=occ,
                    owner=alice,
                    account=alice_account,
                    category=alice_expense_cat,
                    amount=Decimal("1500.000"),
                    date=TODAY,
                )

        assert Transaction.objects.count() == 0  # zero orphans
        persisted = Occurrence.objects.get(pk=occ.pk)
        assert persisted.status == "unpaid"
        assert persisted.transaction_id is None


@pytest.mark.django_db
class TestConfirmedPaySerializer:
    def _ctx(self, user):
        request = APIRequestFactory().post("/")
        request.user = user
        return {"request": request}

    def test_valid_payload(self, alice, alice_account, alice_expense_cat):
        s = ConfirmedPaySerializer(
            data={
                "account": alice_account.id,
                "category": alice_expense_cat.id,
                "amount": "1500.000",
                "date": "2026-07-17",
            },
            context=self._ctx(alice),
        )
        assert s.is_valid(), s.errors
        assert s.validated_data["amount"] == Decimal("1500.000")

    def test_amount_must_be_positive(self, alice, alice_account, alice_expense_cat):
        s = ConfirmedPaySerializer(
            data={
                "account": alice_account.id,
                "category": alice_expense_cat.id,
                "amount": "0",
                "date": "2026-07-17",
            },
            context=self._ctx(alice),
        )
        assert not s.is_valid()
        assert "amount" in s.errors

    def test_cross_owner_account_rejected(self, alice, bob, alice_expense_cat):
        bob_account = AccountFactory(owner=bob)
        s = ConfirmedPaySerializer(
            data={
                "account": bob_account.id,
                "category": alice_expense_cat.id,
                "amount": "1500.000",
                "date": "2026-07-17",
            },
            context=self._ctx(alice),
        )
        assert not s.is_valid()
        assert "account" in s.errors

    def test_income_category_rejected(self, alice, alice_account):
        income_cat = Category.objects.create(
            owner=alice, name="Salary", category_type="income"
        )
        s = ConfirmedPaySerializer(
            data={
                "account": alice_account.id,
                "category": income_cat.id,
                "amount": "1500.000",
                "date": "2026-07-17",
            },
            context=self._ctx(alice),
        )
        assert not s.is_valid()
        assert "category" in s.errors

    def test_no_income_source_field(self, alice, alice_account, alice_expense_cat):
        # Occurrences are expense-only: the confirmed-pay contract has no
        # income_source field at all (unlike cheques' ConfirmedCashSerializer).
        assert "income_source" not in ConfirmedPaySerializer().fields
