---
phase: 13-design-system-foundation
plan: 02
subsystem: ui
tags: [fonts, fontsource, vazirmatn, playfair-display, jetbrains-mono, vite, typography, self-hosted]

# Dependency graph
requires:
  - phase: 13-design-system-foundation
    provides: "Existing main.tsx side-effect import idiom (import \"./i18n\") + @fontsource-variable/vazirmatn@5.2.8 already installed"
provides:
  - "Three self-hosted almanac faces (Playfair Display, JetBrains Mono, Vazirmatn) with @font-face injected at app load — no CDN request"
  - "Closed RESEARCH Pitfall 1: @fontsource-variable/vazirmatn is now actually imported (was installed but never imported; Persian fell back to system)"
  - "CSS family names available for the theme (Plan 13-03): 'Playfair Display', 'JetBrains Mono', 'Vazirmatn Variable'"
affects: [13-03-theme, 13-04-motion, typography, rtl]

# Tech tracking
tech-stack:
  added: ["@fontsource/playfair-display@5.3.0", "@fontsource/jetbrains-mono@5.3.0"]
  patterns: ["Self-hosted @fontsource side-effect imports in main.tsx with ordering comments", "Static source-read test asserting import presence"]

key-files:
  created:
    - frontend/src/theme/fonts.test.ts
  modified:
    - frontend/src/main.tsx
    - frontend/package.json
    - frontend/package-lock.json
    - .gitignore

key-decisions:
  - "Kept @fontsource-variable/vazirmatn at existing 5.2.8 pin (RESEARCH Assumption A2) — no coordinated bump to 5.3.0"
  - "Imported only 400 + 600 per new face (UI-SPEC two-weights rule); no Playfair italic this phase (deferred to Phase 15)"
  - "Delivered faces as @fontsource packages rather than hand-written @font-face (D-06, pre-approved deviation) — intent (self-hosted, no CDN) satisfied"

patterns-established:
  - "Pattern 1: @fontsource side-effect imports at top of main.tsx with ordering comments, matching the import \"./i18n\" idiom"
  - "Pattern 2: Static source-read Vitest assertion for font-injection presence (jsdom cannot render fonts)"

requirements-completed: [UITH-02]

# Metrics
duration: ~9min
completed: 2026-07-19
---

# Phase 13 Plan 02: Design-system Foundation (Self-hosted Almanac Faces) Summary

**Self-hosted Playfair Display + JetBrains Mono (5.3.0, bundled woff2) and closed the silent Vazirmatn gap — all three almanac faces now inject @font-face at app load with no CDN request.**

## Performance

- **Duration:** ~9 min
- **Started:** 2026-07-19T14:22:00Z (approx)
- **Completed:** 2026-07-19T14:31:04Z
- **Tasks:** 2
- **Files modified:** 5 (main.tsx, package.json, package-lock.json, .gitignore, + fonts.test.ts created)

## Accomplishments
- Installed `@fontsource/playfair-display@5.3.0` and `@fontsource/jetbrains-mono@5.3.0` as exact runtime pins, self-hosted OFL faces (bundled woff2, served from app origin).
- Added five `@fontsource` side-effect imports to `main.tsx` (Vazirmatn variable + Playfair 400/600 + JetBrains 400/600) with ordering comments matching the existing `import "./i18n"` idiom.
- **Closed RESEARCH Pitfall 1:** `@fontsource-variable/vazirmatn` was installed but never imported anywhere — its `@font-face` was never injected, so Persian rendered via system fallback. The Vazirmatn import now carries a comment documenting the closed gap.
- Added a static import-presence test (`fonts.test.ts`) that reads `main.tsx` from disk and asserts all five import strings are present (jsdom cannot render fonts).
- Verified via `npm run build` (exit 0) that all three faces bundle their woff2/woff into `dist/assets` with no CDN request (mitigates T-13-06 information disclosure, T-13-07 tampering via exact pins + lockfile review).

## Task Commits

Each task was committed atomically:

1. **Task 1: Install + import the three self-hosted faces (incl. missing Vazirmatn)** - `2105874` (feat)
2. **Task 2: Static test asserting the three faces are imported in main.tsx** - `6021038` (test)

**Plan metadata:** committed with this SUMMARY (docs: complete plan)

## Files Created/Modified
- `frontend/src/main.tsx` - Added five `@fontsource` side-effect imports (Vazirmatn variable + Playfair 400/600 + JetBrains 400/600)
- `frontend/package.json` - Pinned `@fontsource/playfair-display@5.3.0` + `@fontsource/jetbrains-mono@5.3.0` (exact)
- `frontend/package-lock.json` - Locked both new faces at 5.3.0; only the two pins + their transitive woff2 assets added
- `frontend/src/theme/fonts.test.ts` - Static source-read assertion (5 `it()`s) proving all five imports present, explicitly guarding the Vazirmatn import
- `.gitignore` - Added `frontend/dist/` (see Deviations)

## Decisions Made
- Kept Vazirmatn at its existing 5.2.8 pin — did not bump to 5.3.0 (RESEARCH Assumption A2; coordinated bump was an equally-valid but unrequired option).
- Imported only 400 + 600 weights per new face; no italic this phase (Playfair italic "lede" ships in Phase 15 per RESEARCH Open Question 3).
- Delivering faces as `@fontsource` packages rather than hand-written `@font-face` is the pre-approved **D-06** deviation — the self-hosted/no-CDN intent is satisfied and matches the existing Vazirmatn precedent. `gsap` + `@gsap/react` remain the only new RUNTIME deps (and are NOT added here — deferred to Plan 13-04, verified `grep -c gsap package.json` == 0).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking/Housekeeping] Ignored generated `frontend/dist/` build output**
- **Found during:** Task 1 (build verification)
- **Issue:** `npm run build` (required by the plan's acceptance criteria) produced an untracked `frontend/dist/` directory that was not gitignored, so it appeared as an untracked generated artifact.
- **Fix:** Added `frontend/dist/` under a "Frontend build output" section in `.gitignore`. No generated files left untracked; no build output committed.
- **Files modified:** `.gitignore`
- **Verification:** `git status --short` shows `frontend/dist/` no longer listed as untracked.
- **Committed in:** `2105874` (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking/housekeeping)
**Impact on plan:** Necessary to avoid leaving generated build output untracked. No scope creep; no source behavior change.

**Pre-approved deviation (D-06, NOT flagged as an oversight per plan instruction):** faces delivered as `@fontsource` packages rather than hand-written `@font-face`. Documented above under Decisions.

## Issues Encountered
None. The pre-existing Vite chunk-size warning (`index-*.js` > 500 kB) is unrelated to this plan's font work and out of scope — not addressed.

## Known Stubs
None. No placeholder data, hardcoded empties, or unwired components introduced. The figure-family stack and ligature-off feature settings are intentionally NOT in this plan — they live in the theme (Plan 13-03), where their assertions bind to `theme/theme.test.ts`. This plan owns only the import-presence half of UITH-02.

## User Setup Required
None - no external service configuration required. Faces are self-hosted (bundled woff2, no CDN, no env vars).

## Next Phase Readiness
- CSS family names now available for Plan 13-03 theme work: `"Playfair Display"`, `"JetBrains Mono"`, `"Vazirmatn Variable"`.
- Plan 13-03 owns the figure-family stack (`"JetBrains Mono", "Vazirmatn Variable", monospace`) and ligature-off (`"liga" 0, "calt" 0`) in `theme/index.ts`, with assertions in `theme/theme.test.ts`.
- Plan 13-04 introduces `gsap` + `@gsap/react` (deliberately absent here).

## Self-Check: PASSED

- Files verified present: `frontend/src/main.tsx`, `frontend/src/theme/fonts.test.ts`, `13-02-SUMMARY.md`
- Commits verified: `2105874` (Task 1), `6021038` (Task 2), `8b58f68` (SUMMARY)
- STATE.md / ROADMAP.md untouched (orchestrator-owned per runtime note)
- No accidental file deletions

---
*Phase: 13-design-system-foundation*
*Completed: 2026-07-19*
