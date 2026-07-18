---
phase: 09-live-market-pricing-gold-crypto-tse
plan: 05
subsystem: infra
tags: [celery, celery-beat, crontab, pricing, gold, crypto, tse, tsetmc, nobitex, bonbast]

# Dependency graph
requires:
  - phase: 09-01
    provides: "catalog.upsert_rate/record_failed_attempt, instruments gold_symbols()/crypto_symbols(), TseInstrument index, Asset kind/symbol (widened to 32 for insCode)"
  - phase: 09-03
    provides: "gold_adapter()/crypto_adapter()/tse_adapter() factories + TseAdapter.fetch(ins_codes)/search(q)"
provides:
  - "Three INDEPENDENT per-source Celery refresh tasks: refresh_gold_rates (hourly), refresh_crypto_rates (~10-min), refresh_tse_rates (market-hours, HOLDINGS-derived fetch set)"
  - "sync_tse_instruments — daily local TseInstrument index sync feeding the request-path resolve @action (D-11)"
  - "Four STABLE-name CELERY_BEAT_SCHEDULE entries on the already-consumed pricing queue (no docker-compose change)"
  - "Structural per-source failure isolation (success criterion 4), proven by test_source_isolation"
affects: [09-06, 09-07, 09-08]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "One @shared_task per price source (never a monolith) — cloned from refresh_fx_rates: idempotent per-bucket upsert + capped backoff+jitter + degrade-to-stale over own symbols + slug/type-only logging"
    - "Per-class bucket granularity: hourly floor (gold/tse) vs ~10-min floor (crypto, _round_to_10min)"
    - "HOLDINGS-derived fetch set for tse (Asset.filter(kind='tse')) — first successful upsert_rate seeds the PriceSource health row (fixes the chicken-and-egg)"
    - "Daily local-index sync (sync_tse_instruments) via update_or_create — metadata, never catalog.upsert_rate — keeps the request path fetch-free"

key-files:
  created:
    - backend/apps/assets/tests/test_source_isolation.py
  modified:
    - backend/apps/assets/tasks.py
    - backend/config/settings/base.py
    - backend/apps/assets/tests/test_refresh_task.py

key-decisions:
  - "refresh_tse_rates derives its insCode fetch set from the tse HOLDINGS (Asset.filter(kind='tse')), NOT from PriceSource — nothing pre-seeds a PriceSource(slug='tse'), so the first successful upsert_rate creates the health row (ASSET-04)"
  - "No tse holdings ⇒ empty fetch set ⇒ a clean 'refreshed:0' no-op, never a failure"
  - "Crypto uses a ~10-min bucket (_round_to_10min) distinct from the FX/gold hourly floor so retries stay idempotent but distinct fetches append (RESEARCH Open Q5)"
  - "sync_tse_instruments query strategy: curated popular-ticker seed (_TSE_SYNC_SEED) unioned with held tse tickers — TSETMC exposes only per-query search, no bulk list; extending coverage is a constant-only change"
  - "tse beat cadence = crontab(sat-wed, 9-12, */15) Asia/Tehran — بورس trading hours only, so 09-04 ignore_age staleness reads a weekend/evening last-close as current"

patterns-established:
  - "Per-source isolation is STRUCTURAL: separate tasks + separate PriceSource health rows + per-task record_failed_attempt over own symbols only"

requirements-completed: [ASSET-01, ASSET-03, ASSET-04]

# Metrics
duration: ~25min
completed: 2026-07-18
---

# Phase 9 Plan 05: Per-Source Celery Refresh Tasks + Beat Schedule Summary

**Three independent, beat-scheduled, degrade-to-stale Celery refresh tasks (gold hourly, crypto ~10-min, tse market-hours) plus a daily sync_tse_instruments local-index sync and four STABLE beat entries — with refresh_tse_rates pricing what the user HOLDS (seeding the tse PriceSource on first fetch) and structural per-source failure isolation.**

## Performance

- **Duration:** ~25 min (active implementation window; wall clock spans a prior-attempt gap)
- **Started:** 2026-07-18T08:00Z (fresh start after transient-error interruption)
- **Completed:** 2026-07-18T08:26Z
- **Tasks:** 2 (each TDD: RED → GREEN)
- **Files modified:** 4 (3 modified, 1 created)

## Accomplishments
- Three INDEPENDENT per-source `@shared_task`s cloned from `refresh_fx_rates` — each fetches ONLY its own class via its own adapter factory, idempotently upserts per its own bucket, and on failure `record_failed_attempt`s ONLY its own symbols + `self.retry` (capped backoff+jitter). Never a monolith (D-07).
- `refresh_tse_rates` derives its insCode fetch set from the tse HOLDINGS (`Asset.objects.filter(kind="tse")…`), so the first successful `upsert_rate` CREATES the `PriceSource(slug="tse")` health row (ASSET-04 chicken-and-egg fix); no holdings ⇒ clean no-op.
- `sync_tse_instruments` (daily) `update_or_create`s the local `TseInstrument` index the request-path resolve @action queries — idempotent, degrade-not-crash, never touches the price catalog.
- Four STABLE-name beat entries on the already-consumed `pricing` queue (NO docker-compose change); tse fires only during بورس trading hours (Sat–Wed 9–12:xx Tehran).
- Per-source failure isolation proven structurally (`test_source_isolation`): a gold failure leaves crypto + tse untouched.

## Task Commits

Each task was TDD (RED test commit → GREEN implementation commit):

1. **Task 1 (RED): failing per-source refresh + isolation tests** — `d609604` (test)
2. **Task 1 (GREEN): three per-source refresh tasks + 3 beat entries** — `1a351f0` (feat)
3. **Task 2 (RED): failing sync_tse_instruments tests** — `e7343e3` (test)
4. **Task 2 (GREEN): sync_tse_instruments + beat entry** — `ee3b745` (feat)

**Plan metadata:** this commit (docs: complete plan)

## Files Created/Modified
- `backend/apps/assets/tasks.py` — added `refresh_gold_rates`, `refresh_crypto_rates`, `refresh_tse_rates`, `sync_tse_instruments`, the `_round_to_10min` crypto bucket helper, the `_tse_sync_queries()` + `_TSE_SYNC_SEED` sync-query strategy, and imports for the three adapter factories + `Asset`/`TseInstrument`. Updated the module docstring to describe the per-source design and the holdings-derived tse fetch set.
- `backend/config/settings/base.py` — four STABLE-name `CELERY_BEAT_SCHEDULE` entries (`refresh-gold-rates` minute=30, `refresh-crypto-rates` */10, `refresh-tse-rates` sat-wed 9-12 */15 Tehran, `sync-tse-instruments` 06:00) with a "no docker-compose change — pricing already consumed (08-03)" comment.
- `backend/apps/assets/tests/test_refresh_task.py` — per-task idempotent + degrade cases (gold self-seed, crypto same-window vs distinct-window buckets, tse holdings-derived seed + no-holdings no-op + degrade over holding symbols) + four sync cases (idempotent, updates changed name, does-not-call-upsert_rate, degrade-not-crash).
- `backend/apps/assets/tests/test_source_isolation.py` (created) — `test_gold_failure_leaves_crypto_tse_untouched` (success criterion 4).

## The three proofs

**tse HOLDINGS-derived fetch set (ASSET-04 chicken-and-egg):** `refresh_tse_rates` runs `ins_codes = list(Asset.objects.filter(kind="tse").exclude(symbol="").values_list("symbol", flat=True).distinct())`, passes it to `adapter.fetch(ins_codes=…)`, and on the first success `upsert_rate(slug="tse", symbol=insCode, …)` CREATES the tse PriceSource health row. `test_tse_refresh_prices_holdings_and_seeds_source` seeds a REAL `kind="tse"` Asset (never a bare PriceSource), asserts `stub.fetched_ins_codes == [insCode]` and that the health row + a resolvable `latest_rate` now exist. `test_tse_refresh_no_holdings_is_clean_noop` asserts an empty holding set returns `"refreshed:0"` and writes NO PriceSource. Deriving from `PriceSource.objects.filter(slug="tse")` was explicitly avoided.

**Per-source ISOLATION (success criterion 4):** three separate tasks + separate PriceSource health rows + each task's `record_failed_attempt` over only its own symbol set. `test_gold_failure_leaves_crypto_tse_untouched` seeds gold + crypto sources (fixtures) and the tse source via a real holding + one successful `refresh_tse_rates` run, then makes `gold_adapter` raise: gold flips to `last_attempt_ok=False` while crypto and tse stay `last_attempt_ok=True`.

**Beat + live queue:** four STABLE-name entries added (`grep -Ec 'refresh-gold-rates|refresh-crypto-rates|refresh-tse-rates'`=3, `sat-wed`=1, `sync-tse-instruments`=1). After restarting celery-beat + celery-worker: `celery -A config inspect active_queues` still lists `pricing` (no compose regression), `inspect registered` lists all four new tasks, and beat loaded the DatabaseScheduler schedule with no error/traceback.

## Decisions Made
- **sync_tse_instruments query strategy:** TSETMC exposes only per-query `GetInstrumentSearch` (no bulk instrument list), so the daily sync iterates `_tse_sync_queries()` = a curated `_TSE_SYNC_SEED` of popular بورس tickers unioned with the distinct tickers of what users already hold. Extending coverage is a constant-only change here, never a migration.
- Crypto bucket = `_round_to_10min` (`minute - minute % 10`) so a retry within the window is idempotent but a fetch >10 min later appends a distinct snapshot (RESEARCH Open Q5).

## Deviations from Plan

None - plan executed exactly as written. (The `sync_tse_instruments` query strategy was a documented in-plan design choice, resolved as curated-seed ∪ held-tickers, not an unplanned deviation.)

## Issues Encountered
None. The prior attempt was interrupted by a transient API error before writing anything; the working tree was clean at 09-04, so this ran fresh.

## User Setup Required
None - no external service configuration required. No docker-compose change (the pricing queue has been consumed since 08-03).

## Next Phase Readiness
- The three refresh tasks now actually price gold/crypto/tse holdings and the daily sync feeds the resolve index — ASSET-01/03/04 are functionally wired (they stay Pending in REQUIREMENTS.md until the 09-08 live E2E, per project precedent).
- W3 09-06 (AssetsPage gold/crypto/tse rows) and 09-07 (AddAssetDialog branches) can build on the live-priced surface. 09-08 will exercise the pricing queue live incl. a real tse holding and flip ASSET-01/03/04 Complete.

## Self-Check: PASSED

- Files: `backend/apps/assets/tasks.py` FOUND, `backend/config/settings/base.py` FOUND, `backend/apps/assets/tests/test_refresh_task.py` FOUND, `backend/apps/assets/tests/test_source_isolation.py` FOUND.
- Commits: d609604, 1a351f0, e7343e3, ee3b745 all present in git log.
- Full backend suite: 471 passed. Live: pricing queue consumed + four tasks registered.

---
*Phase: 09-live-market-pricing-gold-crypto-tse*
*Completed: 2026-07-18*
