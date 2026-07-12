"""Cross-user data-isolation integration tests for Category
(apps.accounting.models.Category + apps.accounting.viewsets.CategoryViewSet, Plan 03-01)
via /api/categories/.

Follows apps/core/tests/test_isolation.py's canonical template exactly (see that
file's own docstring mandate): list/retrieve/update/delete by guessed ID all return
404-not-403, plus an ORM-level for_user() exclusion test.

Uses APIClient.force_authenticate() rather than a real JWT login flow, since JWT
auth is orthogonal to the queryset/permission-scoping logic this file proves.
"""
import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.accounting.models import Category

User = get_user_model()

LIST_URL = "/api/categories/"


def detail_url(pk):
    return f"/api/categories/{pk}/"


@pytest.mark.django_db
class TestCategoryIsolation:
    def setup_method(self):
        self.alice = User.objects.create_user(
            email="alice-cat-iso@example.com", password="alice-iso-pw-1", is_active=True
        )
        self.bob = User.objects.create_user(
            email="bob-cat-iso@example.com", password="bob-iso-pw-1", is_active=True
        )
        self.alice_category = Category.objects.create(
            owner=self.alice, name="Alice's groceries", category_type="expense"
        )
        self.bob_category = Category.objects.create(
            owner=self.bob, name="Bob's groceries", category_type="expense"
        )

    def test_list_returns_only_own_rows(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.get(LIST_URL)
        assert resp.status_code == 200
        returned_ids = {row["id"] for row in resp.data["results"]}
        assert returned_ids == {self.alice_category.id}

    def test_cannot_retrieve_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.get(detail_url(self.bob_category.id))
        assert resp.status_code == 404  # 404, not 403 -- don't confirm the row exists at all

    def test_cannot_update_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.patch(detail_url(self.bob_category.id), {"name": "hijacked"}, format="json")
        assert resp.status_code == 404
        self.bob_category.refresh_from_db()
        assert self.bob_category.name == "Bob's groceries"

    def test_cannot_delete_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.delete(detail_url(self.bob_category.id))
        assert resp.status_code == 404
        assert Category.objects.filter(pk=self.bob_category.id).exists()

    def test_owned_queryset_for_user_excludes_other_users_rows(self):
        visible_to_alice = Category.objects.for_user(self.alice)
        assert list(visible_to_alice.values_list("id", flat=True)) == [self.alice_category.id]
