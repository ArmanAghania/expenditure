"""YearWheel feed (D-01/D-01a) — the READ-ONLY GET /api/reporting/year-wheel/ read.

The endpoint returns income[12]/spend[12] for the CURRENT Jalali financial year,
owner-scoped and converted to the user's default_currency server-side. Six
correctness guards are asserted here (15-VALIDATION Test Map):

- shape: 200 with income/spend length 12 + current_month (1-based Jalali) +
  default_currency.
- sign: income is a positive magnitude; spend is a positive magnitude (never a
  leading '-'); a `transfer` row contributes to neither leg (kind filter).
- bucket: a txn placed in a specific Jalali month lands in THAT month's index
  (Asia/Tehran boundary), not the neighbour.
- null-degrade (D-01a): a non-IRR user with NO FxRateSnapshot degrades a
  populated month to JSON `null` (never "0", never a blended figure).
- isolation (BOLA/IDOR): bob's magnitudes never appear in alice's feed.
- auth: an anonymous read is 401/403.

Reuses the Jalali-aware predictions builders (income_txn/variable_expense/…) and
the alice/bob conftest fixtures. The URL is resolved via reverse("year-wheel") —
never a hardcoded literal — so a route rename is caught here, not silently.
"""
import uuid
from decimal import Decimal
from zoneinfo import ZoneInfo

import jdatetime
import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounting.models import Transaction

from apps.predictions.tests._builders import (
    expense_account,
    expense_category,
    income_category,
    income_txn,
    variable_expense,
)

TEHRAN = ZoneInfo("Asia/Tehran")


def _current_jalali():
    """(jalali_year, jalali_month) for the server's Asia/Tehran today — the same
    anchor services.year_wheel uses, so test data lands in the expected index."""
    today = timezone.now().astimezone(TEHRAN).date()
    j = jdatetime.date.fromgregorian(date=today)
    return j.year, j.month


def _jdate(j_year, j_month, day=15):
    """Gregorian date on day 15 of a given Jalali (year, month) — safely inside
    every Jalali month (all >= 29 days)."""
    return jdatetime.date(j_year, j_month, day).togregorian()


def _transfer_pair(owner, account, amount, when):
    """An atomic transfer PAIR (one negative, one positive) linked by a shared
    transfer_group — kind='transfer', category NULL (the check constraint). These
    rows move balances but must be EXCLUDED from the income/spend wheel."""
    group = uuid.uuid4()
    Transaction.objects.create(
        owner=owner, kind="transfer", account=account, category=None,
        amount=-abs(amount), date=when, transfer_group=group,
    )
    Transaction.objects.create(
        owner=owner, kind="transfer", account=account, category=None,
        amount=abs(amount), date=when, transfer_group=group,
    )


@pytest.mark.django_db
def test_shape(alice):
    """An authenticated GET returns 200 with income/spend each length 12, plus a
    1-based current_month and the default_currency."""
    j_year, j_month = _current_jalali()
    account = expense_account(alice)
    inc_cat = income_category(alice)
    exp_cat = expense_category(alice)
    when = _jdate(j_year, j_month)
    income_txn(alice, account, inc_cat, Decimal("100"), when)
    variable_expense(alice, account, exp_cat, Decimal("-50"), when)

    client = APIClient()
    client.force_authenticate(alice)
    resp = client.get(reverse("year-wheel"))
    assert resp.status_code == 200

    body = resp.json()
    assert len(body["income"]) == 12
    assert len(body["spend"]) == 12
    assert body["current_month"] == j_month
    assert body["default_currency"] == "IRR"


@pytest.mark.django_db
def test_sign_income_positive_spend_magnitude(alice):
    """Income is a positive magnitude and spend is a positive magnitude — neither
    ever carries a leading '-' (expense is stored NEGATIVE, negated to spend)."""
    j_year, j_month = _current_jalali()
    idx = j_month - 1
    account = expense_account(alice)
    inc_cat = income_category(alice)
    exp_cat = expense_category(alice)
    when = _jdate(j_year, j_month)
    income_txn(alice, account, inc_cat, Decimal("100"), when)
    variable_expense(alice, account, exp_cat, Decimal("-50"), when)

    client = APIClient()
    client.force_authenticate(alice)
    body = client.get(reverse("year-wheel")).json()

    assert body["income"][idx] == "100"
    assert not body["income"][idx].startswith("-")
    assert body["spend"][idx] == "50"
    assert not body["spend"][idx].startswith("-")


@pytest.mark.django_db
def test_transfer_excluded(alice):
    """A kind='transfer' pair contributes to NEITHER income nor spend (the kind
    filter excludes it) — the month with only a transfer stays "0"."""
    j_year, j_month = _current_jalali()
    idx = j_month - 1
    account = expense_account(alice)
    _transfer_pair(alice, account, Decimal("999"), _jdate(j_year, j_month))

    client = APIClient()
    client.force_authenticate(alice)
    body = client.get(reverse("year-wheel")).json()

    assert body["income"][idx] == "0"
    assert body["spend"][idx] == "0"


@pytest.mark.django_db
def test_bucket(alice):
    """A txn in a specific Jalali month lands in that month's index, not the
    neighbour (Asia/Tehran month boundary)."""
    j_year, j_month = _current_jalali()
    # A target Jalali month within the current year, distinct from the current one.
    target = 1 if j_month != 1 else 2
    idx = target - 1
    neighbour = idx + 1  # the following month's index (has no data → "0")
    account = expense_account(alice)
    exp_cat = expense_category(alice)
    variable_expense(alice, account, exp_cat, Decimal("-42"), _jdate(j_year, target))

    client = APIClient()
    client.force_authenticate(alice)
    body = client.get(reverse("year-wheel")).json()

    assert body["spend"][idx] == "42"
    assert body["spend"][neighbour] == "0"


@pytest.mark.django_db
def test_null_degrade(alice):
    """A user with default_currency='USD' and NO FxRateSnapshot degrades a
    populated month to JSON null (never "0", never a blended number) — D-01a."""
    from django.contrib.auth import get_user_model

    from apps.users.models import UserSettings

    UserSettings.objects.update_or_create(
        user=alice, defaults={"default_currency": "USD"}
    )
    # Re-read so the cached reverse `settings` relation reflects the USD write
    # (mirrors conftest.multicurrency_user — a signal pre-creates the IRR row).
    alice = get_user_model().objects.get(pk=alice.pk)

    j_year, j_month = _current_jalali()
    idx = j_month - 1
    account = expense_account(alice, currency="IRR")
    inc_cat = income_category(alice)
    income_txn(alice, account, inc_cat, Decimal("100"), _jdate(j_year, j_month))

    client = APIClient()
    client.force_authenticate(alice)
    body = client.get(reverse("year-wheel")).json()

    assert body["default_currency"] == "USD"
    # The populated month has NO USD pivot rate → null, NOT the false 0 that
    # predictions._pivot_sum would yield.
    assert body["income"][idx] is None
    assert body["income"][idx] != "0"


@pytest.mark.django_db
def test_isolation(alice, bob):
    """bob's transactions never appear in alice's wheel (BOLA/IDOR — every leg is
    .for_user()-scoped)."""
    j_year, j_month = _current_jalali()
    idx = j_month - 1
    when = _jdate(j_year, j_month)

    a_acct = expense_account(alice)
    income_txn(alice, a_acct, income_category(alice), Decimal("100"), when)
    variable_expense(alice, a_acct, expense_category(alice), Decimal("-50"), when)

    b_acct = expense_account(bob)
    income_txn(bob, b_acct, income_category(bob), Decimal("300"), when)
    variable_expense(bob, b_acct, expense_category(bob), Decimal("-70"), when)

    client = APIClient()
    client.force_authenticate(alice)
    body = client.get(reverse("year-wheel")).json()

    # alice sees ONLY her own magnitudes.
    assert body["income"][idx] == "100"
    assert body["spend"][idx] == "50"
    # bob's figures never leak into alice's feed (in any month).
    assert "300" not in body["income"]
    assert "70" not in body["spend"]


@pytest.mark.django_db
def test_requires_auth():
    """An anonymous read is rejected (IsAuthenticated)."""
    resp = APIClient().get(reverse("year-wheel"))
    assert resp.status_code in (401, 403)
