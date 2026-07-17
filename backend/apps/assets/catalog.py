"""Thin catalog service — the single write path for the shared price catalog.

Pure model reads/writes only. NO external HTTP call ever happens here — the
external fetch is the Celery task's job (08-03, D-08). Both the fetch task and
the admin manual override (D-07) funnel through `upsert_rate` so a hand-entered
rate is treated identically to a fetched one.
"""
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.utils import timezone

from apps.assets.models import FxRateSnapshot, PriceSource


def STALE_THRESHOLD() -> timedelta:
    """Configurable staleness window (D-09). Read from settings at call time so
    an override_settings in tests / an admin tuning it takes effect immediately."""
    return timedelta(hours=settings.FX_STALE_THRESHOLD_HOURS)


def upsert_rate(
    *,
    slug: str,
    symbol: str,
    rate: Decimal,
    fetched_at,
    source_timestamp=None,
    is_manual: bool = False,
    ok: bool = True,
) -> FxRateSnapshot:
    """Idempotent single-write path (Pitfall 6): append a bucketed FxRateSnapshot
    AND bump the PriceSource health row, in one path.

    The dedupe key (source, symbol, fetched_at) lives in the lookup; mutable
    values live in `defaults` — so a retried task with the same bucket updates
    in place instead of raising IntegrityError. An admin override calls this with
    `is_manual=True` (D-07) and the catalog treats it identically."""
    source, _ = PriceSource.objects.get_or_create(
        slug=slug, symbol=symbol, defaults={"quote_currency": "IRR"}
    )
    snapshot, _ = FxRateSnapshot.objects.update_or_create(
        source=source,
        symbol=symbol,
        fetched_at=fetched_at,
        defaults={
            "rate": rate,
            "source_timestamp": source_timestamp,
            "is_manual": is_manual,
        },
    )
    source.last_price = rate
    source.last_successful_fetch_at = fetched_at
    source.last_attempt_at = timezone.now()
    source.last_attempt_ok = ok
    source.save(
        update_fields=[
            "last_price",
            "last_successful_fetch_at",
            "last_attempt_at",
            "last_attempt_ok",
        ]
    )
    return snapshot


def record_failed_attempt(*, slug: str, symbol: str) -> None:
    """A failed fetch degrades the source to stale WITHOUT touching
    `last_price`/`last_successful_fetch_at` — the last-known value is preserved
    (ASSET-06). Only the attempt health flips."""
    PriceSource.objects.filter(slug=slug, symbol=symbol).update(
        last_attempt_at=timezone.now(), last_attempt_ok=False
    )


def latest_rate(*, slug: str, symbol: str) -> Decimal | None:
    """The newest snapshot's rate for (slug -> source, symbol), or None when no
    snapshot exists. A stale source still returns its last-known rate here — the
    value is never blanked (ASSET-06)."""
    snapshot = (
        FxRateSnapshot.objects.filter(source__slug=slug, symbol=symbol)
        .order_by("-fetched_at", "-id")
        .first()
    )
    return snapshot.rate if snapshot is not None else None


def catalog_is_stale(*, slug: str, symbol: str, ignore_age: bool = False) -> bool:
    """D-09: True when the source is missing, was never successfully fetched, its
    last attempt failed, OR (default) its last success is older than
    FX_STALE_THRESHOLD_HOURS.

    `ignore_age` is the market-hours-aware axis for the `tse` class (D-06):
    بورس only trades Sat–Wed ~9:00–12:30 Tehran and the refresh beat only fires
    in those hours, so a weekend/evening last-close is the legitimately-current
    price — NOT stale. With `ignore_age=True` the age comparison is dropped and
    only a missing / never-fetched source or a FAILED in-hours attempt marks the
    source stale. The default-currency FX display-pivot check stays
    `ignore_age=False` (age-based) — no change for existing callers."""
    source = PriceSource.objects.filter(slug=slug, symbol=symbol).first()
    if source is None or source.last_successful_fetch_at is None:
        return True  # missing / never fetched => stale (works for tse too)
    if not source.last_attempt_ok:
        return True  # last attempt failed => stale (D-09; in-hours failure for tse)
    if ignore_age:
        return False  # tse: a weekend/evening last-close is legitimate (D-06)
    return timezone.now() - source.last_successful_fetch_at > STALE_THRESHOLD()
