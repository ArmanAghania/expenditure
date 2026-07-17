---
phase: 08-asset-foundation-manual-valuation-currency-holdings
plan: 08
subsystem: verification
tags: [route, nav, e2e, playwright, real-chrome, assets, fx, stale, append-only, phase-close]

# Dependency graph
requires:
  - phase: 08-asset-foundation-manual-valuation-currency-holdings
    plan: 06
    provides: "AssetsPage (unified kind-badged list) + type-adaptive AddAssetDialog + currency rows + reversible Undo delete"
  - phase: 08-asset-foundation-manual-valuation-currency-holdings
    plan: 07
    provides: "ManualAssetAccordion (append-only valuation history) + UpdateValuationDialog + neutral DeleteAssetConfirm"
  - phase: 08-asset-foundation-manual-valuation-currency-holdings
    plan: 04
    provides: "AssetSerializer IRR->default_currency value resolution + is_stale + append-only valuations + isolation"
  - phase: 08-asset-foundation-manual-valuation-currency-holdings
    plan: 03
    provides: "refresh_fx_rates task on the CONSUMED pricing queue + catalog manual-override (D-07) seed path"
provides:
  - "/assets ProtectedRoute + the Assets hamburger nav item (Savings glyph, after Accounts) -- the feature is now reachable"
  - "Live real-Chrome end-to-end proof of the whole Phase-8 loop (currency value + stale-badge-with-last-known-value + gain/loss + manual append-only valuation history + both delete flows)"
  - "ASSET-02 + ASSET-05 + ASSET-06 marked Complete in REQUIREMENTS.md after the genuine pass"
  - "Phase 8 CLOSED (8/8 plans)"
affects: []

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Live real-Chrome E2E via playwright-core channel:chrome against the running Docker Compose stack (prior-phase precedent 07-08/06-12/05-09)"
    - "Refetch via the kind-filter toggle (re-keys useAssetsQuery) instead of a full page reload, so the in-memory JWT survives across a server-side data change"
    - "Deterministic FX proof: stop celery-beat/worker during the browser run so no background/retrying refresh_fx_rates clobbers the seeded manual rate (the pricing-queue proof is captured separately beforehand)"

key-files:
  created:
    - .planning/phases/08-asset-foundation-manual-valuation-currency-holdings/08-08-SUMMARY.md
    - .planning/phases/08-asset-foundation-manual-valuation-currency-holdings/deferred-items.md
  modified:
    - frontend/src/app/Router.tsx
    - frontend/src/app/AppBar.tsx
    - frontend/src/app/AppBar.test.tsx
    - .planning/REQUIREMENTS.md
    - .planning/ROADMAP.md
    - .planning/STATE.md

key-decisions:
  - "ASSET-02/05/06 flipped to Complete ONLY after the genuine six-stage live pass (never marked on unproven ground -- every prior phase's precedent)"
  - "The USD->IRR rate was SEEDED via the D-07 admin manual-override path (catalog.upsert_rate(is_manual=True)), NOT live-fetched -- the live free-market scraper is blocked (session-token ValueError), which is the designed manual-override fallback; the live fetch was still exercised to prove the pricing queue + degrade path"
  - "celery-beat/worker stopped during the browser E2E for a deterministic rate proof, restarted + pricing reconsumed afterward"

requirements-completed: [ASSET-02, ASSET-05, ASSET-06]

# Metrics
duration: ~55min
completed: 2026-07-17
---

# Phase 8 Plan 08: Route + Nav Wiring + Full-Suite Gate + Live real-Chrome E2E + REQUIREMENTS Completion Summary

**Phase 8 is proven end-to-end against the live Docker Compose stack: the `/assets` route + Assets nav item make the feature reachable, both full suites are green (backend 395/395, frontend 450/450 across 58 files + tsc clean), the refresh task genuinely runs on the consumed `pricing` queue, and a non-mocked live real-Chrome pass drove the whole Phase-8 loop in a real browser -- real signup -> Mailpit-verify -> login -> /assets, a currency holding resolving to IRR 4,500,000,000 in default_currency, the StalePriceBadge appearing with the last-known value STILL shown, a gain delta of +IRR 500,000,000 (12.5%), a manual real-estate asset whose Update-valuation APPENDS a second newest-first snapshot with the "Current" chip and an unchanged prior, and both delete flows (neutral confirm for the manual asset, reversible Undo for the currency holding) -- after which ASSET-02/05/06 were flipped to Complete and all throwaway data was deleted with zero residue re-confirmed.**

## Performance

- **Duration:** ~55 min
- **Completed:** 2026-07-17
- **Tasks:** 2 (route/nav wiring; full-suite gate + live E2E + REQUIREMENTS completion)

## Task 1 -- /assets route + Assets nav item (commit 52b0c2f)

- `frontend/src/app/Router.tsx`: imported `AssetsPage` and added a `/assets` route wrapped in `ProtectedRoute`, exactly like `/accounts` / `/transactions`.
- `frontend/src/app/AppBar.tsx`: imported the `Savings` icon (export verified resolvable in-container) and added an "Assets" `MenuItem` (`t("assets:nav")`, navigates to `/assets`) immediately AFTER Accounts and before Categories -> Dashboard -> Transactions -> Cheques -> Recurring -> Accounts -> **Assets** -> Categories -> Income sources -> Settings -> (divider) -> Sign out.
- `frontend/src/app/AppBar.test.tsx`: nav-order/count assertion updated to 10 items with "Assets" immediately after "Accounts". `vitest run src/app/AppBar.test.tsx` = 6 passed; `tsc --noEmit` clean.

## Task 2 -- Full-suite gate + live E2E + REQUIREMENTS completion

### Full-suite green gate (against the running stack)

| Suite | Command | Result |
|-------|---------|--------|
| Backend | `docker compose exec -T backend pytest -q` | **395 passed** (29.45s) |
| Frontend | `docker compose exec -T frontend npx vitest run` | **450 passed** (58 files) |
| Types | `docker compose exec -T frontend npx tsc --noEmit` | **clean (exit 0)** |

### Pricing queue + live FX (the single manual-only verification, 08-VALIDATION.md)

- `celery -A config inspect active_queues` lists **all three** queues incl. `pricing` (the 08-03 BLOCKING `-Q` fix, verified live end-to-end).
- A dispatched `refresh_fx_rates.delay()` was **RECEIVED + EXECUTED** by the worker from the `pricing` queue; against the LIVE free-market source it degraded to stale with `refresh_fx_rates degraded for freemarket_fx: ValueError` / `retry: Retry in 180s: ValueError('freemarket_fx: session token not found')` -- the designed A3 fragile-scraper degrade path (T-08-scraper *accept*; D-07 manual override is the fallback).
- **Rates seeded vs fetched:** the USD->IRR rate used in the E2E was **SEEDED via the D-07 admin manual-override path** (`catalog.upsert_rate(slug="freemarket_fx", symbol="USD", rate=900000, fetched_at=now, is_manual=True)`), **NOT live-fetched** (the live source is blocked). The live fetch was still genuinely exercised to prove the queue + degrade path.

### Live real-Chrome E2E (genuine, non-mocked)

**Harness:** playwright-core 1.61.1, `channel: "chrome"`, headless, against the running stack at `http://localhost:5173`. English pinned via `localStorage.locale=en` + a seeded `UserSettings.locale="en"` / `default_currency="IRR"` (server-wins LocaleSync). Server steps (settings seed, rate seed/stale/refresh, inspect, cleanup) run through `manage.py shell` inside the backend container -- genuine non-mock DB writes, not app mocks.

**Auth (genuine):** unauthenticated `/assets` first redirected to `/login` (ProtectedRoute guard, T-08-tenant) -> real `/signup` form submit -> the confirmation email really landed in **Mailpit** -> the key was extracted (URL-decoded) and POSTed to allauth headless `email/verify` (HTTP 401 = verified, login-still-required) -> real `/login` form -> JWT SPA -> navigate to `/assets` via the **Assets nav item**; the page heading rendered English "Assets".

| # | Stage | Concrete browser-inspected evidence |
|---|-------|-------------------------------------|
| a | Guard + auth + nav | `/assets` while unauth -> `/login`; real signup -> Mailpit email -> verify (401) -> login -> reached `/assets` via the Assets menu item; heading = "Assets" |
| b | Currency holding value | Created USD, qty 5000 -> row shows `IRR 4,500,000,000` (= 5000 x the seeded 900,000 rate) in default_currency, `$5,000.00 held`, rate line `$1.00 = IRR 900,000`, and **NO** stale badge (fresh rate) |
| c | Stale badge + last-known value | `record_failed_attempt` on the USD source -> refetch -> the **StalePriceBadge** ("Rate from in the last hour") appears **AND** the last-known `IRR 4,500,000,000` is STILL shown (never blanked) -- **ASSET-06 proven live** |
| d | Gain/loss delta | Re-seeded fresh; edited the holding to add cost basis 4,000,000,000 IRR -> the delta **`+IRR 500,000,000 (12.5%)`** appears with direction color; the value figure stays neutral |
| e | Manual append-only history | Created a real-estate asset (initial valuation 5,000,000,000 IRR) -> **Update valuation** appended a second snapshot (5,500,000,000) -> the accordion shows **2 snapshots newest-first**: row 1 = `IRR 5,500,000,000` + "Current" chip, row 2 = `IRR 5,000,000,000` (no chip, unchanged); the summary current value is `IRR 5,500,000,000` -- **ASSET-05 append-only proven live** |
| f | Both delete flows | Manual asset: neutral confirm dialog ("Delete this asset?"), confirm button = `MuiButton-contained MuiButton-colorPrimary` (**NEUTRAL, never Destructive-red**) -> accordion gone. Currency holding: delete -> info Snackbar with **Undo** -> Undo re-creates the holding (restored) |

### Zero-residue teardown (re-confirmed independently)

Throwaway data deleted leaf-first (valuations -> assets -> user) plus the seeded catalog rows. Independent re-confirmation: `e2e_users=0`, `total_assets=0`, `total_valuations=0`, `freemarket_fx/USD sources=0`, `freemarket_fx/USD snapshots=0`. celery-beat + celery-worker restarted afterward and the `pricing` queue is reconsumed.

### REQUIREMENTS completion (only after the pass)

- `grep -c '[x] **ASSET-02'` -> **1**, `ASSET-05` -> **1**, `ASSET-06` -> **1**.
- Traceability rows: ASSET-02 + ASSET-05 + ASSET-06 -> **Complete (Plan 08-08)** (3 rows).

## Deviations from Plan

### Harness reconciliations (Rule 3 -- blocking issues resolved to enable a genuine, deterministic pass)

**1. [Rule 3 - Blocking] A background `refresh_fx_rates` racily clobbered the seeded rate to stale mid-run**
- **Issue:** celery-beat's hourly schedule + the dispatched task's retries call `record_failed_attempt` on `freemarket_fx/USD`, flipping the seeded fresh rate to stale unpredictably -- the currency row showed a stale badge at stage (b) when it should have been fresh.
- **Fix:** stopped `celery-beat` + `celery-worker` during the browser E2E for a deterministic rate proof, then restarted both (pricing reconsumed, verified). The pricing-queue proof was captured separately BEFORE stopping them, so nothing was lost. This is a harness timing reconciliation, not a product change.

**2. [Rule 3 - Blocking] A full page reload dropped the in-memory JWT**
- **Issue:** forcing a data refetch via `page.reload()` after a server-side rate change intermittently dropped the SPA's in-memory access token.
- **Fix:** refetch via the kind-filter toggle (re-keys `useAssetsQuery` -> fresh GET) instead of a reload, preserving auth + React state. Harness-only.

### Out-of-scope discovery (logged, not fixed)

**[deferred] Currency-create requires a non-blank `name`, but the AddAssetDialog labels the currency name field optional.**
- Found during stage (b): a currency create with an empty name returns `400 {"name":["This field may not be blank."]}` (the serializer requires `name` for all kinds; the 08-06 dialog renders the currency name field non-required).
- Pre-existing in 08-06/08-04, **NOT** caused by 08-08's route/nav wiring -> per the executor scope boundary it is logged to `deferred-items.md`, not fixed here. The E2E supplied a name. Suggested future fix: default a currency name to its symbol, mark the field required for currency, or relax the serializer.

**No product-code changes beyond Task 1's route/nav wiring.**

## Known Stubs

None -- the loop is real: genuine signup/verify/login, real DRF create/edit/valuation-append/delete, real server-side value resolution + staleness, real browser rendering.

## Threat Flags

None. The plan's `<threat_model>` mitigations are honored: **T-08-tenant** (unauthenticated `/assets` guard confirmed first, redirects to /login); **T-08-queue** (the refresh task proven to run on the consumed `pricing` queue end-to-end); **T-08-scraper** (*accept* -- the blocked live source degraded to stale and the D-07 manual override seeded the catalog, the app never hard-depends on the scraper).

## User Setup Required

None -- no new deps, env vars, or migrations. (playwright-core + Chrome are host test-only tooling; the seeded catalog rows + throwaway user were deleted.)

## Next Phase Readiness

- **Phase 8 CLOSED** (8/8 plans). ASSET-02 + ASSET-05 + ASSET-06 live-verified and Complete.
- Recommended next: `/gsd-verify-work` (independent phase verification / code review) then Phase 9 (Live Market Pricing -- Gold, Crypto & TSE), which plugs into the generic Asset model + reusable StalePriceBadge with no schema change.

## Self-Check: PASSED

- `.planning/phases/08-asset-foundation-manual-valuation-currency-holdings/08-08-SUMMARY.md` written (this file).
- REQUIREMENTS.md: ASSET-02/05/06 checkbox `[x]` = 1 each; traceability "Complete (Plan 08-08)" = 3 (verified by grep).
- ROADMAP.md: Phase 8 `[x]`, plan 08-08 `[x]`, progress row `8/8 | Complete | 2026-07-17`.
- STATE.md: Phase 8 marked COMPLETE (8/8), current focus advanced to Phase 9.
- Live pass genuinely observed (six stages, concrete IRR-figure + stale-badge + append-only evidence); zero residue independently re-confirmed.

---
*Phase: 08-asset-foundation-manual-valuation-currency-holdings*
*Completed: 2026-07-17*
