"""Per-category spend-prediction compute core (PRED-01).

Three load-bearing correctness traps live in this module (11-CONTEXT D-03,
11-RESEARCH Pitfalls 1-3):

1. **Exact recurring/variable split.** The rolling average must see ONLY variable
   (non-recurring-originated) expenses. From a `Transaction` queryset the reverse
   accessor to `Occurrence.transaction` is its `related_name` — `occurrence` —
   so variable = ``occurrence__isnull=True`` and recurring-originated =
   ``occurrence__isnull=False``. CONTEXT D-03's literal reverse-through-`transaction`
   lookup is WRONG on a Transaction qs (it matches nothing) → a recurring expense
   would be counted BOTH in the average AND again from the schedule (double-count).
   test_split.py proves the exclusion.

2. **Multi-currency.** Phase-4 per-category sums are grouped per `account__currency`
   and are NEVER blended. Every per-currency leg is converted to IRR
   (`currency_to_irr`) BEFORE summing, then the IRR total is pivoted once to the
   owner's `default_currency` (`pivot_irr_to`). Raw per-currency amounts are never
   added together (Pitfall 3; D-03 omits conversion — made explicit here).

3. **Sparse history / no divide-by-zero.** The average divides by the number of
   Jalali months that ACTUALLY have variable history (``min(months, available)``),
   never a hardcoded 3 — a user with 1 month of data gets that month's figure, a
   user with none gets Decimal("0") (no ZeroDivisionError).

Expense categories only (income excluded — D-03). Money is Decimal-only. Every
``.values().annotate(Sum)`` ends with an explicit ``.order_by(...)`` so a model's
`Meta.ordering` cannot leak into the GROUP BY and split a per-category sum
(Pitfall 1). Expense sums are stored NEGATIVE under the signed-amount convention
(D-01) → negated to a positive magnitude before conversion (the Phase-4
`_group_by_currency` negate rule).

The rolling average is deliberately a SINGLE swappable function: a v2 seasonal
model replaces `rolling_average` without touching the recurring leg or the beat.
"""
from decimal import Decimal
from zoneinfo import ZoneInfo

import jdatetime
from django.db.models import Sum
from django.utils import timezone

from apps.accounting.models import Transaction
from apps.assets.valuation import currency_to_irr, money_str, pivot_irr_to
from apps.recurring.cadence import next_jalali_month
from apps.recurring.models import Occurrence

from .models import PredictionSnapshot

TEHRAN = ZoneInfo("Asia/Tehran")
ZERO = Decimal("0")


def _today(today=None):
    """The reference calendar day, on the Asia/Tehran wall clock (the same anchor
    the recurring materialize/reminder scans use — tasks.py:63). Injectable for
    deterministic tests."""
    if today is not None:
        return today
    return timezone.now().astimezone(TEHRAN).date()


def _jalali_ym(greg):
    """(jalali_year, jalali_month) for a Gregorian date."""
    j = jdatetime.date.fromgregorian(date=greg)
    return j.year, j.month


def _jalali_month_start(j_year, j_month):
    """The Gregorian date of the first day of Jalali (j_year, j_month) — day=1
    never needs clamping, so plain construction is safe."""
    return jdatetime.date(j_year, j_month, 1).togregorian()


def _shift_jalali_months(j_year, j_month, delta):
    """Add `delta` (may be negative) Jalali months to (j_year, j_month)."""
    total = j_year * 12 + (j_month - 1) + delta
    return total // 12, total % 12 + 1


def _pivot_sum(legs, amount_key, currency_key, default_currency):
    """Convert each per-currency `legs` row to IRR and sum, then pivot the IRR
    total once to `default_currency`. A missing rate degrades that leg to a zero
    contribution (never raises); a missing default-currency pivot rate degrades
    the whole figure to zero rather than 500. Returns a Decimal magnitude."""
    total_irr = ZERO
    for leg in legs:
        amount = leg[amount_key]
        if amount is None:
            continue
        leg_irr = currency_to_irr(amount, leg[currency_key], None)
        if leg_irr is None:
            continue  # missing rate → degrade this leg to 0 (never blend/raise)
        total_irr += leg_irr
    pivoted = pivot_irr_to(total_irr, default_currency, None)
    return pivoted if pivoted is not None else ZERO


def rolling_average(user, category, default_currency, months=3, today=None):
    """Variable-only rolling-average expense forecast for one category, in
    `default_currency`.

    Window = the `months` COMPLETE Jalali months immediately preceding the
    current Jalali month (the current partial month is excluded — the forecast is
    for next month, computed from settled history). Variable expenses only
    (``occurrence__isnull=True`` — the exact recurring/variable split). Per
    `account__currency` Sum → negate (signed storage) → convert each leg to
    default_currency → divide by the number of Jalali months that ACTUALLY have
    history (no divide-by-zero). Structured as the single swappable averaging step
    (D-03 — a v2 seasonal model replaces exactly this function)."""
    ref = _today(today)
    cur_y, cur_m = _jalali_ym(ref)
    start_y, start_m = _shift_jalali_months(cur_y, cur_m, -months)
    window_start = _jalali_month_start(start_y, start_m)  # inclusive
    window_end = _jalali_month_start(cur_y, cur_m)  # exclusive (current month start)

    variable = Transaction.objects.for_user(user).filter(
        kind="expense",
        occurrence__isnull=True,  # EXACT split: exclude recurring-originated (Pitfall 2)
        category=category,
        date__gte=window_start,
        date__lt=window_end,
    )

    legs = (
        variable.values("account__currency")
        .annotate(total=Sum("amount"))
        .order_by("account__currency")  # explicit — Pitfall 1
    )
    # Signed storage: expense sums are negative → negate to a positive magnitude.
    magnitude_legs = [
        {"currency": leg["account__currency"], "total": -leg["total"]}
        for leg in legs
        if leg["total"] is not None
    ]

    # Denominator = distinct Jalali months that actually have variable history in
    # the window (min(months, available)); guards the sparse/empty case (T-11-divzero).
    periods = {
        jdatetime.date.fromgregorian(date=d).strftime("%Y-%m")
        for d in variable.values_list("date", flat=True).distinct()
    }
    n_months = len(periods)
    if n_months == 0:
        return ZERO

    total = _pivot_sum(magnitude_legs, "total", "currency", default_currency)
    return total / n_months


def recurring_next_month(user, category, default_currency, today=None):
    """Σ scheduled recurring expense due next Jalali month for one category, in
    `default_currency`.

    Reads the authoritative materialized `Occurrence` schedule (NOT
    `RecurringItem.next_due_date`, a moving cursor). The month window is the next
    Jalali month via `next_jalali_month` (never a Gregorian `relativedelta` —
    Jalali months drift ~19-21 days). Each per `recurring_item__currency` leg is
    converted to default_currency before summing (Pitfall 3). RecurringItems are
    always expenses (A3)."""
    ref = _today(today)
    cur_y, cur_m = _jalali_ym(ref)
    first_current = _jalali_month_start(cur_y, cur_m)
    start_next = next_jalali_month(first_current, anchor_day=1)  # first of next month
    start_after_next = next_jalali_month(start_next, anchor_day=1)  # first of month after

    legs = (
        Occurrence.objects.for_user(user)
        .filter(
            due_date__gte=start_next,
            due_date__lt=start_after_next,
            recurring_item__category=category,
        )
        .values("recurring_item__currency")
        .annotate(s=Sum("expected_amount"))
        .order_by("recurring_item__currency")  # explicit — Pitfall 1
    )
    return _pivot_sum(legs, "s", "recurring_item__currency", default_currency)


def predict_category(user, category, default_currency, months=3, today=None):
    """The D-03 forecast for one category, in `default_currency`:
    ``rolling_avg(variable, last `months` months) + Σ(recurring due next month)``.
    The single figure the monthly beat (11-05) locks into a PredictionSnapshot."""
    return rolling_average(
        user, category, default_currency, months=months, today=today
    ) + recurring_next_month(user, category, default_currency, today=today)


def _jalali_period(greg):
    """The Jalali "YYYY-MM" bucket string for a Gregorian date — the exact dedupe
    key the PredictionSnapshot rows are stored under (mirrors the beat + the
    recurring Occurrence.period convention)."""
    return jdatetime.date.fromgregorian(date=greg).strftime("%Y-%m")


def _default_currency(user):
    """The owner's display/pivot currency, or IRR when no settings row exists
    (mirrors apps/reporting/services.net_worth's resolution)."""
    return getattr(getattr(user, "settings", None), "default_currency", "IRR")


def current_month_actual(user, category, month_start, today, default_currency):
    """Live expense-so-far for one category in the CURRENT Jalali month, pivoted to
    `default_currency` (PRED-02's live half, reusing the Phase-4 per-category Sum).

    Bounded to ``[month_start, today]`` — the current partial Jalali month up to the
    reference day. Expense-only, owner-scoped (`.for_user` — scoping is never
    automatic outside an OwnedModelViewSet, Pitfall 7 / T-11-tenant). Each
    per-`account__currency` leg is negated (signed storage → positive magnitude) and
    converted to `default_currency` BEFORE summing — raw per-currency amounts are
    never blended (Pitfall 3). The explicit `.order_by()` after `.annotate()` keeps
    `Meta.ordering` out of the GROUP BY (Pitfall 1). Returns a Decimal magnitude."""
    legs = (
        Transaction.objects.for_user(user)
        .filter(
            kind="expense",
            category=category,
            date__gte=month_start,
            date__lte=today,
        )
        .values("account__currency")
        .annotate(total=Sum("amount"))
        .order_by("account__currency")  # explicit — Pitfall 1
    )
    magnitude_legs = [
        {"currency": leg["account__currency"], "total": -leg["total"]}
        for leg in legs
        if leg["total"] is not None
    ]
    return _pivot_sum(magnitude_legs, "total", "currency", default_currency)


def period_actual(user, category, period, default_currency):
    """Full-month expense actual for one category over a CLOSED Jalali `period`,
    pivoted to `default_currency` (the input to the under-budget award, GAME-02).

    Sibling of `current_month_actual`, but bounded to the ENTIRE closed month
    ``[month_start, month_end)`` rather than the current partial-month
    ``[month_start, today]`` — the closed-month window is what an award may key
    off (Pitfall 3 / T-12-window): a transaction dated in the current partial
    month can never fall inside a closed period's window. `period` is the Jalali
    "YYYY-MM" bucket; the window is the Gregorian span of that Jalali month
    (`_jalali_month_start` of the period → of the next month, exclusive).

    Expense-only, owner-scoped (`.for_user` — scoping is never automatic outside
    an OwnedModelViewSet). Each per-`account__currency` leg is negated (signed
    storage → positive magnitude) and converted to `default_currency` BEFORE
    summing via the shared `_pivot_sum` — raw per-currency amounts are never
    blended (Pitfall 3). The explicit `.order_by()` keeps `Meta.ordering` out of
    the GROUP BY (Pitfall 1). Returns a Decimal magnitude."""
    j_year, j_month = (int(part) for part in period.split("-"))
    month_start = _jalali_month_start(j_year, j_month)
    next_y, next_m = _shift_jalali_months(j_year, j_month, 1)
    month_end = _jalali_month_start(next_y, next_m)  # exclusive — next month's day 1

    legs = (
        Transaction.objects.for_user(user)
        .filter(
            kind="expense",
            category=category,
            date__gte=month_start,
            date__lt=month_end,
        )
        .values("account__currency")
        .annotate(total=Sum("amount"))
        .order_by("account__currency")  # explicit — Pitfall 1
    )
    magnitude_legs = [
        {"currency": leg["account__currency"], "total": -leg["total"]}
        for leg in legs
        if leg["total"] is not None
    ]
    return _pivot_sum(magnitude_legs, "total", "currency", default_currency)


def predicted_vs_actual(user):
    """PRED-02: per-category ``{predicted, actual, delta}`` for the CURRENT Jalali
    period, comparing the LOCKED PredictionSnapshot (the source of truth — D-04, an
    on-demand recompute is NOT) against the live current-month actual.

    The period is derived server-side from an Asia/Tehran `today` — NEVER an
    untrusted query param (V5 / T-11-param). Snapshots + actuals are owner-scoped via
    `.for_user(user)` (T-11-tenant). ``delta = actual − locked predicted`` (over-budget
    is positive). Money leaves as wire-ready plain strings via `money_str`. When no
    snapshot exists for the period yet (before the first monthly beat), returns an
    explicit empty list — NEVER raises/500 (T-11-500)."""
    default_currency = _default_currency(user)
    today = _today()
    cur_y, cur_m = _jalali_ym(today)
    period = _jalali_period(today)
    month_start = _jalali_month_start(cur_y, cur_m)

    snapshots = (
        PredictionSnapshot.objects.for_user(user)
        .filter(period=period)
        .select_related("category")
        .order_by("category__name", "category_id")  # explicit, stable wire order
    )

    rows = []
    for snap in snapshots:
        predicted = snap.predicted_amount
        actual = current_month_actual(
            user, snap.category, month_start, today, default_currency
        )
        delta = actual - predicted
        rows.append(
            {
                "category": snap.category_id,
                "category_name": snap.category.name,
                "predicted": money_str(predicted),
                "actual": money_str(actual),
                "delta": money_str(delta),
            }
        )
    return rows  # explicit empty list when no snapshot exists (never raises)
