---
phase: 09-live-market-pricing-gold-crypto-tse
plan: 02
subsystem: ui
tags: [react, react-query, i18next, typescript, tanstack-query, tse, gold, crypto]

# Dependency graph
requires:
  - phase: 08-asset-foundation
    provides: useAssets hook module (Asset/AssetKind/AssetCreatePayload types, useUpdateValuation shape, assets i18n namespace), StalePriceBadge
  - phase: 09-01-backend-foundation
    provides: gold/crypto/tse asset kinds, PriceSource.display_name, unscoped TseInstrument local index (the resolve @action target)
provides:
  - "AssetKind extended to currency|gold|crypto|tse|manual (constant-list, no shape change)"
  - "Asset wire type read-only display metadata: display_name/unit/resolved_name (string|null, 09-04 serializer-supplied — never a bilingual dict)"
  - "ResolvedTicker type + useResolveTicker mutation hook targeting the LOCAL 09-04 GET tse resolve @action"
  - "Phase-9 assets i18n copy in both en + fa (kind/filter gold/crypto/tse, field.goldInstrument/coin/ticker/tickerPlaceholder, row.grams/coins/coinAmount/shares, ticker.checking/resolved/notFound, instrument.*, coin.*, validation.tickerRequired)"
affects: [09-06-assetspage-rows, 09-07-addassetdialog, 09-04-serializer-resolve]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Frontend foundation built to a not-yet-implemented endpoint contract (mirrors 08-02): the useResolveTicker hook targets the 09-04 resolve @action, mocked in tests"
    - "Serializer-supplied display metadata typed string|null (never a bilingual dict); gold/crypto rows localize client-side via instrument.*/coin.* i18n keys, tse uses the server resolved_name"
    - "Resolve modeled as a useMutation (not a query) so the dialog fires it explicitly on debounce/blur and branches on a thrown typed apiMutationError(status)"

key-files:
  created: []
  modified:
    - frontend/src/lib/api/useAssets.ts
    - frontend/src/lib/api/useAssets.test.ts
    - frontend/src/i18n/locales/en/assets.json
    - frontend/src/i18n/locales/fa/assets.json
    - frontend/src/features/assets/AddAssetDialog.test.tsx
    - frontend/src/features/assets/AssetsPage.test.tsx
    - frontend/src/features/assets/DeleteAssetConfirm.test.tsx
    - frontend/src/features/assets/ManualAssetAccordion.test.tsx
    - frontend/src/features/assets/UpdateValuationDialog.test.tsx

key-decisions:
  - "display_name/unit/resolved_name LOCKED to string|null (per plan-check) — the serializer never returns a bilingual dict; gold/crypto localize client-side, tse reads the server resolved company name"
  - "useResolveTicker is a mutation, not a query — the AddAssetDialog fires it on debounce/blur and reads .mutateAsync/.status; a 400 miss throws a typed apiMutationError so the dialog branches to its not-found state instead of swallowing the miss"
  - "ins_code carried as a STRING (17-digit insCode, byte-identical, never a Number) — same precision discipline as money/quantity (D-13)"

patterns-established:
  - "Contract-first frontend foundation (08-02 analog): the resolve hook + display fields are mockable against the 09-04 contract before it exists"
  - "New required Asset fields backfilled across all Phase-8 test fixtures (makeAsset factories) to keep tsc green"

requirements-completed: [ASSET-01, ASSET-03, ASSET-04]

# Metrics
duration: 12min
completed: 2026-07-18
---

# Phase 9 Plan 02: Frontend Foundation Summary

**Extended `useAssets` with the gold/crypto/tse AssetKind union + serializer-supplied `display_name`/`unit`/`resolved_name` (string|null), added the `useResolveTicker` mutation hook for the بورس ticker-resolve affordance against the LOCAL 09-04 endpoint, and shipped ~25 Phase-9 `assets` i18n keys in both en and fa with ZWNJ-correct Persian.**

## Performance

- **Duration:** ~12 min
- **Tasks:** 2 (Task 1 TDD: RED + GREEN)
- **Files modified:** 9 (2 product + 7 test/i18n)

## Accomplishments
- `AssetKind` widened to `currency | gold | crypto | tse | manual` (constant-list, no shape change) and `Asset` gains three read-only serializer-supplied display fields typed `string | null` — never a bilingual dict, never a `Number`.
- `useResolveTicker()` mutation hits `GET /api/assets/tse/resolve?q=…` (LOCAL 09-04 @action, never TSETMC in the request path), returns `{ ins_code, name }` on a hit and throws a typed `apiMutationError(status 400)` on a miss so the dialog can branch to its not-found state. `ResolvedTicker` type exported.
- Every Phase-9 UI-SPEC copy key added to both `en/assets.json` and `fa/assets.json` with identical paths — EN `_one`/`_other` plurals for `row.coins`/`row.shares`, FA single form, ZWNJ preserved in `نیم‌سکه`/`ربع‌سکه`/`بیت‌کوین`.
- Money and quantity stay decimal strings end-to-end (grep gate `parseFloat|Number(` == 0 in useAssets.ts).

## Task Commits

Each task committed atomically:

1. **Task 1 (RED): failing tests for useResolveTicker + gold Asset display metadata** — `3f0bd6b` (test)
2. **Task 1 (GREEN): extend AssetKind + Asset display metadata + useResolveTicker** — `9b22ed7` (feat)
3. **Task 2: Phase-9 assets i18n keys (en + fa)** — `3d07ee8` (feat)

**Plan metadata:** _(this docs commit)_

## Files Created/Modified
- `frontend/src/lib/api/useAssets.ts` — extended AssetKind, added display_name/unit/resolved_name + ResolvedTicker + useResolveTicker
- `frontend/src/lib/api/useAssets.test.ts` — resolve hit/miss tests + gold fixture type assertion + display-metadata backfill
- `frontend/src/i18n/locales/en/assets.json` / `fa/assets.json` — Phase-9 copy keys
- `frontend/src/features/assets/{AddAssetDialog,AssetsPage,DeleteAssetConfirm,ManualAssetAccordion,UpdateValuationDialog}.test.tsx` — backfilled the three new required Asset fields in each `makeAsset` fixture

## Decisions Made
- `display_name`/`unit`/`resolved_name` typed `string | null` (locked by plan-check) — the serializer returns plain strings; bilingual localization for gold/crypto happens client-side via `instrument.*`/`coin.*` i18n keys, tse uses the server `resolved_name`.
- Resolve modeled as a mutation (not a query) so the dialog controls firing and error branching.
- `ins_code` typed as a string to preserve the 17-digit insCode byte-identically.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Backfilled the new required Asset fields across 5 Phase-8 test fixtures**
- **Found during:** Task 1 (GREEN — tsc gate)
- **Issue:** Adding `display_name`/`unit`/`resolved_name` as required Asset fields broke the `makeAsset` factory objects in AddAssetDialog/AssetsPage/DeleteAssetConfirm/ManualAssetAccordion/UpdateValuationDialog test files (`undefined` not assignable to `string | null`), failing `tsc --noEmit`.
- **Fix:** Added `display_name: null, unit: null, resolved_name: null` to each factory base object (test-only, no product-code change).
- **Files modified:** the 5 `*.test.tsx` files above.
- **Verification:** `tsc --noEmit` clean; full frontend suite 58 files / 453 tests green.
- **Committed in:** `9b22ed7` (Task 1 GREEN commit).

**2. [Rule 1 - grep-from-prose hygiene] Reworded one comment so the `tse/resolve` gate counts only real code**
- **Found during:** Task 1 (GREEN — acceptance grep)
- **Issue:** Acceptance criterion `grep -c 'tse/resolve' … returns 1` counted 2 (a comment mention + the real URL literal).
- **Fix:** Reworded the hook comment to say "the 09-04 GET resolve @action" so the literal `tse/resolve` appears only in the fetch URL — zero behavior change (same class as Phases 3/6/7/08-*).
- **Files modified:** `frontend/src/lib/api/useAssets.ts`.
- **Verification:** `grep -c 'tse/resolve'` now returns exactly 1.
- **Committed in:** `9b22ed7` (Task 1 GREEN commit).

---

**Total deviations:** 2 auto-fixed (1 blocking, 1 grep-hygiene)
**Impact on plan:** Both necessary to keep the contract type-safe and satisfy the acceptance gates. No scope creep — no product behavior beyond the plan.

## Issues Encountered
None beyond the deviations above.

## TDD Gate Compliance
Task 1 followed RED → GREEN: `3f0bd6b` (test, useResolveTicker not a function / 2 failing) → `9b22ed7` (feat, all 12 tests pass). No REFACTOR needed.

## Threat Model Compliance
- **T-09-precision:** money/quantity + `ins_code` all typed `string | null`; grep gate `parseFloat|Number(` == 0 in useAssets.ts.
- **T-09-resolve:** `useResolveTicker` throws a typed `apiMutationError(status)` the dialog branches on; the 400 miss path is test-pinned.
- **T-09-copy:** both-locale key parity + JSON-parse verified (goldInstrument en==fa==1, instrument-set en==fa==5, ticker-states en==fa==3, ZWNJ present).

## User Setup Required
None — no external service configuration.

## Next Phase Readiness
- The wire contract the two UI plans consume is in place: 09-06 (AssetsPage gold/crypto/tse rows) and 09-07 (AddAssetDialog branches + inline ticker resolve) can build against `AssetKind`, the `Asset` display fields, `useResolveTicker`, and the `assets` namespace keys.
- 09-04 must implement the serializer to actually supply `display_name`/`unit`/`resolved_name` and the `GET /api/assets/tse/resolve` @action returning `{ ins_code, name }` (400 on miss) — the contract this plan built against.
- ASSET-01/03/04 remain functionally Pending at the phase level (project precedent flips them Complete only after the 09-08 live E2E) though listed in this plan's `requirements` frontmatter.

## Known Stubs
None — all keys resolve real copy and the hook targets the defined 09-04 contract (contract-first, mockable, exactly like 08-02).

## Self-Check: PASSED
- SUMMARY.md exists at the expected path.
- Task commits verified in git log: `3f0bd6b` (T1 RED), `9b22ed7` (T1 GREEN), `3d07ee8` (T2 i18n).

---
*Phase: 09-live-market-pricing-gold-crypto-tse*
*Completed: 2026-07-18*
