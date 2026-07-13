"""Integration tests for /api/categories/ (CategoryViewSet), covering ACCT-03:
expense/income category creation, category_type choice validation, category_type
filtering, and category delete (hard delete, no archive concept).

Phase 4 addition (Pitfall 1): once ledger rows exist, deleting an in-use
category must return 409 {"detail": "in_use"} — never an unhandled
ProtectedError 500. Unused categories still hard-delete with 204.

Uses the shared api_client/alice fixtures from conftest.py, per
apps/users/tests/test_settings.py's fixture-based style.
"""
import datetime
from decimal import Decimal

import pytest

from apps.accounting.models import Account, Category, Transaction

LIST_URL = "/api/categories/"


def detail_url(pk):
    return f"/api/categories/{pk}/"


@pytest.mark.django_db
class TestCategoriesApi:
    def test_create_expense_category(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL, {"name": "Groceries", "category_type": "expense"}, format="json"
        )
        assert resp.status_code == 201
        assert resp.data["category_type"] == "expense"

    def test_create_income_category(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL, {"name": "Salary", "category_type": "income"}, format="json"
        )
        assert resp.status_code == 201
        assert resp.data["category_type"] == "income"

    def test_create_category_invalid_type_rejected(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL, {"name": "Weird", "category_type": "savings"}, format="json"
        )
        assert resp.status_code == 400

    def test_category_type_filtering(self, api_client, alice):
        api_client.force_authenticate(alice)
        Category.objects.create(owner=alice, name="Groceries", category_type="expense")
        Category.objects.create(owner=alice, name="Salary", category_type="income")

        resp = api_client.get(LIST_URL, {"category_type": "expense"})
        assert resp.status_code == 200
        names = {row["name"] for row in resp.data["results"]}
        assert names == {"Groceries"}

        resp = api_client.get(LIST_URL, {"category_type": "income"})
        assert resp.status_code == 200
        names = {row["name"] for row in resp.data["results"]}
        assert names == {"Salary"}

    def test_category_delete_is_hard_delete(self, api_client, alice):
        api_client.force_authenticate(alice)
        category = Category.objects.create(owner=alice, name="Groceries", category_type="expense")
        resp = api_client.delete(detail_url(category.id))
        assert resp.status_code == 204
        assert not Category.objects.filter(pk=category.id).exists()

    def test_delete_in_use_category_returns_409(self, api_client, alice):
        # Pitfall 1: Transaction.category is on_delete=PROTECT — the destroy
        # path must map ProtectedError to a clean 409, not a 500.
        api_client.force_authenticate(alice)
        account = Account.objects.create(
            owner=alice, name="Checking", currency="USD",
            opening_balance=Decimal("0"),
        )
        category = Category.objects.create(
            owner=alice, name="Groceries", category_type="expense"
        )
        Transaction.objects.create(
            owner=alice, kind="expense", account=account, category=category,
            amount=Decimal("-10.000"), date=datetime.date(2026, 7, 1),
        )

        resp = api_client.delete(detail_url(category.id))
        assert resp.status_code == 409
        assert resp.data == {"detail": "in_use"}
        assert Category.objects.filter(pk=category.id).exists()  # row intact

    def test_delete_unused_category_still_works(self, api_client, alice):
        # Regression: the 409 guard must not break the unused-row 204 path.
        api_client.force_authenticate(alice)
        category = Category.objects.create(
            owner=alice, name="Unused", category_type="expense"
        )
        resp = api_client.delete(detail_url(category.id))
        assert resp.status_code == 204
        assert not Category.objects.filter(pk=category.id).exists()

    def test_category_type_immutable_on_edit(self, api_client, alice):
        api_client.force_authenticate(alice)
        category = Category.objects.create(owner=alice, name="Groceries", category_type="expense")
        resp = api_client.patch(
            detail_url(category.id), {"category_type": "income"}, format="json"
        )
        assert resp.status_code == 200
        category.refresh_from_db()
        assert category.category_type == "expense"  # unchanged, silently ignored
