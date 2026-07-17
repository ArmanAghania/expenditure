---
phase: 09-live-market-pricing-gold-crypto-tse
plan: 03
subsystem: backend
tags: [django, adapters, httpx, scraper, decimal, toman-rial, bonbast, nobitex, tsetmc, ssrf, tdd]

# Dependency graph
requires:
  - phase: 08-asset-foundation-manual-valuation-currency-holdings
    provides: PriceAdapter interface + FreeMarketFxAdapter fragile-scraper reference (bonbast token→/json, transport seam, Decimal(str(x)) boundary, sanity band, degrade-to-stale), RateResult dataclass
  - phase: 09-live-market-pricing-gold-crypto-tse
    plan: 01
    provides: instruments.py GOLD_INSTRUMENTS/CRYPTO_COINS constants + gold_symbols()/crypto_symbols(); widened 32-char symbol column (insCode-capable); catalog_is_stale(ignore_age)
provides:
  - "GoldAdapter (slug=gold) — bonbast /json gold/coin keys, Toman→Rial ×10 (D-12), per-family gram vs coin sanity bands + gold_adapter() factory"
  - "CryptoAdapter (slug=crypto) — Nobitex /market/stats -rls pairs in ONE request, stored Rial ×1 (D-12 inverse landmine, NO ×10) + crypto_adapter() factory"
  - "TseAdapter (slug=tse) — TSETMC GetClosingPriceInfo (pDrCotVal/pClosing) Rial ×1, browser User-Agent (403-retryable), + search(q) resolve seam + tse_adapter() factory"
  - "Three dedicated Rial-normalization pins (gold ×10 / crypto ×1 with explicit != ×10 / tse ×1 != ×10) — the D-12 landmine locked BOTH ways"
affects: [09-05 refresh tasks (call the factories), 09-04 serializer (KIND_SLUG value resolution), 09-08 integration]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Per-adapter Toman/Rial multiplier CONSTANT (gold ×10 / crypto ×1 / tse ×1) — never a shared blanket multiplier (D-12 both-ways)"
    - "Per-FAMILY sanity band selected by instrument unit (gram vs coin) so a garbled gram can't pass as a plausible coin"
    - "Browser User-Agent module constant + per-fetch client header for a 403-prone source; 403 propagates as httpx.HTTPError (retryable → degrade-to-stale)"
    - "A resolve/search() method co-located on the price adapter but used ONLY by the daily sync task, never the request path (D-11)"

key-files:
  created:
    - backend/apps/assets/tests/test_gold_adapter.py
    - backend/apps/assets/tests/test_crypto_adapter.py
    - backend/apps/assets/tests/test_tse_adapter.py
  modified:
    - backend/apps/assets/adapters.py

key-decisions:
  - "_BONBAST_BASE_URL is a SEPARATE constant from the FX _FREEMARKET_BASE_URL even though the host is identical — gold is its own adapter/slug/task (D-07), so a bonbast gold-key parse drift stales only `gold`"
  - "CryptoAdapter has DELIBERATELY no _TOMAN_TO_RIAL — Nobitex -rls is already Rial; a comment + the `!= 600000000000` test pin guard the inverse landmine (D-12)"
  - "TseAdapter.fetch(ins_codes) takes the insCode set as an argument (the task passes owner-held tse symbols, 09-05); search() is the sync-only resolve seam, kept off the request path (D-11)"
  - "Per-family gold bands: gram 1e6–1e9 IRR, coin 1e8–1e11 IRR (RESEARCH Open Q4); crypto 1e3–1e14 IRR (USDT..BTC span); tse 1e2–1e13 IRR"

patterns-established:
  - "Each new fragile-scraper adapter is a copy-and-adapt of FreeMarketFxAdapter: fixed-constant base URL (no SSRF), transport-only test seam, context-managed httpx.Client per fetch, Decimal(str(x)) boundary parse, sanity band, RAISE→degrade-to-stale, no logging (V7)"
  - "The Rial-normalization test is the single highest-value assertion per adapter — pin the stored Rial value against a known source quote with an explicit inverse assert"

requirements-completed: []  # ASSET-01/03/04 stay Pending — project precedent flips phase-level ASSET reqs Complete only after the 09-08 live E2E

# Metrics
duration: ~20min
completed: 2026-07-18
---

# Phase 9 Plan 03: Fragile-Scraper Adapters (Gold / Crypto / TSE) Summary

**Three net-new `PriceAdapter` subclasses cloned from `FreeMarketFxAdapter` — `GoldAdapter` (bonbast /json, Toman→Rial ×10), `CryptoAdapter` (Nobitex -rls, Rial ×1), `TseAdapter` (TSETMC GetClosingPriceInfo, Rial ×1, browser UA + `search()`) — each with a fixed-constant base URL (no SSRF), a transport test seam, defensive `Decimal(str(x))` parsing that raises to degrade-to-stale, and a factory. The D-12 ×10 landmine is pinned BOTH ways: gold ×10, crypto/tse ×1 with explicit `!= ×10` asserts.**

## Performance
- **Duration:** ~20 min
- **Started:** 2026-07-18
- **Completed:** 2026-07-18
- **Tasks:** 3 (each TDD RED→GREEN)
- **Files:** 4 (3 test files created, adapters.py modified)

## Accomplishments
- **GoldAdapter** (`slug="gold"`): a near-clone of `FreeMarketFxAdapter` — same bonbast session-token → `POST /json` flow, same `transport` seam and context-managed client, iterating `GOLD_INSTRUMENTS` source keys. `_GOLD_TOMAN_TO_RIAL = Decimal("10")` (per-adapter, D-12) with per-FAMILY sanity bands (gram 1e6–1e9 vs coin 1e8–1e11 IRR, selected by the instrument's `unit`) so a garbled gram can't pass as a plausible coin. Its base URL is a SEPARATE `_BONBAST_BASE_URL` constant (own slug/task isolation, D-07). `gold_adapter()` factory.
- **CryptoAdapter** (`slug="crypto"`): fetches every curated `-rls` pair in ONE `GET /market/stats` request (comma-joined `srcCurrency`, `dstCurrency=rls`), guards `status == "ok"` + a `stats` dict, reads each `stats[pair]["latest"]`, parses with `Decimal(str(x))` and stores it **×1 — the D-12 inverse landmine** (an explicit comment marks the deliberate absence of a multiplier; `isClosed` is informational only). Per-coin sanity band 1e3–1e14 IRR. `crypto_adapter()` factory.
- **TseAdapter** (`slug="tse"`): `fetch(ins_codes)` loops each insCode → `GET /api/ClosingPrice/GetClosingPriceInfo/{insCode}`, prefers `pDrCotVal` (last trade) when > 0 else `pClosing` (close), parsed Rial **×1**; every request carries a browser-like `_TSE_UA` (403 mitigation) and a 403 propagates as `httpx.HTTPError` (retryable → degrade-to-stale). `search(q)` parses `GetInstrumentSearch` → `[{ins_code, ticker, name}]` (tolerant camel/Pascal key casing), used ONLY by the daily `sync_tse_instruments` task, never the request path (D-11). `tse_adapter()` factory.
- **The D-12 landmine pinned BOTH ways** (the phase's single highest-value assertion set):
  - gold: `7,000,000 Toman → Decimal("70000000")` Rial, `!= Decimal("7000000")` (not ×1 / 10× low)
  - crypto: `60,000,000,000` Rial stays `Decimal("60000000000")`, `!= Decimal("600000000000")` (not ×10 / 10× high)
  - tse: `pDrCotVal 25000 → Decimal("25000")` Rial, `!= Decimal("250000")` (not ×10)
- Every adapter: FIXED module-constant base URL (grep-verified, no SSRF), transport-only test seam, context-managed `httpx.Client` per fetch, `Decimal(str(x))` boundary parse (no float anywhere), per-symbol/per-family sanity band, RAISE on any shape/miss/absurd, and NO logging of URL/body (V7).

## Task Commits
Each task was TDD (RED test commit → GREEN implementation commit):
1. **Task 1 (RED): GoldAdapter tests** — `ade0cdb` (test)
2. **Task 1 (GREEN): GoldAdapter + gold_adapter() (bonbast Toman×10, per-family bands)** — `0703c9a` (feat)
3. **Task 2 (RED): CryptoAdapter tests** — `632fb77` (test)
4. **Task 2 (GREEN): CryptoAdapter + crypto_adapter() (Nobitex -rls Rial×1 inverse-landmine)** — `1a40293` (feat)
5. **Task 3 (RED): TseAdapter tests** — `d6c7d6c` (test)
6. **Task 3 (GREEN): TseAdapter + tse_adapter() (TSETMC Rial×1, browser UA + search)** — `1f8cca7` (feat)

**Plan metadata:** (this commit) `docs(09-03)`

## Files Created/Modified
- `backend/apps/assets/adapters.py` — +GoldAdapter/CryptoAdapter/TseAdapter (fragile scrapers, per-adapter ×10/×1 constant) + gold_adapter()/crypto_adapter()/tse_adapter() factories
- `backend/apps/assets/tests/test_gold_adapter.py` — gold ×10 Rial-normalization pin + missing-key/absurd raises + base_url constant + factory (6 tests)
- `backend/apps/assets/tests/test_crypto_adapter.py` — crypto ×1 inverse-landmine pin (== AND != ×10) + missing-coin/bad-status/absurd raises + http-error + base_url + factory (7 tests)
- `backend/apps/assets/tests/test_tse_adapter.py` — tse Rial ×1 pin + pClosing fallback + User-Agent + 403-retryable + search parse + base_url + factory (8 tests)

## Decisions Made
- `_BONBAST_BASE_URL` is a separate constant from the FX host constant — identical value, deliberate duplication so gold's parse/health is isolated from `freemarket_fx` (D-07).
- CryptoAdapter carries no multiplier by design (comment + `!= ×10` test guard) — copying the gold ×10 onto `-rls` is the inverse landmine that makes crypto 10× too high.
- `TseAdapter.fetch(ins_codes)` takes the insCode set as an argument; 09-05 passes the distinct owner-held `PriceSource.symbol` values under `slug="tse"`. `search()` lives on the adapter but is a sync-only resolve seam (D-11 keeps it off the request path).

## Deviations from Plan
None — plan executed exactly as written. All acceptance greps and the three Rial-normalization pins pass on the first GREEN run of each task.

## Issues Encountered
None.

## Verification
- `pytest apps/assets/tests/test_gold_adapter.py apps/assets/tests/test_crypto_adapter.py apps/assets/tests/test_tse_adapter.py -x` → **21 passed** (6 + 7 + 8), all mocked via `httpx.MockTransport` (no live network).
- Full `apps/assets` suite → **84 passed**; full backend suite → **434 passed** (was 413 at 09-01; 09-02 was frontend-only; +21 here), no regressions.
- Acceptance greps: `class GoldAdapter`/`CryptoAdapter`/`TseAdapter` = 1 each; `gold_adapter`/`crypto_adapter`/`tse_adapter` = 1 each; `Decimal("10")` ≥ 2 (FX + gold); NO `* Decimal("10")`/`_TOMAN` inside the CryptoAdapter or TseAdapter body (awk-scoped = 0); `api.nobitex.ir` = 1, `cdn.tsetmc.com` present, `User-Agent` present, `def search` = 1; `Decimal(float|float(` = 0.

## Requirements
ASSET-01 / ASSET-03 / ASSET-04 remain **Pending** in REQUIREMENTS.md. This plan ships the net-new fetch/parse code for all three, but the documented project precedent (Phases 2–8) flips phase-level ASSET requirements to Complete only after the final-plan live E2E — here 09-08.

## Next Phase Readiness
- 09-04 (serializer KIND_SLUG value/staleness + display metadata + local-only tse/resolve @action) is Wave 2 alongside this plan — independent of the adapters.
- 09-05 refresh tasks call `gold_adapter()`/`crypto_adapter()`/`tse_adapter()` and monkeypatch them in tests; `TseAdapter.search()` backs `sync_tse_instruments`. All three factories + the `search()` seam are in place.

## Self-Check: PASSED
All created/modified files present on disk; all six task commits (ade0cdb, 0703c9a, 632fb77, 1a40293, d6c7d6c, 1f8cca7) exist in git history; 434 backend tests green.

---
*Phase: 09-live-market-pricing-gold-crypto-tse*
*Completed: 2026-07-18*
