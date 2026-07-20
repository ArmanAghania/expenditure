"""Reporting aggregators (Phase 10) — the cross-cutting net-worth computation.

`net_worth(user, as_of=None)` is the ONE derived aggregator (D-02): the current
total AND every future trend point (10-04, called with `as_of=D`) run through this
same code path, so current and historical can never diverge. Nothing is written at
compute time — net worth is a pure function of the append-only history.

D-01 formula, every leg pivoted through IRR then to `default_currency`:

    total =  Σ account balances (opening + Σ txn, per currency)   [accounting]
           + Σ price-asset + Σ manual-asset values                [assets.valuation]
           + Σ pending RECEIVED cheques
           − Σ pending ISSUED cheques                              [cheques]
           − Σ outstanding installment debt                       [recurring]

Critical invariants:
- OWNER SCOPING IS NOT AUTOMATIC here (the caller is an APIView, not an
  OwnedModelViewSet): EVERY owned leg calls `.for_user(user)` explicitly. Only the
  shared price catalog (PriceSource/FxRateSnapshot) is unscoped — it holds no user
  data (Pitfall 7). A cross-tenant leak here is a security bug.
- Asset value + IRR pivot + staleness reuse apps/assets/valuation (10-01) — ONE code
  path, never a second copy that could drift (RESEARCH §Don't Hand-Roll).
- Decimal-only; money leaves as SIGNED plain strings via `money_str` (Pitfall 1).
- The total is NEVER blanked: a stale priced leg contributes its last-known value
  (`catalog.latest_rate` returns the last snapshot even when stale) and only flips the
  aggregate `is_stale` flag (D-09/Pitfall 5).
- Every `.values().annotate(Sum)` is followed by an explicit `.order_by()` so Django's
  Meta.ordering does not leak into GROUP BY and corrupt the per-currency sums (Pitfall 6).
- Liabilities count ONLY while pending/outstanding, so paying a cheque/installment is
  net-worth-neutral — the account leg already moved, no double-count (Pitfall 2).
"""
import bisect
from collections import defaultdict
from datetime import timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from dateutil.relativedelta import relativedelta
from django.db.models import Min, Q, Sum
from django.utils import timezone

from apps.accounting.models import Account, Transaction
from apps.assets import catalog
from apps.assets.models import Asset, AssetQuantitySnapshot, FxRateSnapshot, PriceSource
from apps.assets.valuation import (
    FX_SLUG,
    KIND_SLUG,
    PRICE_KINDS,
    money_str,
    pivot_irr_to,
    value_irr,
    value_source_triples,
)
from apps.assets.valuation import currency_to_irr as _to_irr
from apps.cheques.models import Cheque
from apps.predictions.services import (
    _jalali_month_start,
    _jalali_ym,
    _shift_jalali_months,
)
from apps.recurring.models import Occurrence, RecurringItem

# The request path runs under Django TIME_ZONE="UTC"; anchor "today" explicitly in
# Asia/Tehran (the UpcomingView convention) so the trend's final point agrees with
# the current net-worth total and the reminder scan (06-05).
TEHRAN = ZoneInfo("Asia/Tehran")

# NETW-02 range whitelist -> window delta (V5/DoS: the view rejects anything else
# with a 400; None means "since the earliest owned data point").
RANGE_DELTAS = {
    "1m": relativedelta(months=1),
    "3m": relativedelta(months=3),
    "6m": relativedelta(months=6),
    "1y": relativedelta(years=1),
    "all": None,
}
# A3 down-sampling: daily points for narrow ranges, weekly beyond ~6 months so a
# wide range never explodes the point count.
_WEEKLY_RANGES = {"1y", "all"}
# IN-04: floor the "all" window so a single far-past-dated row can't blow up the
# axis length (weekly steps over N years is a bounded number of points).
_ALL_RANGE_MAX_YEARS = 10

# The signed breakdown keys (D-09). Bank-account balances live under "accounts";
# the four price-kind asset classes + manual holdings each get their own leg; the
# cheque legs are signed by direction; installment debt is negative.
_LEG_KEYS = (
    "accounts",
    "currency",
    "gold",
    "crypto",
    "tse",
    "manual",
    "chequesReceivable",
    "chequesPayable",
    "installmentDebt",
)


def _oldest_fetch(triples):
    """The OLDEST `last_successful_fetch_at` across the catalog sources every priced
    leg depends on (the aggregate freshness stamp, D-09). None when no source has ever
    fetched. ISO string on the wire."""
    stamps = []
    for slug, symbol, _ignore_age in triples:
        source = PriceSource.objects.filter(slug=slug, symbol=symbol).first()
        if source is not None and source.last_successful_fetch_at is not None:
            stamps.append(source.last_successful_fetch_at)
    return min(stamps).isoformat() if stamps else None


def net_worth(user, as_of=None):
    """Aggregate `user`'s net worth (D-01), as_of a past date or now (`as_of=None`).

    Returns a dict: {default_currency, total (signed str), is_stale,
    last_successful_fetch_at (ISO|None), breakdown [{key, amount (signed str)}]}.
    """
    default_currency = getattr(
        getattr(user, "settings", None), "default_currency", "IRR"
    )

    # WR-03: the current total (as_of=None) must agree with the trend's today-point.
    # The trend's cumulative walk only advances entries dated <= today, so a
    # future-dated transaction/payment must NOT count toward "now" either. Clamp
    # every dated leg to `cutoff` = as_of (a past point) or today (the current
    # total) -- Tehran-anchored, matching the trend's `today` (services.py TEHRAN).
    cutoff = as_of if as_of is not None else timezone.now().astimezone(TEHRAN).date()

    legs_irr = {key: Decimal("0") for key in _LEG_KEYS}
    # (slug, symbol, ignore_age) triples whose catalog health drives is_stale.
    stale_triples = set()

    # 1) ACCOUNTS — per-currency (opening_balance + Σ txn.amount), each → IRR.
    #    Signed storage means one Sum; transfer legs net out. The explicit
    #    .order_by() AFTER .values().annotate() is load-bearing (Pitfall 6).
    balances = {}
    opening_rows = (
        Account.objects.for_user(user)
        .values("currency")
        .annotate(opening=Sum("opening_balance"))
        .order_by("currency")
    )
    for row in opening_rows:
        balances[row["currency"]] = row["opening"] or Decimal("0")

    txn = Transaction.objects.for_user(user).filter(date__lte=cutoff)
    delta_rows = (
        txn.values("account__currency")
        .annotate(s=Sum("amount"))
        .order_by("account__currency")
    )
    for row in delta_rows:
        ccy = row["account__currency"]
        balances[ccy] = balances.get(ccy, Decimal("0")) + (row["s"] or Decimal("0"))

    for ccy, bal in balances.items():
        legs_irr["accounts"] += _to_irr(bal, ccy, as_of) or Decimal("0")
        if ccy and ccy != "IRR":
            stale_triples.add((FX_SLUG, ccy, False))

    # 2) ASSETS — reuse the extracted valuation module (one code path, 10-01).
    #    A missing rate degrades the leg to 0 but still flags stale (never blanks).
    for asset in Asset.objects.for_user(user).prefetch_related("valuations"):
        legs_irr[asset.kind] += value_irr(asset, as_of=as_of) or Decimal("0")
        stale_triples |= value_source_triples(asset, default_currency)

    # 3) CHEQUES — pending only (D-01). Current total: status='pending'. Historical:
    #    the pending_as_of predicate (10-02) — created on/before D and not yet
    #    resolved as of D. received → +, issued → − (per currency, rate AS OF D).
    cheques = Cheque.objects.for_user(user)
    if as_of is None:
        cheques = cheques.filter(status="pending")
    else:
        cheques = cheques.filter(
            Q(created_at__date__lte=as_of)
            & (Q(resolved_on__isnull=True) | Q(resolved_on__gt=as_of))
        )
    cheque_rows = (
        cheques.values("direction", "currency")
        .annotate(s=Sum("amount"))
        .order_by("direction", "currency")
    )
    for row in cheque_rows:
        irr = _to_irr(row["s"] or Decimal("0"), row["currency"], as_of) or Decimal("0")
        if row["direction"] == "received":
            legs_irr["chequesReceivable"] += irr
        else:
            legs_irr["chequesPayable"] -= irr
        if row["currency"] and row["currency"] != "IRR":
            stale_triples.add((FX_SLUG, row["currency"], False))

    # 4) INSTALLMENT DEBT — ONLY kind='installment' with a non-null installment_count
    #    (bills + open-ended items are NOT debt, A2). outstanding = amount ×
    #    (installment_count − paid), paid = occurrences with a ledger txn dated ≤ D.
    #    Deterministic from the template — no new event log needed (RESEARCH Q4).
    installments = RecurringItem.objects.for_user(user).filter(
        kind="installment", installment_count__isnull=False
    )
    for item in installments:
        # WR-03: clamp paid payments to `cutoff` (today for the current total) so a
        # future-dated payment does not reduce outstanding early -- keeping the
        # current total in step with the trend's date-bounded walk.
        paid_qs = Occurrence.objects.for_user(user).filter(
            recurring_item=item, transaction__isnull=False, transaction__date__lte=cutoff
        )
        remaining = max(item.installment_count - paid_qs.count(), 0)
        outstanding = item.amount * remaining
        irr = _to_irr(outstanding, item.currency, as_of) or Decimal("0")
        legs_irr["installmentDebt"] -= irr
        if item.currency and item.currency != "IRR":
            stale_triples.add((FX_SLUG, item.currency, False))

    # The default_currency display pivot is itself a (possibly stale) FX axis.
    if default_currency != "IRR":
        stale_triples.add((FX_SLUG, default_currency, False))

    # PIVOT every leg + the total IRR figure → default_currency (identity for IRR).
    total_irr = sum(legs_irr.values(), Decimal("0"))
    breakdown = [
        {
            "key": key,
            "amount": money_str(pivot_irr_to(legs_irr[key], default_currency, as_of)),
        }
        for key in _LEG_KEYS
    ]

    # STALENESS is a CURRENT-health concept — computed against the live catalog
    # regardless of as_of (D-09). A stale source still returned its last-known value
    # above, so the total is never blanked; is_stale only annotates.
    is_stale = any(
        catalog.catalog_is_stale(slug=slug, symbol=symbol, ignore_age=ignore_age)
        for (slug, symbol, ignore_age) in stale_triples
    )

    return {
        "default_currency": default_currency,
        "total": money_str(pivot_irr_to(total_irr, default_currency, as_of)),
        "is_stale": is_stale,
        "last_successful_fetch_at": _oldest_fetch(stale_triples),
        "breakdown": breakdown,
    }


# ---------------------------------------------------------------------------
# UISC-01 — YearWheel feed (D-01/D-01a). A READ-ONLY sibling of net_worth: the
# flagship front page's income[12]/spend[12] for the CURRENT Jalali year, owner-
# scoped and pivoted to the user's default_currency server-side. No write path,
# no model, no migration — a pure function of the append-only ledger.
# ---------------------------------------------------------------------------


def _month_figure(user, kind, start, end, default_currency):
    """Σ(amount) per account__currency in [start, end) for `kind`, → IRR → default,
    degrading to None (never 0, never a blend) when the default-currency pivot rate
    is missing (D-01a). Deliberately NOT the predictions zero-degrading pivot helper,
    which turns a missing pivot rate into a FALSE 0.

    Owner-scoping is the BOLA/IDOR control: `.for_user(user)` here is load-bearing
    (an APIView is not auto-scoped). The trailing `.order_by("account__currency")`
    stops Transaction.Meta.ordering (["-date", "-id"]) leaking into the GROUP BY and
    splitting the per-currency sum (Pitfall 3)."""
    legs = (
        Transaction.objects.for_user(user)
        .filter(kind=kind, date__gte=start, date__lt=end)
        .values("account__currency")
        .annotate(total=Sum("amount"))
        .order_by("account__currency")
    )
    total_irr = Decimal("0")
    for leg in legs:
        amount = leg["total"]
        if amount is None:
            continue
        # Signed storage (D-01): income is +, expense is − → negate to a positive
        # spend magnitude. transfers never reach here (excluded by the kind filter).
        magnitude = amount if kind == "income" else -amount
        leg_irr = _to_irr(magnitude, leg["account__currency"], None)
        if leg_irr is None:
            continue  # missing leg rate → 0 contribution (never blend/raise)
        total_irr += leg_irr
    # None ⇒ JSON null when the default-currency pivot rate is missing (D-01a).
    return money_str(pivot_irr_to(total_irr, default_currency, None))


def year_wheel(user):
    """READ-ONLY income[12]/spend[12] for the current Jalali year, in
    default_currency (UISC-01/D-01).

    Returns `{income, spend, current_month, default_currency}` where income/spend
    are 12-element lists of Decimal STRINGS (index 0 = Farvardin) or `null`, and
    `current_month` is the 1-based Jalali month (matching the YearWheel primitive).
    Each month is one owner-scoped, date-windowed aggregation per leg (bounded: 12
    months × 2 kinds); nothing is written (a sibling of net_worth, not a copy)."""
    default_currency = getattr(
        getattr(user, "settings", None), "default_currency", "IRR"
    )
    # Anchor "today" on the Asia/Tehran wall clock (the module's TEHRAN convention)
    # so the financial year + month buckets agree with the predictions/reminder scans.
    today = timezone.now().astimezone(TEHRAN).date()
    j_year, j_month = _jalali_ym(today)

    income, spend = [], []
    for m in range(1, 13):
        start = _jalali_month_start(j_year, m)
        end = _jalali_month_start(*_shift_jalali_months(j_year, m, 1))  # next-month day 1
        income.append(_month_figure(user, "income", start, end, default_currency))
        spend.append(_month_figure(user, "expense", start, end, default_currency))

    return {
        "income": income,
        "spend": spend,
        "current_month": j_month,
        "default_currency": default_currency,
    }


# ---------------------------------------------------------------------------
# NETW-02 — historical net-worth trend reconstruction (D-02/D-03/D-05).
#
# reconstruct_trend replays the append-only logs at each date over the range,
# using THAT date's as-of rate — a past point is byte-stable across a later
# Celery price refresh (Pitfall 2). The load-bearing efficiency rule (D-05): NO
# per-date query. Every leg's history is pulled ONCE, up front, and the per-date
# loop is pure Python — cumulative sums for accounts/cheques and a single ordered
# pointer-walk (`_Walk`) over each rate/quantity/valuation history. So the query
# count is bounded and INDEPENDENT of the number of days in the range (proven by
# test_reconstruction_query_count). Each reconstructed point EQUALS
# net_worth(user, as_of=D) — the same aggregator (D-02), never a second copy.
# ---------------------------------------------------------------------------


class _Walk:
    """A forward-only pointer over an ascending ``(date, value)`` history.

    Because the reconstruction dates march strictly forward, ``at(D)`` only ever
    advances the pointer — amortized O(1) per date over the whole walk, NEVER a
    per-date query (the Pitfall-2 as-of read done once instead of per point).
    Before the first history point it returns ``fallback`` (None for a rate ->
    the leg degrades to a 0 contribution; the current quantity for a holding ->
    the D-05 pre-log approximation). Since the list is ascending, the LAST point
    with ``point_date <= D`` wins — exactly ``fetched_at__date__lte=D`` newest-first.
    """

    def __init__(self, points, fallback=None):
        self._points = points  # list[(date, value)] ascending by date
        self._i = 0
        self._current = fallback

    def at(self, d):
        pts = self._points
        i = self._i
        n = len(pts)
        while i < n and pts[i][0] <= d:
            self._current = pts[i][1]
            i += 1
        self._i = i
        return self._current

    def has_points(self):
        return bool(self._points)


def reconstruct_trend(user, range="all"):
    """Reconstruct ``user``'s net-worth series over ``range`` (D-02/D-03).

    Returns ``{default_currency, exact_from (ISO|None), points:[{date, value
    (signed str), approximate:bool}]}`` chronological oldest->newest. ``range`` is
    one of 1m/3m/6m/1y/all (the view whitelists it); daily granularity for <=6
    months, weekly beyond (A3). Each point equals ``net_worth(user, as_of=date)``.
    """
    default_currency = getattr(
        getattr(user, "settings", None), "default_currency", "IRR"
    )
    today = timezone.now().astimezone(TEHRAN).date()

    # ---- pull ALL owned history ONCE (bounded queries, day-count-independent) ----
    opening = {}
    for row in (
        Account.objects.for_user(user)
        .values("currency")
        .annotate(o=Sum("opening_balance"))
        .order_by("currency")
    ):
        opening[row["currency"]] = row["o"] or Decimal("0")

    # per-(date, currency) transaction deltas, ascending by date (Pitfall 6 order_by).
    txn_deltas = list(
        Transaction.objects.for_user(user)
        .values("date", "account__currency")
        .annotate(s=Sum("amount"))
        .order_by("date")
    )

    # signed pending-cheque interval events: +amount at created_date, -amount at
    # resolved_on (received +, issued -). Cumulative sum <= D reproduces
    # pending_as_of(D) = created<=D AND (resolved_on IS NULL OR resolved_on > D).
    cheque_events = []  # (date, currency, signed_delta)
    for c in Cheque.objects.for_user(user).values(
        "direction", "currency", "amount", "created_at", "resolved_on", "status"
    ):
        signed = c["amount"] if c["direction"] == "received" else -c["amount"]
        created_date = c["created_at"].date()
        cheque_events.append((created_date, c["currency"], signed))
        resolved = c["resolved_on"]
        # WR-02: `status` is authoritative for "is this still pending NOW". A
        # terminal (cashed/bounced/cancelled) cheque with a NULL resolved_on --
        # legacy bounced/cancelled rows the 0002 backfill could not recover (no
        # linked transaction), or a cashed cheque whose transaction was later
        # deleted -- must NOT linger as a perpetually-pending receivable/payable.
        # Reverse it at its creation date (net-zero contribution, flagged
        # approximate in the pre-boundary region, D-05) so today's trend point
        # counts ONLY genuinely-pending cheques and equals net_worth(as_of=None),
        # which keys off status='pending'.
        if resolved is None and c["status"] != "pending":
            resolved = created_date
        if resolved is not None:
            cheque_events.append((resolved, c["currency"], -signed))
    cheque_events.sort(key=lambda e: e[0])

    # fixed-count installments only (bills + open-ended are not debt, A2). Each
    # item's paid dates come from Occurrence.transaction.date (no new log needed).
    inst_items = list(
        RecurringItem.objects.for_user(user).filter(
            kind="installment", installment_count__isnull=False
        )
    )
    inst_paid = {}  # item.id -> sorted list of paid transaction.date
    for item in inst_items:
        inst_paid[item.id] = sorted(
            Occurrence.objects.for_user(user)
            .filter(recurring_item=item, transaction__isnull=False)
            .values_list("transaction__date", flat=True)
        )

    # assets, split into price-kind (qty x rate walks) and manual (valuation walk).
    price_walks = []  # (qty _Walk, price _Walk)
    manual_walks = []  # valuation _Walk yielding (value, currency)
    fx_currencies = set(opening) | {r["account__currency"] for r in txn_deltas}
    fx_currencies |= {e[1] for e in cheque_events}
    fx_currencies |= {i.currency for i in inst_items}
    fx_currencies.add(default_currency)

    for asset in Asset.objects.for_user(user):
        if asset.kind in PRICE_KINDS:
            qsnaps = list(
                # IN-02: explicitly .for_user()-scoped (defense-in-depth) rather
                # than relying only on the already-owned `asset` FK, matching the
                # module's every-leg owner-scoping mandate (Pitfall 7).
                AssetQuantitySnapshot.objects.for_user(user)
                .filter(asset=asset)
                .order_by("as_of_date", "id")
                .values_list("as_of_date", "quantity")
            )
            qty_walk = _Walk(qsnaps, fallback=asset.quantity)
            prows = list(
                FxRateSnapshot.objects.filter(
                    source__slug=KIND_SLUG[asset.kind], symbol=asset.symbol
                )
                .order_by("fetched_at", "id")
                .values_list("fetched_at", "rate")
            )
            price_walk = _Walk([(fa.date(), r) for fa, r in prows], fallback=None)
            price_walks.append((qty_walk, price_walk))
        else:
            # IN-02: `asset.valuations` is owner-scoped THROUGH the already-
            # .for_user()-scoped `asset` (this loop iterates Asset.objects.for_user).
            # A reverse-FK manager has no .for_user(), so the FK transitivity is the
            # scoping guarantee here -- do not obtain `asset` any other way.
            snaps = list(
                asset.valuations.order_by("as_of_date", "id").values_list(
                    "as_of_date", "value", "currency"
                )
            )
            for _d, _v, ccy in snaps:
                fx_currencies.add(ccy)
            manual_walks.append(
                _Walk([(d, (v, ccy)) for d, v, ccy in snaps], fallback=None)
            )

    # one FX (symbol->IRR) rate walk per distinct non-IRR currency.
    fx_walks = {}
    for ccy in fx_currencies:
        if not ccy or ccy == "IRR":
            continue
        rows = list(
            FxRateSnapshot.objects.filter(source__slug=FX_SLUG, symbol=ccy)
            .order_by("fetched_at", "id")
            .values_list("fetched_at", "rate")
        )
        fx_walks[ccy] = _Walk([(fa.date(), r) for fa, r in rows], fallback=None)

    def fx_rate(ccy, d):
        """symbol->IRR at date d via the pointer-walk (IRR/blank passes through)."""
        if not ccy or ccy == "IRR":
            return Decimal("1")
        return fx_walks[ccy].at(d)

    # ---- exact_from boundary (D-05): the point from which BOTH D-04 forward logs
    # are reliable = max(earliest quantity-log date, earliest cheque resolved_on).
    # A point with date < exact_from carries approximate:true.
    qty_start = AssetQuantitySnapshot.objects.for_user(user).aggregate(
        m=Min("as_of_date")
    )["m"]
    chq_start = (
        Cheque.objects.for_user(user)
        .exclude(resolved_on__isnull=True)
        .aggregate(m=Min("resolved_on"))["m"]
    )
    starts = [d for d in (qty_start, chq_start) if d is not None]
    exact_from = max(starts) if starts else None

    # ---- resolve the window + granularity, build the (ascending) date axis. ----
    delta = RANGE_DELTAS.get(range, None)
    if delta is None:  # "all" (or an unknown value routed here) -> earliest data.
        candidates = []
        if txn_deltas:
            candidates.append(txn_deltas[0]["date"])
        candidates += [e[0] for e in cheque_events]
        for dates in inst_paid.values():
            if dates:
                candidates.append(dates[0])
        for w in manual_walks:
            if w.has_points():
                candidates.append(w._points[0][0])
        for qty_walk, _price in price_walks:
            if qty_walk.has_points():
                candidates.append(qty_walk._points[0][0])
        start = min(candidates) if candidates else today
        # IN-04: bound "all". A single self-created far-past-dated row (e.g. a
        # transaction dated year 1000) would otherwise make the weekly axis tens of
        # thousands of points, each iterating every entity. Floor the start so the
        # reconstruction cost is bounded even for "all" (self-inflicted, but not
        # actually unbounded). The capped series is returned as-is.
        floor = today - relativedelta(years=_ALL_RANGE_MAX_YEARS)
        if start < floor:
            start = floor
    else:
        start = today - delta

    step = timedelta(weeks=1) if range in _WEEKLY_RANGES else timedelta(days=1)
    axis = []
    d = start
    while d <= today:
        axis.append(d)
        d += step
    if not axis or axis[-1] != today:
        axis.append(today)  # today is always the final (current) point.

    # ---- cumulative account balances + pending-cheque sums, advanced by a single
    # forward pointer each (no per-date query). ----
    bal = defaultdict(Decimal)
    for ccy, o in opening.items():
        bal[ccy] += o
    chq_pending = defaultdict(Decimal)
    ti = 0
    ci = 0

    points = []
    for D in axis:
        while ti < len(txn_deltas) and txn_deltas[ti]["date"] <= D:
            bal[txn_deltas[ti]["account__currency"]] += txn_deltas[ti]["s"] or Decimal(
                "0"
            )
            ti += 1
        while ci < len(cheque_events) and cheque_events[ci][0] <= D:
            _dt, ccy, dl = cheque_events[ci]
            chq_pending[ccy] += dl
            ci += 1

        total_irr = Decimal("0")
        # accounts + pending cheques: per-currency amount x as-of FX rate.
        for ccy, amount in bal.items():
            r = fx_rate(ccy, D)
            if r is not None:
                total_irr += amount * r
        for ccy, amount in chq_pending.items():
            r = fx_rate(ccy, D)
            if r is not None:
                total_irr += amount * r
        # installment debt: outstanding = amount x (count - paid-by-D), subtracted.
        for item in inst_items:
            paid = bisect.bisect_right(inst_paid[item.id], D)
            outstanding = item.amount * max(item.installment_count - paid, 0)
            r = fx_rate(item.currency, D)
            if r is not None:
                total_irr -= outstanding * r
        # price assets: quantity-as-of x rate-as-of (both via pointer walks).
        for qty_walk, price_walk in price_walks:
            q = qty_walk.at(D)
            pr = price_walk.at(D)
            if q is not None and pr is not None:
                total_irr += q * pr
        # manual assets: latest valuation snapshot value x its currency's FX rate.
        for vwalk in manual_walks:
            snap = vwalk.at(D)
            if snap is not None:
                v, ccy = snap
                r = fx_rate(ccy, D)
                if r is not None:
                    total_irr += v * r

        # pivot IRR -> default_currency at the as-of rate (identity for IRR).
        if default_currency == "IRR":
            total_default = total_irr
        else:
            dr = fx_rate(default_currency, D)
            total_default = total_irr / dr if dr not in (None, 0) else None

        points.append(
            {
                "date": D.isoformat(),
                "value": money_str(total_default),
                "approximate": bool(exact_from is not None and D < exact_from),
            }
        )

    return {
        "default_currency": default_currency,
        "exact_from": exact_from.isoformat() if exact_from is not None else None,
        "points": points,
    }
