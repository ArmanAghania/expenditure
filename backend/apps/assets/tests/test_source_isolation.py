"""Per-source failure isolation — 09-05 Task 1 (success criterion 4).

The three refresh tasks are STRUCTURALLY independent: one @shared_task per slug,
separate PriceSource health rows, per-task ``record_failed_attempt`` over ONLY that
task's own symbols. So one source's 403/timeout/markup drift stales ONLY its own
class — the others keep serving their last-known price (D-07 / threat T-09-isolation).

This pins that guarantee: a gold fetch RAISING degrades only the gold health rows;
the crypto source and the tse source (seeded via a REAL tse holding, not a bare
PriceSource) stay ``last_attempt_ok=True``.
"""
from decimal import Decimal

import httpx
import pytest

from apps.assets.adapters import RateResult
from apps.assets.models import Asset, PriceSource
from apps.assets.tasks import refresh_gold_rates, refresh_tse_rates
from apps.assets.tests.test_refresh_task import (
    _StubGoldAdapter,
    _StubTseAdapter,
    _patch_gold,
    _patch_tse,
)

pytestmark = pytest.mark.django_db


def test_gold_failure_leaves_crypto_tse_untouched(alice, gold_source, crypto_source, monkeypatch):
    # Seed the tse source the way production does: a REAL tse holding + one successful
    # refresh_tse_rates run whose upsert CREATES the tse PriceSource health row.
    # (Deliberately NOT a bare PriceSource(slug="tse") — that would hide the chicken-and-egg.)
    Asset.objects.create(
        owner=alice, kind="tse", symbol="35425587644337450", name="فولاد",
        quantity=Decimal("100"),
    )
    _patch_tse(
        monkeypatch,
        _StubTseAdapter(results=[RateResult("35425587644337450", Decimal("8000"))]),
    )
    refresh_tse_rates()
    tse_src = PriceSource.objects.get(slug="tse", symbol="35425587644337450")
    assert tse_src.last_attempt_ok is True

    # Now GOLD fails hard. Only gold must degrade.
    _patch_gold(monkeypatch, _StubGoldAdapter(exc=httpx.ConnectError("gold 403")))
    with pytest.raises(httpx.ConnectError):
        refresh_gold_rates()

    # Gold degraded...
    gold_source.refresh_from_db()
    assert gold_source.last_attempt_ok is False
    # ...but crypto + tse are STRUCTURALLY untouched (separate health rows, own symbols).
    crypto_source.refresh_from_db()
    tse_src.refresh_from_db()
    assert crypto_source.last_attempt_ok is True
    assert tse_src.last_attempt_ok is True
