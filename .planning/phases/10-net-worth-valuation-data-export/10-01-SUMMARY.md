---
phase: 10-net-worth-valuation-data-export
plan: 01
subsystem: api
tags: [django, drf, decimal, valuation, fx-rates, migration, append-only-log, tdd]

# Dependency graph
requires:
  - phase: 08-manual-assets
    provides: AssetSerializer value/staleness chain, ValuationSnapshot, money_str, catalog.latest_rate
  - phase: 09-live-market-pricing
    provides: KIND_SLUG map, FxRateSnapshot append-only history, PriceSource health rows, tse ignore_age
provides:
  - "apps/assets/valuation.py — PURE, as_of-aware valuation functions (value_irr/pivot_irr_to/rate_as_of/value_source_triples/quantity_as_of/valuation_as_of/money_str) reused by AssetSerializer (as_of=None) and, next, apps/reporting"
  - "rate_as_of(symbol, slug, D): the Pitfall-2 as-of FX read (fetched_at__date__lte=D newest-first) — a past point never reads today's rate"
  - "AssetQuantitySnapshot — append-only dated holding-quantity log (D-04) making a past-date quantity reconstructable"
  - "AssetSerializer write path: appends a quantity snapshot on price-kind create + on any quantity edit"
affects: [10-03 net_worth aggregator, 10-04 trend reconstruction, reporting, net-worth]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Extract-in-place: lift a serializer's subtle logic verbatim into a pure as_of-parameterized module; the serializer delegates with as_of=None; a parity test + the existing suite are the zero-behavior-change gate"
    - "As-of historical read: FxRateSnapshot.filter(fetched_at__date__lte=D).order_by('-fetched_at','-id').first() — snapshot-at-write / Pitfall 2"
    - "Append-only quantity log mirroring ValuationSnapshot (OwnedModel + dated snapshot + RunPython backfill)"

key-files:
  created:
    - backend/apps/assets/valuation.py
    - backend/apps/assets/migrations/0003_asset_quantity_snapshot.py
    - backend/apps/assets/tests/test_valuation_module.py
    - backend/apps/assets/tests/test_quantity_snapshot.py
  modified:
    - backend/apps/assets/serializers.py
    - backend/apps/assets/models.py

key-decisions:
  - "value_source_triples / staleness is as_of-NONE only — staleness is a current-health concept the reporting aggregate reuses for the CURRENT total's is_stale (10-03), not reconstructed per historical point"
  - "quantity_as_of falls back to current Asset.quantity when there is no log point on/before D (D-05 pre-boundary approximation), never blanks"
  - "NETW-01/02 stay Pending — this plan is foundation only; the phase-level reqs flip Complete after the net-worth aggregate/endpoint + UI ship (10-03/10-04/10-07)"

patterns-established:
  - "Pure valuation module: apps/reporting must call ONE code path (valuation.value_irr(asset, as_of)) for current + historical — never a second copy that could diverge"
  - "Zero-behavior-change extraction gated by a parity test asserting module output == live serializer output for every asset kind"

requirements-completed: []

# Metrics
duration: ~40min
completed: 2026-07-18
---

# Phase 10 Plan 01: Assets Valuation Extraction + Quantity Log Summary

**Extracted the assets value/staleness chain into a pure, as_of-aware `apps/assets/valuation.py` (AssetSerializer delegates with zero behavior change) and added the append-only `AssetQuantitySnapshot` so a past-date holding quantity is reconstructable — the central refactor the net-worth aggregate + trend (10-03/10-04) build on.**

## Performance

- **Duration:** ~40 min
- **Completed:** 2026-07-18
- **Tasks:** 2 (both TDD: RED → GREEN)
- **Files modified:** 6 (4 created, 2 modified)

## Accomplishments
- `apps/assets/valuation.py`: the FX_SLUG/KIND_SLUG/PRICE_KINDS/MONEY_QUANTUM/money_str constants + the value chain (`value_irr`/`pivot_irr_to`/`value_source_triples`/`rate_as_of`/`valuation_as_of`/`quantity_as_of`) LIFTED verbatim from `AssetSerializer` into pure, `as_of`-parameterized functions.
- `AssetSerializer` re-imports those names and delegates its method fields (`_value_irr`/`_pivot_to_default`/`_value_source_symbols`/`_rate_to_irr`) with `as_of=None` — a byte-for-byte behavior-preserving extraction.
- `rate_as_of(symbol, slug, D)`: the one new piece of logic — the Pitfall-2 as-of FX read (`fetched_at__date__lte=D` newest-first), so a past point never reads today's rate.
- `AssetQuantitySnapshot(OwnedModel)` append-only quantity log (D-04) + migration 0003 (CreateModel + RunPython backfill + noop_reverse) applied to the live dev DB.
- `AssetSerializer` appends a quantity snapshot on price-kind create + on any quantity edit (append-only); `quantity_as_of` rewired to read the as-of quantity with a current fallback.

## Task Commits

Each task was committed atomically (TDD RED → GREEN):

1. **Task 1 (RED): failing parity + as-of proof** - `08081ff` (test)
2. **Task 1 (GREEN): extract valuation.py + serializer delegates** - `551d6ca` (feat)
3. **Task 2 (RED): failing append-only quantity-log tests** - `d7a72ac` (test)
4. **Task 2 (GREEN): AssetQuantitySnapshot model + migration + write path** - `6c179b5` (feat)

**Plan metadata:** this docs commit (SUMMARY + STATE + ROADMAP)

## Files Created/Modified
- `backend/apps/assets/valuation.py` (created) — pure, as_of-aware valuation chain; the single code path for current + historical value.
- `backend/apps/assets/serializers.py` (modified) — re-imports the extracted names; method fields delegate with as_of=None; create/update append AssetQuantitySnapshot.
- `backend/apps/assets/models.py` (modified) — added `AssetQuantitySnapshot(OwnedModel)` mirroring ValuationSnapshot.
- `backend/apps/assets/migrations/0003_asset_quantity_snapshot.py` (created) — table + RunPython backfill (one snapshot per existing price-kind asset at created_at.date()) + noop_reverse.
- `backend/apps/assets/tests/test_valuation_module.py` (created) — parity (every kind) + as-of rate proof + missing-rate degrade.
- `backend/apps/assets/tests/test_quantity_snapshot.py` (created) — append-on-create/edit, no-op on quantity-omitting PATCH / manual asset, quantity_as_of read + fallback.

## Zero-Behavior-Change Parity Proof
- `test_valuation_module.py::TestValueIrrParity` asserts `valuation.money_str(valuation.value_irr(asset))` equals the LIVE `AssetSerializer(asset).data["value_irr"]` for **currency, gold, crypto, tse, and manual** assets — the module output is identical to what the serializer produces today.
- The FULL existing assets suite is the second gate: `apps/assets` **149 passed** (was 121 at Phase-9 close), including the untouched `test_assets_api.py` / `test_valuation.py` / `test_staleness.py` / `test_isolation.py`.
- As-of integrity: with two FxRateSnapshots (D-5 rate=100, D-1 rate=200), `rate_as_of("USD","freemarket_fx", today-3d)` returns 100 (the OLDER rate) and `today` returns 200; `value_irr(asset, as_of=today-3d)` = 200 (2×100), `as_of=today` = 400 (2×200) — a past point never reads today's rate.
- Missing rate degrades to `None` (never raises); `money_str(None)` → `None` (ASSET-06 preserved).

## Migration / DB Confirmation
- `docker compose exec backend python manage.py migrate assets` → `Applying assets.0003_asset_quantity_snapshot... OK`.
- `makemigrations --check` → `No changes detected` (exit 0) — model and migration are in sync.
- Introspection confirms table `assets_assetquantitysnapshot` exists in the live dev DB; backfill produced 0 rows (the dev DB has no residual price-kind holdings after the Phase-9 cleanup — the backfill logic itself is exercised by the fresh test DB).

## Decisions Made
- Kept `value_source_triples`/staleness as_of-NONE only (staleness is a current-health concept 10-03 reuses for the CURRENT total's is_stale, not reconstructed per historical point) — matches the plan's explicit note.
- `quantity_as_of` falls back to the current `Asset.quantity` when no log point exists on/before D (D-05 approximation), and returns current quantity unchanged for `as_of=None`.
- NETW-01/02 left Pending (this plan is foundation only; the reqs flip Complete once the net-worth aggregate/endpoint + UI ship — consistent with the project precedent of flipping phase-level reqs only after the feature is user-visible).

## Deviations from Plan
None - plan executed exactly as written.

## Issues Encountered
None. (One mechanical note: the generated migration was named `0003_assetquantitysnapshot.py` by Django and renamed to the plan's `0003_asset_quantity_snapshot.py` before adding the RunPython backfill, as the plan instructed.)

## Threat Model Verification
- **T-10-histrate** (mitigate): `rate_as_of` filters `fetched_at__date__lte=as_of` newest-first; the two-snapshot test proves a mid-range as_of reads the older rate. ✓
- **T-10-precision** (mitigate): Decimal-only; money_str lifted verbatim; degrade-to-None preserved. ✓
- **T-10-qtymutate** (mitigate): AssetQuantitySnapshot is append-only; update() appends a new row, the prior is untouched (test asserts count grows + first unchanged). ✓
- **T-10-parity** (mitigate): parity tests + the full existing assets suite green. ✓

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- `apps/assets.valuation` provides the single as_of-aware code path 10-03's `net_worth(user, as_of)` aggregator and 10-04's trend reconstruction will call — no second copy of the ASSET-06 degrade / tse ignore_age / IRR-pivot logic.
- AssetQuantitySnapshot is the second of the two D-04 forward logs (Cheque.resolved_on is 10-02); both are needed for exact past-date reconstruction from ship date forward.
- Wave 1 continues with 10-02 (Cheque.resolved_on) and 10-06 (frontend foundation).

## Self-Check: PASSED

All created files verified present; all task commits (08081ff, 551d6ca, d7a72ac, 6c179b5) + docs commit (7b7b993) verified in git log; worktree clean.

---
*Phase: 10-net-worth-valuation-data-export*
*Completed: 2026-07-18*
