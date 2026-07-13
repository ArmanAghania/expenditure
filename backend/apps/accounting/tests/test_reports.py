"""Reporting summary endpoint tests (TXN-05, INCOME-02).

GET /api/transactions/summary/ returns spend-by-category and income-by-source
grouped PER CURRENCY (D-06/D-07 — never blended, never converted; Phase 10 owns
exchange rates), with transfers excluded (D-01), positive-magnitude decimal
string totals, rows sorted largest-first within each currency, and the exact
same filter params as the list (TXN-05's "per account and overall" via
?account=). Includes the Pitfall 4 GROUP BY regression: >=2 expenses in the
SAME category on DIFFERENT dates must aggregate to ONE row — Transaction's
Meta.ordering = ["-date", "-id"] would otherwise leak date/id into GROUP BY.

Uses the shared api_client/alice/bob fixtures from conftest.py.
"""
import datetime
from decimal import Decimal

import pytest

from apps.accounting import services
from apps.accounting.models import Account, Category, IncomeSource, Transaction

SUMMARY_URL = "/api/transactions/summary/"


@pytest.mark.django_db
class TestTransactionSummary:
    @pytest.fixture
    def data(self, alice):
        """Two-currency fixture: IRR + USD accounts, two IRR expense categories
        (one spanning two dates — the Pitfall 4 regression), a USD expense, an
        IRR income with source, and a live transfer pair between IRR accounts.
        """
        irr = Account.objects.create(
            owner=alice, name="IRR Wallet", currency="IRR",
            opening_balance=Decimal("0"),
        )
        irr_savings = Account.objects.create(
            owner=alice, name="IRR Savings", currency="IRR",
            opening_balance=Decimal("0"),
        )
        usd = Account.objects.create(
            owner=alice, name="USD Card", currency="USD",
            opening_balance=Decimal("0"),
        )
        groceries = Category.objects.create(
            owner=alice, name="Groceries", category_type="expense"
        )
        transport = Category.objects.create(
            owner=alice, name="Transport", category_type="expense"
        )
        software = Category.objects.create(
            owner=alice, name="Software", category_type="expense"
        )
        salary = Category.objects.create(
            owner=alice, name="Salary", category_type="income"
        )
        acme = IncomeSource.objects.create(owner=alice, name="Acme Corp")

        # Groceries on TWO different dates (Pitfall 4 regression: one row).
        Transaction.objects.create(
            owner=alice, kind="expense", account=irr, category=groceries,
            amount=Decimal("-12000000.000"), date=datetime.date(2026, 7, 1),
        )
        Transaction.objects.create(
            owner=alice, kind="expense", account=irr, category=groceries,
            amount=Decimal("-3000000.000"), date=datetime.date(2026, 7, 5),
        )
        Transaction.objects.create(
            owner=alice, kind="expense", account=irr, category=transport,
            amount=Decimal("-5000000.000"), date=datetime.date(2026, 7, 2),
        )
        Transaction.objects.create(
            owner=alice, kind="expense", account=usd, category=software,
            amount=Decimal("-340.000"), date=datetime.date(2026, 7, 2),
        )
        Transaction.objects.create(
            owner=alice, kind="income", account=irr, category=salary,
            income_source=acme, amount=Decimal("95000000.000"),
            date=datetime.date(2026, 7, 3),
        )
        # Transfer pair (D-01): must never appear in either summary section.
        services.create_transfer(
            owner=alice, from_account=irr, to_account=irr_savings,
            amount=Decimal("1000000.000"), date=datetime.date(2026, 7, 4),
        )
        return {
            "irr": irr, "irr_savings": irr_savings, "usd": usd,
            "groceries": groceries, "transport": transport,
            "software": software, "salary": salary, "acme": acme,
        }

    def _get_summary(self, api_client, params=None):
        resp = api_client.get(SUMMARY_URL, params or {})
        assert resp.status_code == 200
        return resp.data

    def test_spend_grouped_by_currency_never_blended(self, api_client, alice, data):
        api_client.force_authenticate(alice)
        body = self._get_summary(api_client)

        # D-06: separate per-currency keys, no combined/converted total anywhere.
        assert set(body.keys()) == {"spend_by_category", "income_by_source"}
        assert set(body["spend_by_category"].keys()) == {"IRR", "USD"}
        irr_totals = {row["total"] for row in body["spend_by_category"]["IRR"]}
        assert "340.000" not in irr_totals  # USD spend never leaks into IRR

    def test_spend_totals_are_positive_magnitudes(self, api_client, alice, data):
        api_client.force_authenticate(alice)
        body = self._get_summary(api_client)

        # Stored -340.000 (signed storage) reports as positive "340.000".
        assert body["spend_by_category"]["USD"] == [
            {
                "category": data["software"].id,
                "name": "Software",
                "total": "340.000",
            }
        ]

    def test_income_by_source_grouped_by_currency(self, api_client, alice, data):
        api_client.force_authenticate(alice)
        body = self._get_summary(api_client)

        # D-07/INCOME-02: grouped under income_source id + name, per currency.
        assert body["income_by_source"] == {
            "IRR": [
                {
                    "income_source": data["acme"].id,
                    "name": "Acme Corp",
                    "total": "95000000.000",
                }
            ]
        }

    def test_transfers_excluded(self, api_client, alice, data):
        api_client.force_authenticate(alice)
        before = self._get_summary(api_client)

        # Another transfer pair changes NOTHING in either section (D-01).
        services.create_transfer(
            owner=alice, from_account=data["irr_savings"],
            to_account=data["irr"], amount=Decimal("777777.000"),
            date=datetime.date(2026, 7, 6),
        )
        after = self._get_summary(api_client)
        assert after == before

    def test_groupby_regression_multiple_dates(self, api_client, alice, data):
        api_client.force_authenticate(alice)
        body = self._get_summary(api_client)

        # Pitfall 4: two Groceries expenses on different dates must be ONE row
        # (Meta.ordering leaking into GROUP BY would split them per date).
        groceries_rows = [
            row for row in body["spend_by_category"]["IRR"]
            if row["category"] == data["groceries"].id
        ]
        assert len(groceries_rows) == 1
        assert groceries_rows[0]["total"] == "15000000.000"

    def test_summary_honors_filters(self, api_client, alice, data):
        api_client.force_authenticate(alice)

        # ?account= gives the per-account report (TXN-05): USD rows vanish.
        body = self._get_summary(api_client, {"account": data["irr"].id})
        assert "USD" not in body["spend_by_category"]
        assert set(body["spend_by_category"].keys()) == {"IRR"}

        # ?date_from= excludes older rows — the same FilterSet as the list.
        body = self._get_summary(api_client, {"date_from": "2026-07-05"})
        assert body["spend_by_category"] == {
            "IRR": [
                {
                    "category": data["groceries"].id,
                    "name": "Groceries",
                    "total": "3000000.000",
                }
            ]
        }
        assert body["income_by_source"] == {}  # income was on 2026-07-03

    def test_rows_sorted_largest_first(self, api_client, alice, data):
        api_client.force_authenticate(alice)
        body = self._get_summary(api_client)

        names = [row["name"] for row in body["spend_by_category"]["IRR"]]
        assert names == ["Groceries", "Transport"]  # 15000000 > 5000000

    def test_isolation(self, api_client, alice, bob, data):
        # Bob's transactions never appear in alice's summary (T-04-17).
        bob_account = Account.objects.create(
            owner=bob, name="Bob EUR", currency="EUR",
            opening_balance=Decimal("0"),
        )
        bob_category = Category.objects.create(
            owner=bob, name="Bob Spend", category_type="expense"
        )
        Transaction.objects.create(
            owner=bob, kind="expense", account=bob_account,
            category=bob_category, amount=Decimal("-50.000"),
            date=datetime.date(2026, 7, 2),
        )

        api_client.force_authenticate(alice)
        body = self._get_summary(api_client)
        assert "EUR" not in body["spend_by_category"]
        all_category_ids = {
            row["category"]
            for rows in body["spend_by_category"].values()
            for row in rows
        }
        assert bob_category.id not in all_category_ids

    def test_summary_requires_authentication(self, api_client, data):
        resp = api_client.get(SUMMARY_URL)
        assert resp.status_code == 401
