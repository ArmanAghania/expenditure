# Phase 13 — Deferred Items

Out-of-scope discoveries logged during execution.

## From Plan 13-03 (theme extension) — ✅ RESOLVED (post-merge fix, orchestrator, 2026-07-19)

- **`frontend/src/theme/fonts.test.ts` failed `tsc --noEmit` (3 errors) — missing `@types/node`.**
  - Introduced by Plan 13-02: the test used `node:fs`/`node:path`/`__dirname` but `@types/node` is absent and the single `tsconfig.json` (`include: ["src"]`) type-checks test files, so `npm run build` (= `tsc && vite build`) went red (`TS2307` ×2, `TS2304`).
  - **Fix applied (Vite-native, no `@types/node` global pollution):** added the missing `frontend/src/vite-env.d.ts` (`/// <reference types="vite/client" />`) and rewrote `fonts.test.ts` to read `main.tsx` via a `?raw` import (`import mainSource from "../main.tsx?raw"`) instead of `node:fs`. This also supplies `import.meta.env` typing that Plan 13-04's DEV-guarded `/dev/almanac` route needs.
  - **Verification:** `tsc --noEmit` → 0 errors; `fonts.test.ts` 5/5 + `theme.test.ts` 8/8 green; `npm run build` → exit 0.

## From Plan 13-04 (motion + gallery) — ✅ RESOLVED (post-merge fix, orchestrator, 2026-07-19)

- **Resolution:** the 3 stale screen tests were re-pointed at the LIVE theme instead of hardcoded light-mode hexes — each now derives its expected color from `createAppTheme("ltr").palette` (`success.main` / `error.main` / `text.secondary` / `text.primary`) via a local `hexToRgb` helper. The components' semantic-token choices are unchanged; only the tests' hardcoded expectations were stale under the dark almanac palette. **Verification:** full frontend suite **551/551 green** (was 548/551); `npm run build` exit 0. Original detail below.

- **3 pre-existing screen tests assert the OLD v1.0 light-mode palette hexes and now fail under the almanac dark theme (introduced by Plan 13-03, NOT by 13-04).**
  - `src/features/transactions/TransactionsPage.test.tsx > colors income amounts success.main and transfer-leg amounts text.secondary` — expects `success.main` `rgb(46,125,50)` (`#2e7d32`, MUI light-mode default) but 13-03's `palette.mode:"dark"` yields `rgb(102,187,106)` (`#66bb6a`).
  - `src/features/predictions/PredictedVsActualCard.test.tsx > colors an OVER-budget delta with the Attention token and a leading +`
  - `src/features/predictions/PredictedVsActualCard.test.tsx > colors an UNDER-budget delta with the Positive token and a leading −`
  - **Root cause:** Plan 13-03 superseded the v1.0 60/30/10 white/grey/blue palette app-wide with the dark almanac tokens (the milestone's explicit intent). These tests hardcode the old computed colors; they were already red after 13-03 merged. 13-04 touches only `src/motion/*`, `src/dev/almanac/*`, and `src/app/Router.tsx` — none of these files nor their sources.
  - **Why not fixed here (SCOPE BOUNDARY):** not directly caused by 13-04's changes; fixing screen color assertions belongs to the palette-supersession owner (13-03) or the per-screen re-skin phases (15–18) that re-derive the expected tokens from the theme rather than hardcoding hexes. 13-04's own gate (`npm test -- motion/` 10/10 + `npm run build` exit 0 + prod tree-shake grep clean) is fully green.
  - **Recommended fix (future):** re-point these assertions at `theme.palette.grow.main` / `.gold.main` / `.error.main` / computed dark-mode values instead of literal light-mode hexes, so they track the design system.
