---
phase: 10-net-worth-valuation-data-export
plan: 04
subsystem: api
tags: [django, drf, decimal, reconstruction, as-of-rate, pointer-walk, trend, net-worth, owner-scoping, apiview, tdd]

# Dependency graph
requires:
  - phase: 10-net-worth-valuation-data-export (10-03)
    provides: "net_worth(user, as_of=None) — the ONE derived aggregator (D-02); reconstruct_trend replays the SAME leg math per date with cumulative state"
  - phase: 10-net-worth-valuation-data-export (10-01)
    provides: "valuation.rate_as_of / quantity_as_of / value_irr / KIND_SLUG / PRICE_KINDS / money_str + the append-only AssetQuantitySnapshot log"
  - phase: 10-net-worth-valuation-data-export (10-02)
    provides: "Cheque.resolved_on + the pending_as_of(D) predicate (created<=D AND (resolved_on IS NULL OR resolved_on>D))"
provides:
  - "reconstruct_trend(user, range) — on-demand historical net-worth series (NETW-02): cumulative account/cheque sums + a single ordered pointer-walk (_Walk) over each FxRateSnapshot/quantity/valuation history; ZERO per-date queries; each point == net_worth(user, as_of=D)"
  - "exact_from boundary = max(earliest AssetQuantitySnapshot.as_of_date, earliest Cheque.resolved_on) — a point with date < exact_from carries approximate:true (D-05)"
  - "TrendView — owner-scoped IsAuthenticated APIView at /api/reporting/net-worth/trend/ with a STRICT range whitelist (1m|3m|6m|1y|all -> 400 on a miss)"
affects: [10-07 NetWorthPage (composes <Trend/> against this endpoint)]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "On-demand reconstruction is the SOURCE OF TRUTH (D-02/D-07) — NO write-time NetWorthSnapshot table (reporting still has zero models, zero migrations)"
    - "Forward-only pointer-walk (_Walk): each rate/quantity/valuation history pulled ONCE ascending; at(D) advances a monotonic pointer as the date axis marches forward — the Pitfall-2 as-of read done once, amortized O(1) per date, never a per-date query"
    - "Cumulative-sum legs: per-currency account balances (opening + forward txn deltas) + signed pending-cheque interval events (+amount at created, -amount at resolved_on); the per-date loop is pure Python so the query count is INDEPENDENT of the day count"
    - "Reconstruction parity: reconstruct_trend at date D is byte-identical to net_worth(user, as_of=D) — the same D-01 leg math, so current and historical can never diverge"
    - "Range as a DoS/injection boundary: a strict view-level whitelist -> 400, never a 500 or an unbounded reconstruction (V5)"

key-files:
  created:
    - backend/apps/reporting/tests/test_trend.py
  modified:
    - backend/apps/reporting/services.py
    - backend/apps/reporting/views.py
    - backend/api/urls.py

key-decisions:
  - "exact_from = max(qty-log start, cheque resolved_on start) — a point is exact only when BOTH D-04 forward logs are reliable; if neither log exists (no assets/cheques) exact_from is None and every point is approximate:false (accounts+installments are always exactly reconstructable)"
  - "reconstruct_trend replicates net_worth's leg math with cumulative state rather than calling net_worth(as_of=D) per day (that would be O(days x queries)); a parity test pins the two together so they can never drift"
  - "Down-sampling (A3): daily points for 1m/3m/6m, weekly for 1y/all — a wide range never explodes the point count; the final point is ALWAYS today (the current total)"
  - "The FX/quantity/valuation histories use fa.date() (UTC) to match rate_as_of's fetched_at__date__lte=D exactly (byte-stable parity under TIME_ZONE=UTC)"

patterns-established:
  - "_Walk forward-pointer over an append-only history — the O(1)-amortized as-of read for a marching date axis"
  - "Interval-event cumulative sum for a since-resolved liability (pending cheques as +created/-resolved deltas)"

requirements-completed: [NETW-02]

# Metrics
duration: ~30min
completed: 2026-07-18
---

# Phase 10 Plan 04: Historical Net-Worth Trend Reconstruction Summary

**NETW-02: `reconstruct_trend(user, range)` reconstructs the historical net-worth series ON DEMAND (D-02, no write-time snapshot) by replaying the append-only logs at each date with THAT date's as-of rate — a past point is byte-stable across a later Celery price refresh (Pitfall 2). It uses cumulative sums for accounts/cheques + a single ordered pointer-walk (`_Walk`) over each FxRateSnapshot/quantity/valuation history, so the query count is bounded and INDEPENDENT of the day count; each reconstructed point equals `net_worth(user, as_of=D)`. Surfaced through the owner-scoped, range-whitelisted `TrendView` at `/api/reporting/net-worth/trend/`.**

## Performance

- **Duration:** ~30 min
- **Completed:** 2026-07-18
- **Tasks:** 2 (both TDD: RED → GREEN)
- **Files modified:** 4 (1 created, 3 modified)

## Accomplishments
- `reconstruct_trend(user, range="all")` in `services.py`: resolves the window from a whitelisted range (daily ≤6mo, weekly beyond — A3), pulls EVERY owned leg's history ONCE up front, then walks the date axis in pure Python. Returns `{default_currency, exact_from (ISO|None), points:[{date, value (signed str), approximate:bool}]}` chronological oldest→newest, the final point always today.
- `_Walk`: a forward-only pointer over an ascending `(date, value)` history (rate / quantity / manual-valuation). `at(D)` only ever advances the pointer as the axis marches forward — the Pitfall-2 as-of read (`fetched_at__date__lte=D` newest-first) done ONCE, amortized O(1) per date, never a per-date query. Pre-log fallback = None for a rate (leg → 0 contribution) or the current quantity for a holding (D-05 approximation).
- Cumulative-sum legs: per-currency account balances (opening + forward `Transaction` deltas), and signed pending-cheque INTERVAL events (`+amount` at `created_at.date()`, `−amount` at `resolved_on`) whose cumulative sum ≤ D reproduces `pending_as_of(D)` exactly — no double-count.
- Installment debt: `amount × (installment_count − bisect(paid_dates, D))` where `paid_dates` = the item's `Occurrence.transaction.date` list (exact, no new log; fixed-count only, A2).
- `TrendView` = `IsAuthenticated` `APIView`; `range` validated against `{1m,3m,6m,1y,all}` → a miss is a `400` (never a 500 / unbounded reconstruction). Delegates to the owner-scoped service; routed as the literal `reporting/net-worth/trend/` BEFORE `router.urls`.

## The four load-bearing proofs

**Byte-stable past point (Pitfall 2 / T-10-histrate).** `test_past_point_stable_after_new_rate`: a USD holding valued at day-45 = `3 × 100` (the day-60 rate is the newest ≤ day-45) → `"300"`. Ingest a BRAND-NEW rate `999` at today (a Celery-refresh analog); reconstruct again → the day-45 point is still `"300"`, byte-identical. `_Walk` only consumes snapshots with `date ≤ D`, so today's snapshot is never read for a past D.

**Bounded, day-count-independent query count (T-10-dos).** `test_reconstruction_query_count` (`CaptureQueriesContext`): the SAME mixed portfolio reconstructed over `1m` (~30 daily points) and `3m` (~90) issues the **SAME** number of queries (`len(narrow) == len(wide)`) and `< 30` total — every history is pulled once up front and the per-date loop does ZERO queries (cumulative sums + pointer walks, not O(entities × days)).

**exact_from boundary + approximate flag (D-05 / T-10-approxauth).** `test_exact_from_boundary`: an `AssetQuantitySnapshot` at day-30 and a cheque `resolved_on` at day-20 → `exact_from = max = day-20`; the point at day-25 carries `approximate:true`, day-20 and day-10 `approximate:false` (`date < exact_from` is False when equal).

**Installment outstanding-as-of via transaction.date not due_date.** `test_installment_outstanding_asof`: an occurrence with `due_date = day-40` but `transaction.date = day-10` (deliberately divergent). At day-25 the payment hasn't happened yet → paid=0, outstanding=1200, total `"3800"` (a `due_date` bug would wrongly count it → 3900); at day-5 the payment is counted on BOTH legs (account −100, outstanding −100) → still `"3800"` (net-worth-neutral), proving both legs pivot on the same `transaction.date`.

**Parity (D-02).** `test_reconstruction_matches_net_worth_asof`: every point at date D equals `net_worth(alice, as_of=D)["total"]` across a mixed accounts + USD asset + issued-cheque portfolio at day-55/day-20/today — the trend replays the ONE aggregator, so current and historical can never diverge.

## No write-time snapshot table (D-02/D-07)
On-demand is the source of truth: `apps/reporting` still has **no `models.py`, no migration, and zero references to `NetWorthSnapshot`/`NetWorthDailyPoint`** anywhere in the tree (grep confirmed). The materialized cache remains deferred.

## Endpoint / owner-scoping / whitelist
`test_trend_endpoint_ok` (200 + `{default_currency, exact_from, points}`, last point today), `test_trend_default_range_ok` (omitted range → `all` → 200), `test_trend_range_whitelist_400` (`range=; DROP TABLE` and `range=10y` → 400, never 500/silent), `test_trend_requires_auth` (unauth → 401/403), `test_trend_owner_scoped` (alice sees only her own series, bob his). Every leg of the delegated service is `.for_user()`-scoped (the reused net_worth legs + the trend's own reads).

## Task Commits

Each task committed atomically (TDD RED → GREEN):

1. **Task 1 (RED): failing reconstruct_trend proofs** — `5c467ad` (test)
2. **Task 1 (GREEN): reconstruct_trend — cumulative sums + rate-history pointer-walk** — `8dcb01f` (feat)
3. **Task 2 (RED): failing TrendView endpoint proofs** — `efb52e4` (test)
4. **Task 2 (GREEN): TrendView + trend route** — `5bd4858` (feat)

**Plan metadata:** this docs commit (SUMMARY + STATE + ROADMAP + REQUIREMENTS).

## Files Created/Modified
- `backend/apps/reporting/services.py` (modified) — added `reconstruct_trend` + the `_Walk` pointer helper + range/granularity constants; `net_worth` untouched.
- `backend/apps/reporting/views.py` (modified) — added `TrendView` (whitelisted range, owner-scoped delegation).
- `backend/api/urls.py` (modified) — imported `TrendView`; added the literal `reporting/net-worth/trend/` path before `router.urls`.
- `backend/apps/reporting/tests/test_trend.py` (created) — 11 tests (byte-stability, exact_from boundary, query-count bound, installment-as-of, net_worth parity, points shape, endpoint ok/default/whitelist-400/auth/owner-scoped).

## Test results
- New file: `pytest apps/reporting/tests/test_trend.py` → **11 passed**.
- `apps/reporting` → **22 passed** (11 net_worth + 11 trend).
- Full backend suite (`-p no:randomly`): **531 passed** (was 520 at 10-03 close; +11 exactly, no regressions).
- Acceptance greps all pass: `def reconstruct_trend`=1, `rate_as_of|quantity_as_of`=3, `exact_from`=6, `CaptureQueriesContext`=4, `class TrendView`=1, whitelist `1m|3m|6m|1y|all`=5, `net-worth/trend/`=1.

## Decisions Made
- exact_from = `max(qty-log start, cheque resolved_on start)`; None when neither log exists → all points exact (accounts+installments are always reconstructable).
- reconstruct_trend replicates net_worth's leg math with cumulative state (not a per-day `net_worth(as_of=D)` call) to stay day-count-independent; a parity test pins them together.
- History date extraction uses `fa.date()` (UTC) to match `rate_as_of`'s `fetched_at__date__lte` under `TIME_ZONE=UTC`, guaranteeing byte-parity with `net_worth(as_of=D)`.

## Deviations from Plan
None — plan executed exactly as written (no product-code or test auto-fixes required).

## Issues Encountered
None. (The pre-existing `pytest-randomly` polling flake logged in 10-02's `deferred-items.md` is unrelated and out of scope; the full suite is green under stable ordering.)

## Threat Model Verification
- **T-10-histrate** (mitigate): `_Walk` reads only snapshots with `date ≤ D` (rate_as_of newest-first) — `test_past_point_stable_after_new_rate` proves a past point is byte-stable after a new rate ingests. ✓
- **T-10-dos** (mitigate): range whitelist bounds the span; cumulative sums + pointer walks; `test_reconstruction_query_count` proves the query count is independent of the day count and `< 30`; wide ranges down-sample to weekly. ✓
- **T-10-injection** (mitigate): `TrendView` validates `range` against a strict whitelist → 400 (`test_trend_range_whitelist_400`, incl. a `; DROP TABLE` payload). ✓
- **T-10-tenant** (mitigate): every leg `.for_user()`; `test_trend_owner_scoped` proves alice's series excludes bob's data (full isolation suite is 10-05). ✓
- **T-10-auth** (mitigate): `IsAuthenticated`; `test_trend_requires_auth` → 401/403. ✓

## User Setup Required
None — no external service configuration, no migration (reporting has no models).

## Next Phase Readiness
- The `/api/reporting/net-worth/trend/?range=` endpoint now serves the real reconstructed series the 10-08 `<Trend/>` chart (currently on a mocked hook) will consume; 10-07's `NetWorthPage` composes the hero total + `<Trend/>` + breakdown + export button.
- NETW-02 marked complete in this plan's frontmatter (the reconstruction + endpoint ship here); the phase-level requirement flips Complete once the trend is on screen (10-07), matching the 10-01/10-02/10-03 precedent.
- No blockers.

## Self-Check: PASSED
- FOUND: backend/apps/reporting/tests/test_trend.py
- FOUND (modified): backend/apps/reporting/services.py (def reconstruct_trend), views.py (class TrendView), api/urls.py (net-worth/trend/)
- FOUND commits: 5c467ad, 8dcb01f, efb52e4, 5bd4858 (verified in git log)
- Confirmed: NO NetWorthSnapshot table (reporting has no models.py / no migrations); full backend suite 531 passed

---
*Phase: 10-net-worth-valuation-data-export*
*Completed: 2026-07-18*
