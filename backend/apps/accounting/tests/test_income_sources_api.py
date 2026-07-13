"""Integration tests for /api/income-sources/ (IncomeSourceViewSet), covering
INCOME-01: income source creation, rename, archive/unarchive round-trip (D-05
reversibility), mass-assignment defense on the owner field, and full cross-user
isolation (404-not-403 on guessed IDs).

CRUD behaviors use the shared api_client/alice/bob fixtures from conftest.py,
per tests/test_accounts_api.py's fixture-based style. Isolation cases follow
tests/test_category_isolation.py's class + setup_method template with per-file
unique emails, per that file's canonical-template mandate.
"""
import datetime
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.accounting.models import Account, IncomeSource, Transaction

User = get_user_model()

LIST_URL = "/api/income-sources/"


def detail_url(pk):
    return f"/api/income-sources/{pk}/"


@pytest.mark.django_db
class TestIncomeSourcesApi:
    def test_create_income_source(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.post(LIST_URL, {"name": "Acme Corp"}, format="json")
        assert resp.status_code == 201
        assert resp.data["name"] == "Acme Corp"
        assert resp.data["is_archived"] is False
        assert resp.data["owner"] == alice.id

    def test_list_only_own_income_sources(self, api_client, alice, bob):
        IncomeSource.objects.create(owner=alice, name="Acme Corp")
        IncomeSource.objects.create(owner=bob, name="Bob's Client")
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL)
        assert resp.status_code == 200
        assert len(resp.data["results"]) == 1
        assert resp.data["results"][0]["name"] == "Acme Corp"

    def test_rename_income_source(self, api_client, alice):
        source = IncomeSource.objects.create(owner=alice, name="Acme Corp")
        api_client.force_authenticate(alice)
        resp = api_client.patch(detail_url(source.id), {"name": "Acme Inc"}, format="json")
        assert resp.status_code == 200
        assert resp.data["name"] == "Acme Inc"
        source.refresh_from_db()
        assert source.name == "Acme Inc"

    def test_archive_and_unarchive(self, api_client, alice):
        # D-05: archive is reversible, never a deletion.
        source = IncomeSource.objects.create(owner=alice, name="Acme Corp")
        api_client.force_authenticate(alice)

        resp = api_client.patch(detail_url(source.id), {"is_archived": True}, format="json")
        assert resp.status_code == 200
        assert resp.data["is_archived"] is True

        resp = api_client.patch(detail_url(source.id), {"is_archived": False}, format="json")
        assert resp.status_code == 200
        assert resp.data["is_archived"] is False

    def test_owner_field_is_read_only(self, api_client, alice, bob):
        # Mass-assignment defense: a client-supplied owner ID is silently
        # ignored; perform_create assigns request.user unconditionally.
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL, {"name": "Acme Corp", "owner": bob.id}, format="json"
        )
        assert resp.status_code == 201
        assert resp.data["owner"] == alice.id
        assert IncomeSource.objects.get(pk=resp.data["id"]).owner_id == alice.id

    def test_unauthenticated_rejected(self, api_client):
        resp = api_client.get(LIST_URL)
        assert resp.status_code == 401

    def test_delete_in_use_income_source_returns_409(self, api_client, alice):
        # Pitfall 1: Transaction.income_source is on_delete=PROTECT — deleting
        # a source with ledger rows must 409 {"detail": "in_use"}, never 500.
        # Archiving (D-05) is the sanctioned removal path.
        api_client.force_authenticate(alice)
        account = Account.objects.create(
            owner=alice, name="Checking", currency="USD",
            opening_balance=Decimal("0"),
        )
        source = IncomeSource.objects.create(owner=alice, name="Acme Corp")
        Transaction.objects.create(
            owner=alice, kind="income", account=account, income_source=source,
            amount=Decimal("500.000"), date=datetime.date(2026, 7, 1),
        )

        resp = api_client.delete(detail_url(source.id))
        assert resp.status_code == 409
        assert resp.data == {"detail": "in_use"}
        assert IncomeSource.objects.filter(pk=source.id).exists()  # row intact


@pytest.mark.django_db
class TestIncomeSourceIsolation:
    def setup_method(self):
        self.alice = User.objects.create_user(
            email="alice-incsrc@example.com", password="alice-iso-pw-1", is_active=True
        )
        self.bob = User.objects.create_user(
            email="bob-incsrc@example.com", password="bob-iso-pw-1", is_active=True
        )
        self.bob_source = IncomeSource.objects.create(owner=self.bob, name="Bob's Client")

    def test_cannot_retrieve_other_users_source_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.get(detail_url(self.bob_source.id))
        assert resp.status_code == 404  # 404, not 403 -- don't confirm the row exists at all

    def test_cannot_update_or_delete_other_users_source(self):
        client = APIClient()
        client.force_authenticate(self.alice)

        resp = client.patch(detail_url(self.bob_source.id), {"name": "hijacked"}, format="json")
        assert resp.status_code == 404
        self.bob_source.refresh_from_db()
        assert self.bob_source.name == "Bob's Client"

        resp = client.delete(detail_url(self.bob_source.id))
        assert resp.status_code == 404
        assert IncomeSource.objects.filter(pk=self.bob_source.id).exists()
