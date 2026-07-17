"""FX price adapters for the shared catalog (08-03, D-05/D-06/D-08).

Mirrors ``apps/notifications/telegram.py``: a hand-rolled sync httpx client behind a
one-file-swappable interface, a ``transport`` test seam, and a strict "never log the
URL or the upstream body" discipline (V7). The upstream payload is UNTRUSTED input
(Pitfall 5 / threat T-08-scraper): every external number is converted with
``Decimal(str(x))`` at the boundary — never from a raw float (Pitfall 4) — and
range-checked, so a malformed / absurd payload RAISES and the refresh task degrades
to stale rather than poisoning the catalog.

SECURITY (T-08-ssrf): the base URL is a FIXED module constant, never built from any
argument or user input — there is no SSRF surface. This module has NO logging calls
by design; callers log only ``type(exc).__name__`` plus the source slug.

Swappability (Open Q2): the source (bonbast free-market USD/EUR sell — D-05, the
free-market rate, NOT the CBI official one) is confined to THIS file, so replacing it
with tgju / priceto.day is a one-file change that never touches the task, catalog, or
serializer.
"""
import re
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal, InvalidOperation

import httpx

from apps.assets.instruments import (
    CRYPTO_COINS,
    GOLD_INSTRUMENTS,
    crypto_symbols,
)

# FIXED source URL — a module constant, never derived from an argument (no SSRF, T-08-ssrf).
_FREEMARKET_BASE_URL = "https://bonbast.com"

# The homepage embeds a per-session token in a hidden form field; the /json endpoint
# rejects requests without it. Parsed defensively — a missing token RAISES (degrade to
# stale) rather than POSTing a blank token.
_TOKEN_RE = re.compile(r'name="param"\s+value="([A-Za-z0-9]+)"')

# bonbast quotes the free-market sell price in Toman; the catalog pivot currency is IRR
# (Rial), so multiply by ten at the ingestion boundary.
_TOMAN_TO_RIAL = Decimal("10")

# Free-market USD/EUR -> IRR sanity band (IRR per unit). A sane 2026 free-market USD is
# ~9e5 IRR; this rejects 0 / negative and absurd (> 1e9) values so a tampered/garbled
# payload can never poison "latest" (rate sanity, threat T-08-scraper Tampering).
_MIN_RATE_IRR = Decimal("1000")
_MAX_RATE_IRR = Decimal("1000000000")

# The two free-market symbols this source publishes (both -> IRR).
_SYMBOL_KEYS = (("USD", "usd1"), ("EUR", "eur1"))


@dataclass(frozen=True)
class RateResult:
    """One parsed symbol -> IRR rate. ``rate`` is already a validated ``Decimal``
    produced via ``Decimal(str(x))`` at the boundary."""

    symbol: str
    rate: Decimal
    source_timestamp: datetime | None = None


class PriceAdapter:
    """Contract every price source implements (Phase 8 FX; Phase 9 gold/crypto/tse plug
    in identically). ``fetch()`` returns a ``list[RateResult]`` or RAISES on any
    source / shape / sanity failure.

    Only ever called from the ``refresh_fx_rates`` Celery task (D-08) — NEVER from the
    request/response path.
    """

    slug: str

    def fetch(self) -> list[RateResult]:  # pragma: no cover - interface
        raise NotImplementedError


class FreeMarketFxAdapter(PriceAdapter):
    """Fragile-scraper adapter for the free-market USD/EUR -> IRR sell rate (D-05).

    A ``transport`` kwarg is the ONLY test seam (mirrors ``TelegramClient``); production
    callers never pass it. The 10s timeout means an unreachable / blocked source fails
    fast instead of hanging a prefork worker.
    """

    slug = "freemarket_fx"

    def __init__(
        self,
        timeout: float = 10.0,
        transport: httpx.BaseTransport | None = None,
    ):
        # Store the timeout/transport seam only — NOT a persistent client. The
        # client is context-managed per fetch (WR-02) so its connection pool is
        # always released; a long-lived client leaked sockets/FDs per task run.
        self._timeout = timeout
        self._transport = transport

    def fetch(self) -> list[RateResult]:
        """Fetch + defensively parse the free-market USD/EUR sell rates.

        Raises ``httpx.HTTPError`` on any transport / status failure and ``ValueError``
        on any shape mismatch, missing key, non-numeric, or out-of-sanity-range value —
        the task catches both and degrades to stale (never a partial/garbage rate).

        The httpx client is scoped to this single fetch via a context manager so its
        connection pool is always closed, even on an exception (WR-02).
        """
        with httpx.Client(
            base_url=_FREEMARKET_BASE_URL,
            timeout=self._timeout,
            transport=self._transport,
        ) as client:
            token = self._fetch_token(client)
            reply = client.post("/json", data={"param": token})
            reply.raise_for_status()
            try:
                payload = reply.json()
            except ValueError as exc:
                raise ValueError("freemarket_fx: non-JSON payload") from exc
            if not isinstance(payload, dict):
                raise ValueError("freemarket_fx: unexpected payload shape")
            return [
                RateResult(symbol, self._parse_rate(payload, key))
                for symbol, key in _SYMBOL_KEYS
            ]

    def _fetch_token(self, client: httpx.Client) -> str:
        page = client.get("/")
        page.raise_for_status()
        match = _TOKEN_RE.search(page.text)
        if match is None:
            raise ValueError("freemarket_fx: session token not found")
        return match.group(1)

    def _parse_rate(self, payload: dict, key: str) -> Decimal:
        if key not in payload:
            raise ValueError(f"freemarket_fx: missing key {key}")
        raw = payload[key]
        # Reject bool (a subclass of int) and any non str/int type before conversion.
        if isinstance(raw, bool) or not isinstance(raw, (str, int)):
            raise ValueError(f"freemarket_fx: non-numeric value for {key}")
        try:
            toman = Decimal(str(raw).replace(",", "").strip())
        except InvalidOperation as exc:
            raise ValueError(f"freemarket_fx: unparseable value for {key}") from exc
        rate = toman * _TOMAN_TO_RIAL
        if not (_MIN_RATE_IRR <= rate <= _MAX_RATE_IRR):
            raise ValueError(f"freemarket_fx: rate for {key} outside sanity range")
        return rate


def fx_adapter() -> FreeMarketFxAdapter:
    """The ONE construction seam the refresh task calls and tests monkeypatch (mirrors
    ``telegram_client()``). Keeping construction behind this factory means the concrete
    source is swapped in exactly one place (Open Q2)."""
    return FreeMarketFxAdapter()


# ---------------------------------------------------------------------------
# Gold — bonbast /json gold/coin keys, Toman ×10 (D-12 landmine, same direction as FX)
# ---------------------------------------------------------------------------

# FIXED source URL — a SEPARATE module constant even though it equals the FX host: gold
# is its OWN adapter/slug/task (D-07), so a bonbast gold-key parse/markup drift stales
# only `gold`, never `freemarket_fx`. Never derived from an argument (no SSRF, T-09-ssrf).
_BONBAST_BASE_URL = "https://bonbast.com"

# bonbast quotes gold/coin prices in Toman; the catalog pivot is IRR (Rial). PER-ADAPTER
# constant (D-12): gold is Toman → ×10. Crypto/tse are ALREADY Rial and must NOT copy this.
_GOLD_TOMAN_TO_RIAL = Decimal("10")

# Per-FAMILY sanity bands in IRR (RESEARCH Open Q4). A gram (~7e7 IRR) and a full coin
# (~7e9 IRR) differ by orders of magnitude, so a single band would be too loose — a
# garbled gram could pass as a plausible coin. Chosen by the instrument's `unit`.
_MIN_GRAM_IRR = Decimal("1000000")  # 1e6
_MAX_GRAM_IRR = Decimal("1000000000")  # 1e9
_MIN_COIN_IRR = Decimal("100000000")  # 1e8
_MAX_COIN_IRR = Decimal("100000000000")  # 1e11


class GoldAdapter(PriceAdapter):
    """Fragile-scraper adapter for the curated Iranian gold instruments (ASSET-01, D-01).

    A near-clone of ``FreeMarketFxAdapter``: same bonbast host + session-token → POST
    ``/json`` flow, same ``transport`` test seam, same context-managed client per fetch,
    same ``Decimal(str(x))`` boundary parse. The deltas are the gold source keys (from
    ``GOLD_INSTRUMENTS``), the per-FAMILY sanity band, and its own slug — the Toman ×10
    direction is IDENTICAL to FX (bonbast quotes Toman).
    """

    slug = "gold"

    def __init__(
        self,
        timeout: float = 10.0,
        transport: httpx.BaseTransport | None = None,
    ):
        self._timeout = timeout
        self._transport = transport

    def fetch(self) -> list[RateResult]:
        """Fetch + defensively parse the curated gold/coin Toman quotes → Rial ×10.

        Raises ``httpx.HTTPError`` on transport/status failure and ``ValueError`` on any
        shape mismatch, missing key, non-numeric, or out-of-family-band value — the task
        degrades to stale (never a partial/garbage rate).
        """
        with httpx.Client(
            base_url=_BONBAST_BASE_URL,
            timeout=self._timeout,
            transport=self._transport,
        ) as client:
            token = self._fetch_token(client)
            reply = client.post("/json", data={"param": token})
            reply.raise_for_status()
            try:
                payload = reply.json()
            except ValueError as exc:
                raise ValueError("gold: non-JSON payload") from exc
            if not isinstance(payload, dict):
                raise ValueError("gold: unexpected payload shape")
            return [
                RateResult(symbol, self._parse_rate(payload, meta))
                for symbol, meta in GOLD_INSTRUMENTS.items()
            ]

    def _fetch_token(self, client: httpx.Client) -> str:
        page = client.get("/")
        page.raise_for_status()
        match = _TOKEN_RE.search(page.text)
        if match is None:
            raise ValueError("gold: session token not found")
        return match.group(1)

    def _parse_rate(self, payload: dict, meta: dict) -> Decimal:
        key = meta["key"]
        if key not in payload:
            raise ValueError(f"gold: missing key {key}")
        raw = payload[key]
        if isinstance(raw, bool) or not isinstance(raw, (str, int)):
            raise ValueError(f"gold: non-numeric value for {key}")
        try:
            toman = Decimal(str(raw).replace(",", "").strip())
        except InvalidOperation as exc:
            raise ValueError(f"gold: unparseable value for {key}") from exc
        rate = toman * _GOLD_TOMAN_TO_RIAL  # Toman → Rial (×10, D-12)
        if meta["unit"] == "gram":
            lo, hi = _MIN_GRAM_IRR, _MAX_GRAM_IRR
        else:
            lo, hi = _MIN_COIN_IRR, _MAX_COIN_IRR
        if not (lo <= rate <= hi):
            raise ValueError(f"gold: rate for {key} outside {meta['unit']} sanity band")
        return rate


def gold_adapter() -> GoldAdapter:
    """The ONE construction seam the ``refresh_gold_rates`` task calls and tests
    monkeypatch (mirrors ``fx_adapter()``)."""
    return GoldAdapter()


# ---------------------------------------------------------------------------
# Crypto — Nobitex market/stats -rls pairs, ALREADY Rial → ×1 (D-12 INVERSE landmine)
# ---------------------------------------------------------------------------

# FIXED source URL — a module constant, never derived from an argument (no SSRF).
_NOBITEX_BASE_URL = "https://api.nobitex.ir"

# Nobitex -rls prices are ALREADY Rial — store ×1. NEVER multiply (RESEARCH Pitfall 1
# inverse). There is DELIBERATELY no _TOMAN_TO_RIAL here: copying the gold ×10 onto
# crypto is the inverse landmine (makes every crypto valuation 10× too high, D-12).

# Crypto -> IRR sanity band. Spans a cheap coin (USDT ~1e6 IRR) to BTC (~6e10 IRR);
# rejects 0 / negative / absurd so a tampered "latest" can never poison the catalog.
_MIN_CRYPTO_IRR = Decimal("1000")  # 1e3
_MAX_CRYPTO_IRR = Decimal("100000000000000")  # 1e14


class CryptoAdapter(PriceAdapter):
    """Fragile-scraper adapter for the curated crypto coins priced in Rial (ASSET-03,
    D-03/D-04). Nobitex ``/market/stats`` returns every requested ``-rls`` pair in ONE
    request; the price is ALREADY Rial so it is stored ×1 (the D-12 inverse landmine).
    """

    slug = "crypto"

    def __init__(
        self,
        timeout: float = 10.0,
        transport: httpx.BaseTransport | None = None,
    ):
        self._timeout = timeout
        self._transport = transport

    def fetch(self) -> list[RateResult]:
        """Fetch all curated ``-rls`` pairs in a single ``/market/stats`` call and parse
        each ``latest`` as Rial ×1.

        Raises ``httpx.HTTPError`` on transport/status failure and ``ValueError`` on any
        non-ok status, shape mismatch, missing coin, non-numeric, or out-of-band value —
        the task degrades to stale (24/7 market; ``isClosed`` is informational only).
        """
        with httpx.Client(
            base_url=_NOBITEX_BASE_URL,
            timeout=self._timeout,
            transport=self._transport,
        ) as client:
            reply = client.get(
                "/market/stats",
                params={
                    "srcCurrency": ",".join(c.lower() for c in crypto_symbols()),
                    "dstCurrency": "rls",
                },
            )
            reply.raise_for_status()
            try:
                payload = reply.json()
            except ValueError as exc:
                raise ValueError("crypto: non-JSON payload") from exc
            if not isinstance(payload, dict) or payload.get("status") != "ok":
                raise ValueError("crypto: non-ok status or unexpected payload shape")
            stats = payload.get("stats")
            if not isinstance(stats, dict):
                raise ValueError("crypto: missing stats block")
            return [
                RateResult(symbol, self._parse_rate(stats, meta["pair"]))
                for symbol, meta in CRYPTO_COINS.items()
            ]

    def _parse_rate(self, stats: dict, pair: str) -> Decimal:
        entry = stats.get(pair)
        if not isinstance(entry, dict) or "latest" not in entry:
            raise ValueError(f"crypto: missing pair {pair}")
        raw = entry["latest"]
        if isinstance(raw, bool) or not isinstance(raw, (str, int)):
            raise ValueError(f"crypto: non-numeric value for {pair}")
        try:
            # ALREADY Rial — Decimal(str(x)) boundary parse, NO ×10 multiply (D-12 inverse).
            rate = Decimal(str(raw).replace(",", "").strip())
        except InvalidOperation as exc:
            raise ValueError(f"crypto: unparseable value for {pair}") from exc
        if not (_MIN_CRYPTO_IRR <= rate <= _MAX_CRYPTO_IRR):
            raise ValueError(f"crypto: rate for {pair} outside sanity band")
        return rate


def crypto_adapter() -> CryptoAdapter:
    """The ONE construction seam the ``refresh_crypto_rates`` task calls and tests
    monkeypatch (mirrors ``fx_adapter()``)."""
    return CryptoAdapter()
