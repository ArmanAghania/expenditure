"""Celery pricing tasks (08-03, D-08) — the ONLY place an external FX fetch happens.

``refresh_fx_rates`` is the beat-scheduled, per-source refresh for the free-market
USD/EUR -> IRR rate. It is ONE task per source (never a monolith looping all sources —
one source's timeout/403 must not delay another) and idempotent per hourly bucket
(Pitfall 6): a retried run shares the same ``fetched_at`` bucket, so ``upsert_rate``
updates in place instead of appending a duplicate snapshot.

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
from apps.assets.adapters import fx_adapter

logger = logging.getLogger(__name__)

# The symbols the free-market source publishes; used to mark a source-level failed
# attempt across both health rows when a fetch degrades.
_FX_SYMBOLS = ("USD", "EUR")


def _round_to_interval(when):
    """Floor to the top of the hour so a retried task shares one ``fetched_at`` bucket
    -> the natural-key upsert stays idempotent (Pitfall 6)."""
    return when.replace(minute=0, second=0, microsecond=0)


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
