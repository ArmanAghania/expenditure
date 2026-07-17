---
phase: 08-asset-foundation-manual-valuation-currency-holdings
plan: 01
subsystem: database
tags: [django, drf, postgres, decimal, celery, multi-tenant, assets, pricing, fx]

# Dependency graph
requires:
  - phase: 03-accounts-categories
    provides: OwnedModel/OwnedManager base, CURRENCY_CHOICES, DecimalField(20,3) money ceiling, OwnedModelAdmin + admin_site
  - phase: 01-foundation
    provides: CELERY_TASK_ROUTES apps.assets.tasks.* -> pricing (load-bearing app name)
provides:
  - "apps.assets Django app registered + migrated on the live dev DB (four assets_* tables)"
  - "UNSCOPED shared price catalog: PriceSource (per-(slug,symbol) health) + append-only FxRateSnapshot (uniq bucket)"
  - "OWNER-SCOPED holdings: generic Asset(OwnedModel) (kind currency|manual) + append-only ValuationSnapshot(OwnedModel)"
  - "catalog.py single write path: upsert_rate / record_failed_attempt / latest_rate / catalog_is_stale"
  - "Assets admin: scoped Asset/ValuationSnapshot + unscoped catalog admin with the D-07 manual-override routing through upsert_rate"
  - "FX_STALE_THRESHOLD_HOURS setting (D-09) + shared Phase-8 test conftest fixtures"
affects: [08-02, 08-03, 08-04, 08-05, 08-06, 08-07, 08-08, phase-09-live-pricing, phase-10-net-worth]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Two-tier asset model: unscoped shared catalog (plain models.Model) vs owner-scoped holdings (OwnedModel)"
    - "Append-only price/valuation history with a UniqueConstraint natural-key bucket for retry idempotency"
    - "Thin catalog service as the single write path both the Celery task (08-03) and the admin override (D-07) funnel through"

key-files:
  created:
    - backend/apps/assets/__init__.py
    - backend/apps/assets/apps.py
    - backend/apps/assets/models.py
    - backend/apps/assets/catalog.py
    - backend/apps/assets/admin.py
    - backend/apps/assets/migrations/0001_initial.py
    - backend/apps/assets/tests/conftest.py
    - backend/apps/assets/tests/test_models.py
    - backend/apps/assets/tests/test_catalog.py
    - backend/apps/assets/tests/test_staleness.py
  modified:
    - backend/config/settings/base.py

key-decisions:
  - "Catalog (PriceSource/FxRateSnapshot) is plain models.Model, NOT OwnedModel — prices are identical for every user (D-05/CLAUDE.md shared-catalog exception)"
  - "Rate/quantity/last_price = DecimalField(30,8) (Phase-9 crypto/gold ready); value/cost_basis = DecimalField(20,3) (mirror Account); as_of_date = DateField (Gregorian)"
  - "upsert_rate is the single write path; the admin manual override calls it with is_manual=True so the catalog treats a hand-entered rate identically to a fetched one (D-07)"
  - "record_failed_attempt flips last_attempt_ok=False WITHOUT blanking last_price/last_successful_fetch_at — last-known value is never lost (ASSET-06)"

patterns-established:
  - "Unscoped-shared-catalog vs owner-scoped-holdings split for globally-identical vs per-user data"
  - "Idempotent append-only snapshot upsert (update_or_create on the natural-key bucket + health-row bump) as the single write path"
  - "catalog_is_stale(missing | never-fetched | last-failed | aged>threshold) as the reusable ASSET-06 staleness mechanism"

requirements-completed: []  # ASSET-02/05/06 are phase-level; flipped to Complete only after the 08-08 live E2E (project precedent)

# Metrics
duration: ~20min
completed: 2026-07-17
---

# Phase 8 Plan 01: Asset Foundation Backend Summary

**New apps.assets app with the unscoped shared price catalog (PriceSource + append-only FxRateSnapshot) and owner-scoped holdings (generic Asset + append-only ValuationSnapshot), the catalog thin-service single-write-path (upsert_rate/latest_rate/catalog_is_stale), and the scoped/unscoped admin with the D-07 manual-override — migrated on the live dev DB.**

## Performance

- **Duration:** ~20 min
- **Tasks:** 2 (both TDD)
- **Files created:** 10; **modified:** 1

## Accomplishments
- Registered `apps.assets` in INSTALLED_APPS and applied `0001_initial` to the live dev DB — all four `assets_*` tables confirmed present via `connection.introspection.table_names()`; `manage.py check` clean; `makemigrations --check --dry-run` shows no pending changes.
- Locked two-tier data model: UNSCOPED `PriceSource` (health row: last_price/last_successful_fetch_at/last_attempt_at/last_attempt_ok, `uniq_source_symbol`) + append-only `FxRateSnapshot` (`uniq_snapshot_bucket` on (source,symbol,fetched_at) for retry-idempotent history); OWNER-SCOPED `Asset(OwnedModel)` (generic kind currency|manual + subtype + symbol + quantity + optional cost_basis/cost_currency) + append-only `ValuationSnapshot(OwnedModel)` (value/currency/as_of_date DateField Gregorian/note).
- Decimal-only throughout (rate/quantity/last_price 30/8, value/cost_basis 20/3 — zero FloatField, D-13). `FX_STALE_THRESHOLD_HOURS=24` configurable setting (D-09).
- `catalog.py` single write path: `upsert_rate` (idempotent `update_or_create` on the bucket + PriceSource health bump; `is_manual=True` for the admin override), `record_failed_attempt` (degrades to stale without blanking last-known value), `latest_rate`, `catalog_is_stale`.
- Admin: `AssetAdmin`/`ValuationSnapshotAdmin` under `OwnedModelAdmin` on `admin_site` (asset FK owner-scoped, Pitfall 7); `PriceSource`/`FxRateSnapshot` plain `ModelAdmin` (unscoped by design); `FxRateSnapshot.save_model` routes hand-entered rates through `catalog.upsert_rate(...is_manual=True)` (D-07 identical write path).
- Shared Phase-8 test conftest (price_source/fx_snapshot/currency_asset/manual_asset, reusing root alice/bob) + 16 tests (models 5, catalog 6, staleness 5) green; full backend suite **366 passed**, no regressions.

## Task Commits

Each task was committed atomically:

1. **Task 1: Register apps.assets + four models + migration + settings + conftest + no-float/scoping/bucket tests** — `4144c79` (feat)
2. **Task 2: catalog.py thin-service + admin (scoped holdings + unscoped catalog D-07 override) + catalog/staleness tests** — `6b42f85` (feat)

**Plan metadata:** this commit (docs: complete plan)

_TDD note: RED and GREEN were tight per task (tests + implementation authored together, run to green before commit); no separate refactor commit was needed._

## Files Created/Modified
- `backend/apps/assets/models.py` — PriceSource, FxRateSnapshot (unscoped catalog), Asset(OwnedModel), ValuationSnapshot(OwnedModel)
- `backend/apps/assets/catalog.py` — upsert_rate / record_failed_attempt / latest_rate / catalog_is_stale + STALE_THRESHOLD helper
- `backend/apps/assets/admin.py` — scoped Asset/ValuationSnapshot admin + unscoped catalog admin with the D-07 manual-override save_model
- `backend/apps/assets/apps.py` — AssetsConfig
- `backend/apps/assets/migrations/0001_initial.py` — the four-model migration (applied to live DB)
- `backend/apps/assets/tests/{conftest,test_models,test_catalog,test_staleness}.py` — shared fixtures + 16 Wave-0 tests
- `backend/config/settings/base.py` — `"apps.assets"` in INSTALLED_APPS + `FX_STALE_THRESHOLD_HOURS = 24`

## Migration / DB Confirmation
- `makemigrations assets` → `0001_initial`; `manage.py check` = 0 issues; `migrate` applied `assets.0001_initial` OK.
- Live-DB assertion passed: `assets_asset`, `assets_pricesource`, `assets_fxratesnapshot`, `assets_valuationsnapshot` all exist.
- `makemigrations assets --check --dry-run` → "No changes detected" (exit 0).

## Decisions Made
None beyond the plan — all locked CONTEXT decisions (D-02/D-05/D-07/D-09/D-11/D-13) followed as specified. The plan's discretion points (30/8 rate precision, 24h staleness default) were adopted per 08-RESEARCH.md.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Acceptance-gate hygiene] Reworded comments to satisfy literal grep gates**
- **Found during:** Tasks 1 and 2
- **Issue:** The plan's acceptance criteria include literal `grep -c 'FloatField' models.py == 0` and `grep -c 'is_manual=True' admin.py == 1`, but explanatory comments/docstrings mentioned "Never FloatField" (2 lines) and "with is_manual=True" (an extra line), over-counting the gates.
- **Fix:** Reworded the prose to "Decimal-only" and "flagged manual" respectively — no code/behavior change; the field declarations and the single real `is_manual=True` call are unchanged and test-proven.
- **Files modified:** backend/apps/assets/models.py, backend/apps/assets/admin.py
- **Verification:** `grep -c FloatField models.py` = 0; `grep -c 'is_manual=True' admin.py` = 1; all 16 tests + full suite green.
- **Committed in:** 4144c79 (Task 1), 6b42f85 (Task 2)

---

**Total deviations:** 1 class auto-fixed (grep-from-prose hygiene — same benign class documented in Phases 3/6/7).
**Impact on plan:** Cosmetic comment wording only. No scope creep, no behavior change.

## Issues Encountered
None. Migration, check, and all tests passed on first full run.

## Known Stubs
None — every field is wired and test-covered. The live FX adapter + refresh task are intentionally out of scope (08-03), and the value-resolution serializer is 08-04; these are separate planned plans, not stubs.

## User Setup Required
None — no external service configuration required for this plan. (The docker-compose `pricing`-queue `-Q` fix and the live FX source are 08-03's concern.)

## Next Phase Readiness
- Backend foundation is in place for every later Phase-8 backend plan: 08-03 (adapter + `refresh_fx_rates` calling `catalog.upsert_rate`), 08-04 (AssetSerializer reading `latest_rate`/`catalog_is_stale`), and the shared conftest fixtures are ready to reuse.
- No blockers. The `pricing` queue consumption gap (worker `-Q`) remains a BLOCKING config change for 08-03, as flagged in research — not applicable to this data-only plan.

## Self-Check: PASSED
- All five spot-checked created files exist (models/catalog/admin/migration/conftest).
- Both task commits (`4144c79`, `6b42f85`) found in git history.

---
*Phase: 08-asset-foundation-manual-valuation-currency-holdings*
*Completed: 2026-07-17*
