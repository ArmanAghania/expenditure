---
phase: 15-dashboard-net-worth-front-page
plan: 02
subsystem: ui
tags: [react, typescript, decimal, bigint, refactor, money]

# Dependency graph
requires:
  - phase: 08-assets
    provides: decimalMath.ts (BigInt-exact decimal-string math, originally assets-local)
  - phase: 14-almanac
    provides: YearWheel primitive (2nd decimalMath consumer, cross-feature import)
provides:
  - "decimalMath (subtractDecimals/divideDecimals/percentString/isZeroDecimal/absDecimal) now lives in lib/money/ as a shared decimal-string math home"
  - "Retired features/assets/decimalMath path — zero references remain"
affects: [15-03-movers-lede, front-page, predictions, almanac]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Shared decimal-string math promoted to lib/money/ (D-04) once a 2nd+ feature consumes it, alongside formatMoney"

key-files:
  created:
    - frontend/src/lib/money/decimalMath.ts
    - frontend/src/lib/money/decimalMath.test.ts
  modified:
    - frontend/src/features/assets/AssetsPage.tsx
    - frontend/src/features/predictions/PredictedVsActualCard.tsx
    - frontend/src/components/almanac/YearWheel.tsx
    - frontend/src/components/almanac/YearWheel.test.tsx

key-decisions:
  - "Used git mv to preserve file history (rename detected 97%/100%)"
  - "YearWheel.tsx touched on import line + comment only — frozen Phase-14 primitive behavior unchanged"

patterns-established:
  - "lib/money/ is the canonical home for decimal-string-safe money math (formatMoney + decimalMath)"

requirements-completed: [UISC-01]

# Metrics
duration: ~4min
completed: 2026-07-20
---

# Phase 15 Plan 02: Promote decimalMath to lib/money/ Summary

**Pure `git mv` relocation of the BigInt-exact decimal-string math module from `features/assets/` to `lib/money/decimalMath.ts` (D-04), rewiring all 3 consumer imports with zero behavior change.**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-07-20T11:35:00Z
- **Completed:** 2026-07-20T11:39:00Z
- **Tasks:** 1
- **Files modified:** 6 (2 moved, 4 rewired)

## Accomplishments
- `decimalMath.ts` + its regression test moved to `lib/money/` via `git mv` (history preserved: 97% / 100% rename similarity)
- All 3 consumer import sites rewired to `../../lib/money/decimalMath` (AssetsPage, PredictedVsActualCard, YearWheel) plus YearWheel.test
- Zero dangling references to the retired `features/assets/decimalMath` path
- Module header + YearWheel cross-feature comment updated to reflect the completed promotion; exported symbols/signatures/logic identical
- Full frontend suite green (85 files / 606 tests), `tsc --noEmit` exit 0, no new dependency

## Task Commits

Each task was committed atomically:

1. **Task 1: git mv decimalMath (+ test) to lib/money/ and rewire the three consumer imports** - `704ced2` (refactor)

**Plan metadata:** (this SUMMARY commit)

## Files Created/Modified
- `frontend/src/lib/money/decimalMath.ts` - Moved from features/assets/; BigInt-exact decimal-string math (subtractDecimals/divideDecimals/percentString/isZeroDecimal/absDecimal); header note updated
- `frontend/src/lib/money/decimalMath.test.ts` - Moved regression suite; relative `./decimalMath` import stays valid post-move
- `frontend/src/features/assets/AssetsPage.tsx` - Import rewired `./decimalMath` → `../../lib/money/decimalMath`
- `frontend/src/features/predictions/PredictedVsActualCard.tsx` - Import rewired `../assets/decimalMath` → `../../lib/money/decimalMath`
- `frontend/src/components/almanac/YearWheel.tsx` - Import line + comment only; primitive behavior/props/geometry frozen
- `frontend/src/components/almanac/YearWheel.test.tsx` - Import rewired to the new path

## Decisions Made
- Used `git mv` (not delete+create) so file history is preserved for both module and test.
- Replaced the "deliberately assets-local / defer promotion" comments (module header + YearWheel lines 6-11) with notes stating the promotion is now done — the self-authorizing header condition ("if a second feature needs it, promote it to lib/") was met.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- `lib/money/decimalMath` is the shared decimal-safe math home; unblocks 15-03 (movers/lede decimal-safe period delta).
- YearWheel remains git-diff-gate-clean for other Phase-15 plans (only its import line + comment changed).

## Self-Check: PASSED

- FOUND: frontend/src/lib/money/decimalMath.ts
- FOUND: frontend/src/lib/money/decimalMath.test.ts
- FOUND: .planning/phases/15-dashboard-net-worth-front-page/15-02-SUMMARY.md
- GONE: frontend/src/features/assets/decimalMath.ts (old path retired)
- FOUND commit: 704ced2 (refactor)
- FOUND commit: 0065b21 (docs/SUMMARY)
- `grep -rn "features/assets/decimalMath" frontend/src` == 0 matches

---
*Phase: 15-dashboard-net-worth-front-page*
*Completed: 2026-07-20*
