"""HTTP contract tests for /api/cheques/ CRUD + the D-01/D-03 balance effect
(06-04 Task 2).

Proves at the wire level:
  - a user can create an issued cheque (CHEQ-01) and a received cheque (CHEQ-02),
    both landing status="pending";
  - `status` is NOT client-writable -- sending status="cashed" in the body is
    ignored, the stored status stays "pending" (T-06-03);
  - a pending issued cheque does NOT move the linked account balance (D-03);
    cashing it moves the balance by the negative amount (D-01).
"""
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.accounting.models import Account, Category, IncomeSource
from apps.cheques.models import Cheque

User = get_user_model()

LIST_URL = "/api/cheques/"


def account_detail_url(pk):
    return f"/api/accounts/{pk}/"


def cash_url(pk):
    return f"/api/cheques/{pk}/cash/"


@pytest.mark.django_db
class TestChequeCrud:
    def setup_method(self):
        self.user = User.objects.create_user(
            email="cheque-crud@example.com", password="pw-crud-1", is_active=True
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

    def test_create_issued_cheque(self):
        resp = self.client.post(
            LIST_URL,
            {
                "direction": "issued",
                "counterparty": "Acme Ltd",
                "amount": "500.000",
                "currency": "IRR",
                "due_date": "2026-08-01",
                "linked_account": self.account.id,
            },
            format="json",
        )
        assert resp.status_code == 201, resp.data  # CHEQ-01
        assert resp.data["status"] == "pending"
        assert resp.data["amount"] == "500.000"  # money as string

    def test_create_received_cheque_without_linked_account(self):
        resp = self.client.post(
            LIST_URL,
            {
                "direction": "received",
                "counterparty": "A Payer",
                "amount": "300.000",
                "currency": "IRR",
                "due_date": "2026-08-01",
            },
            format="json",
        )
        assert resp.status_code == 201, resp.data  # CHEQ-02 (linked_account optional)
        assert resp.data["status"] == "pending"
        assert resp.data["linked_account"] is None

    def test_issued_cheque_requires_linked_account(self):
        resp = self.client.post(
            LIST_URL,
            {
                "direction": "issued",
                "counterparty": "Acme Ltd",
                "amount": "500.000",
                "currency": "IRR",
                "due_date": "2026-08-01",
            },
            format="json",
        )
        assert resp.status_code == 400
        assert "linked_account" in resp.data

    def test_status_is_not_client_writable_on_create(self):
        # T-06-03: status is read-only; a client-supplied status is ignored.
        resp = self.client.post(
            LIST_URL,
            {
                "direction": "received",
                "counterparty": "A Payer",
                "amount": "300.000",
                "currency": "IRR",
                "due_date": "2026-08-01",
                "status": "cashed",
            },
            format="json",
        )
        assert resp.status_code == 201
        cheque = Cheque.objects.get(pk=resp.data["id"])
        assert cheque.status == "pending"  # ignored the injected status

    def test_status_is_not_client_writable_on_patch(self):
        cheque = Cheque.objects.create(
            owner=self.user, direction="received", counterparty="A Payer",
            amount=Decimal("300.000"), currency="IRR", due_date="2026-08-01",
        )
        resp = self.client.patch(
            f"{LIST_URL}{cheque.id}/", {"status": "cashed"}, format="json"
        )
        assert resp.status_code == 200
        assert Cheque.objects.get(pk=cheque.id).status == "pending"

    def test_issued_cheque_currency_must_match_linked_account(self):
        # CR-02: an issued USD cheque cannot be linked to an IRR account at
        # create time -- cashing it later would book USD magnitude into the IRR
        # account. Rejected 400 before any cheque row exists.
        resp = self.client.post(
            LIST_URL,
            {
                "direction": "issued",
                "counterparty": "Acme Ltd",
                "amount": "500.000",
                "currency": "USD",
                "due_date": "2026-08-01",
                "linked_account": self.account.id,  # IRR account
            },
            format="json",
        )
        assert resp.status_code == 400
        assert "linked_account" in resp.data


@pytest.mark.django_db
class TestChequeBalanceEffect:
    """D-03: a pending cheque never touches a balance; D-01: cashing does."""

    def setup_method(self):
        self.user = User.objects.create_user(
            email="cheque-balance@example.com", password="pw-bal-1", is_active=True
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.account = Account.objects.create(
            owner=self.user, name="Checking", currency="IRR",
            opening_balance="1000.000",
        )
        self.expense_category = Category.objects.create(
            owner=self.user, name="Payments", category_type="expense"
        )

    def _balance(self):
        resp = self.client.get(account_detail_url(self.account.id))
        assert resp.status_code == 200
        return resp.data["current_balance"]

    def test_pending_cheque_does_not_move_balance(self):
        assert self._balance() == "1000.000"
        # Create an issued cheque via the API -- it stays pending.
        resp = self.client.post(
            LIST_URL,
            {
                "direction": "issued",
                "counterparty": "Acme Ltd",
                "amount": "250.000",
                "currency": "IRR",
                "due_date": "2026-08-01",
                "linked_account": self.account.id,
            },
            format="json",
        )
        assert resp.status_code == 201
        # D-03: balance is UNCHANGED while the cheque is pending.
        assert self._balance() == "1000.000"

    def test_cashing_moves_balance_by_negative_amount(self):
        resp = self.client.post(
            LIST_URL,
            {
                "direction": "issued",
                "counterparty": "Acme Ltd",
                "amount": "250.000",
                "currency": "IRR",
                "due_date": "2026-08-01",
                "linked_account": self.account.id,
            },
            format="json",
        )
        cheque_id = resp.data["id"]
        assert self._balance() == "1000.000"

        cash_resp = self.client.post(
            cash_url(cheque_id),
            {
                "account": self.account.id,
                "category": self.expense_category.id,
                "amount": "250.000",
                "date": "2026-08-01",
            },
            format="json",
        )
        assert cash_resp.status_code == 200, cash_resp.data
        assert cash_resp.data["status"] == "cashed"
        # D-01: the cashed cheque moved the balance by -250.
        assert self._balance() == "750.000"
