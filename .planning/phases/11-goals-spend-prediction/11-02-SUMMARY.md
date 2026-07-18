---
phase: 11-goals-spend-prediction
plan: 02
subsystem: api
tags: [django, drf, goals, m2m, owner-scoping, decimal, postgres]

# Dependency graph
requires:
  - phase: 11-goals-spend-prediction (plan 01)
    provides: apps.goals skeleton (INSTALLED_APPS, apps.py, migrations pkg), conftest multicurrency_user/stale_priced_asset fixtures
  - phase: 01-foundation
    provides: OwnedModel/OwnedQuerySet.for_user, OwnedModelViewSet, OwnedPrimaryKeyRelatedField, OwnedModelAdmin
  - phase: 03-accounting
    provides: Account model (owner-scoped, currency, opening_balance)
  - phase: 08-09-assets
    provides: Asset model (owner-scoped holdings, valuations)
provides:
  - Goal(OwnedModel) with target DecimalField(20,3), snapshotted currency, Gregorian deadline
  - accounts/assets owner-scoped M2M (related_name="goals", overlap allowed — no exclusivity)
  - GoalSerializer with OwnedPrimaryKeyRelatedField M2M (forged cross-owner PK -> 400) + validate_target
  - GoalViewSet(OwnedModelViewSet) with N+1-free prefetch (accounts/assets/assets__valuations)
  - /api/goals/ CRUD route (router.register)
  - GoalAdmin(OwnedModelAdmin) owner-scoped M2M
affects: [11-03 goal progress service+serializer field, frontend goals feature]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Owner-scoped M2M write validation via OwnedPrimaryKeyRelatedField (cross-tenant PK -> 400 'does not exist')"
    - "Money currency snapshotted on the row (target reinterpretation-proof against later default_currency change)"

key-files:
  created:
    - backend/apps/goals/models.py
    - backend/apps/goals/serializers.py
    - backend/apps/goals/viewsets.py
    - backend/apps/goals/migrations/0001_initial.py
    - backend/apps/goals/tests/test_goal_crud.py
    - backend/apps/goals/tests/test_links.py
    - backend/apps/goals/tests/test_isolation.py
  modified:
    - backend/apps/goals/admin.py
    - backend/api/urls.py

key-decisions:
  - "M2M overlap allowed (no unique constraint) — same account/asset may belong to several goals (D-02)"
  - "currency snapshotted on Goal row so a later default_currency change never reinterprets the stored target (Open Q5)"
  - "progress SerializerMethodField deliberately deferred to plan 11-03 (not declared in GoalSerializer)"

patterns-established:
  - "Owner-scoped M2M: OwnedPrimaryKeyRelatedField(many=True, queryset=Model.objects.all()) re-scopes to request.user"
  - "test_requires_auth as a module-level function (matches VALIDATION path test_isolation.py::test_requires_auth)"

requirements-completed: [GOAL-01, GOAL-02]

# Metrics
duration: ~12min
completed: 2026-07-18
---

# Phase 11 Plan 02: Goal Model + Owner-Scoped M2M CRUD API Summary

**Goal(OwnedModel) with Decimal target + snapshotted currency + Gregorian deadline, linked to accounts/assets via owner-scoped M2M that rejects forged cross-tenant PKs (400), overlap allowed, exposed as owner-scoped /api/goals/ CRUD.**

## Performance

- **Duration:** ~12 min
- **Tasks:** 3
- **Files created:** 7
- **Files modified:** 2

## Accomplishments
- `Goal` model + `0001_initial` migration created and **applied to the live dev DB**; `manage.py check` and `makemigrations --check` both clean.
- `GoalSerializer` validates the M2M through `OwnedPrimaryKeyRelatedField` (the top threat control, T-11-tenant) and refuses non-positive targets (T-11-input).
- `GoalViewSet(OwnedModelViewSet)` routed at `/api/goals/` — owner-scoped, `IsAuthenticated`, N+1-free prefetch.
- 9 tests green covering create/target-validation, multi-link + overlap-allowed, cross-tenant PK rejection, owner-scoped list, and auth-required.

## Task Commits

1. **Task 1: Goal model + migration + admin** - `10d6c84` (feat)
2. **Task 2: GoalSerializer + GoalViewSet + URL route** - `df31cec` (feat)
3. **Task 3: CRUD + links + isolation tests** - `add6a92` (test)

## Files Created/Modified
- `backend/apps/goals/models.py` - Goal(OwnedModel): target(20,3), snapshot currency, deadline, accounts/assets M2M (overlap allowed)
- `backend/apps/goals/migrations/0001_initial.py` - generated + applied to live dev DB
- `backend/apps/goals/serializers.py` - GoalSerializer: OwnedPrimaryKeyRelatedField M2M + validate_target
- `backend/apps/goals/viewsets.py` - GoalViewSet(OwnedModelViewSet) + prefetch_related
- `backend/apps/goals/admin.py` - GoalAdmin(OwnedModelAdmin) owner_scoped_fk_fields
- `backend/api/urls.py` - import GoalViewSet + router.register("goals", ...)
- `backend/apps/goals/tests/{test_goal_crud,test_links,test_isolation}.py` - 9 tests (GOAL-01/GOAL-02)

## Decisions Made
- Kept `test_requires_auth` a module-level function to match the VALIDATION path `test_isolation.py::test_requires_auth`.
- Left the `progress` SerializerMethodField out of GoalSerializer — it is plan 11-03's responsibility (plan explicitly instructed).

## Deviations from Plan

None - plan executed exactly as written.

## Threat Model Compliance
- **T-11-tenant** (cross-tenant M2M link): mitigated via `OwnedPrimaryKeyRelatedField` on both `accounts`/`assets`; asserted by `test_isolation.test_link_foreign_account_rejected` / `test_link_foreign_asset_rejected` (both 400).
- **T-11-input** (non-positive target): mitigated via `validate_target`; asserted by `test_goal_crud` (negative + zero -> 400).
- **T-11-auth**: inherited `IsAuthenticated` via OwnedModelViewSet; asserted by `test_requires_auth` (401/403).
- **T-11-04** (owner tampering): `owner` read-only + `OwnedModelViewSet.perform_create(owner=request.user)`; `test_create_goal_succeeds` asserts owner == request user.

## Issues Encountered
None.

## Known Stubs
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Goal model + CRUD + linkage ready for plan 11-03 (goal progress service + `progress` SerializerMethodField over the linked-balance/value legs, N+1-free via the already-wired prefetch).

## Self-Check: PASSED

All 8 declared files exist; all 3 task commits (10d6c84, df31cec, add6a92) present in git history.

---
*Phase: 11-goals-spend-prediction*
*Completed: 2026-07-18*
