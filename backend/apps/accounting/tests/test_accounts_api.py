"""Integration tests for /api/accounts/ (AccountViewSet), covering ACCT-01/ACCT-02/
TXN-04: account creation with currency/opening_balance, currency choice validation,
opening_balance immutability on edit (D-01), and archive/unarchive round-trip (D-04).

Uses the shared api_client/alice fixtures from conftest.py, per
apps/users/tests/test_settings.py's fixture-based style.
"""
import pytest

from apps.accounting.models import Account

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
