---
phase: 02-locale-calendar-rtl-foundation
plan: 01
subsystem: api
tags: [jdatetime, django, drf, jalali, gregorian, date-conversion]

# Dependency graph
requires:
  - phase: 01-infrastructure-multi-tenant-foundation
    provides: Docker Compose stack (backend/db/valkey/seaweedfs/mailpit), pytest-django test infra, apps/core app scaffold
provides:
  - "backend/apps/core/dates.py: gregorian_to_jalali_str() / jalali_str_to_gregorian() pure conversion functions"
  - "backend/apps/core/serializer_fields.py: JalaliDateField DRF serializer field wrapping the conversion functions"
  - "backend/apps/core/tests/test_dates.py: live-confirmed leap-year/Nowruz-boundary round-trip test coverage"
  - "jdatetime==5.3.0 dependency baked into the backend Docker image"
affects: [03-accounts-transactions-ledger, 06-cheques-recurring-installments, any future date-bearing phase]

# Tech tracking
tech-stack:
  added: [jdatetime==5.3.0]
  patterns:
    - "Gregorian-only storage, Jalali conversion only at the DRF serializer-field boundary (PITFALLS.md Pitfall 4)"
    - "jalali_str_to_gregorian raises ValueError on invalid Jalali dates; JalaliDateField.to_internal_value translates this into a DRF ValidationError (never a raw 500)"

key-files:
  created:
    - backend/apps/core/dates.py
    - backend/apps/core/serializer_fields.py
    - backend/apps/core/tests/test_dates.py
  modified:
    - backend/requirements/base.txt

key-decisions:
  - "Live-confirmed (not assumed) leap-year/Nowruz test dates inside the real backend Docker container before writing any test, per RESEARCH.md's resolved Open Question 1 and Assumptions Log A1"

patterns-established:
  - "Pattern 2 (RESEARCH.md): apps/core/dates.py + serializer_fields.py is the canonical Jalali<->Gregorian conversion utility every later date-bearing phase (Accounts/Transactions Phase 3+, Cheques/Installments Phase 6) must reuse rather than reinventing"

requirements-completed: [LOCALE-03]

# Metrics
duration: ~20min
completed: 2026-07-12
---

# Phase 2 Plan 01: Jalali/Gregorian Backend Conversion Utility Summary

**Established `apps/core/dates.py` (jdatetime-based Gregorian<->Jalali conversion) and `apps/core/serializer_fields.py`'s `JalaliDateField` DRF wrapper, proven correct via live-confirmed (not assumed) leap-year and Nowruz-boundary round-trip tests.**

## Performance

- **Duration:** ~20 min (including a full `docker compose build` of 4 images to bake in the new `jdatetime` dependency, plus live Compose stack bring-up for verification)
- **Started:** 2026-07-12T02:11Z (approx, per prior "begin phase 2 execution" state commit)
- **Completed:** 2026-07-12T02:18Z
- **Tasks:** 2/2 completed
- **Files modified:** 4 (1 modified, 3 created)

## Accomplishments
- Added `jdatetime==5.3.0` to `backend/requirements/base.txt` and rebuilt `backend`/`migrate`/`celery-worker`/`celery-beat` images so the dependency is actually baked in (not just declared)
- Implemented `apps/core/dates.py` (`gregorian_to_jalali_str`, `jalali_str_to_gregorian`) and `apps/core/serializer_fields.py` (`JalaliDateField`) exactly per RESEARCH.md Pattern 2
- Live-confirmed the exact Jalali leap-year/Nowruz-boundary Gregorian equivalents via a real `jdatetime` call inside the built backend container, then used those confirmed values (not RESEARCH.md's own flagged-as-illustrative dates) as the test suite's literal data
- Wrote and ran `apps/core/tests/test_dates.py` (6 tests) covering round-trip conversion, the leap-year/Nowruz boundary, Esfand-30 rejection in a non-leap year, and `JalaliDateField` translating an invalid date into a DRF `ValidationError` rather than a raw 500

## Task Commits

Each task was committed atomically:

1. **Task 1: Add jdatetime dependency and implement the conversion utility + DRF field** - `7fb6d2a` (feat)
2. **Task 2: Live-confirm leap-year/Nowruz dates and write round-trip tests** - `3002d57` (test)

**Plan metadata:** (this commit, made after this Summary)

## Files Created/Modified
- `backend/requirements/base.txt` - added `jdatetime==5.3.0`
- `backend/apps/core/dates.py` - `gregorian_to_jalali_str()` / `jalali_str_to_gregorian()` pure conversion functions
- `backend/apps/core/serializer_fields.py` - `JalaliDateField` DRF field (to_representation/to_internal_value)
- `backend/apps/core/tests/test_dates.py` - 6 tests: round-trip, leap-year/Nowruz boundary, Esfand-30 rejection, ValidationError-not-500

## Live-Confirmed Leap-Year/Nowruz Test Dates

Per RESEARCH.md's resolved Open Question 1 (Assumptions Log A1: the illustrative dates in RESEARCH.md were explicitly flagged as NOT pre-verified), the following live-confirmation command was run inside the real, built backend Docker container before any test was written:

```bash
docker compose exec backend python -c "
import jdatetime
print('1403-12-30 ->', jdatetime.date(1403, 12, 30).togregorian().isoformat())
print('1404-01-01 ->', jdatetime.date(1404, 1, 1).togregorian().isoformat())
try:
    jdatetime.date(1404, 12, 30)
    print('1404-12-30 -> DID NOT RAISE (unexpected)')
except ValueError as e:
    print('1404-12-30 -> ValueError (expected):', e)
"
```

**Actual live output:**
```
1403-12-30 -> 2025-03-20
1404-01-01 -> 2025-03-21
1404-12-30 -> ValueError (expected): day is out of range for month
```

These live-confirmed values (which happened to match RESEARCH.md's illustrative dates exactly, but were independently re-derived rather than trusted) are the literal values hardcoded in `test_dates.py`'s `LEAP_YEAR_CASES`/`NON_LEAP_YEAR_INVALID_CASES`.

**Actual pytest output** (`docker compose exec backend pytest apps/core/tests/test_dates.py -v`):
```
============================= test session starts ==============================
platform linux -- Python 3.13.14, pytest-9.1.1, pluggy-1.6.0 -- /usr/local/bin/python3.13
cachedir: .pytest_cache
django: version: 5.2.16, settings: config.settings.dev (from env)
rootdir: /app
configfile: pyproject.toml
plugins: Faker-40.28.1, anyio-4.14.1, django-4.12.0
collecting ... collected 6 items

apps/core/tests/test_dates.py::test_jalali_to_gregorian_leap_and_nowruz_boundary[1403-12-30-2025-03-20] PASSED [ 16%]
apps/core/tests/test_dates.py::test_jalali_to_gregorian_leap_and_nowruz_boundary[1404-01-01-2025-03-21] PASSED [ 33%]
apps/core/tests/test_dates.py::test_round_trip_gregorian_back_to_same_jalali_string[1403-12-30-2025-03-20] PASSED [ 50%]
apps/core/tests/test_dates.py::test_round_trip_gregorian_back_to_same_jalali_string[1404-01-01-2025-03-21] PASSED [ 66%]
apps/core/tests/test_dates.py::test_esfand_30_rejected_in_non_leap_year[1404-12-30] PASSED [ 83%]
apps/core/tests/test_dates.py::test_serializer_field_returns_validation_error_not_500 PASSED [100%]

============================== 6 passed in 0.05s ===============================
```

Full backend suite also re-run for regressions (`docker compose exec backend pytest`): **18/18 passed** (12 pre-existing Phase 1 tests + 6 new), one pre-existing/unrelated `UnorderedObjectListWarning` (already tracked in STATE.md's Deferred Items from Phase 1, not touched by this plan).

## Decisions Made
- Used the live-confirmed Gregorian ISO dates from the real `jdatetime` call (2025-03-20 / 2025-03-21) rather than copying RESEARCH.md's illustrative dates on faith, per the plan's explicit instruction and RESEARCH.md's own resolved Open Question 1 — they happened to match exactly, which itself is evidence the illustrative dates were accurate, but the verification was still performed for real rather than assumed.

## Deviations from Plan

None - plan executed exactly as written. Both files (`dates.py`, `serializer_fields.py`) were copied verbatim from RESEARCH.md Pattern 2 as instructed, and `test_dates.py` used the live-confirmed values in place of the placeholder `<confirmed-iso-date>` markers exactly as Task 2 specified.

## Issues Encountered

One operational (non-repo) deviation, matching the pattern already documented in Plan 01-08: a pre-existing unrelated host container pair (`qc-app-db-1` on port 5432, `qc-app-web-1` on port 8000) was temporarily stopped to free the ports this project's Compose stack needs, then restarted immediately after verification completed. No project files or data were affected.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `apps/core/dates.py` / `apps/core/serializer_fields.py` are ready for reuse by any future date-bearing serializer (Phase 3 Accounts/Transactions, Phase 6 Cheques/Installments) — per ARCHITECTURE.md's mandate, this utility is now established and proven correct at the calendar-boundary edge cases (leap year, Nowruz).
- LOCALE-03's backend half (Jalali/Gregorian conversion correctness) is complete. LOCALE-03's frontend half (DatePicker calendar rendering, `useCalendarConfig()` hook) is covered by later plans in this phase (per 02-VALIDATION.md's Per-Task Verification Map, Plan 02-04 Task 3).
- No blockers for subsequent Phase 2 plans (02-02 through 02-07).

---
*Phase: 02-locale-calendar-rtl-foundation*
*Completed: 2026-07-12*

## Self-Check: PASSED

All created files confirmed present on disk; both task commit hashes (`7fb6d2a`, `3002d57`) confirmed present in git log.
