"""NETW-01: the net_worth(user, as_of=None) aggregator + NetWorthView.

net_worth is the ONE derived aggregator (D-02) — the current total AND every future
trend point (10-04, with as_of=D) run through it. This module proves the D-01 formula:

    total = Σ account balances (opening + Σ txn)          [accounting]
          + Σ price-asset + Σ manual-asset values         [assets.valuation]
          + Σ pending RECEIVED cheques
          − Σ pending ISSUED cheques                        [cheques]
          − Σ outstanding installment debt                 [recurring]

every leg pivoted → default_currency via the FX catalog, as a SIGNED decimal string.

Load-bearing truths under test:
- the full signed formula + per-leg breakdown (test_full_formula)
- multi-currency legs convert via the catalog, Decimal-only (test_multicurrency_pivot)
- paying a cheque is NET-WORTH-NEUTRAL — the account leg gains what the cheque leg
  loses, no double-count (test_no_double_count, Pitfall 2)
- only kind='installment' fixed-count items are debt; bills + open-ended excluded
  (test_bill_and_openended_excluded, A2)
- a NEGATIVE net worth is a "-…" string, never blanked/clamped (test_negative_not_blanked)
- a STALE priced leg flags is_stale but the total still sums last-known (D-09/Pitfall 5)
  (test_aggregate_stale_not_blanked)
- EVERY leg is .for_user()-scoped — bob never leaks into alice's total (test_owner_scoped)
- NetWorthView is owner-scoped + IsAuthenticated, routed under /api/reporting/
  (test_net_worth_endpoint_authenticated / test_net_worth_requires_auth)

Uses the shared alice/bob fixtures from backend/conftest.py.
"""
from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounting.models import Account, Category, IncomeSource, Transaction
from apps.assets import catalog, valuation
from apps.assets.models import Asset
from apps.cheques import services as cheque_services
from apps.cheques.models import Cheque
from apps.recurring.models import Occurrence, RecurringItem
from apps.reporting import services
from apps.users.models import UserSettings

USD_RATE = Decimal("500000")
GOLD_RATE = Decimal("60000000000")


def _seed_rate(slug, symbol, rate, ok=True):
    catalog.upsert_rate(
        slug=slug, symbol=symbol, rate=Decimal(rate), fetched_at=timezone.now(), ok=ok
    )


def _account(user, currency="IRR", opening="0"):
    return Account.objects.create(
        owner=user, name=f"{currency} acct", currency=currency, opening_balance=opening
    )


def _income(user, account, amount, cat=None, src=None):
    if cat is None:
        cat = Category.objects.create(
            owner=user, name="Salary", category_type="income"
        )
    if src is None:
        src = IncomeSource.objects.create(owner=user, name="Employer")
    return Transaction.objects.create(
        owner=user,
        kind="income",
        account=account,
        category=cat,
        income_source=src,
        amount=Decimal(amount),
        date=date(2026, 7, 1),
    )


def _expense(user, account, amount, cat):
    return Transaction.objects.create(
        owner=user,
        kind="expense",
        account=account,
        category=cat,
        amount=Decimal(amount),  # signed (negative) magnitude
        date=date(2026, 7, 1),
    )


def _pending_cheque(user, direction, amount, currency="IRR"):
    return Cheque.objects.create(
        owner=user,
        direction=direction,
        counterparty="Counterparty",
        amount=Decimal(amount),
        currency=currency,
        due_date=date(2026, 8, 1),
    )


def _fixed_installment(user, account, cat, amount, count, paid, currency="IRR"):
    """A kind='installment' item with `count` periods, `paid` of them already paid
    (each paid occurrence links a REAL expense Transaction on `account`, exactly as
    the pay flow does — so the account leg moves by those payments too)."""
    item = RecurringItem.objects.create(
        owner=user,
        kind="installment",
        name="Car loan",
        amount=Decimal(amount),
        currency=currency,
        linked_account=account,
        category=cat,
        start_date=date(2026, 1, 1),
        next_due_date=date(2026, 8, 1),
        installment_count=count,
    )
    for i in range(paid):
        txn = _expense(user, account, f"-{amount}", cat)
        Occurrence.objects.create(
            owner=user,
            recurring_item=item,
            period=f"1405-0{i + 1}",
            due_date=date(2026, 1 + i, 1),
            expected_amount=Decimal(amount),
            status="paid",
            transaction=txn,
        )
    return item


@pytest.mark.django_db
class TestFullFormula:
    def test_full_formula(self, alice):
        _seed_rate("freemarket_fx", "USD", USD_RATE)
        _seed_rate("gold", "gold18k", GOLD_RATE)
        expense_cat = Category.objects.create(
            owner=alice, name="Loan", category_type="expense"
        )

        # ACCOUNTS: IRR opening 100 + income 50; USD opening 0 + income 10.
        a_irr = _account(alice, "IRR", "100")
        _income(alice, a_irr, "50")
        a_usd = _account(alice, "USD", "0")
        _income(alice, a_usd, "10")

        # GOLD asset: 10 units × 60000000000 = 600000000000 IRR.
        Asset.objects.create(
            owner=alice, kind="gold", symbol="gold18k", quantity=Decimal("10"), name="Gold"
        )

        # CHEQUES: pending received 40, pending issued 70 (IRR).
        _pending_cheque(alice, "received", "40")
        _pending_cheque(alice, "issued", "70")

        # INSTALLMENT: amount 100, 12 periods, 3 paid (3 × -100 expense on a_irr).
        _fixed_installment(alice, a_irr, expense_cat, "100", 12, 3)

        result = services.net_worth(alice)

        # accounts leg: IRR (100 + 50 − 300 payments) + USD (10 × 500000).
        expected_accounts_irr = (
            Decimal("100") + Decimal("50") - Decimal("300")
        ) + Decimal("10") * USD_RATE
        expected_gold = Decimal("10") * GOLD_RATE
        expected_total = (
            expected_accounts_irr
            + expected_gold
            + Decimal("40")  # received
            - Decimal("70")  # issued
            - Decimal("100") * (12 - 3)  # outstanding installment debt
        )

        assert result["default_currency"] == "IRR"
        assert result["total"] == valuation.money_str(expected_total)

        bd = {b["key"]: b["amount"] for b in result["breakdown"]}
        assert bd["accounts"] == valuation.money_str(expected_accounts_irr)
        assert bd["gold"] == valuation.money_str(expected_gold)
        assert bd["chequesReceivable"] == "40"
        assert bd["chequesPayable"] == "-70"
        assert bd["installmentDebt"] == "-900"
        # untouched legs are exact-zero signed strings, not missing keys
        assert bd["currency"] == "0"
        assert bd["crypto"] == "0"
        assert bd["tse"] == "0"
        assert bd["manual"] == "0"

    def test_negative_not_blanked(self, alice):
        # Liabilities > assets: 100 − 1000 = −900. Never blanked or clamped to 0.
        a = _account(alice, "IRR", "100")
        _pending_cheque(alice, "issued", "1000")
        result = services.net_worth(alice)
        assert result["total"] == "-900"
        assert result["total"].startswith("-")

    def test_bill_and_openended_excluded(self, alice):
        # kind='bill' and open-ended installment (installment_count NULL) are NOT debt.
        expense_cat = Category.objects.create(
            owner=alice, name="Utilities", category_type="expense"
        )
        a = _account(alice, "IRR", "100")
        RecurringItem.objects.create(
            owner=alice,
            kind="bill",
            name="Electricity",
            amount=Decimal("500"),
            currency="IRR",
            linked_account=a,
            category=expense_cat,
            start_date=date(2026, 1, 1),
            next_due_date=date(2026, 8, 1),
        )
        RecurringItem.objects.create(
            owner=alice,
            kind="installment",
            name="Open-ended",
            amount=Decimal("500"),
            currency="IRR",
            linked_account=a,
            category=expense_cat,
            start_date=date(2026, 1, 1),
            next_due_date=date(2026, 8, 1),
            installment_count=None,  # open-ended → excluded (A2)
        )
        result = services.net_worth(alice)
        bd = {b["key"]: b["amount"] for b in result["breakdown"]}
        assert bd["installmentDebt"] == "0"
        assert result["total"] == "100"


@pytest.mark.django_db
class TestMultiCurrencyPivot:
    def test_multicurrency_pivot(self, alice):
        # default_currency USD; per-currency legs convert via the catalog (Decimal-only).
        UserSettings.objects.update_or_create(
            user=alice, defaults={"default_currency": "USD"}
        )
        alice = get_user_model().objects.get(pk=alice.pk)  # fresh reverse-relation read
        _seed_rate("freemarket_fx", "USD", USD_RATE)
        a_irr = _account(alice, "IRR", "1000000")
        a_usd = _account(alice, "USD", "2")

        result = services.net_worth(alice)

        # total_irr = 1,000,000 + 2×500,000 = 2,000,000 → /500,000 = 4 USD.
        assert result["default_currency"] == "USD"
        assert result["total"] == "4"
        assert isinstance(result["total"], str)  # never a float on the wire
        bd = {b["key"]: b["amount"] for b in result["breakdown"]}
        assert bd["accounts"] == "4"


@pytest.mark.django_db
class TestNoDoubleCount:
    def test_no_double_count(self, alice):
        # Cashing a cheque moves an account balance AND removes it from pending —
        # the account leg gains what the cheque leg loses. Net worth is unchanged.
        expense_cat = Category.objects.create(
            owner=alice, name="Payment", category_type="expense"
        )
        account = _account(alice, "IRR", "1000")
        cheque = _pending_cheque(alice, "issued", "200")

        before = services.net_worth(alice)["total"]
        assert before == "800"  # 1000 − 200 pending payable

        cheque_services.cash_cheque(
            cheque=cheque,
            owner=alice,
            account=account,
            category=expense_cat,
            amount=Decimal("200"),
            date=date(2026, 7, 10),
        )

        after = services.net_worth(alice)["total"]
        assert after == before  # net-worth-neutral (no double count)
        assert after == "800"


@pytest.mark.django_db
class TestAggregateStale:
    def test_aggregate_stale_not_blanked(self, alice):
        # A stale USD source: last-known rate preserved (ASSET-06) → the total still
        # sums it in; is_stale True; last_successful_fetch_at is the source's stamp.
        _seed_rate("freemarket_fx", "USD", USD_RATE)
        catalog.record_failed_attempt(slug="freemarket_fx", symbol="USD")  # → stale

        _account(alice, "IRR", "100")
        Asset.objects.create(
            owner=alice, kind="currency", symbol="USD", quantity=Decimal("3"), name="USD"
        )

        result = services.net_worth(alice)

        assert result["is_stale"] is True
        # total NEVER blanked: 100 + 3×500,000 = 1,500,100 last-known.
        assert result["total"] == "1500100"
        assert result["last_successful_fetch_at"] is not None

    def test_fresh_source_not_stale(self, alice):
        _seed_rate("freemarket_fx", "USD", USD_RATE)
        _account(alice, "IRR", "100")
        Asset.objects.create(
            owner=alice, kind="currency", symbol="USD", quantity=Decimal("3"), name="USD"
        )
        result = services.net_worth(alice)
        assert result["is_stale"] is False


@pytest.mark.django_db
class TestOwnerScoped:
    def test_owner_scoped(self, alice, bob):
        # Every leg is .for_user()-scoped — bob's data never affects alice's total.
        _account(alice, "IRR", "500")
        # bob gets an account, an asset, a cheque, an installment — none may leak.
        _seed_rate("gold", "gold18k", GOLD_RATE)
        bob_acct = _account(bob, "IRR", "999")
        Asset.objects.create(
            owner=bob, kind="gold", symbol="gold18k", quantity=Decimal("5"), name="Gold"
        )
        _pending_cheque(bob, "received", "123")
        bob_cat = Category.objects.create(
            owner=bob, name="Loan", category_type="expense"
        )
        _fixed_installment(bob, bob_acct, bob_cat, "50", 6, 0)

        alice_total = services.net_worth(alice)["total"]
        assert alice_total == "500"  # only alice's own account

        bob_total = services.net_worth(bob)["total"]
        assert bob_total != alice_total


@pytest.mark.django_db
class TestNetWorthEndpoint:
    def test_net_worth_endpoint_authenticated(self, alice):
        _account(alice, "IRR", "250")
        client = APIClient()
        client.force_authenticate(alice)
        resp = client.get("/api/reporting/net-worth/")
        assert resp.status_code == 200, resp.data
        body = resp.json()
        assert body["default_currency"] == "IRR"
        assert body["total"] == "250"
        assert body["is_stale"] is False
        assert "last_successful_fetch_at" in body
        assert isinstance(body["breakdown"], list)
        keys = {b["key"] for b in body["breakdown"]}
        assert {"accounts", "chequesReceivable", "installmentDebt"} <= keys

    def test_net_worth_requires_auth(self):
        client = APIClient()
        resp = client.get("/api/reporting/net-worth/")
        assert resp.status_code in (401, 403)

    def test_net_worth_endpoint_owner_scoped(self, alice, bob):
        # alice and bob get different totals from their own data (owner-scoped E2E).
        _account(alice, "IRR", "111")
        _account(bob, "IRR", "222")
        client = APIClient()
        client.force_authenticate(alice)
        assert client.get("/api/reporting/net-worth/").json()["total"] == "111"
        client.force_authenticate(bob)
        assert client.get("/api/reporting/net-worth/").json()["total"] == "222"
