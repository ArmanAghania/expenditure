"""Cross-user data-isolation integration tests for Account
(apps.accounting.models.Account + apps.accounting.viewsets.AccountViewSet, Plan 03-01)
via /api/accounts/.

Follows apps/core/tests/test_isolation.py's canonical template exactly (see that
file's own docstring mandate): list/retrieve/update/delete by guessed ID all return
404-not-403, plus an ORM-level for_user() exclusion test.

Uses APIClient.force_authenticate() rather than a real JWT login flow, since JWT
auth is orthogonal to the queryset/permission-scoping logic this file proves.
"""
import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.accounting.models import Account

User = get_user_model()

LIST_URL = "/api/accounts/"


def detail_url(pk):
    return f"/api/accounts/{pk}/"


@pytest.mark.django_db
class TestAccountIsolation:
    def setup_method(self):
        self.alice = User.objects.create_user(
            email="alice-acct-iso@example.com", password="alice-iso-pw-1", is_active=True
        )
        self.bob = User.objects.create_user(
            email="bob-acct-iso@example.com", password="bob-iso-pw-1", is_active=True
        )
        self.alice_account = Account.objects.create(
            owner=self.alice, name="Alice's checking", currency="IRR", opening_balance="0"
        )
        self.bob_account = Account.objects.create(
            owner=self.bob, name="Bob's checking", currency="IRR", opening_balance="0"
        )

    def test_list_returns_only_own_rows(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.get(LIST_URL)
        assert resp.status_code == 200
        returned_ids = {row["id"] for row in resp.data["results"]}
        assert returned_ids == {self.alice_account.id}

    def test_cannot_retrieve_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.get(detail_url(self.bob_account.id))
        assert resp.status_code == 404  # 404, not 403 -- don't confirm the row exists at all

    def test_cannot_update_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.patch(detail_url(self.bob_account.id), {"name": "hijacked"}, format="json")
        assert resp.status_code == 404
        self.bob_account.refresh_from_db()
        assert self.bob_account.name == "Bob's checking"

    def test_cannot_delete_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.delete(detail_url(self.bob_account.id))
        assert resp.status_code == 404
        assert Account.objects.filter(pk=self.bob_account.id).exists()

    def test_owned_queryset_for_user_excludes_other_users_rows(self):
        visible_to_alice = Account.objects.for_user(self.alice)
        assert list(visible_to_alice.values_list("id", flat=True)) == [self.alice_account.id]
