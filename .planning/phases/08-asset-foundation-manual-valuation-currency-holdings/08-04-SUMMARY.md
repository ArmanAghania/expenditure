---
phase: 08-asset-foundation-manual-valuation-currency-holdings
plan: 04
subsystem: backend
tags: [django, drf, decimal, multi-tenant, assets, fx, valuation, serializer, viewset]

# Dependency graph
requires:
  - phase: 08-01
    provides: "apps.assets models (Asset/ValuationSnapshot + PriceSource/FxRateSnapshot catalog) + catalog service (latest_rate / catalog_is_stale / upsert_rate / record_failed_attempt)"
  - phase: 03-accounts-categories
    provides: "OwnedModel/OwnedModelViewSet base, CURRENCY_CHOICES, DecimalField(20,3) money ceiling"
  - phase: 02-users
    provides: "UserSettings.default_currency (the D-12 display pivot target) + auto-create signal"
provides:
  - "Owner-scoped /api/assets/ CRUD (AssetViewSet) with server-computed decimal-string values (D-12 IRR→default_currency pivot)"
  - "AssetSerializer: value_irr / value / gain / is_stale / last_successful_fetch_at SerializerMethodFields returning str(Decimal) or None (never float, never a 500)"
  - "Atomic manual-create seeding the first ValuationSnapshot (ASSET-05) via write-only initial_* fields"
  - "Append-only /api/assets/{id}/valuations/ @action (D-11) — priors immutable"
  - "ValuationSnapshotSerializer (no update path, value>0) + money_str plain-decimal-string helper"
affects: [08-05, 08-06, 08-07, 08-08, phase-10-net-worth]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Serializer as the single D-12 conversion boundary — all IRR pivot + display-convert arithmetic server-side, decimal strings on the wire, zero JS math"
    - "Last-known-value-when-stale read path: value degrades to null (never a 500) via None-passthrough money_str + catalog.latest_rate never blanking (ASSET-06)"
    - "Atomic multi-model create via write-only seed fields (initial_*) + transaction.atomic (ASSET-05)"
    - "Append-only nested @action (self.get_object → 404 cross-owner → sub-serializer.save(owner, asset)) mirroring cheques `cash`"

key-files:
  created:
    - backend/apps/assets/serializers.py
    - backend/apps/assets/viewsets.py
    - backend/apps/assets/tests/test_assets_api.py
    - backend/apps/assets/tests/test_valuation.py
    - backend/apps/assets/tests/test_isolation.py
  modified:
    - backend/api/urls.py

key-decisions:
  - "value_irr/value/gain returned as decimal STRINGS via money_str (fixed-point format 'f' — no scientific notation, trailing zeros trimmed); None passes through so a stale/never-fetched read is null, never a crash"
  - "Manual-create seed inputs are write-only serializer fields initial_value/initial_currency/initial_as_of_date/initial_note (distinct names — `value` is the computed read-only field), consumed in an atomic create; a manual create without initial_value is rejected 400 (ASSET-05 enforced)"
  - "is_stale for a manual asset is True ONLY when a display conversion actually depends on a stale catalog rate (snapshot currency != IRR, or default_currency != IRR) — an IRR-in-IRR asset is never stale (Open Q3)"
  - "cost_currency defaults to IRR on create when a cost_basis is given without one (Open Q1 — snapshot-safe gain)"
  - "AssetViewSet subclasses OwnedModelViewSet (queryset/serializer/filterset_fields=['kind'] + prefetch/order only); the valuations @action re-scopes via self.get_object() → 404 cross-owner"

requirements-completed: []  # ASSET-02/05/06 are phase-level; flipped to Complete only after the 08-08 live E2E (project precedent)

# Metrics
duration: ~20min
completed: 2026-07-17
---

# Phase 8 Plan 04: Assets API — Value Resolution, Append-Only Valuation & Isolation Summary

**Owner-scoped `/api/assets/` shipped: `AssetSerializer` resolves an asset's value entirely server-side (quantity × latest catalog rate → IRR → display-convert to the user's `default_currency`) and returns decimal STRINGS with the last-known-value-when-stale guarantee (ASSET-06); an atomic manual-create seeds the first `ValuationSnapshot` (ASSET-05); the append-only `valuations` @action appends immutably (D-11); two-user isolation is enforced (cross-owner id → 404). Full backend suite 395 passed.**

## Performance
- **Duration:** ~20 min
- **Tasks:** 2 (both TDD)
- **Files created:** 5; **modified:** 1

## Accomplishments
- **`AssetSerializer` — the D-12 pivot boundary.** All conversion arithmetic lives here, never in JS. `value_irr` = quantity × `catalog.latest_rate(symbol→IRR)` for a currency holding OR the latest `ValuationSnapshot` (by `as_of_date`) converted to IRR for a manual one; `value` = `value_irr` display-converted to the requesting user's `UserSettings.default_currency` (identity when default is IRR, divide by the default symbol's IRR rate otherwise); `gain` = `value_irr − cost_basis_in_IRR` ONLY when a `cost_basis` is set; `is_stale` + `last_successful_fetch_at` (ISO) surfaced. Every money field is `str(Decimal)` or `None` — zero float touches money (D-13).
- **ASSET-06 last-known-value guarantee.** `value` uses the LATEST available rate even when `is_stale` is True (delegates to `catalog.latest_rate`, which never blanks the last-known rate). A never-fetched source ⇒ `is_stale` True and value degrades to `null` WITHOUT a 500 (`money_str` passes `None` through; the read path never raises).
- **ASSET-05 atomic manual seed.** `create()` pulls write-only `initial_value/initial_currency/initial_as_of_date/initial_note` inputs and, inside `transaction.atomic()`, creates the `Asset` AND its first `ValuationSnapshot` in one request. A manual create WITHOUT an initial valuation is rejected 400 (Rule 2 correctness — ASSET-05 is non-optional).
- **D-11 append-only.** `ValuationSnapshotSerializer` exposes NO update path; the `valuations` @action only ever appends a dated row. A latest-rate change never rewrites a stored snapshot (Pitfall 2, test-proven byte-identical).
- **T-08-tenant isolation.** `AssetViewSet(OwnedModelViewSet)` — `.for_user()` scoping automatic; `get_queryset()` adds `prefetch_related("valuations").order_by("name")` (N+1-free nested read). The `valuations` @action re-scopes via `self.get_object()` so a cross-owner asset id → 404 (not 403), on the detail routes AND the nested write.
- **Routing.** `router.register("assets", AssetViewSet, basename="asset")` appended after attachments in `api/urls.py`; the nested `valuations` route auto-generates.
- **Tests.** 13 new (5 value-resolution + 5 valuation + 3 isolation), all green; full backend suite **395 passed** (was 366 at 08-01), no regressions; `manage.py check` clean.

## Value-resolution / staleness / isolation proof
- **Value resolution (D-12):** `test_currency_value_resolves` — alice's 5000 USD × 900000 latest rate ⇒ `value_irr == "4500000000"`, `value == "4500000000"` (IRR default, identity pivot), `gain` None. `test_default_currency_pivot` — with `default_currency="USD"`, `value_irr` stays canonical `"4500000000"` and `value == "5000"` (4.5e9 IRR ÷ 900000).
- **Gain (Open Q1):** `test_gain_only_with_cost_basis` — no cost_basis ⇒ `gain` None; cost_basis 4,000,000,000 IRR ⇒ `gain == "500000000"`.
- **Stale-but-valued (ASSET-06):** `test_stale_still_returns_last_value` — after `record_failed_attempt`, `value_irr` is STILL `"4500000000"` (last-known) with `is_stale` True. `test_never_fetched_is_stale` — an EUR holding with no catalog row ⇒ `value_irr`/`value` null, `is_stale` True, HTTP 200 (no 500).
- **Append-only (D-11 / ASSET-05 / Pitfall 2):** `test_update_appends_snapshot` (2 rows, current = latest by as_of_date, prior row byte-identical), `test_manual_create_seeds_first_snapshot` (Asset + exactly 1 snapshot atomically), `test_manual_create_requires_initial_valuation` (400, no orphan Asset), `test_history_immutable` (stored snapshot value unchanged after a `upsert_rate` change), `test_snapshot_read_only_append_only` (two POSTs → two rows, no in-place edit).
- **Isolation (T-08-tenant):** `test_asset_list_is_owner_scoped` (bob's asset absent from alice's list), `test_cross_owner_asset_404` (alice GET/PATCH/DELETE bob's asset id → 404, bob's row untouched), `test_cross_owner_valuation_404` (alice POST to bob's asset valuations → 404, no snapshot appended).

## Task Commits
1. **Task 1: AssetSerializer + ValuationSnapshotSerializer + AssetViewSet + valuations @action + routing** — `3e3671c` (feat)
2. **Task 2: value-resolution, append-only-valuation, and two-user isolation tests (+ money_str fixed-point fix)** — `5004d0d` (test)

**Plan metadata:** this commit (docs: complete plan)

_TDD note: RED/GREEN were tight per task — Task 1 shipped implementation verified by `manage.py check` + grep gates; Task 2 authored the tests, the first run surfaced the money_str scientific-notation bug, fixed, then all 13 + the full suite ran green before commit._

## Files Created/Modified
- `backend/apps/assets/serializers.py` — `AssetSerializer` (value/value_irr/gain/is_stale/last_successful_fetch_at + atomic manual seed + create/update immutability guards), `ValuationSnapshotSerializer` (append-only, value>0), `money_str` helper.
- `backend/apps/assets/viewsets.py` — `AssetViewSet(OwnedModelViewSet)` + append-only `valuations` @action.
- `backend/api/urls.py` — `AssetViewSet` import + `router.register("assets", ...)`.
- `backend/apps/assets/tests/{test_assets_api,test_valuation,test_isolation}.py` — 13 tests.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] money_str emitted scientific notation for large integral money**
- **Found during:** Task 2 (first test run)
- **Issue:** The initial `money_str` used `str(normalized.to_integral_value())`, but `Decimal("4500000000.000").normalize()` → `Decimal("4.5E+9")` and `to_integral_value()` preserves the exponent form, so `value_irr` serialized as `"4.5E+9"` instead of `"4500000000"` — an unreadable, spec-violating wire value.
- **Fix:** Switched to fixed-point formatting `str(f"{normalized:f}")`, which expands the exponent back to a plain decimal string (`"4500000000"` / `"5000"`) and still trims trailing zeros for fractional (non-IRR-default) money.
- **Files modified:** backend/apps/assets/serializers.py
- **Verification:** All 13 new tests + full backend suite (395 passed) green; `grep -c 'str(' serializers.py` = 6 (≥ the 3-gate).
- **Committed in:** 5004d0d (Task 2)

---

**Total deviations:** 1 auto-fixed (a genuine serialization bug, caught by TDD before commit).
**Impact on plan:** None on scope — the contract (decimal-string values) is unchanged; the fix makes the strings actually plain-decimal.

## Issues Encountered
None beyond the money_str bug above. `manage.py check` clean on first run; all acceptance grep gates passed.

## Contract notes for downstream plans (08-05/08-06/08-07)
- The manual-create seed inputs are write-only fields **`initial_value` / `initial_currency` / `initial_as_of_date` / `initial_note`** (NOT `value`/`currency`/… — those names are the computed read-only fields). The 08-02 frontend hooks were built to a generic contract; when 08-06's AddAssetDialog wires manual creation, POST these `initial_*` keys.
- `value` / `value_irr` / `gain` are decimal STRINGS or `null`; `is_stale` is a bool; `last_successful_fetch_at` is an ISO string or `null`. The StalePriceBadge (08-05) consumes `is_stale` + `last_successful_fetch_at`.
- The nested valuation POST is `POST /api/assets/{id}/valuations/` with `{value, currency, as_of_date, note?}` → 201 returning the full re-serialized asset (matches 08-02's `useUpdateValuation`).

## Known Stubs
None — every field is wired to the catalog service and test-covered. Live FX refresh is 08-03 (done); the frontend consumers are 08-05/08-06/08-07.

## Self-Check: PASSED
- All 5 created files + the modified urls.py present on disk.
- Both task commits (`3e3671c`, `5004d0d`) found in git history.
- 13 new tests + full backend suite (395 passed) green; `manage.py check` clean.

---
*Phase: 08-asset-foundation-manual-valuation-currency-holdings*
*Completed: 2026-07-17*
