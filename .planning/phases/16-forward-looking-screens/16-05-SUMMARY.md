---
phase: 16-forward-looking-screens
plan: 05
subsystem: ui
tags: [react, mui, gsap, achievements, gamification, almanac, i18n, rtl]

# Dependency graph
requires:
  - phase: 16-forward-looking-screens
    provides: "16-04 achievements re-skin (StreakHero/PointsTally/AchievementsPage/Widget) sharing the achievements/ dir"
  - phase: 14 (almanac primitives)
    provides: "gold/leaf/grow tokens, Stamp motif (for contrast), stagger/useGSAP motion helpers"
provides:
  - "BadgeCard D-04 bespoke gold-seal: gold hairline ring + gold-tinted family glyph on earned badges (no fill, no Stamp)"
  - "Preserved neutral locked BadgeCard (leaf ring, faint glyph, LockOutlined, honest criterion hint)"
  - "BadgeGallery stagger-in of the seals (reduced-motion self-guards to static), grid + earned-first sort preserved"
affects: [phase-17-ledger, phase-18-settings]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Bespoke gold-seal treatment ON a card (not via the Stamp primitive) — gold as ring/glyph ink, never a fill"
    - "stagger(.badge-seal) via useGSAP scope ref mirroring the LedgerTable stagger idiom"

key-files:
  created: []
  modified:
    - frontend/src/features/achievements/BadgeCard.tsx
    - frontend/src/features/achievements/BadgeCard.test.tsx
    - frontend/src/features/achievements/BadgeGallery.tsx

key-decisions:
  - "Gold ring realized as BOTH the earned Card border (gold hairline) AND a circular seal frame around the glyph with a subtle rotate(-4deg) wax-seal echo — no Stamp import"
  - "CheckCircleOutlined earned marker remapped from success.main to the almanac grow.main token (not gold-reserved)"
  - "AchievementsToggle left untouched — inherits the almanac theme automatically (Settings screen is Phase 18)"
  - "Earned/locked distinction exposed via a data-testid=badge-gold-seal element for a robust 'gold iff earned' test (sx colors are unreliable to assert in jsdom)"

patterns-established:
  - "D-04 gold-seal: gold ring + gold glyph tint iff earned; locked stays neutral (never gold/red/shame)"
  - "Money-free achievements feature preserved (no formatMoney; digits via toPersianDigits, dates via apiToDateObject)"

requirements-completed: [UISC-02]

# Metrics
duration: 12min
completed: 2026-07-21
---

# Phase 16 Plan 05: Achievements gold-seal (D-04) Summary

**Bespoke gold-seal on earned BadgeCards — a gold hairline ring + gold-tinted family glyph (never a fill, never the Stamp primitive) — with locked badges kept honestly neutral and the gallery seals staggering in.**

## Performance

- **Duration:** ~12 min
- **Started:** 2026-07-21T21:01:00Z
- **Completed:** 2026-07-21T21:05:00Z
- **Tasks:** 2 (Task 1 via TDD: RED → GREEN)
- **Files modified:** 3

## Accomplishments
- Earned `BadgeCard` now renders the D-04 gold seal: a gold hairline ring (card border + a circular seal frame), the family glyph tinted `gold.main`, a subtle `rotate(-4deg)` wax-seal echo, and the `grow` `CheckCircleOutlined` marker — with NO gold fill and WITHOUT importing the `Stamp` primitive (Stamp keeps its garnet/status identity).
- Locked `BadgeCard` preserved verbatim as neutral: `leaf` ring, `faint`/`text.disabled` glyph at reduced opacity, `LockOutlined`, honest criterion hint — never gold, never red, never shame.
- `BadgeGallery` staggers the seals in via `stagger(".badge-seal")` in a scoped `useGSAP` (reduced-motion self-guards to static), while preserving the responsive 2/3/4-col grid and the explicit earned-first stable sort.
- Money-free gate held: no `formatMoney` anywhere under `features/achievements/`; zero new dependency.

## Task Commits

1. **Task 1 (RED): failing gold-seal contract** - `4563b7d` (test)
2. **Task 1 (GREEN): D-04 bespoke gold-seal on earned BadgeCard** - `8e97faa` (feat)
3. **Task 2: stagger-in the gold seals in BadgeGallery** - `18661d3` (feat)

_TDD task 1: RED test committed before the implementation._

## Files Created/Modified
- `frontend/src/features/achievements/BadgeCard.tsx` - Earned gold-seal (gold ring + gold glyph + wax-seal rotation, no fill, no Stamp); preserved neutral locked treatment; both states moved onto the almanac Card (`background.paper` + leaf/gold hairline). Earned marker remapped to `grow.main`.
- `frontend/src/features/achievements/BadgeCard.test.tsx` - Added the D-04 contract: earned renders the `badge-gold-seal` frame + `CheckCircleOutlined` (no lock); locked renders `LockOutlined` + criterion hint with NO gold seal.
- `frontend/src/features/achievements/BadgeGallery.tsx` - `stagger(".badge-seal")` via `useGSAP` scope ref; wrapped each `BadgeCard` in a `.badge-seal` element; preserved grid + earned-first sort.

## Decisions Made
- Realized the "gold hairline RING" as both the earned Card border and a dedicated circular seal frame around the glyph (with the optional Stamp-motif rotation echoed on the frame, not via the Stamp primitive) — reads clearly as a wax/seal without any gold fill.
- Remapped the earned `CheckCircleOutlined` marker from `success.main` to the almanac `grow.main` token, matching the spec's named "grow marker" (not a gold-reserved surface).
- Exposed the earned/locked distinction through a `data-testid="badge-gold-seal"` element so the test asserts "gold iff earned" robustly (MUI `sx` colors do not resolve reliably under jsdom).
- Left `AchievementsToggle` untouched — it inherits the almanac theme automatically; the Settings screen itself is Phase 18.

## Deviations from Plan

None — plan executed exactly as written. (The `success.main` → `grow.main` marker remap and the `data-testid` seal hook are in-scope realizations of the plan's explicit "grow marker" and "test asserts gold iff earned" instructions, not unplanned work.)

## Issues Encountered
None. The RED criterion-hint assertion was aligned to the real `criteria.streak30` copy ("Keep a 30-day streak.") before the RED run.

## User Setup Required
None - no external service configuration required.

## Verification
- `docker compose exec -T frontend npx vitest run src/features/achievements` — 27 tests pass (6 files)
- `docker compose exec -T frontend npx tsc --noEmit` — clean
- `! grep -rn formatMoney frontend/src/features/achievements/` — nothing (money-free gate)
- `! grep bgcolor:gold / backgroundColor:gold` on BadgeCard — nothing (never a gold fill)
- `! grep import.*Stamp / <Stamp` on BadgeCard — nothing (Stamp not reused)
- `git diff --exit-code frontend/package.json frontend/package-lock.json` — clean (zero new dep)

## Next Phase Readiness
- Achievements re-skin (16-04 + 16-05) complete: streak/points/page (16-04) and gold-seal badges/gallery (16-05) all in the almanac language.
- `AchievementsToggle` skin comes free with the theme; the Settings screen re-skin is Phase 18.

## Self-Check: PASSED

All 3 modified files exist; all 4 commits (`4563b7d`, `8e97faa`, `18661d3`, `0c91596`) present; STATE.md/ROADMAP.md untouched.

---
*Phase: 16-forward-looking-screens*
*Completed: 2026-07-21*
