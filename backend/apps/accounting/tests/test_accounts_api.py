"""Integration tests for /api/accounts/ (AccountViewSet), covering ACCT-01/ACCT-02/
TXN-04: account creation with currency/opening_balance, currency choice validation,
opening_balance immutability on edit (D-01), and archive/unarchive round-trip (D-04).

Phase 4 additions: D-02's current_balance (opening_balance + signed transaction
sum, including transfer legs) on every response path — the annotated list/detail
queryset AND the non-annotated create/update response fallback.

Uses the shared api_client/alice fixtures from conftest.py, per
apps/users/tests/test_settings.py's fixture-based style.
"""
import datetime
from decimal import Decimal

import pytest

from apps.accounting import services
from apps.accounting.models import Account, Transaction

LIST_URL = "/api/accounts/"


def detail_url(pk):
    return f"/api/accounts/{pk}/"


@pytest.mark.django_db
class TestAccountsApi:
    def test_create_account_valid_payload(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {"name": "Checking", "currency": "USD", "opening_balance": "100.50"},
            format="json",
        )
        assert resp.status_code == 201
        assert resp.data["name"] == "Checking"
        assert resp.data["currency"] == "USD"
        assert resp.data["opening_balance"] == "100.500"
        assert resp.data["is_archived"] is False

    def test_create_account_invalid_currency_rejected(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {"name": "Checking", "currency": "GBP", "opening_balance": "100"},
            format="json",
        )
        assert resp.status_code == 400

    def test_create_account_requires_authentication(self, api_client):
        resp = api_client.post(
            LIST_URL,
            {"name": "Checking", "currency": "USD", "opening_balance": "100"},
            format="json",
        )
        assert resp.status_code == 401

    def test_opening_balance_immutable_on_edit(self, api_client, alice):
        api_client.force_authenticate(alice)
        account = Account.objects.create(
            owner=alice, name="Checking", currency="USD", opening_balance="100.000"
        )
        resp = api_client.patch(
            detail_url(account.id), {"opening_balance": "999.000"}, format="json"
        )
        assert resp.status_code == 200
        account.refresh_from_db()
        assert account.opening_balance == pytest.approx(100.0)  # unchanged, silently ignored

    def test_archive_unarchive_round_trip(self, api_client, alice):
        api_client.force_authenticate(alice)
        account = Account.objects.create(
            owner=alice, name="Checking", currency="USD", opening_balance="0"
        )
        resp = api_client.patch(detail_url(account.id), {"is_archived": True}, format="json")
        assert resp.status_code == 200
        assert resp.data["is_archived"] is True

        resp = api_client.patch(detail_url(account.id), {"is_archived": False}, format="json")
        assert resp.status_code == 200
        assert resp.data["is_archived"] is False

    def test_delete_in_use_account_returns_409(self, api_client, alice):
        # Pitfall 1: Transaction.account is on_delete=PROTECT — deleting an
        # account with ledger rows must 409 {"detail": "in_use"}, never 500.
        # The archive pattern is the sanctioned removal path.
        api_client.force_authenticate(alice)
        account = Account.objects.create(
            owner=alice, name="Checking", currency="USD",
            opening_balance=Decimal("0"),
        )
        Transaction.objects.create(
            owner=alice, kind="expense", account=account,
            amount=Decimal("-10.000"), date=datetime.date(2026, 7, 1),
        )

        resp = api_client.delete(detail_url(account.id))
        assert resp.status_code == 409
        assert resp.data == {"detail": "in_use"}
        assert Account.objects.filter(pk=account.id).exists()  # row intact


@pytest.mark.django_db
class TestAccountCurrentBalance:
    """D-02: current_balance = opening_balance + SUM(transactions.amount).

    The signed-storage convention (D-01) means one SUM covers everything:
    expenses are negative, income positive, and transfer legs carry their own
    signs — so transfers affect balances (D-02) while a single aggregate stays
    correct with no CASE logic. The create/update-response tests prove the
    serializer's non-annotated-instance fallback path (without it, those
    responses would silently report opening_balance as the balance).
    """

    @staticmethod
    def _account(alice, **overrides):
        defaults = {
            "owner": alice,
            "name": "Checking",
            "currency": "USD",
            "opening_balance": Decimal("100.000"),
        }
        defaults.update(overrides)
        return Account.objects.create(**defaults)

    def test_current_balance_sums_transactions(self, api_client, alice):
        api_client.force_authenticate(alice)
        account = self._account(alice)
        Transaction.objects.create(
            owner=alice,
            kind="expense",
            account=account,
            amount=Decimal("-25.500"),
            date=datetime.date(2026, 7, 1),
        )
        Transaction.objects.create(
            owner=alice,
            kind="income",
            account=account,
            amount=Decimal("10.000"),
            date=datetime.date(2026, 7, 2),
        )

        resp = api_client.get(LIST_URL)
        assert resp.status_code == 200
        row = next(r for r in resp.data["results"] if r["id"] == account.id)
        assert row["current_balance"] == "84.500"

        resp = api_client.get(detail_url(account.id))
        assert resp.status_code == 200
        assert resp.data["current_balance"] == "84.500"

    def test_current_balance_includes_transfer_legs(self, api_client, alice):
        api_client.force_authenticate(alice)
        source = self._account(alice, name="Source")
        destination = self._account(alice, name="Destination")
        services.create_transfer(
            owner=alice,
            from_account=source,
            to_account=destination,
            amount=Decimal("30.000"),
            date=datetime.date(2026, 7, 3),
        )

        resp = api_client.get(detail_url(source.id))
        assert resp.status_code == 200
        assert resp.data["current_balance"] == "70.000"  # dropped by the out leg

        resp = api_client.get(detail_url(destination.id))
        assert resp.status_code == 200
        assert resp.data["current_balance"] == "130.000"  # raised by the in leg

    def test_current_balance_no_transactions(self, api_client, alice):
        api_client.force_authenticate(alice)
        account = self._account(alice)

        resp = api_client.get(detail_url(account.id))
        assert resp.status_code == 200
        assert resp.data["current_balance"] == "100.000"

    def test_current_balance_on_create_response(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {"name": "Fresh", "currency": "USD", "opening_balance": "100"},
            format="json",
        )
        assert resp.status_code == 201
        # The create response serializes a non-annotated instance — this is the
        # getattr-fallback path, NOT the list annotation.
        assert resp.data["current_balance"] == "100.000"

    def test_current_balance_on_update_response(self, api_client, alice):
        api_client.force_authenticate(alice)
        account = self._account(alice)
        Transaction.objects.create(
            owner=alice,
            kind="expense",
            account=account,
            amount=Decimal("-25.500"),
            date=datetime.date(2026, 7, 1),
        )

        resp = api_client.patch(
            detail_url(account.id), {"name": "Renamed"}, format="json"
        )
        assert resp.status_code == 200
        assert resp.data["name"] == "Renamed"
        assert resp.data["current_balance"] == "74.500"
