# Phase 9: Live Market Pricing — Gold, Crypto & TSE - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-17
**Phase:** 9-live-market-pricing-gold-crypto-tse
**Areas discussed:** Gold forms & units, Crypto price path & coins, Refresh cadence & failure isolation (بورس ticker/market-hours not selected — resolved with defaults consistent with the cadence choice)

---

## Fork 1 — Gold: forms & units

| Option | Description | Selected |
|--------|-------------|----------|
| Curated Iranian set, natural units | 18k gram + Emami/Bahar/½/¼ coins; pick type on add; quantity in grams or coin-count; each = its own symbol priced in IRR | ✓ |
| 18k gram only | One symbol, quantity in grams | |
| Free symbol entry | Type any gold label | |

**User's choice:** Curated Iranian set, natural units. → D-01/D-02.

---

## Fork 2 — Crypto: price path & coins

| Option | Description | Selected |
|--------|-------------|----------|
| Toman via Iranian exchange, curated coins | Nobitex-style Toman/IRR direct → one symbol→IRR axis, one staleness axis, matches local reality; curated BTC/ETH/USDT/majors | ✓ |
| USD global + FX convert | Coingecko/Binance USD then FX-convert (double-staleness) | |
| Free symbol entry | Type any coin ticker | |

**User's choice:** Toman via Iranian exchange, curated coins. → D-03/D-04. (USDT doubles as a dollar proxy.)

---

## Fork 3 — Refresh cadence & per-source failure isolation

| Option | Description | Selected |
|--------|-------------|----------|
| Per-class cadence + per-holding badge | Independent per-source tasks; crypto ~5–15min 24/7, gold ~hourly, بورس market-hours only; existing StalePriceBadge is the surface; isolation structural | ✓ |
| Add a per-source health surface | + an app-level 'source unavailable' indicator | |
| Uniform cadence, keep it simple | One shared cadence, no market-hours special-casing | |

**User's choice:** Per-class cadence + per-holding badge. → D-07/D-08.

---

## Fork 4 — بورس ticker & market hours (NOT selected — resolved with defaults)

Resolved consistently with the cadence choice (بورس refreshes only during market hours):
- **D-05:** Persian-ticker identity (فولاد, خودرو…), resolved/validated → TSETMC instrument id at add-time (not a hardcoded watchlist, not fully free-form).
- **D-06:** Market-hours-aware staleness — "no fresh price outside trading hours" is NORMAL, not a failure; a بورس holding is stale only when an in-trading-hours refresh failed.

---

## Cross-cutting landmine captured

- **D-12 (Toman vs Rial ×10):** app stores IRR (Rial), Iranian sources quote Toman — every adapter must normalize ×10 before storing, test-pinned. Flagged as the most likely silent bug.

---

## Deferred ideas raised

- App-level per-source health surface — declined for Phase 9.
- USD-global crypto path — rejected in favor of Toman-direct.
- More coins/gold instruments — trivial future additions.
- Net-worth aggregation/trend → Phase 10.
