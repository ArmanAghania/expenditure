"""NETW-02: reconstruct_trend(user, range) + TrendView.

The historical net-worth series is reconstructed ON DEMAND by replaying the
append-only logs with each date's AS-OF rate (D-02/D-03) — never a write-time
NetWorthSnapshot. This module proves the load-bearing truths:

- a past trend point is BYTE-STABLE after a NEW rate is ingested — it reads THAT
  date's rate (rate_as_of, fetched_at__date__lte=D newest-first), never today's
  (test_past_point_stable_after_new_rate, Pitfall 2)
- reconstruction avoids O(days x entities x queries): cumulative sums + a single
  ordered pointer-walk over each FxRateSnapshot history; the query count is
  BOUNDED and INDEPENDENT of the number of days in the range
  (test_reconstruction_query_count, assertNumQueries/CaptureQueriesContext)
- each point carries approximate:bool against exact_from (the D-04 log-start):
  date < exact_from -> approximate:true (test_exact_from_boundary)
- installment outstanding-at-D uses Occurrence.transaction.date (schedule minus
  payments with txn.date <= D), NOT due_date (test_installment_outstanding_asof)
- every reconstructed point equals net_worth(user, as_of=D) — the ONE aggregator
  (D-02) — so current and historical can never diverge
  (test_reconstruction_matches_net_worth_asof)
- points are signed decimal STRINGS in default_currency, chronological
  oldest->newest (test_points_shape)

Uses the shared alice/bob fixtures from backend/conftest.py.
"""
from datetime import date, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest
from dateutil.relativedelta import relativedelta
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounting.models import Account, Category, IncomeSource, Transaction
from apps.assets import catalog, valuation
from apps.assets.models import Asset, AssetQuantitySnapshot
from apps.cheques.models import Cheque
from apps.recurring.models import Occurrence, RecurringItem
from apps.reporting import services

TEHRAN = ZoneInfo("Asia/Tehran")


def _today():
    return timezone.now().astimezone(TEHRAN).date()


def _seed_rate_at(slug, symbol, rate, when):
    catalog.upsert_rate(
        slug=slug, symbol=symbol, rate=Decimal(rate), fetched_at=when, ok=True
    )


def _account(user, currency="IRR", opening="0"):
    return Account.objects.create(
        owner=user, name=f"{currency} acct", currency=currency, opening_balance=opening
    )


def _income(user, account, amount, when):
    cat = Category.objects.create(owner=user, name="Salary", category_type="income")
    src = IncomeSource.objects.create(owner=user, name="Employer")
    return Transaction.objects.create(
        owner=user,
        kind="income",
        account=account,
        category=cat,
        income_source=src,
        amount=Decimal(amount),
        date=when,
    )


@pytest.mark.django_db
class TestByteStability:
    def test_past_point_stable_after_new_rate(self, alice):
        # A currency (USD) holding valued at a past point must read THAT date's
        # rate, not today's — so ingesting a NEW rate today never redraws history.
        now = timezone.now()
        today = _today()
        _seed_rate_at("freemarket_fx", "USD", "100", now - timedelta(days=60))
        Asset.objects.create(
            owner=alice, kind="currency", symbol="USD", quantity=Decimal("3"), name="USD"
        )

        first = services.reconstruct_trend(alice, "3m")
        target = (today - timedelta(days=45)).isoformat()
        p1 = next(p for p in first["points"] if p["date"] == target)
        # value AS OF day-45 = 3 x 100 (the day-60 rate is the newest <= day-45).
        assert p1["value"] == "300"

        # Ingest a BRAND NEW rate at today — a Celery-refresh analog.
        _seed_rate_at("freemarket_fx", "USD", "999", now)
        second = services.reconstruct_trend(alice, "3m")
        p2 = next(p for p in second["points"] if p["date"] == target)

        # BYTE-STABLE: the past point is unchanged; it never read today's rate.
        assert p2["value"] == p1["value"] == "300"


@pytest.mark.django_db
class TestExactFromBoundary:
    def test_exact_from_boundary(self, alice):
        today = _today()
        # The D-04 forward logs: an AssetQuantitySnapshot at day-30 and a cheque
        # resolved_on at day-20. exact_from = max(day-30, day-20) = day-20 (both
        # logs must be reliable for a point to be exact).
        asset = Asset.objects.create(
            owner=alice, kind="currency", symbol="USD", quantity=Decimal("1"), name="USD"
        )
        AssetQuantitySnapshot.objects.create(
            owner=alice, asset=asset, quantity=Decimal("1"),
            as_of_date=today - timedelta(days=30),
        )
        Cheque.objects.create(
            owner=alice, direction="issued", counterparty="x", amount=Decimal("50"),
            currency="IRR", due_date=today, resolved_on=today - timedelta(days=20),
        )

        result = services.reconstruct_trend(alice, "3m")
        assert result["exact_from"] == (today - timedelta(days=20)).isoformat()

        by_date = {p["date"]: p for p in result["points"]}
        # BEFORE the boundary -> approximate:true
        assert by_date[(today - timedelta(days=25)).isoformat()]["approximate"] is True
        # ON the boundary -> exact (date < exact_from is False when equal)
        assert by_date[(today - timedelta(days=20)).isoformat()]["approximate"] is False
        # AFTER the boundary -> exact
        assert by_date[(today - timedelta(days=10)).isoformat()]["approximate"] is False


@pytest.mark.django_db
class TestQueryCount:
    def test_reconstruction_query_count(self, alice):
        # Seed a mixed portfolio; the query count must be BOUNDED and INDEPENDENT
        # of the number of days in the range (cumulative sums + pointer walks, no
        # per-date query).
        now = timezone.now()
        today = _today()
        _seed_rate_at("freemarket_fx", "USD", "500000", now - timedelta(days=80))
        acct = _account(alice, "IRR", "1000")
        usd = _account(alice, "USD", "5")
        _income(alice, acct, "200", today - timedelta(days=40))
        Asset.objects.create(
            owner=alice, kind="currency", symbol="USD", quantity=Decimal("2"), name="USD"
        )
        Cheque.objects.create(
            owner=alice, direction="received", counterparty="x", amount=Decimal("30"),
            currency="IRR", due_date=today,
        )

        with CaptureQueriesContext(connection) as narrow:
            services.reconstruct_trend(alice, "1m")  # ~30 daily points
        with CaptureQueriesContext(connection) as wide:
            services.reconstruct_trend(alice, "3m")  # ~90 daily points

        # SAME data, 3x the days -> the SAME number of queries. No per-date query.
        assert len(narrow) == len(wide)
        # And bounded small (a handful of up-front pulls, not O(entities x days)).
        assert len(wide) < 30, [q["sql"][:80] for q in wide.captured_queries]


@pytest.mark.django_db
class TestInstallmentAsOf:
    def test_installment_outstanding_asof(self, alice):
        # Outstanding at D = amount x (count - paid), paid counted via the
        # Occurrence's transaction.date, NOT its due_date. Here due_date (day-40)
        # and transaction.date (day-10) DIVERGE so a due_date bug is caught.
        today = _today()
        cat = Category.objects.create(owner=alice, name="Loan", category_type="expense")
        acct = _account(alice, "IRR", "5000")
        item = RecurringItem.objects.create(
            owner=alice, kind="installment", name="Car loan", amount=Decimal("100"),
            currency="IRR", linked_account=acct, category=cat,
            start_date=today - timedelta(days=90), next_due_date=today,
            installment_count=12,
        )
        txn = Transaction.objects.create(
            owner=alice, kind="expense", account=acct, category=cat,
            amount=Decimal("-100"), date=today - timedelta(days=10),
        )
        Occurrence.objects.create(
            owner=alice, recurring_item=item, period="1405-01",
            due_date=today - timedelta(days=40),  # DIFFERENT from txn.date
            expected_amount=Decimal("100"), status="paid", transaction=txn,
        )

        result = services.reconstruct_trend(alice, "3m")
        by_date = {p["date"]: p for p in result["points"]}

        # At day-25: the payment (txn.date=day-10) has NOT happened yet, so paid=0,
        # outstanding=1200, account=5000 -> 5000 - 1200 = 3800. A due_date bug
        # (day-40 <= day-25) would wrongly count paid=1 -> 3900.
        assert by_date[(today - timedelta(days=25)).isoformat()]["value"] == "3800"
        # At day-5: payment counted (account -100, outstanding -100) -> still 3800
        # (net-worth-neutral), proving both legs pivot on the same txn.date.
        assert by_date[(today - timedelta(days=5)).isoformat()]["value"] == "3800"


@pytest.mark.django_db
class TestTerminalChequeNotPerpetuallyPending:
    def test_legacy_bounced_cheque_null_resolved_on_not_counted_today(self, alice):
        # WR-02: a bounced cheque with a NULL resolved_on (a legacy row the 0002
        # backfill can't recover -- no linked transaction) must NOT count as a
        # perpetually-pending receivable. Without the fix the trend adds +500 at
        # creation and never reverses it, so today's point (1000 + 500 = 1500)
        # disagrees with the hero total, which keys off status='pending' (1000).
        _account(alice, "IRR", "1000")
        cheque = Cheque.objects.create(
            owner=alice, direction="received", counterparty="x",
            amount=Decimal("500"), currency="IRR", due_date=_today(),
        )
        cheque.bounce()  # pending -> bounced (terminal)
        cheque.save()
        # Simulate the legacy pre-D-04 state: terminal but no resolved_on recorded.
        Cheque.objects.filter(pk=cheque.pk).update(resolved_on=None)
        assert Cheque.objects.get(pk=cheque.pk).resolved_on is None

        result = services.reconstruct_trend(alice, "3m")
        last = result["points"][-1]
        assert last["date"] == _today().isoformat()
        # Cheque leg contributes nothing now; today's point == the hero total.
        hero = services.net_worth(alice)["total"]
        assert hero == "1000"
        assert last["value"] == hero == "1000"


@pytest.mark.django_db
class TestReconstructionParity:
    def test_reconstruction_matches_net_worth_asof(self, alice):
        # The trend replays the ONE aggregator (D-02): each point MUST equal
        # net_worth(user, as_of=D)["total"] — current and historical never diverge.
        now = timezone.now()
        today = _today()
        _seed_rate_at("freemarket_fx", "USD", "500000", now - timedelta(days=70))
        acct = _account(alice, "IRR", "1000")
        _income(alice, acct, "300", today - timedelta(days=30))
        _account(alice, "USD", "4")
        Asset.objects.create(
            owner=alice, kind="currency", symbol="USD", quantity=Decimal("2"), name="USD"
        )
        Cheque.objects.create(
            owner=alice, direction="issued", counterparty="x", amount=Decimal("70"),
            currency="IRR", due_date=today,
        )

        result = services.reconstruct_trend(alice, "3m")
        for offset in (55, 20, 0):
            d = today - timedelta(days=offset)
            point = next(p for p in result["points"] if p["date"] == d.isoformat())
            assert point["value"] == services.net_worth(alice, as_of=d)["total"], d


@pytest.mark.django_db
class TestHeroEqualsTrendLastPoint:
    def test_future_dated_txn_excluded_from_current_total(self, alice):
        # WR-03: net_worth(as_of=None) must equal the trend's today-point. The trend's
        # walk only advances entries dated <= today, so a FUTURE-dated transaction must
        # not inflate the current total either. Account 1000 + a +500 txn dated today+30:
        # both the hero and the trend's last point must read 1000 (the future txn is not
        # yet effective), never 1500.
        acct = _account(alice, "IRR", "1000")
        _income(alice, acct, "500", _today() + timedelta(days=30))

        hero = services.net_worth(alice)["total"]
        assert hero == "1000"

        result = services.reconstruct_trend(alice, "3m")
        last = result["points"][-1]
        assert last["date"] == _today().isoformat()
        assert last["value"] == hero == "1000"


@pytest.mark.django_db
class TestAllRangeBounded:
    def test_all_range_floored_by_far_past_row(self, alice):
        # IN-04: a single far-past-dated transaction must NOT blow up the "all" axis.
        # The window is floored to ~10 years back, so the weekly axis stays bounded
        # (~520 points) instead of scaling with the year-1000 date.
        acct = _account(alice, "IRR", "100")
        _income(alice, acct, "50", date(1000, 1, 1))

        result = services.reconstruct_trend(alice, "all")
        pts = result["points"]
        # Bounded: ~10 years of weekly points, not tens of thousands.
        assert len(pts) < 600
        # The earliest point sits at the floor (~10 years back), not year 1000.
        assert pts[0]["date"] >= (_today() - relativedelta(years=10)).isoformat()
        # today is still the final point.
        assert pts[-1]["date"] == _today().isoformat()


@pytest.mark.django_db
class TestPointsShape:
    def test_points_shape(self, alice):
        _account(alice, "IRR", "250")
        result = services.reconstruct_trend(alice, "1m")
        assert result["default_currency"] == "IRR"
        assert "exact_from" in result
        pts = result["points"]
        assert len(pts) >= 2
        # chronological oldest -> newest
        dates = [p["date"] for p in pts]
        assert dates == sorted(dates)
        # last point is today; value is a signed decimal STRING
        assert pts[-1]["date"] == _today().isoformat()
        assert pts[-1]["value"] == "250"
        assert isinstance(pts[-1]["value"], str)
        assert set(pts[0].keys()) == {"date", "value", "approximate"}


@pytest.mark.django_db
class TestTrendEndpoint:
    def test_trend_endpoint_ok(self, alice):
        _account(alice, "IRR", "250")
        client = APIClient()
        client.force_authenticate(alice)
        resp = client.get("/api/reporting/net-worth/trend/?range=3m")
        assert resp.status_code == 200, resp.data
        body = resp.json()
        assert body["default_currency"] == "IRR"
        assert "exact_from" in body
        assert isinstance(body["points"], list)
        assert body["points"][-1]["date"] == _today().isoformat()
        assert body["points"][-1]["value"] == "250"

    def test_trend_default_range_ok(self, alice):
        # range omitted -> defaults to "all", still 200 (never 500).
        _account(alice, "IRR", "10")
        client = APIClient()
        client.force_authenticate(alice)
        resp = client.get("/api/reporting/net-worth/trend/")
        assert resp.status_code == 200, resp.data

    def test_trend_range_whitelist_400(self, alice):
        # A bogus range is a whitelisted-input rejection — 400, NEVER 500 or a
        # silent unfiltered result (V5/DoS, T-10-injection).
        client = APIClient()
        client.force_authenticate(alice)
        resp = client.get("/api/reporting/net-worth/trend/?range=; DROP TABLE")
        assert resp.status_code == 400
        resp2 = client.get("/api/reporting/net-worth/trend/?range=10y")
        assert resp2.status_code == 400

    def test_trend_requires_auth(self):
        client = APIClient()
        resp = client.get("/api/reporting/net-worth/trend/?range=1m")
        assert resp.status_code in (401, 403)

    def test_trend_owner_scoped(self, alice, bob):
        # alice's series reflects only her own data (every leg .for_user()).
        _account(alice, "IRR", "111")
        _account(bob, "IRR", "222")
        client = APIClient()
        client.force_authenticate(alice)
        alice_body = client.get("/api/reporting/net-worth/trend/?range=1m").json()
        assert alice_body["points"][-1]["value"] == "111"
        client.force_authenticate(bob)
        bob_body = client.get("/api/reporting/net-worth/trend/?range=1m").json()
        assert bob_body["points"][-1]["value"] == "222"
