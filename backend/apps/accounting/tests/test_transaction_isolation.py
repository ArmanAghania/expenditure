"""Cross-user data-isolation integration tests for Transaction
(apps.accounting.models.Transaction + apps.accounting.viewsets.TransactionViewSet,
Plan 04-03) via /api/transactions/.

Follows test_account_isolation.py's canonical template (list/retrieve/update/
delete by guessed ID all return 404-not-403, plus an ORM-level for_user()
exclusion test) and EXTENDS it with the serializer FK write path (Pitfall 2):
a cross-owner account/category/income_source ID on create or update must 400
as "object does not exist" -- indistinguishable from a nonexistent ID -- via
OwnedPrimaryKeyRelatedField's scoped queryset. Direct object access by guessed
ID stays 404 (viewset scoping); FK attachment attempts are 400 (field
validation). Both never 403 -- existence is not disclosed either way.

Uses APIClient.force_authenticate() with per-file unique emails, since JWT
auth is orthogonal to the scoping logic this file proves.
"""
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.accounting.models import Account, Category, IncomeSource, Transaction

User = get_user_model()

LIST_URL = "/api/transactions/"


def detail_url(pk):
    return f"/api/transactions/{pk}/"


@pytest.mark.django_db
class TestTransactionIsolation:
    def setup_method(self):
        self.alice = User.objects.create_user(
            email="alice-txn-iso@example.com", password="alice-iso-pw-1", is_active=True
        )
        self.bob = User.objects.create_user(
            email="bob-txn-iso@example.com", password="bob-iso-pw-1", is_active=True
        )
        self.alice_account = Account.objects.create(
            owner=self.alice, name="Alice's checking", currency="IRR", opening_balance="0"
        )
        self.alice_category = Category.objects.create(
            owner=self.alice, name="Alice's groceries", category_type="expense"
        )
        self.alice_income_category = Category.objects.create(
            owner=self.alice, name="Alice's salary", category_type="income"
        )
        self.bob_account = Account.objects.create(
            owner=self.bob, name="Bob's checking", currency="IRR", opening_balance="0"
        )
        self.bob_category = Category.objects.create(
            owner=self.bob, name="Bob's groceries", category_type="expense"
        )
        self.bob_income_source = IncomeSource.objects.create(
            owner=self.bob, name="Bob's employer"
        )
        self.alice_txn = Transaction.objects.create(
            owner=self.alice,
            kind="expense",
            account=self.alice_account,
            category=self.alice_category,
            amount=Decimal("-100.000"),
            date="2026-07-13",
        )
        self.bob_txn = Transaction.objects.create(
            owner=self.bob,
            kind="expense",
            account=self.bob_account,
            category=self.bob_category,
            amount=Decimal("-200.000"),
            date="2026-07-13",
        )

    def _client_as(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    # -- Read/mutate paths: guessed IDs are 404, never 403 (no existence leak) --

    def test_list_excludes_other_users_transactions(self):
        client = self._client_as(self.alice)
        resp = client.get(LIST_URL)
        assert resp.status_code == 200
        returned_ids = {row["id"] for row in resp.data["results"]}
        assert returned_ids == {self.alice_txn.id}

    def test_cannot_retrieve_other_users_transaction_by_guessed_id(self):
        client = self._client_as(self.alice)
        resp = client.get(detail_url(self.bob_txn.id))
        assert resp.status_code == 404  # 404, not 403 -- don't confirm the row exists

    def test_cannot_update_other_users_transaction(self):
        client = self._client_as(self.alice)
        resp = client.patch(detail_url(self.bob_txn.id), {"note": "hijacked"}, format="json")
        assert resp.status_code == 404
        self.bob_txn.refresh_from_db()
        assert self.bob_txn.note == ""

    def test_cannot_delete_other_users_transaction(self):
        client = self._client_as(self.alice)
        resp = client.delete(detail_url(self.bob_txn.id))
        assert resp.status_code == 404
        assert Transaction.objects.filter(pk=self.bob_txn.id).exists()

    # -- Serializer FK write path (Pitfall 2): cross-owner IDs 400 like a
    # -- nonexistent ID -- the load-bearing additions over the Phase 3 template.

    def test_cross_owner_account_rejected_on_create(self):
        client = self._client_as(self.alice)
        resp = client.post(
            LIST_URL,
            {
                "kind": "expense",
                "account": self.bob_account.id,
                "category": self.alice_category.id,
                "amount": "10",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 400  # scoped FK: "object does not exist"
        assert not Transaction.objects.filter(account=self.bob_account, owner=self.alice).exists()

    def test_cross_owner_category_rejected_on_create(self):
        client = self._client_as(self.alice)
        resp = client.post(
            LIST_URL,
            {
                "kind": "expense",
                "account": self.alice_account.id,
                "category": self.bob_category.id,
                "amount": "10",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 400

    def test_cross_owner_income_source_rejected_on_create(self):
        client = self._client_as(self.alice)
        resp = client.post(
            LIST_URL,
            {
                "kind": "income",
                "account": self.alice_account.id,
                "category": self.alice_income_category.id,
                "income_source": self.bob_income_source.id,
                "amount": "10",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 400

    def test_cross_owner_fk_rejected_on_update(self):
        client = self._client_as(self.alice)
        resp = client.patch(
            detail_url(self.alice_txn.id),
            {"account": self.bob_account.id},
            format="json",
        )
        assert resp.status_code == 400
        self.alice_txn.refresh_from_db()
        assert self.alice_txn.account_id == self.alice_account.id  # unchanged

    # -- ORM layer --

    def test_orm_for_user_scoping(self):
        visible_to_alice = Transaction.objects.for_user(self.alice)
        assert list(visible_to_alice.values_list("id", flat=True)) == [self.alice_txn.id]
        assert Transaction.objects.for_user(None).count() == 0
