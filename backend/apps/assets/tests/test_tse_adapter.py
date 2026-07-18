"""TseAdapter — 09-03 Task 3.

Proves the TSE fragile-scraper: ``GetClosingPriceInfo`` prices are ALREADY Rial so
they are stored ×1 (NOT ×10 — the D-12 pin for this source); the request carries a
browser-like ``User-Agent`` (403 mitigation, Pitfall 3); a 403 surfaces as
``httpx.HTTPError`` so the task retries → degrade-to-stale; a malformed body raises;
``search(q)`` parses ``GetInstrumentSearch`` into ``{ins_code, ticker, name}`` dicts
(used ONLY by the daily sync task, never the request path — D-11); and the base URL
is the FIXED ``https://cdn.tsetmc.com`` constant.
"""
from decimal import Decimal

import httpx
import pytest

from apps.assets.adapters import (
    _TSETMC_BASE_URL,
    RateResult,
    TseAdapter,
    tse_adapter,
)

_INS = "35425587644337450"  # 17-digit insCode (فولاد) — fits the widened symbol column

_CLOSING = {
    "closingPriceInfo": {
        "pDrCotVal": "25000",  # last trade (in-hours) — Rial
        "pClosing": "24800",  # close — Rial
    }
}

_SEARCH = {
    "instrumentSearch": [
        {"insCode": _INS, "lVal18AFC": "فولاد", "lVal30": "فولاد مبارکه اصفهان"},
    ]
}


def _price_transport(body=_CLOSING, *, status_code=200, capture=None):
    def handler(request: httpx.Request) -> httpx.Response:
        if capture is not None:
            capture.append(request)
        if "GetClosingPriceInfo" in request.url.path:
            if body is None:
                return httpx.Response(status_code, text="not json")
            return httpx.Response(status_code, json=body)
        return httpx.Response(404)

    return httpx.MockTransport(handler)


def _search_transport(body=_SEARCH):
    def handler(request: httpx.Request) -> httpx.Response:
        if "GetInstrumentSearch" in request.url.path:
            return httpx.Response(200, json=body)
        return httpx.Response(404)

    return httpx.MockTransport(handler)


def test_tse_price_rial():
    # THE D-12 PIN for tse: pDrCotVal is ALREADY Rial → ×1, NOT ×10.
    adapter = TseAdapter(transport=_price_transport())

    results = adapter.fetch([_INS])

    (r,) = results
    assert isinstance(r, RateResult)
    assert isinstance(r.rate, Decimal)
    assert r.rate == Decimal("25000")  # pDrCotVal ×1
    assert r.rate != Decimal("250000")  # NOT ×10
    assert r.symbol == _INS


def test_tse_falls_back_to_pclosing_when_no_last_trade():
    body = {"closingPriceInfo": {"pDrCotVal": "0", "pClosing": "24800"}}
    adapter = TseAdapter(transport=_price_transport(body))
    (r,) = adapter.fetch([_INS])
    assert r.rate == Decimal("24800")  # pDrCotVal 0 → use pClosing


def test_tse_falls_back_to_pclosing_when_last_trade_null():
    # WR-03: a null pDrCotVal (a common no-trade shape) must fall back to pClosing,
    # NOT raise — a valid close was previously stale-degraded by the None parse.
    body = {"closingPriceInfo": {"pDrCotVal": None, "pClosing": "24800"}}
    adapter = TseAdapter(transport=_price_transport(body))
    (r,) = adapter.fetch([_INS])
    assert r.rate == Decimal("24800")


def test_tse_falls_back_to_pclosing_when_last_trade_missing():
    # WR-03: pDrCotVal entirely absent also falls back to pClosing rather than raising.
    body = {"closingPriceInfo": {"pClosing": "24800"}}
    adapter = TseAdapter(transport=_price_transport(body))
    (r,) = adapter.fetch([_INS])
    assert r.rate == Decimal("24800")


def test_tse_raises_when_both_prices_absent():
    # WR-03: the raise path survives — BOTH pDrCotVal and pClosing missing degrades to stale.
    body = {"closingPriceInfo": {"pDrCotVal": None}}
    adapter = TseAdapter(transport=_price_transport(body))
    with pytest.raises(ValueError):
        adapter.fetch([_INS])


def test_tse_sends_user_agent():
    captured: list[httpx.Request] = []
    adapter = TseAdapter(transport=_price_transport(capture=captured))
    adapter.fetch([_INS])
    assert captured
    ua = captured[0].headers.get("User-Agent", "")
    assert "Mozilla" in ua  # browser-like UA (403 mitigation)


def test_tse_403_retryable():
    adapter = TseAdapter(transport=_price_transport(status_code=403))
    with pytest.raises(httpx.HTTPError):
        adapter.fetch([_INS])


def test_tse_malformed_body_raises():
    adapter = TseAdapter(transport=_price_transport({"closingPriceInfo": {}}))
    with pytest.raises(ValueError):
        adapter.fetch([_INS])


def test_tse_search_parses_instruments():
    adapter = TseAdapter(transport=_search_transport())
    hits = adapter.search("فولاد")
    assert hits == [
        {"ins_code": _INS, "ticker": "فولاد", "name": "فولاد مبارکه اصفهان"}
    ]


def test_tse_base_url_is_constant():
    seen_hosts = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_hosts.append(request.url.host)
        return httpx.Response(200, json=_CLOSING)

    adapter = TseAdapter(transport=httpx.MockTransport(handler))
    adapter.fetch([_INS])
    assert seen_hosts and all(h == "cdn.tsetmc.com" for h in seen_hosts)
    assert _TSETMC_BASE_URL == "https://cdn.tsetmc.com"


def test_tse_factory_returns_adapter():
    assert isinstance(tse_adapter(), TseAdapter)
    assert tse_adapter().slug == "tse"
