---
phase: 08-asset-foundation-manual-valuation-currency-holdings
plan: 02
subsystem: ui
tags: [react, tanstack-query, i18next, typescript, decimal, bilingual, assets]

# Dependency graph
requires:
  - phase: 07-document-attachments
    provides: "useCheques/useAttachments hook idiom + apiFetch/apiMutationError client + i18n 4-touch namespace registration pattern"
  - phase: 02-locale-foundation
    provides: "react-i18next namespace machinery, ZWNJ-correct Persian copy conventions, Persian-digit utilities"
provides:
  - "useAssets.ts: Asset + ValuationSnapshot wire types (Decimal-as-string), useAssetsQuery (next-cursor pagination), useCreateAsset/useUpdateAsset/useDeleteAsset/useUpdateValuation, shared invalidateAssets helper"
  - "assets i18n namespace (en + fa) transcribed verbatim from the 08-UI-SPEC Copywriting Contract, ZWNJ-preserved"
affects: [08-05-StalePriceBadge, 08-06-AssetsPage, 08-07-ManualAssetAccordion, 08-04-serializer-contract]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Contract-based frontend data layer built to the not-yet-implemented 08-04 endpoint (mirrors 07-02): Decimal-as-string money, DRF next-cursor pagination, ['assets'] invalidation, nested valuation @action POST"
    - "Front-loaded bilingual copy: the entire assets namespace transcribed before any UI plan so no later plan invents strings"

key-files:
  created:
    - frontend/src/lib/api/useAssets.ts
    - frontend/src/lib/api/useAssets.test.ts
    - frontend/src/i18n/locales/en/assets.json
    - frontend/src/i18n/locales/fa/assets.json
  modified:
    - frontend/src/i18n/index.ts

key-decisions:
  - "Money stays a string end-to-end in useAssets.ts — zero Number()/parseFloat() (D-13, threat T-08-precision)"
  - "Single shared invalidateAssets(queryClient) helper so all four mutations invalidate ['assets'] identically (cannot drift)"
  - "useDeleteAsset throws typed apiMutationError (not a bare Error) so the currency Undo path + manual confirm-delete can branch on err.status"
  - "Persian relative-count keys ship both _one and _other with the same single-form string (matches the repo's existing fa/notifications.json pattern; i18next-correct for fa plural categories)"

patterns-established:
  - "useAssets mirrors useCheques verbatim: paginated next-walk query, shared invalidate helper, nested @action POST (useUpdateValuation ↔ useCashCheque)"
  - "assets namespace registered via the exact 4-touch cheques pattern (import en/fa + resources.en/fa + ns array)"

requirements-completed: [ASSET-02, ASSET-05, ASSET-06]

# Metrics
duration: ~18min
completed: 2026-07-17
---

# Phase 8 Plan 02: Frontend Asset Foundation (useAssets hooks + assets i18n) Summary

**Contract-based `useAssets` TanStack-Query hooks (Decimal-as-string money, next-cursor pagination, `["assets"]` invalidation, nested valuation POST) plus the full bilingual `assets` i18n namespace transcribed verbatim from the 08-UI-SPEC Copywriting Contract.**

## Performance

- **Duration:** ~18 min
- **Started:** 2026-07-17T20:04Z (local +03:30)
- **Completed:** 2026-07-17T20:12Z (local +03:30)
- **Tasks:** 2
- **Files modified:** 5 (4 created, 1 modified)

## Accomplishments
- `useAssets.ts`: `Asset`/`ValuationSnapshot` wire types with money typed `string | null` (never a JS number), `useAssetsQuery` walking the DRF `next` cursor with queryKey `["assets","list",filters]`, and `useCreateAsset`/`useUpdateAsset`/`useDeleteAsset`/`useUpdateValuation` all invalidating `["assets"]` through a single shared `invalidateAssets` helper.
- `useUpdateValuation` mirrors `useCashCheque`: nested `POST /api/assets/{id}/valuations/` appending a dated snapshot (D-11); non-ok mutations throw a typed `apiMutationError` carrying `status`.
- The `assets` namespace (en + fa) registered via the 4-touch cheques pattern, every Copywriting-Contract row transcribed verbatim — English `_one`/`_other` relative-count plurals, Persian single form, ZWNJ (نیم‌فاصله) preserved throughout.
- 9 new vitest cases (two-page pagination concat, kind-filter query string, string passthrough, create/update/delete invalidation, nested valuation POST, 400 typed error). Built to the 08-04 endpoint contract (08-04 not yet implemented) so it is contract-based/mockable exactly like 07-02.

## Task Commits

1. **Task 1: useAssets.ts hooks + tests** - `9c3d941` (feat)
2. **Task 2: register the assets i18n namespace (en + fa)** - `bc52837` (feat)

**Plan metadata:** (this commit) (docs)

## Files Created/Modified
- `frontend/src/lib/api/useAssets.ts` - Asset/ValuationSnapshot wire types + query/create/update/delete/update-valuation hooks + invalidateAssets helper (money string-safe end-to-end)
- `frontend/src/lib/api/useAssets.test.ts` - 9 vitest cases for the hooks
- `frontend/src/i18n/locales/en/assets.json` - English assets namespace (Copywriting Contract)
- `frontend/src/i18n/locales/fa/assets.json` - Persian assets namespace (ZWNJ-preserved)
- `frontend/src/i18n/index.ts` - registered the assets namespace (imports + resources.en/fa + ns array)

## Verification
- `docker compose exec -T frontend npx vitest run src/lib/api/useAssets.test.ts` → 9/9 passed.
- Both `assets.json` files parse as valid JSON (in-container `JSON.parse`).
- `docker compose exec -T frontend npx tsc --noEmit` → clean.
- **Full frontend suite: 50 files, 398 tests passed** (no regressions; the i18n namespace test stayed green).
- Acceptance greps all pass: `useUpdateValuation`=1, `valuations/`=2, `useAssetsQuery`=1, `invalidateAssets`=1, `parseFloat|Number(`=0, `string | null`=6; `"assets"` in index.ts=3, `Add asset`=1, `افزودن دارایی`=1, `Rate from`=2, `_one`=2, ZWNJ present on 20 fa lines.

## Decisions Made
- Both `_one` and `_other` Persian relative-count keys carry the same single-form string (matches the existing `fa/notifications.json` repo pattern and is i18next-correct for the `fa` plural categories), satisfying "Persian single form" while guaranteeing resolution.
- `field.name`/`field.currency`/`field.note` and `validation.nameRequired`/`validation.amount` are included in `assets.json` (they are marked "reused" in the contract but are NOT among the six `common:` keys the plan excludes) so the assets namespace resolves every contract row self-contained. The six genuinely-common keys (cancel/save/edit/delete/undo/genericError) are NOT duplicated, per the plan.

## Deviations from Plan

None - plan executed exactly as written. (Task 1 is a `tdd="true"` task; per the sequential-executor instruction the failing test + implementation were verified green and committed as one atomic task commit rather than a separate RED/GREEN split.)

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- The frontend data + copy foundation is ready for the later Phase-8 UI plans (08-05 StalePriceBadge, 08-06 AssetsPage + AddAssetDialog, 08-07 ManualAssetAccordion + UpdateValuationDialog) to compose from.
- Note for 08-04: the hooks encode the endpoint contract (Decimal-as-string, `next`-cursor pagination, `["assets"]` invalidation, `POST /api/assets/{id}/valuations/`). The serializer/viewset in 08-04 must satisfy this contract.
- The `common:save`/`edit`/`delete`/`undo` keys referenced by the UI-SPEC's "reused" rows do NOT currently live in `common.json` (only `cancel`/`genericError` do); the established repo convention reuses across feature namespaces (e.g. `transactions:saveChanges`, `accounts:cancelButton`). Later Phase-8 UI plans should wire those reuses accordingly (out of scope for this plan).

## Self-Check: PASSED

- FOUND: frontend/src/lib/api/useAssets.ts
- FOUND: frontend/src/lib/api/useAssets.test.ts
- FOUND: frontend/src/i18n/locales/en/assets.json
- FOUND: frontend/src/i18n/locales/fa/assets.json
- FOUND commit: 9c3d941 (Task 1)
- FOUND commit: bc52837 (Task 2)

---
*Phase: 08-asset-foundation-manual-valuation-currency-holdings*
*Completed: 2026-07-17*
