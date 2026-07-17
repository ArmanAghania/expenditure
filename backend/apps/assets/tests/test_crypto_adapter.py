"""CryptoAdapter — 09-03 Task 2.

Proves the INVERSE D-12 landmine: Nobitex `-rls` pairs are ALREADY Rial, so the
adapter stores them ×1 — NEVER ×10. The central pin asserts a 60,000,000,000-Rial
BTC quote is stored as-is (``== 60000000000`` AND ``!= 600000000000``); a missing
coin, a non-ok status, and an absurd value each RAISE (degrade-to-stale); and the
base URL is the FIXED ``https://api.nobitex.ir`` constant.

Seam: an ``httpx.MockTransport`` serves the single ``/market/stats`` request —
off-network.
"""
from decimal import Decimal

import httpx
import pytest

from apps.assets.adapters import (
    _NOBITEX_BASE_URL,
    CryptoAdapter,
    RateResult,
    crypto_adapter,
)

_GOOD_STATS = {
    "status": "ok",
    "stats": {
        "btc-rls": {"latest": "60000000000", "isClosed": False},
        "eth-rls": {"latest": "3000000000", "isClosed": False},
        "usdt-rls": {"latest": "1000000", "isClosed": False},
    },
}


def _transport(payload=_GOOD_STATS, *, status_code=200):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/market/stats":
            if payload is None:
                return httpx.Response(status_code, text="not json")
            return httpx.Response(status_code, json=payload)
        return httpx.Response(404)

    return httpx.MockTransport(handler)


def test_crypto_stored_in_rial_not_toman():
    # THE INVERSE LANDMINE PIN: -rls is ALREADY Rial. 60,000,000,000 stays as-is (×1).
    # Multiplying by ten (the reflexive Toman fix) makes crypto 10× too HIGH.
    adapter = CryptoAdapter(transport=_transport())

    results = adapter.fetch()

    by_symbol = {r.symbol: r for r in results}
    assert isinstance(by_symbol["BTC"], RateResult)
    assert isinstance(by_symbol["BTC"].rate, Decimal)
    assert by_symbol["BTC"].rate == Decimal("60000000000")  # ×1
    assert by_symbol["BTC"].rate != Decimal("600000000000")  # NOT ×10 (inverse bug)
    assert by_symbol["USDT"].rate == Decimal("1000000")


def test_crypto_missing_coin_raises():
    payload = {"status": "ok", "stats": dict(_GOOD_STATS["stats"])}
    del payload["stats"]["eth-rls"]
    adapter = CryptoAdapter(transport=_transport(payload))
    with pytest.raises(ValueError):
        adapter.fetch()


def test_crypto_bad_status_raises():
    payload = {"status": "failed", "stats": _GOOD_STATS["stats"]}
    adapter = CryptoAdapter(transport=_transport(payload))
    with pytest.raises(ValueError):
        adapter.fetch()


def test_crypto_absurd_price_rejected():
    payload = {"status": "ok", "stats": dict(_GOOD_STATS["stats"])}
    payload["stats"]["btc-rls"] = {"latest": "0"}
    adapter = CryptoAdapter(transport=_transport(payload))
    with pytest.raises(ValueError):
        adapter.fetch()


def test_crypto_http_error_propagates():
    adapter = CryptoAdapter(transport=_transport(status_code=500))
    with pytest.raises(httpx.HTTPError):
        adapter.fetch()


def test_crypto_base_url_is_constant():
    seen_hosts = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_hosts.append(request.url.host)
        return httpx.Response(200, json=_GOOD_STATS)

    adapter = CryptoAdapter(transport=httpx.MockTransport(handler))
    adapter.fetch()
    assert seen_hosts and all(h == "api.nobitex.ir" for h in seen_hosts)
    assert _NOBITEX_BASE_URL == "https://api.nobitex.ir"


def test_crypto_factory_returns_adapter():
    assert isinstance(crypto_adapter(), CryptoAdapter)
    assert crypto_adapter().slug == "crypto"
