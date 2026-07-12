"""Integration tests for /api/categories/ (CategoryViewSet), covering ACCT-03:
expense/income category creation, category_type choice validation, category_type
filtering, and category delete (hard delete, no archive concept).

Uses the shared api_client/alice fixtures from conftest.py, per
apps/users/tests/test_settings.py's fixture-based style.
"""
import pytest

from apps.accounting.models import Category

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

    def test_category_type_immutable_on_edit(self, api_client, alice):
        api_client.force_authenticate(alice)
        category = Category.objects.create(owner=alice, name="Groceries", category_type="expense")
        resp = api_client.patch(
            detail_url(category.id), {"category_type": "income"}, format="json"
        )
        assert resp.status_code == 200
        category.refresh_from_db()
        assert category.category_type == "expense"  # unchanged, silently ignored
