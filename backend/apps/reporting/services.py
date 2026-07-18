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
from decimal import Decimal

from django.db.models import Q, Sum

from apps.accounting.models import Account, Transaction
from apps.assets import catalog, valuation
from apps.assets.models import Asset, PriceSource
from apps.assets.valuation import (
    FX_SLUG,
    money_str,
    pivot_irr_to,
    rate_as_of,
    value_irr,
    value_source_triples,
)
from apps.cheques.models import Cheque
from apps.recurring.models import Occurrence, RecurringItem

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


def _to_irr(amount, currency, as_of):
    """Convert a `currency` figure to IRR at the rate AS OF `as_of` (latest when
    as_of is None). IRR passes through ×1. Returns None when the rate is missing so
    the caller can degrade the leg to a zero contribution while still flagging stale
    (never raises, never blanks the whole total)."""
    rate = rate_as_of(currency, FX_SLUG, as_of)
    if rate is None:
        return None
    return amount * rate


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

    txn = Transaction.objects.for_user(user)
    if as_of is not None:
        txn = txn.filter(date__lte=as_of)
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
        paid_qs = Occurrence.objects.for_user(user).filter(
            recurring_item=item, transaction__isnull=False
        )
        if as_of is not None:
            paid_qs = paid_qs.filter(transaction__date__lte=as_of)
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
