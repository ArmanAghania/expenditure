"""HTTP contract + isolation tests for /api/recurring-items/ and
/api/occurrences/ (06-04 Task 3).

Proves:
  - create a bill (open-ended) and an installment (installment_count=36) -> 201
    (RECUR-01); an income category -> 400 (expense-only correctness);
  - occurrences are NOT client-creatable via POST /api/occurrences/;
  - POST /api/occurrences/{id}/pay/ -> 200, status "paid", a Transaction created
    (RECUR-02); a second pay -> 409 (T-06-10);
  - cross-owner occurrence pay + cross-owner recurring-item -> 404 (T-06-08);
  - two-user isolation holds both directions.
"""
from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.accounting.models import Account, Category, Transaction
from apps.recurring.models import Occurrence, RecurringItem

User = get_user_model()

ITEMS_URL = "/api/recurring-items/"
OCCURRENCES_URL = "/api/occurrences/"


def item_detail_url(pk):
    return f"/api/recurring-items/{pk}/"


def occ_detail_url(pk):
    return f"/api/occurrences/{pk}/"


def pay_url(pk):
    return f"/api/occurrences/{pk}/pay/"


@pytest.mark.django_db
class TestRecurringItemCrud:
    def setup_method(self):
        self.user = User.objects.create_user(
            email="recur-crud@example.com", password="pw-rc-1", is_active=True
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.account = Account.objects.create(
            owner=self.user, name="Checking", currency="IRR", opening_balance="0"
        )
        self.expense_category = Category.objects.create(
            owner=self.user, name="Bills", category_type="expense"
        )
        self.income_category = Category.objects.create(
            owner=self.user, name="Salary", category_type="income"
        )

    def test_create_open_ended_bill(self):
        resp = self.client.post(
            ITEMS_URL,
            {
                "kind": "bill",
                "name": "Electricity",
                "amount": "80.000",
                "currency": "IRR",
                "linked_account": self.account.id,
                "category": self.expense_category.id,
                "start_date": "2026-07-01",
            },
            format="json",
        )
        assert resp.status_code == 201, resp.data  # RECUR-01
        assert resp.data["installment_count"] is None  # open-ended
        assert resp.data["is_active"] is True
        # next_due_date is server-seeded from start_date.
        assert resp.data["next_due_date"] == "2026-07-01"

    def test_create_installment(self):
        resp = self.client.post(
            ITEMS_URL,
            {
                "kind": "installment",
                "name": "Car loan",
                "amount": "1200.000",
                "currency": "IRR",
                "linked_account": self.account.id,
                "category": self.expense_category.id,
                "start_date": "2026-07-01",
                "installment_count": 36,
            },
            format="json",
        )
        assert resp.status_code == 201, resp.data  # RECUR-01
        assert resp.data["installment_count"] == 36

    def test_income_category_rejected(self):
        resp = self.client.post(
            ITEMS_URL,
            {
                "kind": "bill",
                "name": "Electricity",
                "amount": "80.000",
                "currency": "IRR",
                "linked_account": self.account.id,
                "category": self.income_category.id,
                "start_date": "2026-07-01",
            },
            format="json",
        )
        assert resp.status_code == 400
        assert "category" in resp.data


@pytest.mark.django_db
class TestOccurrencePay:
    def setup_method(self):
        self.user = User.objects.create_user(
            email="occ-pay@example.com", password="pw-op-1", is_active=True
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.account = Account.objects.create(
            owner=self.user, name="Checking", currency="IRR", opening_balance="0"
        )
        self.category = Category.objects.create(
            owner=self.user, name="Bills", category_type="expense"
        )
        self.item = RecurringItem.objects.create(
            owner=self.user, kind="bill", name="Electricity",
            amount=Decimal("80.000"), currency="IRR", linked_account=self.account,
            category=self.category, start_date=date(2026, 7, 1),
            next_due_date=date(2026, 7, 1),
        )
        self.occurrence = Occurrence.objects.create(
            owner=self.user, recurring_item=self.item, period="1405-04",
            due_date=date(2026, 7, 1), expected_amount=Decimal("80.000"),
        )

    def test_occurrence_not_creatable_via_post(self):
        resp = self.client.post(
            OCCURRENCES_URL,
            {
                "recurring_item": self.item.id,
                "period": "1405-05",
                "due_date": "2026-08-01",
                "expected_amount": "80.000",
            },
            format="json",
        )
        assert resp.status_code == 405  # materialized by the system, not created

    def test_pay_occurrence_creates_transaction(self):
        resp = self.client.post(
            pay_url(self.occurrence.id),
            {
                "account": self.account.id,
                "category": self.category.id,
                "amount": "80.000",
                "date": "2026-07-01",
            },
            format="json",
        )
        assert resp.status_code == 200, resp.data  # RECUR-02
        assert resp.data["status"] == "paid"
        occ = Occurrence.objects.get(pk=self.occurrence.id)
        assert occ.transaction_id is not None
        assert Transaction.objects.filter(pk=occ.transaction_id).exists()

    def test_second_pay_returns_409(self):
        payload = {
            "account": self.account.id,
            "category": self.category.id,
            "amount": "80.000",
            "date": "2026-07-01",
        }
        first = self.client.post(pay_url(self.occurrence.id), payload, format="json")
        assert first.status_code == 200
        second = self.client.post(pay_url(self.occurrence.id), payload, format="json")
        assert second.status_code == 409  # T-06-10 double-pay guard

    def test_pay_into_mismatched_currency_account_rejected(self):
        # CR-02: an IRR occurrence paid from a USD account is rejected 400 (no
        # Transaction created) -- a Transaction is denominated by its account, so
        # allowing this would book the magnitude in the wrong currency.
        usd_account = Account.objects.create(
            owner=self.user, name="USD Wallet", currency="USD", opening_balance="0"
        )
        resp = self.client.post(
            pay_url(self.occurrence.id),
            {
                "account": usd_account.id,
                "category": self.category.id,
                "amount": "80.000",
                "date": "2026-07-01",
            },
            format="json",
        )
        assert resp.status_code == 400
        assert "account" in resp.data
        occ = Occurrence.objects.get(pk=self.occurrence.id)
        assert occ.status == "unpaid"
        assert occ.transaction_id is None


@pytest.mark.django_db
class TestRecurringIsolation:
    def setup_method(self):
        self.alice = User.objects.create_user(
            email="alice-recur-iso@example.com", password="pw-ari-1", is_active=True
        )
        self.bob = User.objects.create_user(
            email="bob-recur-iso@example.com", password="pw-bri-1", is_active=True
        )
        self.bob_account = Account.objects.create(
            owner=self.bob, name="Bob chk", currency="IRR", opening_balance="0"
        )
        self.bob_category = Category.objects.create(
            owner=self.bob, name="Bob bills", category_type="expense"
        )
        self.bob_item = RecurringItem.objects.create(
            owner=self.bob, kind="bill", name="Bob electricity",
            amount=Decimal("80.000"), currency="IRR", linked_account=self.bob_account,
            category=self.bob_category, start_date=date(2026, 7, 1),
            next_due_date=date(2026, 7, 1),
        )
        self.bob_occurrence = Occurrence.objects.create(
            owner=self.bob, recurring_item=self.bob_item, period="1405-04",
            due_date=date(2026, 7, 1), expected_amount=Decimal("80.000"),
        )
        self.alice_account = Account.objects.create(
            owner=self.alice, name="Alice chk", currency="IRR", opening_balance="0"
        )
        self.alice_category = Category.objects.create(
            owner=self.alice, name="Alice bills", category_type="expense"
        )

    def _client_as(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    def test_cannot_retrieve_other_users_recurring_item(self):
        resp = self._client_as(self.alice).get(item_detail_url(self.bob_item.id))
        assert resp.status_code == 404

    def test_cannot_retrieve_other_users_occurrence(self):
        resp = self._client_as(self.alice).get(occ_detail_url(self.bob_occurrence.id))
        assert resp.status_code == 404

    def test_cross_owner_occurrence_pay_404(self):
        resp = self._client_as(self.alice).post(
            pay_url(self.bob_occurrence.id),
            {
                "account": self.alice_account.id,
                "category": self.alice_category.id,
                "amount": "80.000",
                "date": "2026-07-01",
            },
            format="json",
        )
        assert resp.status_code == 404  # T-06-08
        assert Occurrence.objects.get(pk=self.bob_occurrence.id).status == "unpaid"

    def test_list_excludes_other_users_items(self):
        alice_item = RecurringItem.objects.create(
            owner=self.alice, kind="bill", name="Alice water",
            amount=Decimal("30.000"), currency="IRR",
            linked_account=self.alice_account, category=self.alice_category,
            start_date=date(2026, 7, 1), next_due_date=date(2026, 7, 1),
        )
        resp = self._client_as(self.alice).get(ITEMS_URL)
        assert resp.status_code == 200
        returned = {row["id"] for row in resp.data["results"]}
        assert returned == {alice_item.id}

    def test_orm_for_user_excludes_other_users_rows(self):
        visible = RecurringItem.objects.for_user(self.alice)
        assert self.bob_item.id not in set(visible.values_list("id", flat=True))
        visible_occ = Occurrence.objects.for_user(self.alice)
        assert self.bob_occurrence.id not in set(
            visible_occ.values_list("id", flat=True)
        )
