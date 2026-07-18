"""Celery pricing tasks (08-03/09-05, D-08) — the ONLY place an external price fetch
happens.

There is ONE @shared_task per source (never a monolith looping all sources — one
source's timeout/403 must not delay or stale another, D-07/Pitfall 6): ``refresh_fx_rates``
(free-market USD/EUR), ``refresh_gold_rates``, ``refresh_crypto_rates``, ``refresh_tse_rates``,
plus the daily ``sync_tse_instruments`` local-index sync. Each refresh task is idempotent
per its own bucket: a retried run shares the same ``fetched_at`` bucket, so ``upsert_rate``
updates in place instead of appending a duplicate snapshot. Gold/tse floor to the hour;
crypto floors to a ~10-min bucket (its market moves faster, RESEARCH Open Q5).

Per-source ISOLATION is STRUCTURAL (success criterion 4): separate tasks + separate
PriceSource health rows + each task's ``record_failed_attempt`` over ONLY its own symbols
mean a gold 403 stales only ``gold`` — crypto/tse keep serving their last-known price.

``refresh_tse_rates`` is special: its insCode fetch set is derived from the tse HOLDINGS
(``Asset.objects.filter(kind="tse")…``), NOT from ``PriceSource`` — nothing pre-seeds a
``PriceSource(slug="tse")`` row, so the first successful fetch's ``upsert_rate`` is what
CREATES the tse health row (fixing the chicken-and-egg so the serializer's
``latest_rate(slug="tse", insCode)`` resolves, ASSET-04). No tse holdings => empty set =>
a clean no-op, never a failure.

Degrade-to-stale, never crash (Pitfall 5): a source failure — transport error OR a
defensive-parse rejection — records a failed attempt (``last_attempt_ok=False`` =>
``catalog_is_stale`` True, last-known price preserved) and retries with capped
backoff+jitter. After ``max_retries`` the task gives up quietly; the manual override
(08-01) is the always-available fallback.

Routed to the ``pricing`` queue via ``CELERY_TASK_ROUTES`` (base.py) — the worker must
consume ``pricing`` in its ``-Q`` for this to run (docker-compose fix, 08-03 Task 2).

SECURITY logging (V7 / T-08-scraper Info-Disclosure): only ``type(exc).__name__`` plus
the source slug are ever logged — never the upstream URL or the fetched body.
"""
import logging

import httpx
from celery import shared_task
from django.utils import timezone

from apps.assets import catalog
from apps.assets.adapters import (
    crypto_adapter,
    fx_adapter,
    gold_adapter,
    tse_adapter,
)
from apps.assets.instruments import crypto_symbols, gold_symbols
from apps.assets.models import Asset, TseInstrument

logger = logging.getLogger(__name__)

# The symbols the free-market source publishes; used to mark a source-level failed
# attempt across both health rows when a fetch degrades.
_FX_SYMBOLS = ("USD", "EUR")

# Curated seed of popular بورس ticker queries the daily sync resolves into the local
# TseInstrument index so the request-path resolve @action (09-04) can answer WITHOUT ever
# hitting TSETMC (D-11). TSETMC exposes only per-query search (no bulk instrument list),
# so the daily sync iterates this curated seed; extending coverage is a constant-only
# change here, never a migration. update_or_create keeps re-syncs idempotent per insCode.
_TSE_SYNC_SEED = (
    "فولاد",
    "خودرو",
    "شپنا",
    "فملی",
    "وبملت",
    "وتجارت",
    "شستا",
    "کگل",
    "خساپا",
    "شبندر",
)


def _round_to_interval(when):
    """Floor to the top of the hour so a retried task shares one ``fetched_at`` bucket
    -> the natural-key upsert stays idempotent (Pitfall 6). Used by FX/gold/tse."""
    return when.replace(minute=0, second=0, microsecond=0)


def _round_to_10min(when):
    """Floor to the start of the current 10-min window so a retried crypto run shares
    one bucket (idempotent) while a fetch >10 min later appends a DISTINCT snapshot —
    crypto moves faster than the FX/gold hourly floor (RESEARCH Open Q5)."""
    return when.replace(minute=when.minute - when.minute % 10, second=0, microsecond=0)


@shared_task(bind=True, max_retries=5, retry_backoff=True, retry_jitter=True)
def refresh_fx_rates(self):
    """Fetch + upsert the free-market USD/EUR -> IRR rate for the current hourly bucket.

    Success: upsert each ``RateResult`` through ``catalog.upsert_rate`` (append the
    bucketed snapshot + bump ``last_successful_fetch_at``). Failure (transport OR
    defensive-parse rejection): record a failed attempt per symbol (degrade to stale
    without blanking the last-known price) and ``self.retry`` with capped backoff+jitter.
    """
    adapter = fx_adapter()
    bucket = _round_to_interval(timezone.now())
    try:
        results = adapter.fetch()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning(
            "refresh_fx_rates degraded for %s: %s", adapter.slug, type(exc).__name__
        )
        for symbol in _FX_SYMBOLS:
            catalog.record_failed_attempt(slug=adapter.slug, symbol=symbol)
        raise self.retry(exc=exc)
    for rate_result in results:
        catalog.upsert_rate(
            slug=adapter.slug,
            symbol=rate_result.symbol,
            rate=rate_result.rate,
            fetched_at=bucket,
            source_timestamp=rate_result.source_timestamp,
            ok=True,
        )
    return f"refreshed:{len(results)}"


def held_tse_ins_codes():
    """The distinct, non-blank insCodes of every tse HOLDING (``Asset.kind="tse"``).

    A tse ``Asset.symbol`` stores the 17-digit TSETMC insCode (set at resolve-time in
    ``AddAssetDialog``), NOT a searchable ticker. Shared by ``refresh_tse_rates`` (the
    price fetch set) and ``_tse_sync_queries`` (the index-sync source) so the two call
    sites can never drift (IN-03), and it is the single home for the WR-02 fix.
    """
    return list(
        Asset.objects.filter(kind="tse")
        .exclude(symbol="")
        .values_list("symbol", flat=True)
        .distinct()
    )


def _tse_sync_queries():
    """The queries the daily sync resolves into the local index: the distinct TICKERS of
    what users already HOLD, unioned with the curated ``_TSE_SYNC_SEED`` of popular بورس
    tickers. Deduplicated, order-stable.

    WR-02: a held tse ``Asset.symbol`` is the 17-digit insCode, which the ticker-search
    endpoint (``GetInstrumentSearch``) does NOT match on — feeding it raw searched by
    insCode (a no-op that could also inject unrelated hits into the shared index). Resolve
    each held insCode to its ticker via the LOCAL ``TseInstrument`` index instead; an
    insCode not yet in the index contributes no query (it was already created at its own
    resolve-time, so the sync's only job is keeping resolvable tickers fresh).
    """
    held_tickers = (
        TseInstrument.objects.filter(ins_code__in=held_tse_ins_codes())
        .exclude(ticker_l18="")
        .values_list("ticker_l18", flat=True)
        .distinct()
    )
    queries: list[str] = []
    for q in (*_TSE_SYNC_SEED, *held_tickers):
        if q not in queries:
            queries.append(q)
    return queries


@shared_task(bind=True, max_retries=3, retry_backoff=True, retry_jitter=True)
def sync_tse_instruments(self):
    """Daily: populate the local ``TseInstrument`` index the request-path resolve @action
    (09-04) queries — the ONLY place TSETMC's instrument list is fetched (D-11 / Pitfall 4).

    Idempotent: ``update_or_create`` keyed on ``ins_code`` so a re-sync updates a changed
    company name in place and never duplicates. It does NOT call ``catalog.upsert_rate`` —
    this is instrument metadata, not a price. On a search failure it logs slug+type only and
    degrades-not-crash (the existing index stays serviceable for resolve) then retries.
    """
    adapter = tse_adapter()
    seen = 0
    try:
        for query in _tse_sync_queries():
            for item in adapter.search(query):
                TseInstrument.objects.update_or_create(
                    ins_code=item["ins_code"],
                    defaults={
                        "ticker_l18": item["ticker"],
                        "name_l30": item["name"],
                    },
                )
                seen += 1
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("sync_tse_instruments degraded: %s", type(exc).__name__)
        raise self.retry(exc=exc)
    return f"synced:{seen}"


@shared_task(bind=True, max_retries=5, retry_backoff=True, retry_jitter=True)
def refresh_gold_rates(self):
    """Fetch + upsert the curated gold/coin -> IRR prices for the current hourly bucket.

    Its own adapter/slug (``gold``) — a bonbast gold-key parse/markup drift stales ONLY
    ``gold``, never FX/crypto/tse (D-07 isolation). The fixed ``gold_symbols()`` constant
    self-seeds its ``PriceSource`` rows on first upsert; a failure records a failed attempt
    per gold symbol (degrade to stale, last-known preserved) and retries with backoff+jitter.
    """
    adapter = gold_adapter()
    bucket = _round_to_interval(timezone.now())
    try:
        results = adapter.fetch()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning(
            "refresh_gold_rates degraded for %s: %s", adapter.slug, type(exc).__name__
        )
        for symbol in gold_symbols():
            catalog.record_failed_attempt(slug=adapter.slug, symbol=symbol)
        raise self.retry(exc=exc)
    for rate_result in results:
        catalog.upsert_rate(
            slug=adapter.slug,
            symbol=rate_result.symbol,
            rate=rate_result.rate,
            fetched_at=bucket,
            source_timestamp=rate_result.source_timestamp,
            ok=True,
        )
    return f"refreshed:{len(results)}"


@shared_task(bind=True, max_retries=5, retry_backoff=True, retry_jitter=True)
def refresh_crypto_rates(self):
    """Fetch + upsert the curated crypto -> IRR prices for the current ~10-min bucket.

    Its own adapter/slug (``crypto``) — a Nobitex failure stales ONLY ``crypto``. Uses the
    ``_round_to_10min`` bucket (not the FX/gold hourly floor) so retries within a window stay
    idempotent while distinct fetches append (RESEARCH Open Q5). The fixed ``crypto_symbols()``
    constant self-seeds its ``PriceSource`` rows; a failure degrades those symbols to stale
    (last-known preserved) and retries with backoff+jitter.
    """
    adapter = crypto_adapter()
    bucket = _round_to_10min(timezone.now())
    try:
        results = adapter.fetch()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning(
            "refresh_crypto_rates degraded for %s: %s", adapter.slug, type(exc).__name__
        )
        for symbol in crypto_symbols():
            catalog.record_failed_attempt(slug=adapter.slug, symbol=symbol)
        raise self.retry(exc=exc)
    for rate_result in results:
        catalog.upsert_rate(
            slug=adapter.slug,
            symbol=rate_result.symbol,
            rate=rate_result.rate,
            fetched_at=bucket,
            source_timestamp=rate_result.source_timestamp,
            ok=True,
        )
    return f"refreshed:{len(results)}"


@shared_task(bind=True, max_retries=5, retry_backoff=True, retry_jitter=True)
def refresh_tse_rates(self):
    """Fetch + upsert the reference board price -> IRR for every HELD tse instrument.

    CRITICAL (ASSET-04 chicken-and-egg): the insCode fetch set is derived from the tse
    HOLDINGS — ``Asset.objects.filter(kind="tse")`` — NOT from ``PriceSource`` (nothing
    pre-seeds a ``PriceSource(slug="tse")`` row). The first successful fetch's ``upsert_rate``
    is what CREATES the tse health row, so the serializer's ``latest_rate(slug="tse", insCode)``
    stops resolving to null. No tse holdings => empty set => a clean no-op (NOT a failure).
    A failure degrades the SAME holdings-derived symbol set to stale and retries with
    backoff+jitter — its own slug (``tse``) keeps the failure isolated from FX/gold/crypto.
    """
    adapter = tse_adapter()
    bucket = _round_to_interval(timezone.now())
    ins_codes = held_tse_ins_codes()  # shared helper (IN-03) — the tse HOLDINGS set
    if not ins_codes:
        return "refreshed:0"  # no tse holdings -> clean no-op, never a failure
    try:
        results = adapter.fetch(ins_codes=ins_codes)
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning(
            "refresh_tse_rates degraded for %s: %s", adapter.slug, type(exc).__name__
        )
        for symbol in ins_codes:  # the SAME holdings-derived set
            catalog.record_failed_attempt(slug=adapter.slug, symbol=symbol)
        raise self.retry(exc=exc)
    for rate_result in results:
        catalog.upsert_rate(
            slug=adapter.slug,
            symbol=rate_result.symbol,
            rate=rate_result.rate,
            fetched_at=bucket,
            source_timestamp=rate_result.source_timestamp,
            ok=True,
        )
    return f"refreshed:{len(results)}"
