---
phase: 18-shell-auth-polish
plan: 06
subsystem: frontend-shell-nav
tags: [UISC-04, D-01, nav-rail, app-shell, router, verify-email, 404, RTL]
requires:
  - 18-01 (theme foundation — COMPLETE; palette slots gold/turq/leaf consumed, no per-component branch)
  - 18-02 (nav aria + 404 i18n keys in common.json — COMPLETE; consumed)
  - 18-04 (VerifyEmailPage + NotFoundPage components — COMPLETE; this plan route-registers them)
provides:
  - "NavRail — persistent rail (≥md permanent Drawer) + mobile temporary Drawer, path-prefix active-lit, gamification-gated Achievements"
  - "AppBar slimmed to global chrome (wordmark + LanguageToggle + NotificationBell + account menu[Settings,SignOut]) + mobile hamburger onMenuClick"
  - "AppRouter shell layout (rail+content flex, shared mobileOpen) + public /verify-email/:key route + LAST catch-all 404"
affects:
  - "UIQA-01 visual audit — the restyled shell is now the both-theme × LTR/RTL audit surface"
tech-stack:
  added: []          # zero new npm dependency (hard gate held)
  patterns:
    - "MUI responsive-drawer shell: one permanent + one temporary Drawer sharing a NavList child, toggled by display breakpoints"
    - "path-prefix active-lit: pathname === to || (to !== '/' && pathname.startsWith(to)); gold borderInlineStart bar + aria-current='page'"
    - "shared mobileOpen lifted to AppRouter: AppBar hamburger sets it, NavRail temporary Drawer consumes+clears it"
    - "catch-all path='*' registered LAST (after the DEV-gallery block) — real routes resolve first (Pitfall 9 / T-18-14)"
key-files:
  created:
    - frontend/src/app/NavRail.tsx
    - frontend/src/app/NavRail.test.tsx
  modified:
    - frontend/src/app/AppBar.tsx
    - frontend/src/app/AppBar.test.tsx
    - frontend/src/app/Router.tsx
    - frontend/src/app/Router.test.tsx
decisions:
  - "NavRail renders TWO Drawers in one <Box component='nav'>: temporary (variant='temporary', open=mobileOpen, ModalProps.keepMounted, display xs-only) + permanent (variant='permanent', display md-only, Toolbar spacer, width 240). Both share one NavList; RTL anchor follows theme.direction (never hardcoded left/right)."
  - "Active-lit uses borderInlineStart (logical, RTL-safe) with gold.main + action.selected bg + weight-600 label + gold icon; aria-current='page' on the active ListItemButton. The Dashboard row (to='/') lights only on an exact match so it never stays lit across the app."
  - "Achievements row appended to the forward-looking group ONLY when settings?.gamification_enabled === true (D-05 gate copied verbatim from AppBar); the redundant Net worth item is dropped (its /net-worth → / redirect stays in Router)."
  - "AppBar account button icon swapped from the ambiguous MenuIcon to AccountCircle (the hamburger now owns MenuIcon); account menu holds only Settings + Sign out with leading ListItemIcons."
  - "Wordmark re-typeset to variant='sectionHeading' but rendered component='div' (sectionHeading's variantMapping is h2) so the chrome does not inject a competing page heading — consistent with the Masthead-as-div lesson."
  - "NavRail mounts in AppRouter ONLY when status === 'authenticated'; public/unauth pages (login/signup/verify/404) render full-width with no rail. Main content is a flexGrow Box (minWidth:0 to prevent overflow of wide tables)."
  - "Reduced-motion → the temporary Drawer's transitionDuration is 0 (final state); the permanent rail has no slide transition."
metrics:
  duration: ~35m
  completed: 2026-07-23
  tasks: 3
  files_changed: 6
---

# Phase 18 Plan 06: Nav rail shell composition Summary

Landed the D-01 structural nav change — the final shell-composition wave. Extracted the destination
list out of the AppBar dropdown `Menu` into a new persistent left **rail** (`NavRail`: permanent
`Drawer` ≥md + mobile temporary hamburger `Drawer` <md) with path-prefix **active-lit** (gold
logical-start bar + `aria-current="page"`) and the gamification-gated Achievements row; **slimmed
the AppBar** to global chrome (wordmark, `LanguageToggle`, `NotificationBell`, account menu =
Settings + Sign out) plus a mobile hamburger; and **restructured `AppRouter`** into a rail+content
shell with shared `mobileOpen` state, registering the two new routes that consume 18-04's pages —
the public `/verify-email/:key` landing and a LAST catch-all `path="*"` 404. Zero new npm dependency.

## What Was Built

### Task 1 — NavRail (TDD, D-01 rail)
- `NavRail({ mobileOpen, onClose })` renders two Drawers in a `<Box component="nav" aria-label={primaryNavLabel}>`: a `variant="temporary"` (mobile hamburger, `ModalProps.keepMounted`, `display xs-only`) whose `NavList` calls `onClose` on navigate, and a `variant="permanent"` (`display md-only`, `<Toolbar/>` spacer, width 240). RTL anchor = `theme.direction === "rtl" ? "right" : "left"`.
- Destination list (order/route/icon/i18n per 18-UI-SPEC) grouped Overview / Ledger / Forward-looking with `leaf` hairline dividers. Each row is a `ListItemButton` (`minHeight:44`) with `borderInlineStart` gold active bar, `action.selected` active bg, weight-600 active label, gold active icon, and `aria-current="page"` when active.
- Active match is path-prefix (`pathname === to || (to !== "/" && pathname.startsWith(to))`) via `useLocation`; navigate via `useNavigate` (imported from `react-router`, never `-dom`).
- Achievements appended only when `gamification_enabled === true` (gate copied verbatim from AppBar). Reduced-motion → temporary Drawer `transitionDuration={0}`.
- **TDD gates:** RED (`b442cba`, `test(...)`, module-absent failure) → GREEN (`697f492`, `feat(...)`, 4/4 passing). No refactor commit needed.

### Task 2 — AppBar slim-down
- Signature → `AppBar({ onMenuClick }: { onMenuClick?: () => void })`. Removed the entire destination `MenuItem` list + the redundant Net worth item; the account `Menu` now holds ONLY Settings + a `Divider` + Sign out (leading `ListItemIcon`s).
- Added a mobile hamburger `IconButton` (44×44, `edge="start"`, `display xs-only`, aria `openNavDrawer`, `MenuIcon`) at the logical start that calls `onMenuClick`. Account button icon → `AccountCircle`.
- Kept the `status === "authenticated"` gate on the chrome cluster (hamburger + bell + account); `LanguageToggle` always visible. Wordmark → `variant="sectionHeading" component="div"`.
- `AppBar.test` rewritten: hamburger calls `onMenuClick`, account menu shows exactly `[Settings, Sign out]`, destinations/Net worth/Achievements are absent from the AppBar.

### Task 3 — Router shell layout + 2 routes
- `AppRouter` holds `const [mobileOpen, setMobileOpen] = useState(false)` + `status = useAuthStore(...)`. Renders `<AppBar onMenuClick={() => setMobileOpen(true)} />`, then a flex row: `<NavRail mobileOpen onClose />` mounts only when authenticated, main is a `<Box component="main" sx={{ flexGrow:1, minWidth:0 }}>` with the `<Toolbar/>` spacer + `<Routes>`.
- Added `<Route path="/verify-email/:key" element={<VerifyEmailPage />} />` (public, not ProtectedRoute) and `<Route path="*" element={<NotFoundPage />} />` placed AFTER the DEV-gallery block (catch-all LAST). Preserved every existing route, the `/net-worth → /` redirect, the `import.meta.env.DEV && AlmanacGallery` guard, and the `react-router` imports.
- `Router.test` extended: NavRail/VerifyEmailPage/NotFoundPage mocked as sentinels; added tests that `/verify-email/anykey` renders VerifyEmailPage and an unknown path renders NotFoundPage (not FrontPage).

## Verification

| Gate | Result |
|------|--------|
| `vitest run src/app/NavRail.test.tsx` | 4/4 pass |
| `vitest run src/app/AppBar.test.tsx` | 6/6 pass |
| `vitest run src/app/Router.test.tsx` | 4/4 pass |
| `vitest run` (full suite) | 734/734 pass, 102 files |
| `tsc --noEmit` | clean (exit 0) |
| `vite build` | exit 0 (DEV gallery tree-shaken) |
| `git diff --exit-code frontend/package.json frontend/package-lock.json` | unchanged (zero new dep) |
| NavRail grep gates (gamification/aria-current/borderInlineStart≥1, borderLeft-Right==0, permanent+temporary==2, react-router-dom==0) | all pass |
| AppBar grep gates (onMenuClick≥2, destinations==0, settings/signOut≥2, openNavDrawer≥1) | all pass |
| Router grep gates (VerifyEmailPage≥2, path="*"==1 & LAST, mobileOpen≥2, react-router-dom==0) | all pass |

## Deviations from Plan

### Acceptance-criterion notes (not code changes)

**1. `grep -c '/net-worth' src/app/Router.tsx` returns 2, plan's literal criterion says `== 1`.**
- **Found during:** Task 3 acceptance-gate verification.
- **Detail:** `grep -c` counts matching *lines*. Two pre-existing lines contain the literal `/net-worth`: a comment referencing `/net-worth` bookmarks (T-15-17 back-button note) and the actual `<Route path="/net-worth" element={<Navigate to="/" replace />} />`. Both were already in the file before this plan; I did not add either. The functional requirement — the redirect preserved verbatim — holds exactly. No code adjustment made.

### Auto-fixed Issues

**2. [Rule 3 - Blocking] Reworded a NavRail comment to satisfy the `borderLeft|borderRight == 0` gate.**
- **Found during:** Task 1 acceptance-gate verification.
- **Issue:** The active-bar comment literally spelled out "NEVER borderLeft/borderRight" to document the RTL discipline — which made `grep -c 'borderLeft\|borderRight'` return 1 (matching my own comment) instead of the required 0. Same grep-gate footgun 18-02/18-04 hit.
- **Fix:** Reworded to "never a physical-side border" (same intent, no literal grep-matched token).
- **Files modified:** `frontend/src/app/NavRail.tsx`
- **Commit:** `697f492` (fixed before the GREEN commit; the gate re-ran clean afterward).

## Security / Threat Model

- **T-18-14 (catch-all route starvation) — mitigated:** `path="*"` is registered LAST, after the DEV-gallery block (grep-confirmed placement; `Router.test` asserts an unknown path renders NotFoundPage while a real path still renders its page). Real routes resolve first.
- **T-18-15 (DEV gallery leaking to prod) — mitigated:** the `import.meta.env.DEV && AlmanacGallery` guard is preserved verbatim; `vite build` completed exit 0 with the chunk tree-shaken.
- **T-18-16 (rail exposing routes pre-auth) — accepted by design:** `NavRail` mounts only when `status === "authenticated"`; every data route stays `ProtectedRoute` + owner-scoped. The rail is navigation chrome, not an access-control boundary.

## Threat Flags

None. This plan introduces no new network endpoint, auth path, or schema surface — it composes existing components + the already-registered `/verify-email` POST (owned by 18-04's `allauthVerifyEmail`).

## Known Stubs

None. `NavRail`, the slimmed `AppBar`, and the restructured `AppRouter` are fully wired: the rail navigates via live `useNavigate`, reads live `useUserSettingsQuery`, and the routes mount the real 18-04 pages. No placeholder/mock data paths introduced.

## Commits

- `b442cba` test(18-06): add failing tests for NavRail responsive rail + active-lit + gamification gate (RED gate)
- `697f492` feat(18-06): implement NavRail responsive rail + mobile drawer (D-01) (GREEN gate)
- `273f3fa` feat(18-06): slim AppBar to global chrome + mobile hamburger (D-01)
- `4bb224c` feat(18-06): AppRouter shell layout + shared mobileOpen + verify-email + 404 (D-01)

## TDD Gate Compliance

Task 1 followed RED (`b442cba`, `test(...)`, failing because the `NavRail` module was absent — a genuine RED, not a false positive) → GREEN (`697f492`, `feat(...)`, 4/4 passing) in order. No REFACTOR commit was required. Tasks 2 and 3 were non-TDD `type="auto"` tasks (implementation + updated tests committed together, both green).

## Self-Check: PASSED

Both created files (`NavRail.tsx`, `NavRail.test.tsx`) and all four modified files exist on disk; all four task commits (`b442cba`, `697f492`, `273f3fa`, `4bb224c`) are present in git history; `.planning/STATE.md` and `.planning/ROADMAP.md` are untouched.
