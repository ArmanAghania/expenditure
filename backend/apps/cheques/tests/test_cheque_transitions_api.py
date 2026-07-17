"""HTTP tests for the cheque FSM transition @actions (06-04 Task 2).

Proves the routed transition contract:
  - cash an issued cheque -> 200, status "cashed", a Transaction created;
  - a received cheque's cash payload MUST include income_source (omitting -> 400);
  - a second cash -> 409 invalid_transition (T-06-05);
  - bounce on a cashed cheque -> 409; bounce on a pending cheque -> 200 and a
    cheque_bounced NotificationEvent exists;
  - cancel on a pending cheque -> 200.
"""
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.accounting.models import Account, Category, IncomeSource, Transaction
from apps.cheques.models import Cheque
from apps.notifications.models import NotificationEvent

User = get_user_model()


def cash_url(pk):
    return f"/api/cheques/{pk}/cash/"


def bounce_url(pk):
    return f"/api/cheques/{pk}/bounce/"


def cancel_url(pk):
    return f"/api/cheques/{pk}/cancel/"


@pytest.mark.django_db
class TestChequeTransitions:
    def setup_method(self):
        self.user = User.objects.create_user(
            email="cheque-trans@example.com", password="pw-trans-1", is_active=True
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.account = Account.objects.create(
            owner=self.user, name="Checking", currency="IRR", opening_balance="1000.000"
        )
        self.expense_category = Category.objects.create(
            owner=self.user, name="Payments", category_type="expense"
        )
        self.income_category = Category.objects.create(
            owner=self.user, name="Salary", category_type="income"
        )
        self.income_source = IncomeSource.objects.create(
            owner=self.user, name="Employer"
        )

    def _issued(self):
        return Cheque.objects.create(
            owner=self.user, direction="issued", counterparty="Acme",
            amount=Decimal("250.000"), currency="IRR", due_date="2026-08-01",
            linked_account=self.account,
        )

    def _received(self):
        return Cheque.objects.create(
            owner=self.user, direction="received", counterparty="Payer",
            amount=Decimal("400.000"), currency="IRR", due_date="2026-08-01",
        )

    def test_cash_issued_creates_transaction(self):
        cheque = self._issued()
        resp = self.client.post(
            cash_url(cheque.id),
            {
                "account": self.account.id,
                "category": self.expense_category.id,
                "amount": "250.000",
                "date": "2026-08-01",
            },
            format="json",
        )
        assert resp.status_code == 200, resp.data
        assert resp.data["status"] == "cashed"
        cheque = Cheque.objects.get(pk=cheque.id)
        assert cheque.transaction_id is not None
        assert Transaction.objects.filter(pk=cheque.transaction_id).exists()

    def test_second_cash_returns_409(self):
        cheque = self._issued()
        payload = {
            "account": self.account.id,
            "category": self.expense_category.id,
            "amount": "250.000",
            "date": "2026-08-01",
        }
        first = self.client.post(cash_url(cheque.id), payload, format="json")
        assert first.status_code == 200
        second = self.client.post(cash_url(cheque.id), payload, format="json")
        assert second.status_code == 409  # T-06-05: illegal transition
        assert second.data["detail"] == "invalid_transition"

    def test_received_cash_without_income_source_400(self):
        cheque = self._received()
        resp = self.client.post(
            cash_url(cheque.id),
            {
                "account": self.account.id,
                "category": self.income_category.id,
                "amount": "400.000",
                "date": "2026-08-01",
            },
            format="json",
        )
        assert resp.status_code == 400
        assert "income_source" in resp.data

    def test_received_cash_with_income_source_200(self):
        cheque = self._received()
        resp = self.client.post(
            cash_url(cheque.id),
            {
                "account": self.account.id,
                "category": self.income_category.id,
                "income_source": self.income_source.id,
                "amount": "400.000",
                "date": "2026-08-01",
            },
            format="json",
        )
        assert resp.status_code == 200, resp.data
        assert resp.data["status"] == "cashed"

    def test_bounce_on_cashed_returns_409(self):
        cheque = self._issued()
        self.client.post(
            cash_url(cheque.id),
            {
                "account": self.account.id,
                "category": self.expense_category.id,
                "amount": "250.000",
                "date": "2026-08-01",
            },
            format="json",
        )
        resp = self.client.post(bounce_url(cheque.id))
        assert resp.status_code == 409
        assert resp.data["detail"] == "invalid_transition"

    def test_bounce_pending_emits_notification_event(self):
        cheque = self._received()
        resp = self.client.post(bounce_url(cheque.id))
        assert resp.status_code == 200
        assert resp.data["status"] == "bounced"
        assert NotificationEvent.objects.filter(
            owner=self.user,
            event_type="cheque_bounced",
            dedupe_key=f"cheque:{cheque.id}:bounced",
        ).exists()

    def test_cancel_pending_returns_200(self):
        cheque = self._issued()
        resp = self.client.post(cancel_url(cheque.id))
        assert resp.status_code == 200
        assert resp.data["status"] == "cancelled"

    def test_cancel_on_cashed_returns_409(self):
        cheque = self._issued()
        self.client.post(
            cash_url(cheque.id),
            {
                "account": self.account.id,
                "category": self.expense_category.id,
                "amount": "250.000",
                "date": "2026-08-01",
            },
            format="json",
        )
        resp = self.client.post(cancel_url(cheque.id))
        assert resp.status_code == 409

    def test_cash_into_mismatched_currency_account_rejected(self):
        # CR-02: an issued IRR cheque cashed into a USD account is rejected 400,
        # the cheque stays pending and no Transaction is created -- a Transaction
        # is denominated by its account, so this would corrupt the USD balance.
        usd_account = Account.objects.create(
            owner=self.user, name="USD Wallet", currency="USD", opening_balance="0"
        )
        cheque = self._issued()  # IRR
        resp = self.client.post(
            cash_url(cheque.id),
            {
                "account": usd_account.id,
                "category": self.expense_category.id,
                "amount": "250.000",
                "date": "2026-08-01",
            },
            format="json",
        )
        assert resp.status_code == 400
        assert "account" in resp.data
        cheque = Cheque.objects.get(pk=cheque.id)
        assert cheque.status == "pending"
        assert cheque.transaction_id is None

    def test_delete_non_pending_cheque_returns_409(self):
        # WR-04: a cashed cheque has a real ledger Transaction behind it, so it
        # cannot be deleted (a create-based Undo would re-materialize a fresh
        # pending cheque and let the user double-book). Only pending cheques
        # delete; a cashed one returns 409 and stays in the DB.
        cheque = self._issued()
        self.client.post(
            cash_url(cheque.id),
            {
                "account": self.account.id,
                "category": self.expense_category.id,
                "amount": "250.000",
                "date": "2026-08-01",
            },
            format="json",
        )
        resp = self.client.delete(f"/api/cheques/{cheque.id}/")
        assert resp.status_code == 409
        assert resp.data["detail"] == "delete_not_allowed"
        assert Cheque.objects.filter(pk=cheque.id).exists()

    def test_delete_pending_cheque_succeeds(self):
        cheque = self._issued()
        resp = self.client.delete(f"/api/cheques/{cheque.id}/")
        assert resp.status_code == 204
        assert not Cheque.objects.filter(pk=cheque.id).exists()
