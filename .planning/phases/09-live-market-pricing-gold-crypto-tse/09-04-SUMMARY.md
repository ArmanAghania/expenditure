---
phase: 09-live-market-pricing-gold-crypto-tse
plan: 04
subsystem: backend
tags: [drf, serializer, staleness, decimal, tenant-isolation, tsetmc, d-11]

# Dependency graph
requires:
  - phase: 09-live-market-pricing-gold-crypto-tse
    plan: 01
    provides: "gold/crypto/tse kinds, catalog latest_rate/catalog_is_stale(ignore_age), instruments.py GOLD_INSTRUMENTS/CRYPTO_COINS, unscoped TseInstrument index, nullable PriceSource.display_name"
  - phase: 08-asset-foundation-manual-valuation-currency-holdings
    plan: 04
    provides: "AssetSerializer value/staleness machinery (FX_SLUG branch, _value_source_symbols, money_str), AssetViewSet(OwnedModelViewSet) + valuations @action"
provides:
  - "KIND_SLUG map generalizing the single FX_SLUG value/staleness branch to gold/crypto/tse (quantity x latest_rate(class_slug, symbol) -> IRR -> default_currency)"
  - "tse market-hours-aware staleness (ignore_age=True on the own symbol; the default_currency FX pivot stays age-based)"
  - "per-kind display metadata read-only fields display_name/unit/resolved_name — all plain str|None, NEVER a dict (matches the 09-02 string|null wire shape)"
  - "local-only tse/resolve @action (queries the TseInstrument index, no request-path external fetch — D-11) at the no-trailing-slash URL the 09-02 frontend contract expects"
  - "two-user isolation for gold/crypto/tse holdings; the shared catalog + TseInstrument index stay unscoped/visible to both"
affects: [09-05 refresh tasks, 09-06 frontend rows, 09-07 add dialog, 09-08 integration]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "kind->slug map generalizing a single hardcoded slug branch (KIND_SLUG)"
    - "(slug, symbol, ignore_age) triples as the value-source attribution unit (per-symbol staleness policy)"
    - "serializer-supplied display metadata as a plain single-language string (server never localizes; client i18n via instrument.*/coin.* keys)"
    - "explicit no-trailing-slash path() ahead of router.urls to match a locked frontend wire contract without a 301 hop"

key-files:
  created:
    - backend/apps/assets/tests/test_tse_resolve.py
  modified:
    - backend/apps/assets/serializers.py
    - backend/apps/assets/viewsets.py
    - backend/api/urls.py
    - backend/apps/assets/tests/test_assets_api.py
    - backend/apps/assets/tests/test_isolation.py

key-decisions:
  - "Generalized FX_SLUG into a KIND_SLUG map + a PRICE_KINDS tuple; _value_irr / _value_source_symbols / get_is_stale / get_last_successful_fetch_at all iterate (slug, symbol, ignore_age) triples so the same chain serves currency and the three new kinds with no shape change"
  - "tse staleness passes ignore_age=(kind=='tse') for the asset's OWN symbol only; the default_currency FX display-pivot stays FX_SLUG + age-based — a weekend last-close is not falsely stale, but an in-hours failure still is (guards run first in catalog_is_stale)"
  - "display_name/unit/resolved_name are plain str|None: tse = server company name (PriceSource.display_name || TseInstrument.name_l30), gold/crypto = locale-neutral name_en fallback (client localizes via i18n keys). NEVER an {en,fa} dict (would render [object Object] in 09-06)"
  - "Added an explicit no-trailing-slash route for tse/resolve so the LOCKED 09-02 contract (GET /api/assets/tse/resolve?q=…) resolves directly rather than via a DefaultRouter 301 redirect hop"

requirements-completed: []  # ASSET-01/03/04 stay Pending — project precedent flips phase-level ASSET reqs Complete only after the 09-08 live E2E

# Metrics
duration: ~30min
completed: 2026-07-18
---

# Phase 9 Plan 04: Serializer KIND_SLUG Value/Staleness Generalization + Local-Only tse/resolve Summary

**Generalized the Phase-8 value/staleness machinery to gold/crypto/tse via a `KIND_SLUG` map (value = quantity × latest_rate(class_slug, symbol) → IRR → default_currency), made tse staleness market-hours-aware (`ignore_age`), added per-kind display metadata as plain `str | None`, and added a strictly-local `tse/resolve` @action that never fetches externally in the request path — all proven by the 3-kind value/stale/display/resolve/isolation tests against the running stack.**

## Performance
- **Duration:** ~30 min
- **Tasks:** 2 (each TDD RED→GREEN)
- **Files:** 6 (1 created, 5 modified)

## Accomplishments
- **KIND_SLUG value resolution (D-09).** Replaced the single `FX_SLUG` `currency` branch with `KIND_SLUG = {currency:freemarket_fx, gold:gold, crypto:crypto, tse:tse}` + a `PRICE_KINDS` tuple. `_rate_to_irr` gained a `slug` arg; `_value_irr` resolves every price-kind as `quantity × latest_rate(KIND_SLUG[kind], symbol)` (gold/crypto/tse are all quoted directly in IRR), degrading to `None` (last-known-null, never a 500) on a missing rate. Verified live: gold 2 × 300000000000 = `"600000000000"`, crypto 0.5 BTC × 60000000000 = `"30000000000"`, tse 150 × 20000 = `"3000000"`; the currency path is byte-for-byte unchanged.
- **tse market-hours staleness (D-06).** `_value_source_symbols` now returns `(slug, symbol, ignore_age)` triples: the asset's OWN symbol is attributed to its own `KIND_SLUG` class with `ignore_age=(kind=='tse')`, while the non-IRR `default_currency` FX display-pivot stays `(FX_SLUG, ccy, False)` (age-based). `get_is_stale`/`get_last_successful_fetch_at` unpack the triples. An aged-but-in-hours-ok tse close is **not** stale; an in-hours **failed** tse attempt **is** stale (the missing/failed guards run before the age axis); a stale gold/crypto/tse rate still returns the last-known value (ASSET-06).
- **Per-kind display metadata (UI-SPEC §1b), plain `str | None`.** Added `display_name`, `unit`, `resolved_name` read-only `SerializerMethodField`s. tse `display_name`/`resolved_name` = the server company name (`PriceSource.display_name` else the local `TseInstrument.name_l30`); gold/crypto `display_name` = the locale-neutral `GOLD_INSTRUMENTS`/`CRYPTO_COINS` `name_en` fallback (rows localize client-side via the `instrument.*`/`coin.*` i18n keys). `unit` = gram/coin (gold), coin symbol (crypto), `"share"` (tse). All three are proven to be a plain string (or None) — **never** a bilingual dict (would render `[object Object]` in 09-06). currency/manual return None on all three.
- **Create invariants extended.** The currency `symbol`-required guard and the blank-name-defaults-to-symbol behavior now cover all `PRICE_KINDS` (a gold/crypto/tse create without a symbol → 400; a blank name defaults to the symbol).
- **Local-only tse/resolve @action (D-11 / Pitfall 4).** Added `resolve` (`detail=False`, GET, `url_path="tse/resolve"`) to `AssetViewSet` — it queries **only** the local `TseInstrument` index (`ticker_l18` exact match): a hit → `{ins_code, name}`, a blank query or a miss → 400. The request path constructs **no** external HTTP client (grep `httpx|requests\.`=0). Registered an explicit no-trailing-slash `path()` ahead of `router.urls` so the LOCKED 09-02 contract (`GET /api/assets/tse/resolve?q=…`) resolves directly (no 301 hop).
- **Isolation for the new kinds.** Parametrized cross-owner cases prove alice's gold/crypto/tse holdings are absent from bob's list and a cross-owner detail GET/PATCH/DELETE → 404; the shared `TseInstrument` index resolves identically for both users (unscoped public market data).

## Task Commits
Each task was TDD (RED test commit → GREEN implementation commit):
1. **Task 1 (RED):** gold/crypto/tse value + ignore_age staleness + display-metadata tests — `0fb2869` (test)
2. **Task 1 (GREEN):** KIND_SLUG value/staleness + display metadata + extended validate() — `70fc4b6` (feat)
3. **Task 2 (RED):** tse/resolve local-only + price-kind isolation tests — `1431980` (test)
4. **Task 2 (GREEN):** resolve @action (local-only) + explicit no-slash route — `a23fd72` (feat)

**Plan metadata:** (this commit) `docs(09-04)`

## Files Created/Modified
- `backend/apps/assets/serializers.py` — KIND_SLUG map + PRICE_KINDS; `_rate_to_irr(slug)`; `_value_irr` price-kind branch; `_value_source_symbols` returns (slug, symbol, ignore_age) triples; `get_is_stale`/`get_last_successful_fetch_at` unpack triples; `display_name`/`unit`/`resolved_name` method fields + Meta.fields; validate() extends the symbol-required + name-default guards to all price-kinds
- `backend/apps/assets/viewsets.py` — `resolve` @action (local-only TseInstrument lookup, no external fetch)
- `backend/api/urls.py` — explicit no-trailing-slash `assets/tse/resolve` route ahead of router.urls
- `backend/apps/assets/tests/test_assets_api.py` — `TestPriceKindValueResolution` (13 cases: 3-kind value, ignore_age not-stale/in-hours-failure-stale, last-known-on-stale, never-fetched-null, display metadata plain-string, currency metadata None, symbol-required, name-default)
- `backend/apps/assets/tests/test_tse_resolve.py` (NEW) — hit/miss/blank/auth/local-only
- `backend/apps/assets/tests/test_isolation.py` — `TestPriceKindIsolation` (parametrized list-scoping + cross-owner 404 for gold/crypto/tse + shared-index visibility)

## Value / Staleness / display_name Proof
- **Value:** gold `2 × 300000000000 = "600000000000"`, crypto `0.5 × 60000000000 = "30000000000"`, tse `150 × 20000 = "3000000"` — all resolved server-side via `KIND_SLUG[kind]`, returned as plain decimal strings; the currency path unchanged (`5000 × 900000 = "4500000000"` still passes).
- **Staleness:** aged in-hours-ok tse close → `is_stale=False` (ignore_age); in-hours-failed tse → `is_stale=True`; stale gold → last-known value still returned; the non-IRR default_currency FX pivot stays age-based for all kinds.
- **display_name shape:** gold `"Emami coin"` / crypto `"Bitcoin"` (name_en fallback), tse `"فولاد مبارکه اصفهان"` (server company name) — each asserted `isinstance(str)` AND `not isinstance(dict)`; currency/manual → None.
- **Local resolve:** hit returns `{ins_code, name}` with NO transport mocked anywhere (a real fetch would fail in the sandbox — the pass is itself the local-only proof); `grep -Ec 'httpx|requests\.' viewsets.py = 0`.

## Deviations from Plan
### Auto-fixed Issues

**1. [Rule 3 - Blocking] Explicit no-trailing-slash route for tse/resolve**
- **Found during:** Task 2 (GREEN) — the DefaultRouter emits `/api/assets/tse/resolve/` (trailing slash) and a GET to the LOCKED 09-02 frontend URL `/api/assets/tse/resolve` (no slash) returned a 301 redirect, failing the tests and adding a redirect hop in production.
- **Fix:** Added an explicit `path("assets/tse/resolve", AssetViewSet.as_view({"get": "resolve"}), ...)` ahead of `router.urls` so the locked no-slash contract resolves directly. The router's slash variant remains (harmless).
- **Files modified:** `backend/api/urls.py`
- **Commit:** `a23fd72`

**2. [Rule 1 - Grep hygiene] Reworded a docstring so the no-external-fetch gate counts only real code**
- **Found during:** Task 2 verification — the resolve docstring mentioned "httpx client" in prose, so `grep -Ec 'httpx|requests\.'` returned 1 instead of the required 0.
- **Fix:** Reworded to "external HTTP client" (zero behavior change) — the request path genuinely constructs no external client. Same grep-from-prose hygiene class documented across Phases 3/6/7/08-*/09-03.
- **Files modified:** `backend/apps/assets/viewsets.py`
- **Commit:** `a23fd72`

## Issues Encountered
None beyond the two deviations above.

## Verification
- `pytest apps/assets/tests/test_assets_api.py apps/assets/tests/test_tse_resolve.py apps/assets/tests/test_isolation.py` green.
- Full backend suite **457 passed** (was 434 at 09-03; +23 — 13 value/stale/display + 5 resolve + 5 isolation, net of the parametrization), no regressions.
- Acceptance greps: `KIND_SLUG`=5 (≥3), `ignore_age`=5 / `obj.kind == "tse"`=4 (≥1), display fields=15 (≥3), `tse/resolve` in viewsets=1, `detail=False`=1, `TseInstrument` in viewsets=3, `httpx|requests\.` in viewsets=**0**, `gold|crypto|tse` in test_isolation=10 (≥3). display fields present in Meta.fields and all return plain `str | None` (manual read confirmed).

## Localization Strategy (LOCKED)
- **tse** `display_name`/`resolved_name` = the server-supplied Persian company name (a proper noun, single-language by nature) from `PriceSource.display_name` or the local `TseInstrument.name_l30`.
- **gold/crypto** `display_name` = an English `name_en` fallback ONLY; the rows localize client-side via the 09-02 `instrument.*`/`coin.*` i18n keys. The server never localizes and never emits an `{en,fa}` object — matching the 09-02 `string | null` wire shape so 09-06 renders a plain label.

## Requirements
ASSET-01 / ASSET-03 / ASSET-04 remain **Pending** in REQUIREMENTS.md. This plan supplies their value/staleness/display/resolve HTTP surface, but the documented project precedent flips phase-level ASSET requirements to Complete only after the final-plan live E2E (09-08).

## Next Phase Readiness
- 09-05 (refresh tasks + sync_tse_instruments + beat entries) can proceed — it populates the catalog rows + `PriceSource.display_name` + the `TseInstrument` index this serializer reads.
- 09-06 (AssetsPage rows) and 09-07 (AddAssetDialog) build directly against the display metadata + resolve contract shipped here (already mocked in 09-02).

## Self-Check: PASSED
All created/modified files present on disk (serializers.py, viewsets.py, api/urls.py, test_tse_resolve.py, 09-04-SUMMARY.md); all four task commits (0fb2869, 70fc4b6, 1431980, a23fd72) exist in git history.

---
*Phase: 09-live-market-pricing-gold-crypto-tse*
*Completed: 2026-07-18*
