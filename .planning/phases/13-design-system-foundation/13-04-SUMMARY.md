---
phase: 13-design-system-foundation
plan: 04
subsystem: ui
tags: [gsap, "@gsap/react", useGSAP, motion, reduced-motion, react-router, lazy, vite, tree-shaking, mui]

# Dependency graph
requires:
  - phase: 13-03
    provides: almanac MUI theme + tokens (palette.gold/turq/grow/leaf, custom typography variants), self-hosted faces
  - phase: 13-02
    provides: vite-env.d.ts (import.meta.env.DEV typed), @fontsource faces + main.tsx wiring
provides:
  - "src/motion/ GSAP layer: prefersReducedMotion() call-time guard + settle/draw/stagger helpers + gsap/useGSAP registration barrel"
  - "Reduced-motion hard contract: every helper renders FINAL STATE (no tween/count-up/draw) when reduce is requested"
  - "settle count-up hero helper (~1.4s power2.out, overshoot banned on data, animates a display-only proxy)"
  - "DEV-only /dev/almanac specimen gallery (palette/faces/type-ramp/leaf-hairline/motion + reduced-motion toggle), tree-shaken from prod"
affects: [phase-14-signature-primitives, phase-15-dashboard-networth, phase-16-18-screen-reskins]

# Tech tracking
tech-stack:
  added: ["gsap@3.15.0", "@gsap/react@2.1.2"]
  patterns:
    - "Call-time prefers-reduced-motion guard (function, never a module-load snapshot)"
    - "useGSAP({ scope }) auto-cleanup for component-side animation"
    - "DEV-guarded lazy() + <Suspense> route (import.meta.env.DEV) → tree-shaken from prod"
    - "Motion helper = pure named-export lib module + colocated .test.ts with per-test matchMedia override"

key-files:
  created:
    - frontend/src/motion/reducedMotion.ts
    - frontend/src/motion/gsap.ts
    - frontend/src/motion/settle.ts
    - frontend/src/motion/draw.ts
    - frontend/src/motion/stagger.ts
    - frontend/src/motion/index.ts
    - frontend/src/motion/settle.test.ts
    - frontend/src/motion/draw.test.ts
    - frontend/src/motion/stagger.test.ts
    - frontend/src/dev/almanac/AlmanacGallery.tsx
  modified:
    - frontend/src/app/Router.tsx
    - frontend/package.json
    - frontend/package-lock.json

key-decisions:
  - "Dropped the illustrative unused `node` param from helper signatures (settle(to, render, from?) / draw(targets, opts) / stagger(targets, opts)) because tsconfig noUnusedParameters:true fails the build on dead args"
  - "Gallery reduced-motion toggle overrides window.matchMedia only across the synchronous helper calls (then restores) — a faithful demonstration that the call-time guard honors a runtime preference flip"
  - "gsap + @gsap/react are the ONLY new runtime deps; no token-gated plugin imported; lockfile diff = 2 packages"

patterns-established:
  - "Call-time reduced-motion guard: prefersReducedMotion() read on every helper invocation"
  - "Reduced-motion branch renders final state via render(to) / gsap.set(final) and returns undefined (no tween)"
  - "DEV-only route: import.meta.env.DEV ? lazy(...) : null + guarded <Route> → statically dropped in prod"

requirements-completed: [UITH-03]

# Metrics
duration: ~45min
completed: 2026-07-19
---

# Phase 13 Plan 04: GSAP Motion Layer + /dev/almanac Gallery Summary

**A tree-shaken GSAP motion layer (settle/draw/stagger) governed by a mandatory call-time prefers-reduced-motion final-state guard, proven by the DEV-only /dev/almanac specimen gallery — the standing v1.1 design reference.**

## Performance

- **Duration:** ~45 min
- **Completed:** 2026-07-19
- **Tasks:** 2 automatable tasks (+ 1 terminal human-verify checkpoint, returned)
- **Files modified:** 13 (10 created, 3 modified)

## Accomplishments
- `src/motion/` GSAP layer: `prefersReducedMotion()` (call-time), `settle` (count-up hero, ~1.4s `power2.out`, overshoot banned on data), `draw` (RTL-mirrored underline/hairline sweep), `stagger` (ordered fade+rise), plus `gsap.ts` registering `useGSAP` once to survive tree-shaking, and an `index.ts` barrel.
- 10 unit tests green — including the reduce=TRUE path via a per-test `vi.stubGlobal("matchMedia", …)` override (the shared `setup.ts` stub only covers reduce=false), a call-time re-read assertion, and a `progress(1)` check that settle lands exactly on the true figure.
- DEV-only `/dev/almanac` gallery: live-theme palette swatches (all 11 tokens), the 5-variant type ramp, the `leaf` hairline (Paper + Divider), a mixed EN/FA tabular figure column via `formatMoney` + `toPersianDigits`, a JetBrains-Mono ligature-off check, and each motion helper in a `useGSAP` scope with a reduced-motion toggle + RTL/locale toggle + Replay.
- App's first `lazy()`/`<Suspense>` route, DEV-guarded via `import.meta.env.DEV`; verified tree-shaken from the prod bundle (dist grep for `AlmanacGallery` / `/dev/almanac` → clean).
- `gsap@3.15.0` + `@gsap/react@2.1.2` pinned exact — the only new runtime deps; `npm run build` (tsc && vite build) exit 0.

## Task Commits

1. **Task 1: Install gsap + motion helpers with reduced-motion guard (TDD)** — `0c25566` (feat)
2. **Task 2: DEV-only /dev/almanac gallery + tree-shaken route** — `4ae7433` (feat)

**Plan metadata:** _(this commit)_ (docs: complete plan)

## Files Created/Modified
- `frontend/src/motion/reducedMotion.ts` — `prefersReducedMotion()` call-time guard (SSR-safe).
- `frontend/src/motion/gsap.ts` — registers `useGSAP` once; single gsap/useGSAP import surface.
- `frontend/src/motion/settle.ts` — count-up hero helper (`power2.out`, ~1.4s), display-only proxy, reduced → final state.
- `frontend/src/motion/draw.ts` — draw-in sweep; logical-start transform origin follows caller's `direction` (RTL-safe).
- `frontend/src/motion/stagger.ts` — ordered row fade+rise reveal; reduced → snap final.
- `frontend/src/motion/index.ts` — barrel re-export.
- `frontend/src/motion/{settle,draw,stagger}.test.ts` — 10 unit tests, per-test matchMedia override.
- `frontend/src/dev/almanac/AlmanacGallery.tsx` — DEV specimen sheet (default export, 269 lines).
- `frontend/src/app/Router.tsx` — DEV-guarded lazy `/dev/almanac` route.
- `frontend/package.json` + `package-lock.json` — gsap/@gsap/react exact pins.

## Decisions Made
- **Helper signatures omit the illustrative `node` param.** The plan/research showed `settle(node, to, render)`, but `node` was unused and `tsconfig` `noUnusedParameters: true` fails `tsc` on dead args. Final: `settle(to, render, from = 0)`, `draw(targets, opts)`, `stagger(targets, opts)`. Behavior/contract identical; acceptance greps unaffected.
- **Gallery reduced-motion toggle drives the real guard.** It overrides `window.matchMedia` only for the `reduce` query and only across the synchronous helper calls (restored in a `finally`), so the toggle exercises the actual call-time guard path — a live demonstration that a runtime preference flip is honored.
- **`sx`-based MUI props.** Followed the repo convention (`alignItems`/`display`/`flexWrap` go inside `sx`, not as direct `Stack`/`Typography` props) to satisfy this MUI version's typings.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Removed unused `node` param from motion helper signatures**
- **Found during:** Task 1
- **Issue:** The research/interfaces illustrative signature `settle(node, to, render)` leaves `node` unused; `tsconfig` `noUnusedParameters: true` makes `tsc` (the build gate) fail on it.
- **Fix:** Signatures are `settle(to, render, from=0)`, `draw(targets, opts)`, `stagger(targets, opts)`. The reduced-motion contract, `power2.out`/1.4s, and money-proxy behavior are unchanged.
- **Files modified:** frontend/src/motion/settle.ts, draw.ts, stagger.ts
- **Verification:** 10/10 motion tests green; `npm run build` exit 0.
- **Committed in:** `0c25566`

**2. [Rule 3 - Blocking] MUI props moved into `sx` for build typings**
- **Found during:** Task 2
- **Issue:** `tsc` rejected `alignItems`/`display`/`flexWrap` as direct `Stack`/`Typography` props in this MUI version (`TS2769`).
- **Fix:** Moved them into `sx`, matching the existing codebase convention (`NotificationsSection.tsx`, `PointsTally.tsx`).
- **Files modified:** frontend/src/dev/almanac/AlmanacGallery.tsx
- **Verification:** `npm run build` exit 0.
- **Committed in:** `4ae7433`

---

**Total deviations:** 2 auto-fixed (both Rule 3 - blocking build-gate issues)
**Impact on plan:** Both were mechanical build-gate fixes with no behavioral or contract impact. No scope creep.

## Issues Encountered

- **3 pre-existing screen tests fail under the almanac dark palette (OUT OF SCOPE).** `TransactionsPage.test.tsx` (1) and `PredictedVsActualCard.test.tsx` (2) hardcode the OLD v1.0 light-mode palette hexes (e.g. `success.main #2e7d32`) and now mismatch the dark almanac tokens introduced by Plan 13-03 (`palette.mode:"dark"` → `#66bb6a`). These files and their sources are untouched by 13-04 (which only added `src/motion/*`, `src/dev/almanac/*`, and edited `Router.tsx`); the failures were already red after 13-03 merged. Per the scope boundary they were logged to `deferred-items.md`, NOT fixed — the correct owner is the palette-supersession plan / the per-screen re-skin phases (15–18), which should re-derive expected colors from the theme rather than hardcode hexes. 13-04's own gates (`npm test -- motion/` 10/10, `npm run build` exit 0, prod tree-shake grep clean) are fully green.

## Grep-check variance (non-defect)
- `grep -c '/dev/almanac' src/app/Router.tsx` returns **2**, not the plan's illustrative 1 — the lazy dynamic-import path (`../dev/almanac/AlmanacGallery`) and the `path="/dev/almanac"` route both legitimately contain the substring. The key_links requirement (`import.meta.env.DEV` guard + route → gallery) holds.

## Known Stubs
None. The gallery renders real theme tokens, real `formatMoney`/`toPersianDigits` output, and real GSAP tweens — no placeholder/mock data.

## Threat Flags
None. This plan introduces no new network endpoint, auth path, file access, or schema surface. `gsap`/`@gsap/react` pinned exact with a 2-package lockfile diff and no token-gated plugin (T-13-11 mitigated); the DEV gallery is tree-shaken from prod, verified by dist grep (T-13-12 mitigated).

## User Setup Required
None - no external service configuration required for this plan.

## Next Phase Readiness
- The motion vocabulary + the hard reduced-motion contract are available for Phase 15+ to wire one orchestrated sequence per screen. Helpers only this phase — no screen wires a sequence yet.
- `/dev/almanac` stands as the living design reference through Phases 14–18.
- **Blocking checkpoint:** a terminal `checkpoint:human-verify` remains — a real-browser visual pass of `/dev/almanac` (RTL mirroring, reduced-motion final-state toggle, Persian-digit tabular alignment, ligatures-off, palette hexes) that jsdom cannot assert. Returned to the orchestrator.
- **Deferred (out of scope):** the 3 screen color-assertion tests in `deferred-items.md` should be re-pointed at theme-derived colors by the palette-supersession / re-skin owner.

## Self-Check: PASSED

All 10 created motion/gallery files exist on disk; both task commits (`0c25566`, `4ae7433`) are present in git history.

---
*Phase: 13-design-system-foundation*
*Completed: 2026-07-19*
