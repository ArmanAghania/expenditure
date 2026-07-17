---
phase: 09-live-market-pricing-gold-crypto-tse
plan: 01
subsystem: database
tags: [django, migration, postgres, decimal, tsetmc, staleness, celery-catalog]

# Dependency graph
requires:
  - phase: 08-asset-foundation-manual-valuation-currency-holdings
    provides: generic Asset(kind/symbol/quantity/cost_basis), unscoped PriceSource/FxRateSnapshot catalog, catalog service (upsert_rate/latest_rate/catalog_is_stale), pricing queue
provides:
  - "ASSET_KIND_CHOICES extended with gold/crypto/tse (constant-list, no shape change)"
  - "symbol columns widened 12->32 on PriceSource/FxRateSnapshot/Asset (17-digit TSETMC insCode fits, no truncation)"
  - "nullable PriceSource.display_name (resolved tse company / gold instrument name — consumed by 09-04 serializer)"
  - "unscoped TseInstrument local index (ins_code/ticker_l18/name_l30) — the request-path resolve @action queries THIS table only (D-11)"
  - "instruments.py curated GOLD_INSTRUMENTS + CRYPTO_COINS constants (bilingual name + unit + source key)"
  - "catalog_is_stale(ignore_age=…) market-hours-aware axis for the tse class (D-06)"
  - "0002 migration applied to the live dev DB"
affects: [09-03 adapters, 09-04 serializer/resolve, 09-05 refresh tasks, 09-06 frontend rows, 09-08 integration]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Curated constant-not-a-table for instrument/coin metadata (mirrors CURRENCY_CHOICES)"
    - "Unscoped shared-index model (TseInstrument) as the sanctioned OwnedModel exception (mirrors PriceSource)"
    - "Keyword-flag policy axis on a service predicate (ignore_age) instead of a per-slug branch"

key-files:
  created:
    - backend/apps/assets/instruments.py
    - backend/apps/assets/migrations/0002_gold_crypto_tse.py
  modified:
    - backend/apps/assets/models.py
    - backend/apps/assets/catalog.py
    - backend/apps/assets/admin.py
    - backend/apps/assets/tests/conftest.py
    - backend/apps/assets/tests/test_models.py
    - backend/apps/assets/tests/test_staleness.py

key-decisions:
  - "Widen the three symbol columns to 32 (not add a separate insCode field) — one additive AlterField keeps the generic holding shape and lets a tse holding store its insCode in the existing symbol column"
  - "TseInstrument is a plain models.Model (NOT OwnedModel) — public market metadata only, the deliberate shared-index exception; verified by test assertion + acceptance grep"
  - "ignore_age drops ONLY the age axis; the missing/never-fetched/failed guards run FIRST so an in-hours failure still marks a tse source stale (D-06)"

patterns-established:
  - "Constant curated instrument/coin lists in instruments.py — a new coin/instrument is a one-line addition, never a migration"
  - "catalog_is_stale(ignore_age=False) default is byte-for-byte the existing FX behavior — new axis is opt-in per caller"

requirements-completed: []  # ASSET-01/03/04 stay Pending — project precedent flips phase-level ASSET reqs Complete only after the 09-08 live E2E

# Metrics
duration: ~20min
completed: 2026-07-18
---

# Phase 9 Plan 01: Backend Schema + Constant Foundation Summary

**Gold/crypto/tse asset kinds, insCode-capable 32-wide symbol columns, an unscoped TseInstrument local index, curated GOLD_INSTRUMENTS/CRYPTO_COINS constants, and a market-hours-aware `catalog_is_stale(ignore_age)` axis — migration generated and applied live.**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-07-18
- **Completed:** 2026-07-18
- **Tasks:** 2 (each TDD RED→GREEN)
- **Files modified:** 8 (2 created, 6 modified)

## Accomplishments
- Added gold/crypto/tse to `ASSET_KIND_CHOICES` (constant-list addition, no shape change to the generic holding).
- Widened `symbol` 12→32 on `PriceSource`, `FxRateSnapshot`, and `Asset` so a 17-digit TSETMC insCode round-trips byte-identical (no truncation / DataError) — confirmed live in Postgres (`character_maximum_length = 32` on all three columns).
- Added the unscoped `TseInstrument` local index (`ins_code` unique / `ticker_l18` indexed / `name_l30`) — a plain `models.Model`, verified NOT `OwnedModel`; the request-path resolve @action (09-04) queries this table only (D-11).
- Added nullable `PriceSource.display_name` (Open Q2) — homes the resolved tse company / gold instrument name for the 09-04 serializer.
- Created `instruments.py` with curated `GOLD_INSTRUMENTS` (5 entries: gold18k/coin_emami/coin_bahar/coin_half/coin_quarter, each source key + gram/coin unit + bilingual name) and `CRYPTO_COINS` (BTC/ETH/USDT `-rls` pairs + bilingual name) + `gold_symbols()`/`crypto_symbols()` helpers.
- Extended `catalog_is_stale` with keyword-only `ignore_age` (D-06): the market-hours axis for tse drops the age comparison while keeping the missing/never-fetched/failed guards — no regression to existing FX callers.
- Registered `TseInstrument` in admin (unscoped plain `ModelAdmin`, ticker/insCode/name search).
- Generated `0002_gold_crypto_tse.py` and **applied it to the live dev DB**; `makemigrations --check` reports no pending changes.

## Task Commits

Each task was TDD (RED test commit → GREEN implementation commit):

1. **Task 1 (RED): insCode-width / new-kinds / TseInstrument model tests** - `c62a3aa` (test)
2. **Task 1 (GREEN): kinds + widened symbol + TseInstrument + instruments.py + migration + fixtures** - `ec917a2` (feat)
3. **Task 2 (RED): tse ignore_age market-hours staleness tests** - `9ed61cb` (test)
4. **Task 2 (GREEN): catalog_is_stale(ignore_age) axis + TseInstrument admin** - `183a497` (feat)

**Plan metadata:** (this commit) `docs(09-01)`

## Files Created/Modified
- `backend/apps/assets/models.py` - gold/crypto/tse kinds, widened symbol (32) on three columns, nullable PriceSource.display_name, unscoped TseInstrument index
- `backend/apps/assets/instruments.py` - curated GOLD_INSTRUMENTS + CRYPTO_COINS constants + symbol helpers
- `backend/apps/assets/migrations/0002_gold_crypto_tse.py` - schema migration (applied live)
- `backend/apps/assets/catalog.py` - catalog_is_stale gains keyword-only ignore_age (market-hours axis)
- `backend/apps/assets/admin.py` - TseInstrument unscoped admin registration
- `backend/apps/assets/tests/conftest.py` - gold_source/crypto_source/tse_source/tse_instrument fixtures
- `backend/apps/assets/tests/test_models.py` - new-kinds, insCode-width, TseInstrument tests
- `backend/apps/assets/tests/test_staleness.py` - four tse ignore_age cases + no-regression case

## Decisions Made
- Widened the existing `symbol` columns rather than adding a dedicated insCode field — a single additive migration, keeps the generic holding shape, and a tse holding stores its insCode in `symbol` exactly as currency holdings store "USD".
- `TseInstrument` is deliberately unscoped (plain `models.Model`) — it holds only public market metadata; pinned by both a runtime `issubclass(...)` test assertion and the acceptance grep.
- `ignore_age` is a keyword flag on the predicate (default False), not a per-slug branch inside `catalog_is_stale` — the existing FX display-pivot callers are byte-for-byte unchanged and the tse callers opt in explicitly (09-04 will pass `ignore_age=(kind=="tse")`).

## Deviations from Plan
None - plan executed exactly as written. The migration retained its generated name `0002_gold_crypto_tse.py` (no rename needed).

## Issues Encountered
None.

## Live DB Confirmation
- `migrate assets` → `Applying assets.0002_gold_crypto_tse... OK`; `manage.py check` clean; `makemigrations --check --dry-run` → "No changes detected".
- Postgres introspection confirmed: `assets_pricesource.symbol=32` + `display_name=200`, `assets_asset.symbol=32`, `assets_fxratesnapshot.symbol=32`, and `to_regclass('public.assets_tseinstrument')` returns the table (new index table exists).
- Full backend suite green: **413 passed** (was 395 at 08-04; +18 here — 5 model + 4 staleness net-new plus existing).

## Requirements
ASSET-01 / ASSET-03 / ASSET-04 remain **Pending** in REQUIREMENTS.md. This plan lays their backend schema/constant foundation, but the documented project precedent (Phases 2–8) flips phase-level ASSET requirements to Complete only after the final-plan live E2E — here 09-08.

## Next Phase Readiness
- 09-02 (frontend foundation) is independent and can proceed in parallel (same wave).
- 09-03 adapters consume `instruments.py` (GOLD_INSTRUMENTS/CRYPTO_COINS symbol sets); 09-04 consumes `display_name`, `catalog_is_stale(ignore_age=…)`, and `TseInstrument`; 09-05 refresh tasks iterate the curated symbol sets. All foundations are in place and migrated.

## Self-Check: PASSED
All created/modified files present on disk; all four task commits (c62a3aa, ec917a2, 9ed61cb, 183a497) exist in git history.

---
*Phase: 09-live-market-pricing-gold-crypto-tse*
*Completed: 2026-07-18*
