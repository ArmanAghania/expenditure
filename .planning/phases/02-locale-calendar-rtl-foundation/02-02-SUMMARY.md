---
phase: 02-locale-calendar-rtl-foundation
plan: 02
subsystem: api
tags: [django, drf, jwt, choices, signals, idor]

# Dependency graph
requires:
  - phase: 01-infrastructure-multi-tenant-foundation
    provides: "User/UserSettings models (Phase 1), JWT-bearer-only DRF auth convention (apps/users/auth_views.py)"
provides:
  - "GET/PATCH /api/users/me/settings/ endpoint (UserSettingsView) resolving request.user.settings directly"
  - "choices=-constrained UserSettings.locale/calendar_pref/default_currency fields + migration 0002"
  - "post_save signal auto-creating a UserSettings row for every new User"
  - "Integration test suite (test_settings.py) covering GET/PATCH/choices-validation/401/signal behaviors"
affects: ["02-06 (frontend Settings page reads/writes this exact endpoint)", "02-07 (post-login locale sync via UserSettings.locale)", "Phase 8/9 (asset pricing reusing the XAU currency code)"]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "DRF choices= constraints as the validation mechanism for constrained CharFields (first instance in this codebase)"
    - "post_save signal for auto-creating a required 1:1 side-model row (User -> UserSettings)"
    - "IDOR-by-construction: view resolves request.user.<related> directly, never accepts an ID URL param"

key-files:
  created:
    - backend/apps/users/signals.py
    - backend/apps/users/serializers.py
    - backend/apps/users/views.py
    - backend/apps/users/migrations/0002_usersettings_choices.py
    - backend/apps/users/tests/test_settings.py
  modified:
    - backend/apps/users/models.py
    - backend/apps/users/apps.py
    - backend/api/urls.py
    - backend/apps/users/tests/factories.py

key-decisions:
  - "XAU (real ISO 4217 precious-metals code) used as the curated gold-equivalent currency choice per CONTEXT.md D-05"
  - "UserSettingsView is a plain generics.RetrieveUpdateAPIView, not an OwnedModelViewSet -- UserSettings is a 1:1 singleton per user, not a listable/creatable OwnedModel"
  - "LOCALE-01/03/04 left Pending in REQUIREMENTS.md -- this plan only closes the backend half; frontend wiring (Plans 02-04/02-06/02-07) still required before the full requirement is genuinely done"

patterns-established:
  - "get_object() resolving self.request.user.<related_name> directly is the structural IDOR-prevention pattern for any future 1:1-with-User resource (stronger than IsOwner-based scoping since no ID param exists to guess)"

requirements-completed: []

# Metrics
duration: ~25min
completed: 2026-07-12
---

# Phase 2 Plan 02-02: UserSettings API Endpoint Summary

**GET/PATCH `/api/users/me/settings/` exposing choices-constrained locale/calendar_pref/default_currency, with a signal that guarantees every user has a settings row and an IDOR-by-construction view that never accepts a user-ID param.**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-07-12 (session start)
- **Completed:** 2026-07-12T22:56:24Z (last commit)
- **Tasks:** 2
- **Files modified:** 9 (7 planned + 2 deviation-driven: `factories.py` fix, no extra new files beyond plan)

## Accomplishments
- `UserSettings.locale`/`calendar_pref`/`default_currency` are now `choices=`-constrained (previously free-text `CharField`s accepting any string)
- A `post_save` signal on `User` closes a genuine, confirmed gap: no mechanism previously created a `UserSettings` row for a real signup user, which would have caused an unhandled 500 the first time `request.user.settings` was accessed
- `UserSettingsView` (`RetrieveUpdateAPIView`) live at `/api/users/me/settings/`, resolving `request.user.settings` directly — structurally immune to IDOR since no ID URL param exists at all
- Full integration test coverage (7 tests) plus the full backend suite (25 tests) green

## Task Commits

Each task was committed atomically:

1. **Task 1: Add choices constraints, auto-creation signal, serializer, view, and URL wiring** - `6dac90f` (feat)
2. **Task 2: Integration tests for the settings endpoint** - `8e7dbc0` (test)

**Plan metadata:** committed as part of this summary (see final commit below)

## Files Created/Modified
- `backend/apps/users/models.py` - added `LOCALE_CHOICES`/`CALENDAR_CHOICES`/`CURRENCY_CHOICES` constants and wired them into the three `UserSettings` fields
- `backend/apps/users/migrations/0002_usersettings_choices.py` - migration for the three `AlterField` operations (renamed from Django's auto-generated name to match the plan's `files_modified` list)
- `backend/apps/users/signals.py` - `post_save` receiver on `User` that `get_or_create`s a `UserSettings` row
- `backend/apps/users/apps.py` - `ready()` hook importing `signals` so the receiver registers
- `backend/apps/users/serializers.py` - `UserSettingsSerializer` (ModelSerializer, `fields=["locale","calendar_pref","default_currency"]`, no `user`/`id` exposed)
- `backend/apps/users/views.py` - `UserSettingsView(generics.RetrieveUpdateAPIView)`, `get_object()` returns `self.request.user.settings`
- `backend/api/urls.py` - added `path("users/me/settings/", UserSettingsView.as_view(), name="user-settings")` alongside the existing router
- `backend/apps/users/tests/test_settings.py` - 7 integration tests (GET/PATCH 200, invalid-locale 400, invalid-currency 400, unauthenticated 401, signal-created-row-for-fresh-user)
- `backend/apps/users/tests/factories.py` - `UserSettingsFactory` changed to `update_or_create` (deviation, see below)

## Decisions Made
- `XAU` chosen as the real ISO 4217 precious-metals code for the gold-equivalent currency option, matching CONTEXT.md D-05's discretion note and setting up reuse in Phase 8/9's asset-pricing work.
- Did not mark `LOCALE-01`/`LOCALE-03`/`LOCALE-04` complete in `REQUIREMENTS.md` — these requirements span the whole phase (backend + frontend), and this plan only delivers the backend half. Frontend plans (02-04 RTL/i18n, 02-06 Settings page, 02-07 post-login sync) still need to land before the requirements are genuinely done, consistent with how Plan 02-01 handled `LOCALE-03`'s backend-only half.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `UserSettingsFactory` would violate the OneToOne unique constraint once the new signal exists**
- **Found during:** Task 2 (writing the test file, reviewing `factories.py` per `<read_first>`)
- **Issue:** `UserSettingsFactory`'s `user = factory.SubFactory(UserFactory)` creates a `User`, which (after Task 1's new `post_save` signal) already auto-creates a `UserSettings` row. The factory's own subsequent plain `.create()` call would then attempt a second `UserSettings` insert for the same `user`, raising an `IntegrityError` on the OneToOne unique constraint the first time this factory is actually invoked by any test (present or future).
- **Fix:** Overrode `UserSettingsFactory._create()` to call `UserSettings.objects.update_or_create(user=user, defaults=kwargs)` instead of a plain insert, preserving the ability to pass explicit field overrides (e.g. `UserSettingsFactory(user=alice, locale="en")`) exactly as PATTERNS.md's own note anticipated ("confirms the fixture still works if a test wants an explicit non-default settings row").
- **Files modified:** `backend/apps/users/tests/factories.py`
- **Verification:** Full backend suite (25 tests, including the new `test_settings.py`) passes; no test in this plan directly exercises `UserSettingsFactory`, so this is a preventive fix for future plans/tests rather than something the current suite would have caught — confirmed correct by manual reasoning about the signal + factory interaction.
- **Committed in:** `8e7dbc0` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 - bug)
**Impact on plan:** Necessary correctness fix directly caused by Task 1's new signal; no scope creep — the file was already flagged in `<read_first>` and PATTERNS.md as relevant context.

## Issues Encountered
- Docker Compose stack wasn't running at session start; a pre-existing unrelated host container pair (`qc-app-web-1`/`qc-app-db-1` on ports 8000/5432) was occupying the same host ports, matching the precedent documented in Plans 01-08 and 02-01. Stopped both temporarily, brought up `docker compose up -d` successfully, and left them stopped (not part of this repo, no restart action taken within this plan's scope — flagging in case the user wants them back).
- The `migrate` service transiently failed on its very first `docker compose up -d` attempt with `failed to resolve host 'db'` (a Docker Compose networking race on a brand-new network/container set); re-running `docker compose up -d` immediately succeeded with no code changes.

## Live Verification (beyond the plan's own automated `<verify>` commands)

Per the explicit request to verify the IDOR-by-construction property and the auto-creation signal live, not just via the test suite:

```
$ docker compose exec backend python manage.py shell -c "... User.objects.create_user(...) ..."
UserSettings row count for this user: 1
user.settings.locale = fa
user.settings.calendar_pref = jalali
user.settings.default_currency = IRR
```
Confirms the signal fires on a genuine ORM-level user creation with zero manual `UserSettingsFactory`/`get_or_create` call from the test/verification code itself.

```
$ docker compose exec backend python manage.py shell -c "... alice GETs her own settings, then attempts /api/users/me/settings/<bob.id>/ ..."
alice GET status: 200 {'locale': 'fa', 'calendar_pref': 'jalali', 'default_currency': 'IRR'}
attempted ID-addressed GET status (should be 404 - no such route): 404
```
Confirms alice only ever sees her own row, and that no ID-addressed variant of the route exists at all — the 404 happens at Django's URL resolver before any view/permission logic runs, which is the actual "no IDOR surface" guarantee (not merely a permission check that could have a bug).

## Test Output (real, not assumed)

```
$ docker compose exec backend pytest apps/users/tests/test_settings.py -v
...
apps/users/tests/test_settings.py::TestUserSettingsView::test_get_returns_own_settings PASSED
apps/users/tests/test_settings.py::TestUserSettingsView::test_patch_locale_persists PASSED
apps/users/tests/test_settings.py::TestUserSettingsView::test_patch_default_currency_persists PASSED
apps/users/tests/test_settings.py::TestUserSettingsView::test_invalid_locale_rejected PASSED
apps/users/tests/test_settings.py::TestUserSettingsView::test_invalid_default_currency_rejected PASSED
apps/users/tests/test_settings.py::TestUserSettingsView::test_requires_authentication PASSED
apps/users/tests/test_settings.py::TestUserSettingsView::test_new_user_has_settings_row_via_signal PASSED
============================== 7 passed in 1.16s ===============================

$ docker compose exec backend pytest
apps/core/tests/test_isolation.py .....                                  [ 20%]
apps/users/tests/test_login_logout.py ....                               [ 36%]
apps/users/tests/test_password_reset.py ..                               [ 44%]
apps/users/tests/test_settings.py .......                                [ 72%]
apps/users/tests/test_signup.py .                                        [ 76%]
apps/core/tests/test_dates.py ......                                     [100%]
======================== 25 passed, 1 warning in 2.55s =========================
```
(The single warning is the pre-existing `UnorderedObjectListWarning` deferred item from Phase 1, unrelated to this plan's changes.)

```
$ docker compose exec backend python manage.py makemigrations --check --dry-run
No changes detected  (exit 0)

$ docker compose exec backend python manage.py migrate --check
(exit 0)
```

## TDD Gate Compliance

Both tasks are marked `tdd="true"`, but per the plan's own `<behavior>` annotations, Task 1's tests are explicitly "covered in Task 2" — i.e. the plan deliberately front-loads implementation (Task 1) then writes the full integration test suite against it (Task 2), rather than a strict per-task RED/GREEN cycle. This matches the plan as written; no RED-phase test failures were expected or observed, and all 7 tests passed immediately once written against Task 1's already-committed implementation.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Backend half of LOCALE-01/03/04 is done and live-verified: `/api/users/me/settings/` is a real, constrained, authenticated endpoint ready for Plan 02-06's Settings page and Plan 02-07's post-login locale sync to consume.
- Plan 02-01 (Jalali/Gregorian conversion utility) and Plan 02-02 (this plan) are both complete — Wave 1 of Phase 2's 4 waves is done. No blockers for Wave 2 (frontend RTL/theme/i18n scaffolding).

---
*Phase: 02-locale-calendar-rtl-foundation*
*Completed: 2026-07-12*

## Self-Check: PASSED

All created/modified files confirmed present on disk; both task commit hashes (`6dac90f`, `8e7dbc0`) confirmed present in `git log`.
