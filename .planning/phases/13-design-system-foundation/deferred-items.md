# Phase 13 — Deferred Items

Out-of-scope discoveries logged during execution.

## From Plan 13-03 (theme extension) — ✅ RESOLVED (post-merge fix, orchestrator, 2026-07-19)

- **`frontend/src/theme/fonts.test.ts` failed `tsc --noEmit` (3 errors) — missing `@types/node`.**
  - Introduced by Plan 13-02: the test used `node:fs`/`node:path`/`__dirname` but `@types/node` is absent and the single `tsconfig.json` (`include: ["src"]`) type-checks test files, so `npm run build` (= `tsc && vite build`) went red (`TS2307` ×2, `TS2304`).
  - **Fix applied (Vite-native, no `@types/node` global pollution):** added the missing `frontend/src/vite-env.d.ts` (`/// <reference types="vite/client" />`) and rewrote `fonts.test.ts` to read `main.tsx` via a `?raw` import (`import mainSource from "../main.tsx?raw"`) instead of `node:fs`. This also supplies `import.meta.env` typing that Plan 13-04's DEV-guarded `/dev/almanac` route needs.
  - **Verification:** `tsc --noEmit` → 0 errors; `fonts.test.ts` 5/5 + `theme.test.ts` 8/8 green; `npm run build` → exit 0.
