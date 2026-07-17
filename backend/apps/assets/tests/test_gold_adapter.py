"""GoldAdapter — 09-03 Task 1.

Proves the gold fragile-scraper: bonbast `/json` gold/coin keys (Toman) parse to
per-instrument ``RateResult``s with the D-12 Toman→Rial ×10 normalization PINNED
against a known quote (gold18k 7,000,000 Toman → 70,000,000 Rial); a missing key
and an out-of-family price each RAISE (degrade-to-stale, never a partial/garbage
rate); and the base URL is the FIXED module constant (no SSRF).

Seam: an ``httpx.MockTransport`` injected via ``transport`` serves the token
homepage on GET / and the gold payload on POST /json — every case off-network.
"""
from decimal import Decimal

import pytest

from apps.assets.adapters import (
    _BONBAST_BASE_URL,
    GoldAdapter,
    RateResult,
    gold_adapter,
)

import httpx

_HOMEPAGE = '<form><input name="param" value="tok123abc"></form>'

# All five curated gold keys with plausible Toman quotes (gram ~7e6, coins ~2e8-7e8).
_GOOD_BODY = {
    "gol18": 7000000,
    "emami1": 700000000,
    "azadi1": 700000000,
    "azadi1_2": 400000000,
    "azadi1_4": 200000000,
}


def _transport(json_body=None, *, homepage=_HOMEPAGE, json_status=200):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/":
            return httpx.Response(200, text=homepage)
        if request.url.path == "/json":
            if json_body is None:
                return httpx.Response(json_status, text="not json")
            return httpx.Response(json_status, json=json_body)
        return httpx.Response(404)

    return httpx.MockTransport(handler)


def test_gold_toman_normalized_to_rial():
    # THE D-12 LANDMINE PIN: 7,000,000 Toman -> 70,000,000 Rial (×10). Forgetting the
    # ×10 makes gold 10× too low.
    adapter = GoldAdapter(transport=_transport(_GOOD_BODY))

    results = adapter.fetch()

    by_symbol = {r.symbol: r for r in results}
    assert isinstance(by_symbol["gold18k"], RateResult)
    assert isinstance(by_symbol["gold18k"].rate, Decimal)
    assert by_symbol["gold18k"].rate == Decimal("70000000")  # 7e6 Toman ×10 -> 7e7 Rial
    assert by_symbol["gold18k"].rate != Decimal("7000000")  # NOT ×1 (10× low bug)
    # a coin lands in the coin band after ×10 (7e8 Toman -> 7e9 Rial)
    assert by_symbol["coin_emami"].rate == Decimal("7000000000")


def test_gold_missing_key_raises():
    body = dict(_GOOD_BODY)
    del body["emami1"]
    adapter = GoldAdapter(transport=_transport(body))
    with pytest.raises(ValueError):
        adapter.fetch()


def test_gold_absurd_price_rejected():
    # A gram priced in the coin range (5e9 Toman -> 5e10 Rial) blows past the gram
    # band -> raise (per-family band: a garbled gram can't pass as a plausible coin).
    body = dict(_GOOD_BODY)
    body["gol18"] = 5000000000
    adapter = GoldAdapter(transport=_transport(body))
    with pytest.raises(ValueError):
        adapter.fetch()


def test_gold_non_positive_rejected():
    body = dict(_GOOD_BODY)
    body["gol18"] = 0
    adapter = GoldAdapter(transport=_transport(body))
    with pytest.raises(ValueError):
        adapter.fetch()


def test_gold_base_url_is_constant():
    seen_hosts = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_hosts.append(request.url.host)
        if request.url.path == "/":
            return httpx.Response(200, text=_HOMEPAGE)
        return httpx.Response(200, json=_GOOD_BODY)

    adapter = GoldAdapter(transport=httpx.MockTransport(handler))
    adapter.fetch()
    assert seen_hosts and all(h == "bonbast.com" for h in seen_hosts)
    assert _BONBAST_BASE_URL == "https://bonbast.com"


def test_gold_factory_returns_adapter():
    assert isinstance(gold_adapter(), GoldAdapter)
    assert gold_adapter().slug == "gold"
