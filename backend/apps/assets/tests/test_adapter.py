"""FreeMarketFxAdapter — 08-03 Task 1.

Proves the fragile-scraper contract off-network: a well-formed free-market payload
parses to USD+EUR ``RateResult``s with ``Decimal`` rates; a malformed shape, a missing
key, and a non-positive / absurd rate each RAISE (never a partial/garbage rate); and the
base URL is the FIXED module constant (no SSRF, never derived from an argument).

Seam: an ``httpx.MockTransport`` injected via the ``transport`` kwarg (mirrors
apps/notifications tests) keeps every case off the real network.
"""
from decimal import Decimal

import httpx
import pytest

from apps.assets.adapters import (
    _FREEMARKET_BASE_URL,
    FreeMarketFxAdapter,
    RateResult,
    fx_adapter,
)

_HOMEPAGE = '<form><input name="param" value="tok123abc"></form>'


def _transport(json_body=None, *, homepage=_HOMEPAGE, json_status=200):
    """Build a MockTransport that serves the token homepage on GET / and the given
    body on POST /json."""

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/":
            return httpx.Response(200, text=homepage)
        if request.url.path == "/json":
            if json_body is None:
                return httpx.Response(json_status, text="not json")
            return httpx.Response(json_status, json=json_body)
        return httpx.Response(404)

    return httpx.MockTransport(handler)


def test_fetch_parses_free_market_rates():
    # usd1/eur1 are the free-market SELL prices in Toman; the adapter -> IRR (x10).
    adapter = FreeMarketFxAdapter(
        transport=_transport({"usd1": 92000, "eur1": 99000})
    )

    results = adapter.fetch()

    assert [r.symbol for r in results] == ["USD", "EUR"]
    by_symbol = {r.symbol: r for r in results}
    assert isinstance(by_symbol["USD"], RateResult)
    assert isinstance(by_symbol["USD"].rate, Decimal)
    assert by_symbol["USD"].rate == Decimal("920000")  # 92000 Toman -> 920000 IRR
    assert by_symbol["EUR"].rate == Decimal("990000")


def test_fetch_accepts_comma_string_values():
    adapter = FreeMarketFxAdapter(
        transport=_transport({"usd1": "92,000", "eur1": "99,000"})
    )

    results = adapter.fetch()

    assert {r.symbol: r.rate for r in results} == {
        "USD": Decimal("920000"),
        "EUR": Decimal("990000"),
    }


def test_malformed_response_raises():
    # Missing eur1 -> shape mismatch -> raise (never a partial result).
    adapter = FreeMarketFxAdapter(transport=_transport({"usd1": 92000}))
    with pytest.raises(ValueError):
        adapter.fetch()


def test_non_json_payload_raises():
    adapter = FreeMarketFxAdapter(transport=_transport(json_body=None))
    with pytest.raises(ValueError):
        adapter.fetch()


def test_missing_token_raises():
    adapter = FreeMarketFxAdapter(
        transport=_transport({"usd1": 92000, "eur1": 99000}, homepage="<form></form>")
    )
    with pytest.raises(ValueError):
        adapter.fetch()


@pytest.mark.parametrize("bad", [0, -5, 500000000])  # zero, negative, absurd (x10 > 1e9)
def test_non_positive_or_absurd_rate_rejected(bad):
    adapter = FreeMarketFxAdapter(
        transport=_transport({"usd1": bad, "eur1": 99000})
    )
    with pytest.raises(ValueError):
        adapter.fetch()


def test_http_error_propagates_as_httpx_error():
    # A 500 on /json surfaces as httpx.HTTPError so the task's except-clause degrades to stale.
    adapter = FreeMarketFxAdapter(
        transport=_transport({"usd1": 92000, "eur1": 99000}, json_status=500)
    )
    with pytest.raises(httpx.HTTPError):
        adapter.fetch()


def test_base_url_is_constant():
    # Every request goes to the FIXED module-constant host, never one derived from
    # an argument (no SSRF). The client is now built per fetch, so assert the host
    # of the actual requests the adapter issues.
    seen_hosts = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_hosts.append(request.url.host)
        if request.url.path == "/":
            return httpx.Response(200, text=_HOMEPAGE)
        return httpx.Response(200, json={"usd1": 92000, "eur1": 99000})

    adapter = FreeMarketFxAdapter(transport=httpx.MockTransport(handler))
    adapter.fetch()
    assert seen_hosts and all(h == "bonbast.com" for h in seen_hosts)
    assert _FREEMARKET_BASE_URL == "https://bonbast.com"


def test_no_persistent_client_retained():
    # WR-02: the adapter holds no long-lived httpx.Client — the client is
    # context-managed per fetch so its connection pool is always released.
    adapter = FreeMarketFxAdapter(transport=_transport({"usd1": 92000, "eur1": 99000}))
    assert not hasattr(adapter, "_client")
    adapter.fetch()
    assert not hasattr(adapter, "_client")


def test_factory_returns_adapter():
    assert isinstance(fx_adapter(), FreeMarketFxAdapter)
    assert fx_adapter().slug == "freemarket_fx"
