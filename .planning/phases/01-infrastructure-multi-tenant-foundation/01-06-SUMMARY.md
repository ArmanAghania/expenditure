---
phase: 01-infrastructure-multi-tenant-foundation
plan: 06
subsystem: testing
tags: [pytest, pytest-django, factory_boy, mailpit, allauth, simplejwt, tdd, multi-tenancy]

# Dependency graph
requires:
  - phase: 01-infrastructure-multi-tenant-foundation (Plan 01-03)
    provides: "Django project skeleton, custom User model (AUTH_USER_MODEL='users.User'), pytest-django/factory_boy/httpx already pinned in requirements/dev.txt"
  - phase: 01-infrastructure-multi-tenant-foundation (Plan 01-04)
    provides: "OwnedModel/OwnedQuerySet/OwnedManager pattern, ExampleOwnedRecord fixture + routed /api/_internal/example-owned-records/ endpoint"
provides:
  - "backend/pyproject.toml: [tool.pytest.ini_options] — DJANGO_SETTINGS_MODULE=config.settings.dev, testpaths=apps"
  - "backend/conftest.py: shared api_client/alice/bob fixtures"
  - "backend/apps/users/tests/factories.py: UserFactory/UserSettingsFactory (factory_boy)"
  - "backend/apps/users/tests/test_signup.py, test_login_logout.py, test_password_reset.py — RED integration tests for AUTH-01..04, targeting allauth headless + SimpleJWT bridge endpoints Plan 01-07 implements"
  - "backend/apps/core/tests/test_isolation.py — GREEN (already passing) integration + ORM tests for AUTH-05 against ExampleOwnedRecord, the canonical template for every later OwnedModel subclass's own isolation suite"
  - "docker-compose.override.yml: backend service now actually builds with BUILD_ENV=dev, making `docker compose exec backend pytest` a genuinely runnable command"
affects: ["01-07-auth-backend (implements the allauth headless + SimpleJWT views these RED tests exercise)", "01-08-cold-start-phase-gate (runs this full suite as the phase gate)", "every domain model/viewset in Phase 3 onward — must add an isolation test suite following test_isolation.py's exact shape"]

# Tech tracking
tech-stack:
  added: []  # pytest-django/factory_boy/httpx already pinned in requirements/dev.txt by Plan 01-03; this plan only configures/uses them
  patterns:
    - "pytest-django config lives in backend/pyproject.toml ([tool.pytest.ini_options]), not a separate pytest.ini"
    - "conftest.py's alice/bob fixtures are the canonical two-user isolation fixture pair every later phase's own isolation test reuses"
    - "Mailpit REST API (http://mailpit:8025/api/v1/messages, /message/{id}) asserted via httpx in tests — never treat 'email was sent' as untestable"
    - "Lazy (function-scope) imports for models belonging to not-yet-installed Django apps (allauth.account), so a not-yet-wired app never turns into a pytest COLLECTION error — only the specific tests needing it fail at run time"
    - "docker-compose.override.yml's backend service must declare build.args.BUILD_ENV=dev explicitly — the base docker-compose.yml's build block has no args and silently defaults to the Dockerfile's ARG BUILD_ENV=prod"

key-files:
  created:
    - backend/pyproject.toml
    - backend/conftest.py
    - backend/apps/users/tests/__init__.py
    - backend/apps/users/tests/factories.py
    - backend/apps/users/tests/test_signup.py
    - backend/apps/users/tests/test_login_logout.py
    - backend/apps/users/tests/test_password_reset.py
    - backend/apps/core/tests/__init__.py
    - backend/apps/core/tests/test_isolation.py
  modified:
    - docker-compose.override.yml

key-decisions:
  - "No ExampleOwnedRecordFactory added (plan-checker-revised rationale, carried from 01-06-PLAN.md): ExampleOwnedRecord is a one-field throwaway fixture; ExampleOwnedRecord.objects.create(owner=...) called directly in test_isolation.py's setup_method is clearer than a factory that adds no value. UserFactory/UserSettingsFactory earn their keep because they're reused across Plans 01-07/01-08 and beyond."
  - "Deferred `from allauth.account.models import EmailAddress` to function scope inside test_login_logout.py's two helper functions instead of module scope — a module-level import crashed pytest COLLECTION (not just a test) with a Django RuntimeError, since allauth.account isn't in INSTALLED_APPS until Plan 01-07; a collection error aborts the whole run, which is a broken RED, not a useful one, per the plan's explicit quality bar."
  - "Added build.args.BUILD_ENV=dev to docker-compose.override.yml's backend service (Rule 3 — blocking issue): the base docker-compose.yml's build block declares no args, so it silently used the Dockerfile's ARG BUILD_ENV=prod default even under the dev override, meaning pytest/factory_boy/httpx were never actually installed in the container despite being correctly pinned in requirements/dev.txt since Plan 01-03. Without this fix, this plan's own must_haves claim ('docker compose exec backend pytest is a real, working command') would have been false — confirmed live: `pytest: command not found` before the fix, full collection + run after it."

patterns-established:
  - "Every later phase's OwnedModel subclass adds an isolation test suite following test_isolation.py's exact shape: list/retrieve/update/delete by guessed ID all assert 404 (not 403), plus one ORM-level for_user() exclusion test — this file is the copy-from template, not a one-off."
  - "Tests for endpoints belonging to a not-yet-wired third-party Django app (models, not just views) must defer that app's model imports to function scope, so an intentionally-RED Wave-0 test file never breaks pytest collection for the rest of the suite."

requirements-completed: []  # INFRA-01 not marked complete by this plan alone — Plan 01-08's full cold-start proof is the actual phase-gate; this plan only supplies the test infrastructure INFRA-01 depends on being provable.

# Metrics
duration: ~50min
completed: 2026-07-11
---

# Phase 1 Plan 06: Wave 0 Test Infrastructure Summary

**pytest-django fully configured (pyproject.toml + conftest.py + factory_boy factories) and four integration test files written with real assertions — `docker compose exec backend pytest` now genuinely collects and runs 12 tests: 5 already GREEN (cross-user isolation against Plan 01-04's OwnedModel pattern) and 7 legitimately RED (auth endpoints Plan 01-07 hasn't built yet), with zero collection/import/fixture errors.**

## Performance

- **Duration:** ~50 min
- **Tasks:** 3 completed (plus 2 auto-fixed deviations discovered during live verification)
- **Files modified:** 10 (9 created, 1 modified)

## Accomplishments

- `backend/pyproject.toml`'s `[tool.pytest.ini_options]` + `backend/conftest.py`'s `api_client`/`alice`/`bob` fixtures make `pytest` a real, working command against this project for the first time (previously: no test framework configured at all, per 01-VALIDATION.md's Wave 0 gap list)
- `UserFactory`/`UserSettingsFactory` (factory_boy) exist for every later phase's test suite to reuse
- `test_signup.py`, `test_login_logout.py`, `test_password_reset.py` (apps/users/tests/) exercise the real allauth headless + SimpleJWT bridge HTTP contract (`/_allauth/browser/v1/auth/*`, `/api/auth/token/`, `/api/auth/token/refresh/`, `/api/auth/logout/`) and assert real email dispatch via Mailpit's REST API — not stubs, not skips
- `test_isolation.py` (apps/core/tests/) proves AUTH-05's cross-user isolation guarantee end-to-end against `ExampleOwnedRecord`/`/api/_internal/example-owned-records/`, using `force_authenticate()` (independent of Plan 01-07's JWT work) — and is documented as the literal template every later `OwnedModel` subclass's own isolation suite must copy
- **Actually ran the suite inside a real, cold Docker Compose stack** (not just `py_compile`): `docker compose exec backend pytest` collected all 12 tests across the 4 new files with zero collection errors, confirming the RED state is legitimate (see "Pytest Output" below)

## Task Commits

Each task was committed atomically:

1. **Task 1: pytest-django configuration, conftest.py, factory_boy factories** - `75f6cf7` (test)
2. **Task 2: test_signup.py, test_login_logout.py, test_password_reset.py (RED)** - `b5b8071` (test)
3. **Task 3: test_isolation.py against ExampleOwnedRecord (RED template / already-GREEN)** - `eae66b5` (test)

**Deviation fixes** (discovered during live Docker Compose verification, see below):
- `fae4d3c` (fix) — deferred `allauth.account.models.EmailAddress` import to avoid a pytest collection error
- `bbd202f` (fix) — wired `BUILD_ENV=dev` into `docker-compose.override.yml`'s `backend` service

**Plan metadata:** (final commit hash recorded after this SUMMARY + STATE.md update)

## Files Created/Modified
- `backend/pyproject.toml` - `[tool.pytest.ini_options]`: `DJANGO_SETTINGS_MODULE`, `python_files`, `testpaths`
- `backend/conftest.py` - `api_client`/`alice`/`bob` shared fixtures
- `backend/apps/users/tests/__init__.py`, `backend/apps/core/tests/__init__.py` - test package scaffolding
- `backend/apps/users/tests/factories.py` - `UserFactory`, `UserSettingsFactory`
- `backend/apps/users/tests/test_signup.py` - AUTH-01: signup via allauth headless, mandatory-verification assertion, Mailpit email-dispatch assertion
- `backend/apps/users/tests/test_login_logout.py` - AUTH-02/AUTH-03: login-blocked-until-verified, login+JWT-issue+httpOnly-cookie, refresh rotation, logout blacklist + cookie clear + reuse rejection
- `backend/apps/users/tests/test_password_reset.py` - AUTH-04: reset-request email dispatch (Mailpit), reset-with-key extracts real key from dispatched email and changes password
- `backend/apps/core/tests/test_isolation.py` - AUTH-05: list/retrieve/update/delete-by-guessed-ID all 404-not-403, plus ORM-level `for_user()` exclusion test, against `ExampleOwnedRecord`
- `docker-compose.override.yml` - `backend` service now declares `build.args.BUILD_ENV: dev`

## Decisions Made
- No `ExampleOwnedRecordFactory` — direct `.objects.create(owner=...)` calls in `test_isolation.py` are clearer for a one-field throwaway fixture (per the plan's own pre-documented rationale)
- Deferred `allauth.account.models.EmailAddress` import to function scope in `test_login_logout.py` rather than module scope, to keep pytest collection itself always green even though the app isn't installed yet
- Fixed `docker-compose.override.yml` to actually install dev-tooling in the backend image (`BUILD_ENV=dev`), since the base compose file's `build:` block silently defaulted to `prod`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Module-level `allauth.account.models.EmailAddress` import broke pytest collection**
- **Found during:** Task 2 live verification (`docker compose exec backend pytest`)
- **Issue:** `test_login_logout.py` imported `EmailAddress` at module scope. Since `allauth.account` isn't yet in `INSTALLED_APPS` (that's Plan 01-07's job), Django raised `RuntimeError: Model class allauth.account.models.EmailAddress doesn't declare an explicit app_label and isn't in an application in INSTALLED_APPS` at **import time**, which pytest treats as a **collection** error — aborting the entire test run (`Interrupted: 1 error during collection`), not just failing that one test. This violates the plan's own explicit quality bar: "A test file with import errors ... is not useful RED, it's broken."
- **Fix:** Moved the `from allauth.account.models import EmailAddress` import inside the two helper functions (`_make_verified_user`/`_make_unverified_user`) that are only called from within test function bodies, so the same `RuntimeError` now surfaces as an ordinary **test failure** at run time for the 4 tests that call those helpers, while collection itself always succeeds and the other 8 tests across the suite are unaffected.
- **Files modified:** `backend/apps/users/tests/test_login_logout.py`
- **Verification:** `docker compose exec backend pytest --collect-only -q` now reports "12 tests collected" with zero errors (previously: `1 error during collection`, 0 tests collected).
- **Committed in:** `fae4d3c`

**2. [Rule 3 - Blocking issue] `docker compose exec backend pytest` was not actually a working command**
- **Found during:** Live verification of this plan's own `must_haves` claim (before the fix, `pytest` was not on `$PATH` inside the running `backend` container)
- **Issue:** `docker-compose.yml`'s `backend` service `build:` block declares no `args:`, so it silently falls back to `backend/Dockerfile`'s `ARG BUILD_ENV=prod` default — even when running under `docker-compose.override.yml` (the dev overlay). This meant `requirements/dev.txt` (pytest-django, factory_boy, httpx — correctly pinned since Plan 01-03) was never actually installed into the image the dev stack runs, only `requirements/prod.txt`. Running `docker compose exec backend pytest` failed with `pytest: command not found`, directly contradicting this plan's own must-have: "`docker compose exec backend pytest` is a real, working command from this point forward."
- **Fix:** Added `build.args.BUILD_ENV: dev` under `docker-compose.override.yml`'s `backend` service.
- **Files modified:** `docker-compose.override.yml`
- **Verification:** Rebuilt the backend image with the fix and re-ran the full stack; `docker compose exec backend pytest` now collects and runs all 12 tests (see Pytest Output below). `docker compose config -q` still exits 0.
- **Committed in:** `bbd202f`

---

**Total deviations:** 2 auto-fixed (1 bug, 1 blocking issue) — both necessary for the plan's own stated must-haves to actually hold, both live-verified, zero scope creep beyond making the documented verification commands genuinely work.
**Impact on plan:** Without these two fixes, the plan's stated deliverable ("pytest-django is fully configured ... `docker compose exec backend pytest` is a real, working command") would have been false despite `py_compile` passing on every file — these fixes are what makes the difference between "files exist and parse" and "the described Wave 0 test infrastructure actually functions."

## Issues Encountered

- A pre-existing, unrelated host container (`qc-app-db-1`) already publishes host port 5432, colliding with `docker-compose.override.yml`'s `db` port publish (same conflict Plan 01-05's SUMMARY documented). Worked around by using a scratch third Compose file (build args + dev `command:` only, no host port publishes) instead of the repo's own `docker-compose.override.yml` for the live verification run — no repository files were changed to work around this, it's a host-environment artifact only. Internal service-to-service networking (`mailpit:8025`, `db:5432`, etc., which is what the tests themselves actually depend on) is unaffected by host port publishing either way.

## User Setup Required

None — no external service configuration required. All verification (`py_compile`, full `docker compose up` cold-start of db/valkey/seaweedfs/mailpit/migrate/backend, and `pytest`/`pytest --collect-only` runs) was performed automatically inside disposable containers; the stack was torn down with `docker compose down -v` afterward, leaving no artifacts.

## Pytest Output (RED state verification)

Run inside a live Docker Compose stack (`db`, `valkey`, `seaweedfs`, `mailpit`, `migrate`, `backend` all healthy), via `docker compose exec backend pytest -v`:

```
collected 12 items

apps/core/tests/test_isolation.py::TestExampleOwnedRecordIsolation::test_list_returns_only_own_rows PASSED
apps/core/tests/test_isolation.py::TestExampleOwnedRecordIsolation::test_cannot_retrieve_other_users_object_by_guessed_id PASSED
apps/core/tests/test_isolation.py::TestExampleOwnedRecordIsolation::test_cannot_update_other_users_object_by_guessed_id PASSED
apps/core/tests/test_isolation.py::TestExampleOwnedRecordIsolation::test_cannot_delete_other_users_object_by_guessed_id PASSED
apps/core/tests/test_isolation.py::TestExampleOwnedRecordIsolation::test_owned_queryset_for_user_excludes_other_users_rows PASSED
apps/users/tests/test_login_logout.py::test_login_blocked_until_email_verified FAILED
apps/users/tests/test_login_logout.py::test_login_succeeds_after_verification_and_returns_working_access_token FAILED
apps/users/tests/test_login_logout.py::test_refresh_extends_session FAILED
apps/users/tests/test_login_logout.py::test_logout_blacklists_refresh_token_and_clears_cookie FAILED
apps/users/tests/test_password_reset.py::test_password_reset_request_sends_email_via_mailpit FAILED
apps/users/tests/test_password_reset.py::test_password_reset_with_key_changes_password FAILED
apps/users/tests/test_signup.py::test_signup_creates_inactive_until_verified_user_and_sends_email FAILED

======================== 7 failed, 5 passed, 1 warning in 1.26s ========================
```

**Why each failure is the EXPECTED kind of RED (not a broken test):**

| Test | Failure reason | Expected? |
|------|----------------|-----------|
| `test_signup_creates_inactive_until_verified_user_and_sends_email` | `assert 404 in (200, 401)` — `/_allauth/browser/v1/auth/signup` doesn't exist yet | Yes — allauth headless isn't wired into `urls.py`/`INSTALLED_APPS` until Plan 01-07 |
| `test_password_reset_request_sends_email_via_mailpit` | `assert 404 in (200, 401)` — `/_allauth/browser/v1/auth/password/request` doesn't exist yet | Yes — same reason |
| `test_password_reset_with_key_changes_password` | `assert 0 >= 1` (Mailpit `messages_count`) — no email was sent because the request endpoint 404'd | Yes — downstream consequence of the same missing endpoint |
| `test_login_blocked_until_email_verified` | `RuntimeError` from `allauth.account.models.EmailAddress` (app not installed) surfaces inside the test | Yes — `allauth.account` isn't in `INSTALLED_APPS` until Plan 01-07; this is now a clean per-test failure, not a collection crash (see Deviation #1) |
| `test_login_succeeds_after_verification_and_returns_working_access_token` | Same `RuntimeError` | Yes |
| `test_refresh_extends_session` | Same `RuntimeError` | Yes |
| `test_logout_blacklists_refresh_token_and_clears_cookie` | Same `RuntimeError` | Yes |

**Why the 5 passes are legitimate (not accidentally-vacuous):** `test_isolation.py` uses `APIClient.force_authenticate()` against the already-fully-implemented `OwnedModel`/`OwnedModelViewSet` pattern from Plan 01-04 — it does not depend on Plan 01-07's JWT work at all, so it is correctly GREEN today. Each assertion was individually confirmed to test real behavior (list scoping, 404-not-403 on retrieve/update/delete, ORM-level `for_user()` exclusion) during Plan 01-04's own live verification, and this plan's run reconfirms the same guarantees hold via the actual pytest suite rather than a one-off script.

**No collection errors, no import errors, no fixture bugs** — `pytest --collect-only -q` reports exactly `12 tests collected` with zero errors, confirming this is a legitimate, structurally-correct RED state ready for Plan 01-07 (auth) to turn 7 of these tests GREEN and Plan 01-08 (phase gate) to run the full suite green end-to-end.

## Next Phase Readiness

- `pytest`/`pytest-django`/`factory_boy`/`httpx` are fully configured and proven to work against a real cold Docker Compose stack — `docker compose exec backend pytest` and `docker compose exec backend pytest -x -q` (01-VALIDATION.md's documented commands) are both genuinely runnable from this point forward.
- Plan 01-07 has a concrete, already-written contract to implement against: the exact allauth headless + SimpleJWT bridge endpoints (`/_allauth/browser/v1/auth/{signup,login,password/request,password/reset}`, `/api/auth/token/`, `/api/auth/token/refresh/`, `/api/auth/logout/`) these 7 RED tests exercise, plus the exact response-shape assertions (`meta.is_authenticated`, httpOnly refresh cookie, 401 on blacklisted-token reuse) it must satisfy.
- `test_isolation.py` is both a currently-passing regression guard for Plan 01-04's `OwnedModel` pattern and the literal template Plan 01-08 (and every domain phase from Phase 3 onward) copies for its own model's isolation suite.
- No blockers for Plan 01-07 (auth backend) or Plan 01-08 (cold-start phase gate + isolation GREEN-ification).

---
*Phase: 01-infrastructure-multi-tenant-foundation*
*Completed: 2026-07-11*

## Self-Check: PASSED

All 9 created files and 1 modified file verified present on disk with expected content; all 5 commit hashes (`75f6cf7`, `b5b8071`, `eae66b5`, `fae4d3c`, `bbd202f`) verified present in `git log`. The RED/GREEN state described above was not merely asserted — it was reproduced live inside a real, cold Docker Compose stack (`db`/`valkey`/`seaweedfs`/`mailpit`/`migrate`/`backend` all reaching Healthy), with `pytest --collect-only` and `pytest -v` both re-run and their exact output captured above, then the stack torn down (`docker compose down -v`) leaving no artifacts.
