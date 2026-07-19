---
phase: 12-gamification
plan: 02
subsystem: api
tags: [django, drf, usersettings, gamification, opt-out, migration, boolean-flag]

# Dependency graph
requires:
  - phase: 02-locale-settings
    provides: UserSettings model + UserSettingsSerializer whitelist + /api/users/me/settings/ view
provides:
  - UserSettings.gamification_enabled boolean (default True, opt-in-by-default / D-05)
  - gamification_enabled exposed + persistable via GET/PATCH /api/users/me/settings/
  - Migration users.0003_usersettings_gamification_enabled applied to dev DB
affects: [gamification-frontend-toggle, 12-06-optout-validation]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "New UserSettings field MUST be added to the explicit serializer whitelist or it is API-invisible (Pitfall 6)"
    - "Opt-out flag is frontend-read-only: backend keeps computing, no data-gating on the flag (D-05)"

key-files:
  created:
    - backend/apps/users/migrations/0003_usersettings_gamification_enabled.py
    - backend/apps/users/tests/test_gamification_optout_field.py
  modified:
    - backend/apps/users/models.py
    - backend/apps/users/serializers.py
    - backend/apps/users/tests/test_settings.py

key-decisions:
  - "gamification_enabled = BooleanField(default=True): existing + new rows opt-in-by-default (GAME-04/D-05)"
  - "Field added to serializer whitelist (unlike the deliberately-omitted telegram_chat_id) so the toggle round-trips"

patterns-established:
  - "Pitfall 6 guard: a round-trip test proves PATCH persists across a fresh re-GET (no silent whitelist reset)"

requirements-completed: [GAME-04]

# Metrics
duration: ~10min
completed: 2026-07-19
---

# Phase 12 Plan 02: Gamification Opt-Out Field Summary

**UserSettings.gamification_enabled BooleanField (default True) exposed through the existing settings serializer so the frontend toggle persists — backend keeps computing regardless (D-05).**

## Performance

- **Duration:** ~10 min
- **Completed:** 2026-07-19
- **Tasks:** 2
- **Files modified:** 5 (2 created, 3 modified)

## Accomplishments
- Added `gamification_enabled = models.BooleanField(default=True)` to `UserSettings` (a plain OneToOne model, no owner scoping) — GAME-04 / D-05 opt-in-by-default.
- Added `gamification_enabled` to `UserSettingsSerializer.Meta.fields` whitelist — the load-bearing Pitfall-6 fix that keeps the toggle from silently resetting on reload.
- Migration `0003_usersettings_gamification_enabled` generated + applied to the live dev DB; `manage.py check` and `makemigrations --check` both clean.
- Round-trip test proves default True, PATCH-to-false persisting across a fresh re-GET, and per-user isolation (Alice's PATCH never touches Bob).

## Task Commits

1. **Task 1: Add gamification_enabled to UserSettings + serializer + migration** - `86f28b5` (feat)
2. **Task 2: API round-trip test for the opt-out flag** - `80f6889` (test)

_Task 1 already implemented the field before Task 2's test, so the TDD RED phase did not fail — the test was authored to guard the whitelist and confirmed GREEN against Task 1's change, per the plan's explicit Task-1-before-Task-2 sequencing._

## Files Created/Modified
- `backend/apps/users/models.py` - `gamification_enabled` BooleanField(default=True) added to UserSettings.
- `backend/apps/users/serializers.py` - Field added to the explicit `fields` whitelist.
- `backend/apps/users/migrations/0003_usersettings_gamification_enabled.py` - Add-field migration (applied to dev DB).
- `backend/apps/users/tests/test_gamification_optout_field.py` - Round-trip / default / isolation tests (created).
- `backend/apps/users/tests/test_settings.py` - Updated `test_get_returns_own_settings` key-set for the new field (Rule 1).

## Decisions Made
- Followed plan as specified. `default=True` chosen so gamification is on-by-default for every existing row (opt-out, not opt-in).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Updated existing `test_get_returns_own_settings` exact-key-set assertion**
- **Found during:** Task 2 (round-trip test)
- **Issue:** `test_settings.py::test_get_returns_own_settings` asserts the GET response keys equal exactly `{locale, calendar_pref, default_currency}`. Adding `gamification_enabled` to the serializer (Task 1) made that assertion fail.
- **Fix:** Added `gamification_enabled` to the expected key set in that assertion.
- **Files modified:** backend/apps/users/tests/test_settings.py
- **Verification:** `pytest apps/users -x -q` → 19 passed.
- **Committed in:** `80f6889` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug — keeping an existing test green after the serializer change)
**Impact on plan:** In-scope consequence of the whitelist change. No scope creep.

## Issues Encountered
- Field/serializer assertion via raw `python -c` raised `AppRegistryNotReady` (Django app registry not booted); re-ran the same assertions via `manage.py shell -c` → `optout field ok`. No code impact.

## Verification Results
- `manage.py check` → no issues.
- `makemigrations --check --dry-run users` → no changes detected.
- Serializer whitelist assertion → `gamification_enabled` present; field default is `True`.
- `pytest apps/users/tests/test_gamification_optout_field.py -x -q` → 3 passed.
- `pytest apps/users -x -q` → 19 passed (full app suite, no regressions).

## Next Phase Readiness
- The opt-out flag is API-visible and persistable; the gamification frontend can now read/write it to hide its surfaces.
- Plan 12-06 is responsible for validating that the flag gates FRONTEND surfaces only (backend keeps computing — no data-gating by design).

## Self-Check: PASSED

- FOUND: backend/apps/users/migrations/0003_usersettings_gamification_enabled.py
- FOUND: backend/apps/users/tests/test_gamification_optout_field.py
- FOUND: .planning/phases/12-gamification/12-02-SUMMARY.md
- FOUND commit: 86f28b5 (Task 1)
- FOUND commit: 80f6889 (Task 2)

---
*Phase: 12-gamification*
*Completed: 2026-07-19*
