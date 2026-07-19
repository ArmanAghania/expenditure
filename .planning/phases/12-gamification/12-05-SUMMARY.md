---
phase: 12-gamification
plan: 05
subsystem: api
tags: [django, drf, apiview, owner-scoping, gamification, achievements]

# Dependency graph
requires:
  - phase: 12-gamification (12-03)
    provides: compute_streak(user) + points_for(user) derive-on-read core
  - phase: 12-gamification (12-04)
    provides: award evaluators + EarnedBadge writes
  - phase: 12-gamification (12-01)
    provides: EarnedBadge model (.for_user) + catalog.BADGES constant
provides:
  - "achievements_payload(user) — owner-scoped {streak, points, badges} assembly"
  - "AchievementsView (APIView, IsAuthenticated) at /api/gamification/achievements/"
  - "auth + two-user owner-isolation + empty-state + payload-shape tests"
affects: [12-07, 12-08, 12-09, 12-10, achievements-frontend]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Read-only owner-scoped APIView delegating to a service that enforces .for_user (mirror of SpendForecastView) — scoping is NOT automatic outside an OwnedModelViewSet"
    - "Literal path registered BEFORE router.urls (api/urls.py ordering convention)"

key-files:
  created:
    - backend/apps/gamification/views.py
    - backend/apps/gamification/tests/test_views.py
    - backend/apps/gamification/tests/test_scoping.py
  modified:
    - backend/apps/gamification/services.py
    - backend/api/urls.py

key-decisions:
  - "Payload calls compute_streak(user) verbatim: a never-logged user reports paused=True (no run ending today/yesterday), so the empty-state test asserts paused=True, not the plan's draft paused=False"
  - "Payload ships {slug, family, earned, earned_at} per badge — the four fields every frontend surface actually consumes; the FE type's tier/points per-badge fields are unconsumed placeholders (only top-level points is read)"
  - "Endpoint deliberately NOT gated on the opt-out flag (D-05): owner-scoped, so served-while-hidden is not a cross-tenant leak (Pitfall 5)"

patterns-established:
  - "Achievements read: earliest created_at per slug wins for gallery/toast ordering; every catalog slug listed (earned + locked)"

requirements-completed: [GAME-01, GAME-03]

# Metrics
duration: ~15min
completed: 2026-07-19
---

# Phase 12 Plan 05: Achievements Read Endpoint Summary

**Owner-scoped, auth-gated `AchievementsView` at `/api/gamification/achievements/` returning `{streak, points, badges[earned+locked]}` as plain ints — the single read the gamification frontend surfaces consume.**

## Performance

- **Duration:** ~15 min
- **Tasks:** 2 (TDD RED → GREEN)
- **Files modified:** 5 (2 created code, 2 created tests, 2 modified... services + urls)

## Accomplishments
- `services.achievements_payload(user)` assembles `{streak, points, badges}` fully owner-scoped (every read `.for_user`), listing all 13 catalog slugs with earned/locked flags — no money formatting anywhere.
- `AchievementsView(APIView, IsAuthenticated)` mirrors `SpendForecastView` verbatim; no query params (user/period derived server-side); empty state → HTTP 200, never 500.
- Route `gamification/achievements/` (name=`achievements`) registered before `router.urls`; path + payload shape match the 12-07 `useAchievements` hook (`/api/gamification/achievements/`, `{streak:{current,longest,total,paused}, points, badges:[{slug,family,earned,earned_at}]}`).
- Auth (401/403), two-user owner-isolation, empty-state, and payload-shape tests proven green.

## Task Commits

1. **Task 1: RED — auth, scoping, payload-shape tests** - `6929be7` (test)
2. **Task 2: GREEN — achievements_payload + AchievementsView + route** - `83c47fa` (feat)

_The empty-state test expectation fix (paused=True) was folded into the GREEN commit alongside the implementation it validates._

## Files Created/Modified
- `backend/apps/gamification/services.py` - added `achievements_payload(user)` (owner-scoped assembly; earliest earned_at per slug; earned + locked catalog).
- `backend/apps/gamification/views.py` - new `AchievementsView(APIView, IsAuthenticated)` delegating to the service.
- `backend/api/urls.py` - import + literal `gamification/achievements/` path before `router.urls`, adjacent to the predictions path.
- `backend/apps/gamification/tests/test_views.py` - requires_auth, empty_payload_200, payload_shape, no_query_params.
- `backend/apps/gamification/tests/test_scoping.py` - two-user owner_isolation (no cross-tenant leak).

## Decisions Made
- **Empty-state streak is `paused=True`.** The locked 12-03 `compute_streak` returns `paused=True` when there is no run ending today or yesterday — which is exactly the never-logged case. The payload calls `compute_streak` verbatim (correct), so the empty-state test asserts `paused=True`. See Deviations.
- **Per-badge payload = `{slug, family, earned, earned_at}`.** These are the only per-badge fields any frontend surface reads (`BadgeCard`/`BadgeGallery`/`useEarnToast`); the FE `AchievementBadge` type additionally declares `tier`/`points`, but no component consumes them (only the top-level `points` total feeds `PointsTally`). The plan's four-field payload therefore satisfies every real consumer without inventing unspecified `tier` derivation logic.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Corrected empty-user streak test expectation (paused=True)**
- **Found during:** Task 2 (GREEN — running the empty-state test)
- **Issue:** Task 1's draft asserted a fresh user's streak as `{...paused:False}`, but the locked 12-03 `compute_streak` returns `paused=True` for a user with zero logged days (no run ends today or yesterday). The endpoint returns `compute_streak` verbatim, so the draft expectation contradicted the tested upstream contract.
- **Fix:** Updated `test_empty_payload_200` to assert `paused=True`. Production code (`compute_streak`, the service, the view) left unchanged — modifying the locked GAME-01 streak logic was out of scope.
- **Files modified:** backend/apps/gamification/tests/test_views.py
- **Verification:** `pytest apps/gamification -q` → 34 passed.
- **Committed in:** `83c47fa` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 test-expectation correction against a locked dependency).
**Impact on plan:** No production-code or scope change — only aligned a draft test expectation to the already-tested upstream `compute_streak` behavior.

## Issues Encountered
None beyond the deviation above.

## Verification
- `pytest apps/gamification/tests/test_views.py apps/gamification/tests/test_scoping.py -x -q` → 5 passed.
- `pytest apps/gamification -q` → 34 passed (no regressions).
- `manage.py check` → no issues; `makemigrations --check` → No changes detected.
- `grep -c for_user backend/apps/gamification/{views,services}.py` → scoping present in the service path.
- Route + payload shape confirmed to match `frontend/src/lib/api/useAchievements.ts` (`/api/gamification/achievements/`; streak/points/badges).

## Next Phase Readiness
- The read endpoint the frontend achievements surfaces (12-07/08/09/10) depend on is live and contract-matched.
- No blockers. STATE.md/ROADMAP.md intentionally NOT modified (orchestrator-owned).

## Self-Check: PASSED
- FOUND: backend/apps/gamification/views.py
- FOUND: backend/apps/gamification/tests/test_views.py
- FOUND: backend/apps/gamification/tests/test_scoping.py
- FOUND: commit 6929be7 (RED)
- FOUND: commit 83c47fa (GREEN)

---
*Phase: 12-gamification*
*Completed: 2026-07-19*
