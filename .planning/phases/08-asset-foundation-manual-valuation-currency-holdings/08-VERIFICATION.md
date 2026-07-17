---
phase: 08-asset-foundation-manual-valuation-currency-holdings
verified: 2026-07-17T18:45:00Z
status: passed
score: 3/3 success criteria verified (39/39 plan must-have truths)
overrides_applied: 0
re_verification:
  previous_status: none
  note: initial verification
requirements_verified:
  - id: ASSET-02
    status: satisfied
  - id: ASSET-05
    status: satisfied
  - id: ASSET-06
    status: satisfied
code_review_fixes_confirmed:
  CR-01: present  # AssetSerializer defaults blank currency name to symbol (serializers.py:265-285)
  WR-01: present  # _value_source_symbols drives get_is_stale + get_last_successful_fetch_at (serializers.py:186-248)
  WR-02: present  # httpx.Client context-managed per fetch (adapters.py:105-122)
  WR-03: present  # save_model binds snapshot.pk onto obj (admin.py:57-63)
  IN-01: present  # valuations @action rejects non-manual with 400 (viewsets.py:44-48)
suites:
  backend_assets: 54 passed
  backend_full: 404 passed
  frontend_assets: 52 passed
  tsc: clean (exit 0)
  worker_pricing_queue: consumed (celery,notifications,pricing live)
---

# Phase 8: Asset Foundation — Manual Valuation & Currency Holdings — Verification Report

**Phase Goal:** Users can track manually-valued assets and currency holdings, on a foundation (shared price catalog + owner-scoped holdings + a stale-price indicator mechanism) that Phase 9's live gold/crypto/TSE pricing will plug into.
**Verified:** 2026-07-17T18:45:00Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (Success Criteria)

| # | Truth | Status | Evidence |
| - | ----- | ------ | -------- |
| 1 | User can track foreign currency holdings with periodically-refreshed exchange rates | ✓ VERIFIED | `Asset(kind="currency")` (models.py:89) valued server-side `quantity × latest_rate(symbol→IRR)` then display-pivoted (serializers.py:153-212). `refresh_fx_rates` @shared_task (tasks.py:43) is beat-scheduled hourly (`crontab(minute=0)`, base.py:298) routed to the `pricing` queue (base.py:244) which the worker consumes live (`active_queues` shows `pricing`). Idempotent upsert on `(source,symbol,fetched_at)` (catalog.py:43). Currency create locked by `test_currency_create_*` + `test_undo_recreate_currency_holding_succeeds`. |
| 2 | User can track manually-valued assets (real estate, vehicles) with user-updated valuations | ✓ VERIFIED | `Asset(kind="manual")` + append-only `ValuationSnapshot(OwnedModel)` (models.py:115). Manual create atomically seeds first snapshot (serializers.py:298-310, ASSET-05). `valuations` @action APPENDS a dated snapshot, never rewrites (viewsets.py:31-58); prior rows immutable. Frontend `ManualAssetAccordion` renders newest-first history with "Current" chip, read-only (ManualAssetAccordion.tsx:54,203); `UpdateValuationDialog` → `useUpdateValuation` POST. Subtypes real_estate/vehicle/other (models.py:13-17). |
| 3 | System shows a visible "stale" indicator when a price source is unavailable, instead of failing silently or breaking | ✓ VERIFIED | `catalog_is_stale` (catalog.py:89) True on missing/never-fetched/last-attempt-failed/threshold-exceeded. `record_failed_attempt` degrades WITHOUT blanking `last_price`/`last_successful_fetch_at` (catalog.py:68). Serializer surfaces `is_stale`+`last_successful_fetch_at` and `value` uses the last-known rate even when stale (serializers.py:153-184 return None only when never-fetched, never crash). `StalePriceBadge` renders a neutral outlined Chip, null when fresh, alongside the always-shown value (StalePriceBadge.tsx:41,56-62; AssetsPage.tsx:174-178). Locked by `test_staleness.py`. |

**Score:** 3/3 success criteria verified. All 39 plan must-have truths across 08-01..08-08 confirmed against source.

### Code-Review Fix Confirmation (08-REVIEW.md)

| ID | Finding | Status | Evidence in code |
| -- | ------- | ------ | ---------------- |
| CR-01 | Blank currency name → 400 | ✓ FIXED | `name` relaxed to `required=False, allow_blank=True`; `validate()` defaults blank currency name to symbol, manual still rejected (serializers.py:80,265-285). Locked: `test_currency_create_without_name_defaults_to_symbol`, `test_currency_create_blank_name_defaults_to_symbol`, `test_manual_create_without_name_rejected`, `test_undo_recreate_currency_holding_succeeds`. |
| WR-01 | Staleness under-reported on display-currency axis | ✓ FIXED | `_value_source_symbols()` covers own symbol AND non-IRR default_currency pivot; drives BOTH `get_is_stale` (any-stale) and `get_last_successful_fetch_at` (oldest input) (serializers.py:186-248). Locked: `test_currency_stale_when_display_currency_rate_stale`. |
| WR-02 | httpx.Client leak | ✓ FIXED | Client context-managed inside `fetch()`, closed on exception; only timeout/transport stored on self (adapters.py:89-122). Locked: `test_no_persistent_client_retained`, `test_base_url_is_constant`. |
| WR-03 | admin save_model no real pk | ✓ FIXED | `obj.pk = snapshot.pk` + `obj.id` + `obj.fetched_at` bound back (admin.py:57-63). Locked: `test_save_model_persists_a_real_pk`. |
| IN-01 | valuations action allowed non-manual | ✓ FIXED | `if asset.kind != "manual": return 400` before save (viewsets.py:44-48). Locked: `test_valuation_rejected_on_currency_asset`. |
| IN-02 | denormalized symbol | ℹ️ SKIPPED (deliberate) | Documented design choice — `upsert_rate` is sole writer; no divergence possible today. |

All 8 named locking tests confirmed present in `backend/apps/assets/tests/`.

### Required Artifacts

| Artifact | Expected | Status |
| -------- | -------- | ------ |
| `backend/apps/assets/models.py` | Unscoped catalog + owner-scoped Asset/ValuationSnapshot, Decimal-only | ✓ VERIFIED |
| `backend/apps/assets/catalog.py` | upsert_rate/latest_rate/catalog_is_stale/record_failed_attempt | ✓ VERIFIED |
| `backend/apps/assets/adapters.py` | FreeMarketFxAdapter, fixed URL, Decimal(str(x)), sanity band | ✓ VERIFIED |
| `backend/apps/assets/tasks.py` | refresh_fx_rates per-source, idempotent, degrade-to-stale, capped retry | ✓ VERIFIED |
| `backend/apps/assets/serializers.py` | server-side value/value_irr/gain/is_stale (decimal strings) | ✓ VERIFIED |
| `backend/apps/assets/viewsets.py` | OwnedModelViewSet + append-only valuations @action | ✓ VERIFIED |
| `backend/apps/assets/admin.py` | scoped AssetAdmin + unscoped catalog admin + D-07 override | ✓ VERIFIED |
| `frontend/src/lib/api/useAssets.ts` | string-typed hooks, invalidateAssets, no Number/parseFloat | ✓ VERIFIED |
| `frontend/src/features/assets/{AssetsPage,AddAssetDialog,ManualAssetAccordion,UpdateValuationDialog,DeleteAssetConfirm,StalePriceBadge}.tsx` | all present, wired | ✓ VERIFIED |
| `frontend/src/app/Router.tsx` + `AppBar.tsx` | /assets ProtectedRoute + Assets nav after Accounts (Savings glyph) | ✓ VERIFIED |

### Key Link Verification

| From | To | Status | Details |
| ---- | -- | ------ | ------- |
| catalog.upsert_rate | PriceSource health + FxRateSnapshot log | ✓ WIRED | update_or_create + health bump (catalog.py:40-65) |
| admin override | upsert_rate(is_manual=True) | ✓ WIRED | admin.py:49-56 — same write path, D-07 |
| tasks.refresh_fx_rates | upsert_rate / record_failed_attempt | ✓ WIRED | tasks.py:60-71 |
| docker worker -Q | pricing queue (CELERY_TASK_ROUTES) | ✓ WIRED | -Q celery,notifications,pricing; live `active_queues` shows pricing |
| serializer get_value_irr | latest_rate / catalog_is_stale | ✓ WIRED | serializers.py:139-248 |
| valuations @action | ValuationSnapshot append | ✓ WIRED | viewsets.py:49-53, owner+asset bound server-side |
| AppBar Assets MenuItem | /assets route → AssetsPage | ✓ WIRED | Router.tsx:46-47, AppBar.tsx:59-61 |
| useCreateAsset/useUpdateValuation | ['assets'] cache invalidation | ✓ WIRED | useAssets.ts:137,152,164,188 |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Backend assets suite | `pytest apps/assets -q` | 54 passed | ✓ PASS |
| Full backend suite (regression) | `pytest -q` | 404 passed | ✓ PASS |
| Frontend assets suite | `vitest run src/features/assets` | 52 passed (8 files) | ✓ PASS |
| Frontend typecheck | `tsc --noEmit` | exit 0, clean | ✓ PASS |
| Worker consumes pricing queue | `celery inspect active_queues` | celery, notifications, pricing | ✓ PASS |

### Requirements Coverage

| Requirement | Description | Status | Evidence |
| ----------- | ----------- | ------ | -------- |
| ASSET-02 | Foreign currency holdings with periodically-refreshed rates | ✓ SATISFIED | SC1 — catalog + hourly refresh_fx_rates on consumed pricing queue |
| ASSET-05 | Manually-valued assets with user-updated valuations | ✓ SATISFIED | SC2 — append-only ValuationSnapshot, atomic first seed, Update-valuation append |
| ASSET-06 | Visible stale indicator, no silent fail/break | ✓ SATISFIED | SC3 — StalePriceBadge + degrade-to-last-known, never blanked/crashed |

REQUIREMENTS.md marks all three Complete (Plan 08-08) — justified by verified behavior + green suites.

### Phase 8/9/10 Boundary

| Boundary rule | Status | Evidence |
| ------------- | ------ | -------- |
| No gold/crypto/TSE kinds (Phase 9) | ✓ HELD | ASSET_KIND_CHOICES = currency, manual only; gold/crypto/tse appear only in Phase-9-readiness comments |
| No net-worth aggregation/trend (Phase 10) | ✓ HELD | No aggregate/net-worth code in apps/assets |
| Admin-only FX override | ✓ HELD | Override only via FxRateSnapshotAdmin; no user-facing rate-override endpoint in viewsets |

### E2E / Live-Stack Note

The 08-08 live real-Chrome E2E (documented in 08-08-SUMMARY.md, established by orchestrator context) exercised the full loop against the running Docker Compose stack. The deterministic currency value used a **D-07 admin manual-override rate** routed through `catalog.upsert_rate(is_manual=True)` (admin.py:49-56) — this writes a genuine bucketed `FxRateSnapshot` DB row and bumps the real `PriceSource` health row, treated identically to a fetched rate (`is_manual` does not affect `catalog_is_stale`, which reads only health fields). This is a legitimate override, NOT a mock/stub. The free-market scraper degrading to stale against the live source is the designed graceful-degradation path.

### Anti-Patterns Found

None blocking. No stubs, placeholders, or empty-return handlers in phase code. Money stays Decimal/string end-to-end on both tiers (no float, no Number/parseFloat in useAssets.ts). One benign vitest console warning (nested-button DOM nesting in accordion test render) — cosmetic, test passes.

### Gaps Summary

No gaps. All 3 success criteria are genuinely TRUE in code and against the running stack; all 5 actionable code-review findings (CR-01, WR-01, WR-02, WR-03, IN-01) are present and test-locked; the foundation (unscoped catalog + owner-scoped holdings + degrade-to-stale mechanism) is generic and Phase-9-ready with no schema change; the phase boundary held. Backend 404/404, assets 54/54, frontend assets 52/52, tsc clean, worker consuming the pricing queue live.

---

_Verified: 2026-07-17T18:45:00Z_
_Verifier: Claude (gsd-verifier)_
