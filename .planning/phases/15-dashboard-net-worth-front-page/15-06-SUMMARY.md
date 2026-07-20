# Plan 15-06 Summary — FrontPage assembly + Router redirect + AppBar coherence

**Plan:** 15-06 · **Phase:** 15 (Dashboard / Net-worth front page) · **Requirement:** UISC-01
**Completed:** 2026-07-20 · **Tasks:** 2/2
**Note:** the executor agent was cut off by an API error immediately after Task 2's code was written (pre-commit); the orchestrator verified the work via tests/gates, committed Task 2 (`<this wave>`), and wrote this SUMMARY. No work was lost.

## What shipped

- **`frontend/src/features/frontpage/FrontPage.tsx`** (+ `FrontPage.test.tsx`) — the merged almanac front page (Task 1, commit `cc1d583`). Composes `Masthead` → `Headline` → `YearWheelSection` → `LedgerBand` → `DueBand` → conditional `PullQuote` in the UISC-01 editorial reading order, with the ONE orchestrated load sequence via the shipped motion helpers (headline `settle` = the only count-up → YearWheel `draw` → underline/hairline sweep → ledger `stagger`) and the `prefers-reduced-motion` → final-state path. Page-level loading/empty/error states (error via `common:genericError`).
- **`frontend/src/app/Router.tsx`** — `/` now renders `<FrontPage/>` (ProtectedRoute-wrapped); `/net-worth` → `<Navigate to="/" replace />` (no back-button trap for existing bookmarks). D-02.
- **`frontend/src/app/AppBar.tsx`** — the now-redundant "Net worth" nav item repointed to `/` with a `TODO(Phase 18)` to remove it; nav kept coherent WITHOUT re-skinning the AppBar chrome (that's Phase 18). D-02a.
- **`frontend/src/app/Router.test.tsx`** (new) — asserts `/net-worth` → `/` redirect + `/` renders the front page.

## Verification

- `FrontPage.test.tsx` (4, incl. reduced-motion final-state) + `Router.test.tsx` (2) green.
- Full FE suite **653 passed / 94 files**; `npm run build` (tsc && vite build) exit 0; `tsc --noEmit` 0 errors.
- **Phase-closing gates (this plan owns them) — all pass:**
  - Zero new npm dependency in Phase 15 — `git diff` on `frontend/package.json`/`package-lock.json` since the planning commit is empty (gsap/@gsap/react were Phase-13 deps; nothing new here).
  - NO new backend migration — `makemigrations --check --dry-run` → "No changes detected"; no migration file added in the phase.
  - Frozen files unedited by the front-page plans — `components/almanac/YearWheel.tsx` + `features/predictions/PredictedVsActualCard.tsx` were touched ONLY by 15-02 (the decimalMath import-line promotion); `features/networth/Trend.tsx` untouched entirely (last touch Phase 10). No 15-04/05/06 commit edits any of them.

## Decisions / deviations

- Executor cut off pre-commit on Task 2 → orchestrator finished the residual (commit + SUMMARY + gates). Code was already written and correct.
- The `useNotifications.test.ts` intermittent parallel-suite flake (logged in `deferred-items.md`) did not reproduce on the final full run (653/653) — not a Phase-15 regression.

## must_haves status

- Merged almanac front page renders (headline ivory + settle + lede + movers + live YearWheel [degrades to a11y table on null] + composition ledger gold total + gold-assay + ink-line trend + Stamp due band + conditional pull-quote), composing the shipped primitives ✓
- `/net-worth` redirects to `/`; nav coherent (AppBar not re-skinned) ✓
- One orchestrated load sequence; reduced-motion → final-state ✓
- Zero new dep; no migration; v1.0 data/Decimal/RTL/Jalali engine untouched ✓
- Full backend (623) + frontend (653) suites green; build exit 0 ✓

**Remaining (human):** the merged front page's real-browser visual pass (EN + FA/RTL, the now-live YearWheel with real data, the reduced-motion pass) — jsdom can't render SVG/fonts/motion. Captured as the phase's human-UAT item.
