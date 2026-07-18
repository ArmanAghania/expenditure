"""Pure, as_of-aware asset valuation chain (Phase 10 — the central extraction).

This module is the SINGLE code path for both the CURRENT asset value (as_of=None,
delegated from AssetSerializer — byte-for-byte behavior-preserving) and the
HISTORICAL value at a past date (as_of=D, reused by apps/reporting's net-worth
aggregate + trend reconstruction, 10-03/10-04). One code path means the serializer,
the current total, and the historical trend can never diverge (RESEARCH §Don't
Hand-Roll). The value/staleness logic here was LIFTED verbatim out of
`AssetSerializer` (Phase 8/9) — only the `as_of` parameter is new.

The as_of=D read is the Pitfall-2 load-bearing rule: a past point resolves its rate
from `FxRateSnapshot.fetched_at__date__lte=D` (newest first) — NEVER today's rate for
a past date. as_of=None keeps the existing `catalog.latest_rate` current path
unchanged. Every value read is Decimal-only and degrades to None (never a raise/500)
when a rate is missing (ASSET-06). money_str preserves the same degrade-to-null
discipline.
"""
from decimal import Decimal, InvalidOperation, localcontext

from . import catalog
from .models import AssetQuantitySnapshot, FxRateSnapshot

# The shared FX catalog slug (08-01). All currency symbol->IRR rates live under it
# AND it is the display-pivot slug for the default_currency conversion.
FX_SLUG = "freemarket_fx"
# Phase 9 (D-09): a price-kind asset resolves its value/staleness against its OWN
# catalog class slug (gold/crypto/tse are all quoted directly in IRR).
KIND_SLUG = {"currency": FX_SLUG, "gold": "gold", "crypto": "crypto", "tse": "tse"}
# The kinds whose value is quantity x a live catalog rate (vs manual snapshots).
PRICE_KINDS = ("currency", "gold", "crypto", "tse")
# Money ceiling shared with Account (20,3). Values are quantized to it before
# stringification so the wire format is a stable, plain decimal string.
MONEY_QUANTUM = Decimal("0.001")


def money_str(value):
    """Render a money Decimal as a plain decimal string — never float, never
    scientific notation, trailing zeros trimmed. `None` passes through so a
    stale/never-fetched read surfaces as null WITHOUT crashing (ASSET-06)."""
    if value is None:
        return None
    # `quantity` (DecimalField max_digits=30) is unbounded server-side, so an absurd
    # holding (quantity x rate) can exceed the default 28-digit Decimal context and
    # raise InvalidOperation from quantize() — that would 500 the ENTIRE asset list
    # (one bad row breaks every row), violating the ASSET-06 "a read NEVER 500s"
    # guarantee (WR-04). Quantize under a local high-precision context and, if even
    # that overflows, degrade the single figure to null rather than crash the read.
    try:
        with localcontext() as ctx:
            ctx.prec = 40
            normalized = value.quantize(MONEY_QUANTUM).normalize()
    except InvalidOperation:
        return None
    # normalize() can yield exponent form for large integral values (4.5E+9) or
    # small ones (5E+3); the "f" format spec expands it back to a plain,
    # non-scientific decimal string ("4500000000" / "5000") with no trailing
    # zeros. str() pins the result to a plain wire string (never float — D-13).
    return str(f"{normalized:f}")


def rate_as_of(symbol, slug, as_of):
    """`symbol` -> IRR conversion rate under `slug`, resolved AS OF `as_of`.

    IRR/blank passes through as 1 (an IRR value needs no catalog rate). When
    `as_of is None` this is the CURRENT path — byte-identical to the old
    `AssetSerializer._rate_to_irr` (`catalog.latest_rate`). When `as_of` is a
    date, it reads the newest `FxRateSnapshot` with `fetched_at__date__lte=as_of`
    (the Pitfall-2 rule — a past point NEVER reads today's rate). Returns None
    when no snapshot exists so the caller degrades to null, never crashes."""
    if not symbol or symbol == "IRR":
        return Decimal(1)
    if as_of is None:
        return catalog.latest_rate(slug=slug, symbol=symbol)  # current path (unchanged)
    snap = (
        FxRateSnapshot.objects.filter(
            source__slug=slug, symbol=symbol, fetched_at__date__lte=as_of
        )
        .order_by("-fetched_at", "-id")
        .first()
    )
    return snap.rate if snap is not None else None


def currency_to_irr(amount, currency, as_of=None):
    """Convert a `currency` figure to IRR at the rate as of `as_of` (latest when
    None). IRR passes through ×1. Returns None when the rate is missing so the
    caller degrades the leg to a zero contribution while still flagging stale —
    never raises, never blanks the whole total. Decimal-only (money never floats)."""
    rate = rate_as_of(currency, FX_SLUG, as_of)
    if rate is None:
        return None
    return amount * rate


def quantity_as_of(asset, as_of):
    """The holding's absolute quantity as of `as_of` (D-04).

    as_of=None (the serializer/LIST path) returns the CURRENT `asset.quantity`
    unchanged. For a past date, read the newest AssetQuantitySnapshot with
    `as_of_date__lte=as_of`, falling back to the current `asset.quantity` when
    there is no log point on/before that date (pre-boundary approximation, D-05).
    Returns None only when the current quantity itself is None."""
    if as_of is None:
        return asset.quantity
    snap = (
        AssetQuantitySnapshot.objects.filter(asset=asset, as_of_date__lte=as_of)
        .order_by("-as_of_date", "-id")
        .first()
    )
    if snap is not None and snap.quantity is not None:
        return snap.quantity
    return asset.quantity  # no log on/before as_of -> current quantity (approximate)


def valuation_as_of(asset, as_of):
    """The manual asset's governing ValuationSnapshot as of `as_of`.

    When `as_of is None` (the serializer/LIST path) iterate the EXISTING prefetch
    cache `asset.valuations.all()` so the asset LIST path stays N+1-free
    (byte-identical to the old `_latest_snapshot`). When `as_of` is a date, filter
    `as_of_date__lte=as_of` newest-first (a plain query — acceptable in the
    reporting path)."""
    if as_of is None:
        snapshots = list(asset.valuations.all())
        return snapshots[0] if snapshots else None
    return (
        asset.valuations.filter(as_of_date__lte=as_of)
        .order_by("-as_of_date", "-id")
        .first()
    )


def value_irr(asset, as_of=None):
    """Canonical IRR value as a Decimal (or None), resolved AS OF `as_of`.

    Price-kinds (currency/gold/crypto/tse): `quantity_as_of x rate_as_of` under the
    kind's own catalog slug (gold/crypto/tse quoted directly in IRR — D-09). Manual:
    the governing snapshot value converted to IRR at that date's FX rate. Returns
    None (never raises) when the required quantity/rate/snapshot is missing (ASSET-06
    degrade). With as_of=None this equals the old `AssetSerializer._value_irr`."""
    if asset.kind in PRICE_KINDS:
        q = quantity_as_of(asset, as_of)
        if q is None:
            return None
        rate = rate_as_of(asset.symbol, KIND_SLUG[asset.kind], as_of)
        if rate is None:
            return None  # never-fetched source -> last-known is null, no crash
        return q * rate
    # manual: current value is the governing dated snapshot, converted to IRR.
    snapshot = valuation_as_of(asset, as_of)
    if snapshot is None:
        return None
    rate = rate_as_of(snapshot.currency, FX_SLUG, as_of)
    if rate is None:
        return None
    return snapshot.value * rate


def pivot_irr_to(value_irr, default_currency, as_of=None):
    """Display-convert an IRR figure to `default_currency` AS OF `as_of`. Identity
    when default is IRR (never stale on that axis). Divides by the default
    currency's symbol->IRR rate; returns None if that rate is unavailable/zero.
    With as_of=None this equals the old `AssetSerializer._pivot_to_default`."""
    if value_irr is None:
        return None
    if default_currency == "IRR":
        return value_irr
    rate = rate_as_of(default_currency, FX_SLUG, as_of)
    if rate is None or rate == 0:
        return None
    return value_irr / rate


def value_source_triples(asset, default_currency):
    """The `(slug, symbol, ignore_age)` catalog triples the DISPLAYED value depends
    on (WR-01/D-06) — the asset's OWN rate symbol (attributed to its KIND_SLUG class,
    `ignore_age=True` for tse so a legitimate weekend last-close isn't falsely stale)
    plus, when the display currency is non-IRR, the `default_currency` FX pivot rate
    (always age-based). IRR needs no catalog rate (identity -> empty set).

    Staleness is a CURRENT-health concept (the reporting aggregate reuses this for
    the CURRENT total's is_stale, 10-03), so this is deliberately as_of-NONE only —
    identical to the old `AssetSerializer._value_source_symbols`."""
    triples = set()
    if asset.kind in PRICE_KINDS:
        if asset.symbol and asset.symbol != "IRR":
            triples.add((KIND_SLUG[asset.kind], asset.symbol, asset.kind == "tse"))
    else:
        snapshot = valuation_as_of(asset, None)
        if snapshot is not None and snapshot.currency != "IRR":
            triples.add((FX_SLUG, snapshot.currency, False))
    if default_currency != "IRR":
        triples.add((FX_SLUG, default_currency, False))  # age-based FX pivot
    return triples
