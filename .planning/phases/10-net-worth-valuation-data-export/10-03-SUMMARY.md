---
phase: 10-net-worth-valuation-data-export
plan: 03
subsystem: api
tags: [django, drf, decimal, aggregation, net-worth, owner-scoping, apiview, tdd]

# Dependency graph
requires:
  - phase: 10-net-worth-valuation-data-export (10-01)
    provides: "apps/assets/valuation.py — value_irr / rate_as_of / pivot_irr_to / value_source_triples / money_str (the ONE as_of-aware value + IRR-pivot + staleness code path)"
  - phase: 10-net-worth-valuation-data-export (10-02)
    provides: "Cheque.resolved_on + the pending_as_of(D) predicate (created_at.date()<=D AND (resolved_on IS NULL OR resolved_on > D))"
provides:
  - "apps/reporting — a NEW thin cross-cutting app (net-worth aggregation +, later, trend/export); registered in INSTALLED_APPS, NO Celery routes (export is synchronous, D-08)"
  - "net_worth(user, as_of=None) — the ONE derived aggregator (D-02): current total AND every future trend point (10-04 with as_of=D) run through it; returns {default_currency, total (signed str), is_stale, last_successful_fetch_at, breakdown:[{key, amount}]}"
  - "NetWorthView — owner-scoped IsAuthenticated APIView at /api/reporting/net-worth/"
  - "apps/reporting/serializers.py — placeholder module for 10-04/10-05 response shaping"
affects: [10-04 trend reconstruction (reuses net_worth as_of=D), 10-05 export, 10-07 NetWorthPage]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "One derived aggregator (D-02): net_worth(user, as_of=None) is the single source for the current total and every historical trend point — no write-time NetWorthSnapshot, no second copy of the value logic"
    - "Explicit owner scoping in an APIView: because the view is NOT an OwnedModelViewSet, EVERY owned leg calls .for_user(user) — a cross-tenant leak here is a security bug (Pitfall 7)"
    - "Signed per-leg composition dict with a never-blanked total: a stale priced leg contributes its last-known value + flips is_stale, the total is never None/blanked (D-09/Pitfall 5)"
    - "Explicit .order_by() after every .values().annotate(Sum) so Meta.ordering doesn't leak into GROUP BY (Pitfall 6)"

key-files:
  created:
    - backend/apps/reporting/__init__.py
    - backend/apps/reporting/apps.py
    - backend/apps/reporting/services.py
    - backend/apps/reporting/serializers.py
    - backend/apps/reporting/views.py
    - backend/apps/reporting/tests/__init__.py
    - backend/apps/reporting/tests/test_net_worth.py
  modified:
    - backend/config/settings/base.py
    - backend/api/urls.py

key-decisions:
  - "net_worth returns a dict of wire-ready signed strings (via money_str) — the endpoint needs no DRF serializer; serializers.py is a placeholder for 10-04/10-05"
  - "Staleness is computed against the LIVE catalog regardless of as_of (a current-health concept, D-09) — a stale leg still contributed its last-known value above, so is_stale only annotates and never blanks the total"
  - "A missing rate degrades a leg to a 0 contribution but still adds its (slug,symbol) to the staleness set — never raises, never blanks the whole total (ASSET-06)"
  - "NETW-01 marked complete in this plan's frontmatter; the phase-level requirement stays Pending in REQUIREMENTS.md until the net-worth UI ships (10-07) — matching the 10-01/10-02 precedent that user-visible reqs flip Complete only when the feature is on screen"

patterns-established:
  - "apps/reporting cross-cutting aggregation app (UpcomingView APIView analog, not a ModelViewSet)"
  - "Per-currency DB-side Sum with explicit .order_by() + a Python pivot loop → IRR → default_currency, degrade-to-last-known"

requirements-completed: [NETW-01]

# Metrics
duration: ~35min
completed: 2026-07-18
---

# Phase 10 Plan 03: Net-Worth Aggregator + NetWorthView Summary

**Created the thin cross-cutting `apps/reporting` app and NETW-01: `net_worth(user, as_of=None)` — the ONE derived aggregator (D-02) that sums accounts + assets + pending received − issued cheques − outstanding installment debt, every leg explicitly `.for_user()`-scoped and pivoted → default_currency via the shared `apps/assets/valuation` code path, returning a signed never-blanked string + a signed composition breakdown + an aggregate stale flag — served by the owner-scoped `NetWorthView` at `/api/reporting/net-worth/`.**

## Performance

- **Duration:** ~35 min
- **Completed:** 2026-07-18
- **Tasks:** 2 (both TDD: RED → GREEN)
- **Files modified:** 9 (7 created, 2 modified)

## Accomplishments
- `apps/reporting` scaffold (`__init__.py`, `apps.py` `ReportingConfig`, `tests/__init__.py`) registered in `INSTALLED_APPS` after `apps.assets`; **NO** `CELERY_TASK_ROUTES` entry (export is synchronous, D-08). No models → **no migration** (`makemigrations --check` clean; `manage.py check` 0 issues).
- `net_worth(user, as_of=None)` in `services.py`: the D-01 formula, every leg `.for_user()`-scoped, each converted to IRR via `rate_as_of` then the whole total pivoted via `pivot_irr_to` → `default_currency` (identity for IRR). Reuses `valuation.value_irr` / `value_source_triples` — ONE shared code path, no second copy (grep valuation-reuse=5).
- `NetWorthView` = `IsAuthenticated` `APIView` (UpcomingView analog) delegating to `net_worth(request.user)`; routed as a literal `path("reporting/net-worth/", …)` BEFORE `router.urls`.
- `serializers.py` placeholder module (docstring only) for 10-04/10-05 to extend — the service already returns wire-ready strings.
- 11 tests across formula / multicurrency / no-double-count / bill-exclusion / negative / aggregate-stale / owner-scoped / endpoint-auth.

## The Formula + Owner-Scoping + No-Double-Count + Never-Blanked Proof

**Formula (D-01), each leg → IRR → default_currency:**
`total = Σ account balances (opening_balance + Σ txn.amount, per currency) + Σ price-asset + Σ manual-asset values + Σ pending RECEIVED − Σ pending ISSUED cheques − Σ outstanding installment debt`. Proven by `test_full_formula`: 2 accounts (IRR 100+50−300 payments; USD 10×500000) + a gold asset (10×60000000000) + received 40 − issued 70 − installment 100×(12−3) → `600004998920`, with the per-leg signed breakdown asserted (`accounts`, `gold`, `chequesReceivable=40`, `chequesPayable=-70`, `installmentDebt=-900`, untouched legs exact-zero strings).

**Owner-scoping (NOT automatic in an APIView):** every owned leg calls `.for_user(user)` — `Account`/`Transaction` (accounts), `Asset` (assets), `Cheque` (cheques), `RecurringItem`/`Occurrence` (installments); `grep for_user=7`. Only the shared price catalog (`PriceSource`/`FxRateSnapshot`) is unscoped. `test_owner_scoped`: alice's total is exactly her own 500, unaffected by bob's account+asset+cheque+installment (Pitfall 7).

**No-double-count (net-worth-neutral):** liabilities count ONLY while pending/outstanding. `test_no_double_count`: an issued 200 cheque against a 1000 account → total 800; cashing it (creates a −200 expense txn AND leaves the pending set) → total STILL 800 — the account leg gains what the cheque leg loses (Pitfall 2).

**Never-blanked on a stale day:** staleness is computed against the LIVE catalog (a current-health concept) but `catalog.latest_rate` / `rate_as_of` still return the last-known snapshot even when stale. `test_aggregate_stale_not_blanked`: a USD source flipped stale via `record_failed_attempt` → `is_stale` True, `last_successful_fetch_at` not None, but the total STILL sums last-known (100 + 3×500000 = `1500100`) (D-09/Pitfall 5). A negative net worth returns a `-…` string, never clamped (`test_negative_not_blanked`).

**Only fixed-count installments are debt (A2):** `kind='bill'` and open-ended (`installment_count` NULL) `installment` items contribute ZERO — `test_bill_and_openended_excluded` → `installmentDebt == "0"`.

## Task Commits

Each task was committed atomically (TDD RED → GREEN):

1. **Task 1 (RED): scaffold + failing aggregator proofs** — `a54f34f` (test)
2. **Task 1 (GREEN): net_worth aggregator + aggregate staleness** — `231810a` (feat)
3. **Task 2 (RED): failing NetWorthView endpoint + auth + owner-scope** — `3e894a8` (test)
4. **Task 2 (GREEN): NetWorthView + net-worth route** — `40c8120` (feat)

**Plan metadata:** this docs commit (SUMMARY + STATE + ROADMAP).

## Files Created/Modified
- `backend/apps/reporting/services.py` (created) — `net_worth(user, as_of=None)` aggregator + `_to_irr` / `_oldest_fetch` helpers + aggregate staleness.
- `backend/apps/reporting/views.py` (created) — `NetWorthView` (APIView, IsAuthenticated, owner-scoped via the delegated service).
- `backend/apps/reporting/serializers.py` (created) — placeholder module for 10-04/10-05.
- `backend/apps/reporting/apps.py` / `__init__.py` / `tests/__init__.py` (created) — app scaffold.
- `backend/apps/reporting/tests/test_net_worth.py` (created) — 11 tests (formula/multicurrency/no-double-count/bill-exclusion/negative/aggregate-stale/owner-scoped/endpoint-auth).
- `backend/config/settings/base.py` (modified) — `"apps.reporting"` appended to INSTALLED_APPS after `apps.assets` (no Celery routes).
- `backend/api/urls.py` (modified) — imported `NetWorthView`; added the literal `reporting/net-worth/` path before `router.urls`.

## Test results
- New file: `pytest apps/reporting` → **11 passed**.
- Full backend suite (`-p no:randomly`): **520 passed** (was 509 at 10-02 close; +11 exactly, no regressions).
- Acceptance greps all pass: `def net_worth`=1, `for_user`=7, `.order_by(`=5, valuation-reuse=5, `"apps.reporting"`=1, `NetWorthView`=1, `IsAuthenticated`=3, `reporting/net-worth/`=1.

## Decisions Made
- The net-worth endpoint needs no DRF serializer — `net_worth` returns wire-ready signed strings via `money_str`; `serializers.py` is a placeholder module reused by 10-04/10-05.
- Staleness is computed against the LIVE catalog regardless of `as_of` (current-health, D-09); a missing rate degrades a leg to a 0 contribution while still flagging stale, so the total is never blanked (ASSET-06/Pitfall 5).
- NETW-01 marked complete in this plan's frontmatter; the phase-level REQUIREMENTS.md entry stays Pending until the net-worth UI ships (10-07), matching the 10-01/10-02 precedent for user-visible requirements.

## Deviations from Plan

Two benign, **test-only** auto-fixes (no product-code change, both inside this plan's scope):

**1. [Rule 3 - Blocking] UserSettings row auto-created by a signal**
- **Found during:** Task 1 (test_multicurrency_pivot)
- **Issue:** The test used `UserSettings.objects.create(user=alice, default_currency="USD")`, but a post-create signal already creates the settings row → `IntegrityError` on the unique `user_id`.
- **Fix:** Switched to `UserSettings.objects.update_or_create(user=alice, defaults={"default_currency": "USD"})`.
- **Files modified:** backend/apps/reporting/tests/test_net_worth.py
- **Committed in:** `231810a`

**2. [Rule 3 - Blocking] Cached reverse `settings` relation on the fixture user**
- **Found during:** Task 1 (test_multicurrency_pivot)
- **Issue:** After updating `default_currency` to USD in the DB, `net_worth(alice)` still read "IRR" because the reverse one-to-one `alice.settings` was cached on the fixture instance.
- **Fix:** Re-fetch a fresh user (`get_user_model().objects.get(pk=alice.pk)`) before calling `net_worth`.
- **Files modified:** backend/apps/reporting/tests/test_net_worth.py
- **Committed in:** `231810a`

No scope creep; both are test-harness corrections. The aggregator + view were implemented exactly as the plan specified.

## Issues Encountered
None beyond the two test-harness fixes above.

## Threat Model Verification
- **T-10-tenant** (mitigate): every owned leg is `.for_user(user)`-scoped (grep for_user=7); `test_owner_scoped` proves bob's account/asset/cheque/installment never affect alice's total. ✓
- **T-10-auth** (mitigate): `NetWorthView.permission_classes=[IsAuthenticated]`; `test_net_worth_requires_auth` → 401/403 unauthenticated. ✓
- **T-10-dblcount** (mitigate): liabilities count only while pending/outstanding; `test_no_double_count` proves cashing a cheque is net-worth-neutral. ✓
- **T-10-blank** (mitigate): a stale leg contributes last-known; `test_aggregate_stale_not_blanked` proves the total is never blanked. ✓
- **T-10-precision** (mitigate): Decimal-only, `money_str`/signed strings on the wire; `test_multicurrency_pivot` asserts a `str` total. ✓
- **T-10-order** (mitigate): explicit `.order_by()` after every `.values().annotate(Sum)` (grep .order_by=5). ✓

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- `net_worth(user, as_of=D)` is the reconstruction primitive 10-04's trend replays per date (same code path, D-02) — it already reads `pending_as_of(D)` cheques (10-02) and `value_irr(asset, as_of=D)` (10-01) with the AS-OF rate.
- `apps/reporting/serializers.py` + the `reporting/` literal-path block are the extension points for 10-04 (`TrendView`) and 10-05 (`ExportView`).
- No blockers.

## Self-Check: PASSED
- FOUND: backend/apps/reporting/services.py, views.py, serializers.py, apps.py, tests/test_net_worth.py
- FOUND commits: a54f34f, 231810a, 3e894a8, 40c8120 (verified in git log)
- No migration (reporting has no models); `manage.py check` 0 issues; full backend suite 520 passed

---
*Phase: 10-net-worth-valuation-data-export*
*Completed: 2026-07-18*
