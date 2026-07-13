"""Integration tests for TransactionFilterSet via /api/transactions/ (TXN-06):
date range (date_from/date_to), account, category, kind, and absolute-magnitude
amount range (amount_min/amount_max -- sign-insensitive per Pitfall 5's filter
half: the user thinks "between 100 and 500", storage is signed).

A garbage date param must be a loud 400 (django-filter validation error via
DjangoFilterBackend's raise_exception), NEVER a silent 200 with unfiltered or
empty results (Pitfall 6's backend half).

Uses the shared api_client/alice fixtures from conftest.py.
"""
from decimal import Decimal

import pytest

from apps.accounting.models import Account, Category, IncomeSource, Transaction

LIST_URL = "/api/transactions/"


@pytest.fixture
def ledger(alice):
    """Alice's fixture ledger: two accounts, two categories, three transactions
    spread across 2026-06-01 / 2026-07-01 / 2026-07-13 with signed amounts
    -250.000 / +100.000 / -400.000."""
    checking = Account.objects.create(
        owner=alice, name="Checking", currency="USD", opening_balance="0"
    )
    savings = Account.objects.create(
        owner=alice, name="Savings", currency="USD", opening_balance="0"
    )
    groceries = Category.objects.create(owner=alice, name="Groceries", category_type="expense")
    salary = Category.objects.create(owner=alice, name="Salary", category_type="income")
    acme = IncomeSource.objects.create(owner=alice, name="Acme Corp")
    june_expense = Transaction.objects.create(
        owner=alice, kind="expense", account=checking, category=groceries,
        amount=Decimal("-250.000"), date="2026-06-01",
    )
    july_income = Transaction.objects.create(
        owner=alice, kind="income", account=savings, category=salary,
        income_source=acme, amount=Decimal("100.000"), date="2026-07-01",
    )
    july_expense = Transaction.objects.create(
        owner=alice, kind="expense", account=savings, category=groceries,
        amount=Decimal("-400.000"), date="2026-07-13",
    )
    return {
        "checking": checking,
        "savings": savings,
        "groceries": groceries,
        "salary": salary,
        "acme": acme,
        "june_expense": june_expense,   # -250.000 on 2026-06-01
        "july_income": july_income,     # +100.000 on 2026-07-01
        "july_expense": july_expense,   # -400.000 on 2026-07-13
    }


def result_ids(resp):
    assert resp.status_code == 200, getattr(resp, "data", resp)
    return {row["id"] for row in resp.data["results"]}


@pytest.mark.django_db
class TestTransactionFilters:
    def test_date_from(self, api_client, alice, ledger):
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL, {"date_from": "2026-07-01"})
        assert result_ids(resp) == {ledger["july_income"].id, ledger["july_expense"].id}

    def test_date_to(self, api_client, alice, ledger):
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL, {"date_to": "2026-06-30"})
        assert result_ids(resp) == {ledger["june_expense"].id}

    def test_date_range_excludes_june(self, api_client, alice, ledger):
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL, {"date_from": "2026-07-01", "date_to": "2026-07-31"})
        assert result_ids(resp) == {ledger["july_income"].id, ledger["july_expense"].id}

    def test_account_filter(self, api_client, alice, ledger):
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL, {"account": ledger["checking"].id})
        assert result_ids(resp) == {ledger["june_expense"].id}

    def test_category_filter(self, api_client, alice, ledger):
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL, {"category": ledger["groceries"].id})
        assert result_ids(resp) == {ledger["june_expense"].id, ledger["july_expense"].id}

    def test_income_source_filter(self, api_client, alice, ledger):
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL, {"income_source": ledger["acme"].id})
        assert result_ids(resp) == {ledger["july_income"].id}

    def test_amount_min_matches_absolute_values(self, api_client, alice, ledger):
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL, {"amount_min": "200"})
        # Sign-insensitive: matches the -250.000 AND -400.000 stored (negative)
        # rows -- an amount filter that only compared signed values would miss
        # every expense (Pitfall 5).
        assert result_ids(resp) == {ledger["june_expense"].id, ledger["july_expense"].id}

    def test_amount_max(self, api_client, alice, ledger):
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL, {"amount_max": "300"})
        # abs(-250) and abs(+100) are <= 300; abs(-400) is excluded.
        assert result_ids(resp) == {ledger["june_expense"].id, ledger["july_income"].id}

    def test_combined_filters(self, api_client, alice, ledger):
        api_client.force_authenticate(alice)
        resp = api_client.get(
            LIST_URL,
            {
                "date_from": "2026-06-15",
                "date_to": "2026-07-31",
                "account": ledger["savings"].id,
                "amount_min": "50",
                "amount_max": "300",
            },
        )
        assert result_ids(resp) == {ledger["july_income"].id}

    def test_kind_filter(self, api_client, alice, ledger):
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL, {"kind": "expense"})
        assert result_ids(resp) == {ledger["june_expense"].id, ledger["july_expense"].id}

    def test_invalid_date_param_is_400(self, api_client, alice, ledger):
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL, {"date_from": "not-a-date"})
        # A garbage date must fail LOUDLY -- never a silent 200 with wrong data
        # (Pitfall 6: a Jalali-looking string parses as an ancient Gregorian
        # date; an unparseable one must not degrade to "no filter applied").
        assert resp.status_code == 400
