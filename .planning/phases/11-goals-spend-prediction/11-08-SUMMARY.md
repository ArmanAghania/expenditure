---
phase: 11-goals-spend-prediction
plan: 08
subsystem: ui
tags: [react, react-router, mui, i18n, wiring, appbar]

# Dependency graph
requires:
  - phase: 11-goals-spend-prediction (11-06)
    provides: "GoalsPage (features/goals/GoalsPage.tsx), en/fa goals.json namespace"
  - phase: 11-goals-spend-prediction (11-07)
    provides: "SpendForecastPage (features/predictions/SpendForecastPage.tsx), en/fa predictions.json namespace"
provides:
  - "goals + predictions i18n namespaces registered in i18n/index.ts (both locales, all 3 sites)"
  - "/goals + /spend-forecast ProtectedRoute-gated routes"
  - "AppBar Goals + Spend forecast MenuItems immediately after Net worth (UI-SPEC §1 order)"
affects: []

# Tech tracking
tech-stack:
  added: []  # ZERO new dependency — pure wiring; both @mui icons already installed
  patterns:
    - "Namespace registration mirrors networth: import (en/fa) + both resources maps + ns array"
    - "Nav MenuItem glyph convention: fontSize=\"small\" sx={{ mr: 1 }} with a verified @mui/icons-material export"

key-files:
  created:
    - .planning/phases/11-goals-spend-prediction/11-08-SUMMARY.md
  modified:
    - frontend/src/i18n/index.ts
    - frontend/src/app/Router.tsx
    - frontend/src/app/AppBar.tsx
    - frontend/src/app/AppBar.test.tsx

key-decisions:
  - "Kept cheques:undo for the goal-delete Undo (no code change) — common:undo does not exist; cheques:undo is the established house key already used by GoalsPage (11-06) and AssetsPage"
  - "Verified both icon exports in-container (TrackChanges.js, Insights.js present) before importing (UI-SPEC Note #8)"

requirements-completed: [GOAL-01, PRED-02]

# Metrics
duration: ~15min
completed: 2026-07-18
---

# Phase 11 Plan 08: Goals & Spend-Forecast App Wiring Summary

**Final integration for the two Phase-11 screens — registers the `goals` and `predictions` i18n namespaces (both locales, 3 sites), adds the `/goals` and `/spend-forecast` ProtectedRoutes, and inserts the Goals + Spend-forecast AppBar MenuItems immediately after Net worth — making both screens reachable and fully localized end-to-end, with zero new dependency.**

## Performance

- **Duration:** ~15 min
- **Completed:** 2026-07-18
- **Tasks:** 2
- **Files modified:** 1 created (SUMMARY) + 4 modified

## Accomplishments
- `i18n/index.ts`: imported `enGoals`/`faGoals`/`enPredictions`/`faPredictions`, added `goals`+`predictions` to both the `en` and `fa` `resources` maps, and appended `"goals"`+`"predictions"` to the `ns` array — mirroring the existing `networth` registration exactly.
- `Router.tsx`: imported `GoalsPage` + `SpendForecastPage` (both named exports) and added `<Route path="/goals">` + `<Route path="/spend-forecast">`, each wrapped in `ProtectedRoute` (same auth gate as `/net-worth` / `/assets`).
- `AppBar.tsx`: added two `MenuItem`s immediately after Net worth — Goals (`TrackChanges` glyph, `goals:nav` → "Goals", navigates `/goals`) then Spend forecast (`Insights` glyph, `predictions:nav` → "Spend forecast", navigates `/spend-forecast`) — matching the `fontSize="small" sx={{ mr: 1 }}` glyph convention. Both icon exports verified in-container before import.
- `AppBar.test.tsx`: extended the UI-SPEC §1 nav-order contract test to expect Goals + Spend forecast between Net worth and Transactions.

Resulting nav order: Dashboard → Net worth → **Goals** → **Spend forecast** → Transactions → Cheques → Recurring → Accounts → Assets → Categories → Income sources → Settings → (divider) → Sign out.

## Task Commits

1. **Task 1: Register goals + predictions i18n namespaces** — `0d31c54` (feat)
2. **Task 2: Add /goals + /spend-forecast routes and AppBar menu items** — `5675dc1` (feat)

## Files Created/Modified
- `frontend/src/i18n/index.ts` — goals + predictions namespaces wired (imports en/fa, both resources maps, ns array).
- `frontend/src/app/Router.tsx` — /goals + /spend-forecast ProtectedRoutes + page imports.
- `frontend/src/app/AppBar.tsx` — Goals + Spend forecast MenuItems (TrackChanges/Insights glyphs) after Net worth.
- `frontend/src/app/AppBar.test.tsx` — nav-order contract updated with the two new items.

## Decisions Made
- **Undo key (`cheques:undo`) resolution:** The environment note flagged that 11-06 temporarily used `cheques:undo` where the UI-SPEC copy contract cites `common:undo`. Grep confirmed `common.json` has no `undo`/`Undo` key in either locale; the repo's borrow-an-existing-Undo convention already points GoalsPage (11-06) and AssetsPage at `cheques:undo`. Per the instruction to match the established house convention, I **kept `cheques:undo`** — no code change to GoalsPage — rather than introducing a new `common:undo` key. This avoids a divergent third pattern and breaks no tests. (Other namespaces that own an Undo use their own `undo`/`undoAction` key; the reversible-delete features that borrow use `cheques:undo`.)
- **Icon export verification:** Confirmed `TrackChanges.js` and `Insights.js` exist under `@mui/icons-material/` in-container before importing (UI-SPEC Note #8), so both default imports resolve.

## Deviations from Plan
None — plan executed exactly as written. Both tasks completed against their acceptance criteria; the only judgment call (the Undo key) was pre-scoped by the environment note and resolved in favor of the existing house convention with no code change.

## Issues Encountered
- Pre-existing benign `act(...)` warnings in the GoalCard / SpendForecast tests (from async `i18n.changeLanguage` driving fa/en cases) — documented already in 11-06/11-07; no functional impact, all tests green.

## Known Stubs
None — this is pure wiring. Both screens consume their real query hooks (`useGoals`, `useSpendForecast`); no hardcoded/mock data is introduced.

## Threat Flags
None — both new routes are wrapped in `ProtectedRoute` (mitigates T-11-auth); namespaces registered in both locales and tsc verifies the imports resolve (mitigates T-11-i18n). No new network endpoints, auth paths, or schema surface introduced.

## User Setup Required
None.

## Next Phase Readiness
- The `/goals` and `/spend-forecast` screens are now reachable, auth-gated, and fully localized in en + fa. Phase-11 frontend wiring is complete.
- Live spend-forecast data still depends on the `/api/predictions/current/` backend endpoint (plan 11-05); goals data flows from the 11-03/11-04 backend already shipped.

## Self-Check: PASSED
- `frontend/src/i18n/index.ts`, `Router.tsx`, `AppBar.tsx`, `AppBar.test.tsx`, and `11-08-SUMMARY.md` all verified present on disk.
- Both task commits verified in `git log` (0d31c54, 5675dc1).
- `npx tsc --noEmit` → exit 0; `npx vitest run src/features/goals src/features/predictions src/app/AppBar.test.tsx` → 22/22 passed (5 files).
- STATE.md and ROADMAP.md were NOT modified or staged by this plan.

---
*Phase: 11-goals-spend-prediction*
*Completed: 2026-07-18*
