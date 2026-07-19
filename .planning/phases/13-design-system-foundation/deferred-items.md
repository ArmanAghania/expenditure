# Phase 13 — Deferred Items

Out-of-scope discoveries logged during execution (not fixed by the current plan).

## From Plan 13-03 (theme extension)

- **`frontend/src/theme/fonts.test.ts` fails `tsc --noEmit` (3 errors) — missing `@types/node`.**
  - Introduced by Plan 13-02 (committed at HEAD): the test uses `node:fs`, `node:path`, and `__dirname` but `@types/node` is not in `frontend/package.json` devDependencies and the single `tsconfig.json` (`include: ["src"]`) type-checks test files.
  - Errors: `TS2307 Cannot find module 'node:fs'`, `TS2307 Cannot find module 'node:path'`, `TS2304 Cannot find name '__dirname'`.
  - Not caused by 13-03 — plan 13-03's files (`tokens.ts`, `augmentation.d.ts`, `index.ts`, `theme.test.ts`) produce **zero** tsc errors (verified: `tsc --noEmit` non-`fonts.test.ts` error count = 0).
  - Not fixed here: adding `@types/node` injects Node globals app-wide in a browser/Vite project (e.g. changes `setTimeout`'s return type to `NodeJS.Timeout`), a test-infra config decision that risks cascading type changes across unrelated files — out of scope for the theme plan.
  - Suggested fix (future/test-infra owner): add `@types/node` as a devDependency and scope it via tsconfig `types`, or exclude `*.test.ts` from the app `tsc` include and run vitest's own typecheck. `fonts.test.ts` still passes under `vitest run` (vitest does not type-check by default).
