"""Cross-user data-isolation tests for Cheque via /api/cheques/ (06-04 Task 3).

Mirrors accounting's canonical test_transaction_isolation.py template (guessed
IDs 404-not-403 for list/retrieve/update/delete + ORM for_user() exclusion) and
EXTENDS it with the non-negotiable Phase-6 additions:
  - a cross-owner linked_account id on create -> 400 "does not exist" (Pitfall 2);
  - a cross-owner transition @action (cash/bounce/cancel on Bob's cheque as
    Alice) -> 404, never a 403 (T-06-12): the transition surface must be as
    owner-scoped as the CRUD surface.
"""
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.accounting.models import Account, Category
from apps.cheques.models import Cheque

User = get_user_model()

LIST_URL = "/api/cheques/"


def detail_url(pk):
    return f"/api/cheques/{pk}/"


@pytest.mark.django_db
class TestChequeIsolation:
    def setup_method(self):
        self.alice = User.objects.create_user(
            email="alice-chq-iso@example.com", password="pw-a-iso-1", is_active=True
        )
        self.bob = User.objects.create_user(
            email="bob-chq-iso@example.com", password="pw-b-iso-1", is_active=True
        )
        self.alice_account = Account.objects.create(
            owner=self.alice, name="Alice chk", currency="IRR", opening_balance="0"
        )
        self.alice_category = Category.objects.create(
            owner=self.alice, name="Alice pay", category_type="expense"
        )
        self.bob_account = Account.objects.create(
            owner=self.bob, name="Bob chk", currency="IRR", opening_balance="0"
        )
        self.bob_cheque = Cheque.objects.create(
            owner=self.bob, direction="issued", counterparty="Bob Payee",
            amount=Decimal("100.000"), currency="IRR", due_date="2026-08-01",
            linked_account=self.bob_account,
        )

    def _client_as(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    # -- Guessed IDs: 404, never 403 (no existence leak) --

    def test_list_excludes_other_users_cheques(self):
        alice_cheque = Cheque.objects.create(
            owner=self.alice, direction="received", counterparty="Alice Payer",
            amount=Decimal("50.000"), currency="IRR", due_date="2026-08-01",
        )
        resp = self._client_as(self.alice).get(LIST_URL)
        assert resp.status_code == 200
        returned = {row["id"] for row in resp.data["results"]}
        assert returned == {alice_cheque.id}

    def test_cannot_retrieve_other_users_cheque(self):
        resp = self._client_as(self.alice).get(detail_url(self.bob_cheque.id))
        assert resp.status_code == 404

    def test_cannot_update_other_users_cheque(self):
        resp = self._client_as(self.alice).patch(
            detail_url(self.bob_cheque.id), {"note": "hijacked"}, format="json"
        )
        assert resp.status_code == 404
        # Protected FSMField can't be refresh_from_db()'d (django-fsm-2 quirk,
        # per 06-02); re-fetch via a fresh query.
        assert Cheque.objects.get(pk=self.bob_cheque.id).note == ""

    def test_cannot_delete_other_users_cheque(self):
        resp = self._client_as(self.alice).delete(detail_url(self.bob_cheque.id))
        assert resp.status_code == 404
        assert Cheque.objects.filter(pk=self.bob_cheque.id).exists()

    # -- Cross-owner FK on create -> 400 like a nonexistent id (Pitfall 2) --

    def test_cross_owner_linked_account_rejected_on_create(self):
        resp = self._client_as(self.alice).post(
            LIST_URL,
            {
                "direction": "issued",
                "counterparty": "Acme",
                "amount": "10.000",
                "currency": "IRR",
                "due_date": "2026-08-01",
                "linked_account": self.bob_account.id,
            },
            format="json",
        )
        assert resp.status_code == 400
        assert "linked_account" in resp.data

    # -- Cross-owner transition @actions -> 404 (T-06-12) --

    @pytest.mark.parametrize("action", ["cash", "bounce", "cancel"])
    def test_cross_owner_transition_actions_404(self, action):
        resp = self._client_as(self.alice).post(
            f"{detail_url(self.bob_cheque.id)}{action}/", {}, format="json"
        )
        assert resp.status_code == 404
        # Bob's cheque is untouched.
        assert Cheque.objects.get(pk=self.bob_cheque.id).status == "pending"

    # -- ORM layer --

    def test_orm_for_user_excludes_other_users_rows(self):
        visible = Cheque.objects.for_user(self.alice)
        assert self.bob_cheque.id not in set(visible.values_list("id", flat=True))
