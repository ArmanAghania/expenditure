---
phase: 01-infrastructure-multi-tenant-foundation
plan: 04
subsystem: api
tags: [django, drf, multi-tenancy, owner-scoping, row-level-isolation, jwt-ready]

# Dependency graph
requires:
  - phase: 01-infrastructure-multi-tenant-foundation (Plan 01-03)
    provides: "Django project skeleton, custom User model (AUTH_USER_MODEL='users.User'), apps.core registered empty"
provides:
  - "apps/core/models.py: OwnedQuerySet.for_user(), OwnedManager, OwnedModel (abstract base every domain model inherits), ExampleOwnedRecord fixture"
  - "apps/core/permissions.py: IsOwner object-level permission (defense-in-depth)"
  - "apps/core/viewsets.py: OwnedModelViewSet (mandatory base class every domain viewset inherits), ExampleOwnedRecordViewSet"
  - "apps/core/serializers.py: ExampleOwnedRecordSerializer"
  - "api/urls.py mounted under /api/ in config/urls.py, DefaultRouter registers ExampleOwnedRecordViewSet at /api/_internal/example-owned-records/"
  - "apps/core/migrations/0001_initial.py — generated (not hand-written) via makemigrations core inside the pinned Django 5.2.16 Docker image"
  - "rest_framework + django_filters added to INSTALLED_APPS, minimal REST_FRAMEWORK pagination config"
affects: [01-05-storage-admin-scoping, 01-06-test-infrastructure, 01-07-auth-backend, 01-08-cold-start-phase-gate, "every domain model/viewset in Phase 3 onward (Account, Transaction, Cheque, etc.)"]

# Tech tracking
tech-stack:
  added: ["djangorestframework (INSTALLED_APPS wiring)", "django_filters (INSTALLED_APPS wiring)"]
  patterns: ["OwnedModel/OwnedQuerySet/OwnedManager abstract base — owner FK (CASCADE, related_name='+', indexed), for_user() scoping method", "OwnedModelViewSet mandatory base class — get_queryset()/perform_create() cannot be forgotten", "IsOwner object-level permission as second independent layer on top of queryset scoping", "Celery task convention documented as a code comment ahead of any task existing: user_id + re-derive ownership via for_user(), never trust bare object_id"]

key-files:
  created:
    - backend/apps/core/serializers.py
    - backend/apps/core/migrations/__init__.py
    - backend/apps/core/migrations/0001_initial.py
    - backend/api/__init__.py
    - backend/api/urls.py
    - .planning/phases/01-infrastructure-multi-tenant-foundation/deferred-items.md
  modified:
    - backend/apps/core/models.py
    - backend/apps/core/viewsets.py
    - backend/config/urls.py
    - backend/config/settings/base.py

key-decisions:
  - "Corrected a bug in the plan's <interfaces> block: INSTALLED_APPS must use \"django_filters\" (plural), not \"django_filter\" (singular) — the PyPI package django-filter ships an importable module named django_filters. Discovered via a real ModuleNotFoundError inside the built Docker image, not assumed."
  - "Generated apps/core/migrations/0001_initial.py by running makemigrations core inside the built backend Docker image (Django 5.2.16, the exact pinned version), matching Plan 01-03's established precedent, not with any locally-installed Django version"
  - "DEFAULT_AUTHENTICATION_CLASSES intentionally left unset in REST_FRAMEWORK settings per the plan — Plan 01-07 sets JWT-only auth; isolation was live-verified using DRF's APIClient.force_authenticate() (the standard way to exercise permission/queryset-scoping logic independent of which authentication backend is eventually wired), not a token-based login flow that doesn't exist yet"
  - "Live-verified (not just grepped) the full two-layer isolation guarantee: created two real users and two ExampleOwnedRecord rows inside a throwaway sqlite DB in the built Docker image, then proved (a) OwnedQuerySet.for_user() excludes the other user's row and returns empty for None/unauthenticated, and (b) the real DRF endpoint returns 404 (not 403) for cross-owner retrieve AND delete by ID, 200/201 for same-owner access, and perform_create() auto-assigns owner ignoring any client input"

patterns-established:
  - "Every future domain model (Account, Transaction, Cheque, etc.) inherits OwnedModel verbatim; every future domain viewset inherits OwnedModelViewSet verbatim setting only queryset/serializer_class — no other viewsets.ModelViewSet subclass may exist over owner-scoped data"
  - "api/urls.py is a thin DRF router layer over apps.*.viewsets — DefaultRouter registrations only, no business logic"

requirements-completed: [AUTH-05]

# Metrics
duration: ~35min
completed: 2026-07-11
---

# Phase 1 Plan 04: Core Multi-Tenancy — OwnedModel Pattern Summary

**OwnedModel/OwnedQuerySet/OwnedManager + IsOwner + OwnedModelViewSet — the mandatory row-level isolation pattern every domain model/viewset in every later phase inherits — implemented exactly per RESEARCH.md Pattern 3 and live-proven end-to-end via a real DRF endpoint (ExampleOwnedRecord) with two real users, confirming cross-owner access returns 404 (not 403) at both retrieve and delete, and that perform_create() cannot be tricked into assigning the wrong owner.**

## Performance

- **Duration:** ~35 min
- **Started:** 2026-07-11T07:35:00Z (approx)
- **Completed:** 2026-07-11T08:10:00Z
- **Tasks:** 2 completed
- **Files modified:** 10 (6 created, 4 modified) + 1 phase-level deferred-items.md

## Accomplishments
- `OwnedQuerySet.for_user()` / `OwnedManager` / `OwnedModel` implemented exactly per RESEARCH.md Pattern 3: `owner` is a non-null `ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+", db_index=True)`; `for_user()` returns `self.none()` for `None`/unauthenticated users, never raises, never leaks unfiltered data
- `IsOwner` object-level permission implemented as the second, independent defense-in-depth layer
- `OwnedModelViewSet` implemented as the mandatory base class: `get_queryset()` always calls `.for_user(self.request.user)`, `perform_create()` always sets `owner=self.request.user` — structurally impossible for a subclass to "forget" to scope
- Celery task convention (accept `user_id`, re-derive ownership via `for_user()`, never trust a bare `object_id`) documented as a code comment directly above `OwnedModel`, ahead of any Celery task existing
- `ExampleOwnedRecord` (temporary Phase-1 fixture, one `label` field) + `ExampleOwnedRecordSerializer` + `ExampleOwnedRecordViewSet` — proves the entire pattern works via a real, migrated, routed endpoint at `/api/_internal/example-owned-records/`
- **Actually exercised the isolation guarantee, not just read the code**: built the backend Docker image, ran a script inside it that created two real users (`alice@example.com`, `bob@example.com`) and one `ExampleOwnedRecord` row each, then proved:
  - `ExampleOwnedRecord.objects.for_user(user_a)` returns only Alice's row, excludes Bob's
  - `for_user(None)` and `for_user(<anonymous>)` both return an empty queryset, never unfiltered data
  - `GET /api/_internal/example-owned-records/` as Alice lists only Alice's record
  - `GET .../{bob's record id}/` as Alice returns **404**, not 403 — confirming the queryset-scoping approach (excluding the row entirely) rather than a permission-check approach (which would leak existence via 403)
  - `DELETE .../{bob's record id}/` as Alice also returns 404 and the row is confirmed still present in the DB afterward (not silently deleted)
  - `POST .../` as Alice with no `owner` field creates a record with `owner_id == alice.id` — `perform_create()` cannot be overridden by client input since `owner` is a read-only serializer field

## Task Commits

Each task was committed atomically:

1. **Task 1: OwnedModel/OwnedQuerySet/OwnedManager, IsOwner permission, OwnedModelViewSet** - `5ce84ae` (feat)
2. **Task 2: ExampleOwnedRecord fixture + serializer + viewset, wired into api/urls.py and config/urls.py** - `261420d` (feat)

**Plan metadata:** (final commit hash recorded after this SUMMARY + STATE.md update)

## Files Created/Modified
- `backend/apps/core/models.py` - `OwnedQuerySet`, `OwnedManager`, `OwnedModel` (abstract base + Celery convention comment), `ExampleOwnedRecord` fixture
- `backend/apps/core/permissions.py` - `IsOwner` object-level permission
- `backend/apps/core/viewsets.py` - `OwnedModelViewSet` (mandatory base), `ExampleOwnedRecordViewSet`
- `backend/apps/core/serializers.py` - `ExampleOwnedRecordSerializer` (owner read-only)
- `backend/apps/core/migrations/0001_initial.py` - Generated inside pinned Django 5.2.16 Docker image
- `backend/api/urls.py` - `DefaultRouter` registering `ExampleOwnedRecordViewSet` at `_internal/example-owned-records`
- `backend/config/urls.py` - Mounts `api.urls` under `/api/`
- `backend/config/settings/base.py` - `rest_framework` + `django_filters` added to `INSTALLED_APPS`, minimal `REST_FRAMEWORK` pagination config
- `.planning/phases/01-infrastructure-multi-tenant-foundation/deferred-items.md` - New: logs a benign pagination-ordering warning as out of scope

## Decisions Made
- Fixed the plan's `<interfaces>` block bug: `django_filters` (plural) is the correct `INSTALLED_APPS` entry, not `django_filter` — confirmed via a live `ModuleNotFoundError` inside the Docker image before correcting it (Rule 1 — bug fix; the plan-specified string would have crashed Django on startup).
- Generated the migration inside the built backend Docker image (Django 5.2.16), matching Plan 01-03's precedent, rather than trusting locally-installed Django 5.2.11.
- Used `APIClient.force_authenticate()` rather than a JWT bearer-token flow for the live HTTP-layer verification, since `DEFAULT_AUTHENTICATION_CLASSES` is deliberately left unset until Plan 01-07 — this is the standard DRF technique for exercising permission/queryset logic independent of the authentication backend.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `INSTALLED_APPS` entry `"django_filter"` from the plan's action text does not exist as an importable module**
- **Found during:** Task 2, live verification (`python manage.py makemigrations core` raised `ModuleNotFoundError: No module named 'django_filter'` inside the built Docker image)
- **Issue:** The plan's action text says to add `"django_filter"` to `INSTALLED_APPS`. The PyPI package is named `django-filter` but its importable/app-config module name is `django_filters` (plural) — confirmed by inspecting the installed package's actual file path inside the container (`/usr/local/lib/python3.13/site-packages/django_filters`).
- **Fix:** Used `"django_filters"` in `INSTALLED_APPS` instead, with a code comment explaining the naming discrepancy for future readers.
- **Files modified:** `backend/config/settings/base.py`
- **Verification:** `python manage.py check` and `python manage.py makemigrations core --check --dry-run` both succeed cleanly inside the Docker image after the fix (both failed with `ModuleNotFoundError` before it).
- **Committed in:** `261420d` (part of Task 2's commit)

**2. [Process note, not a code deviation] Task 1's commit inadvertently included `ExampleOwnedRecord`**
- **Found during:** Preparing Task 2's commit — `git diff` showed no changes pending for `models.py`, revealing that `ExampleOwnedRecord` (a Task 2 deliverable per the plan's task/file split) was already present in Task 1's commit (`5ce84ae`) due to an editing-sequence artifact (an initial draft edit covered both tasks' content before the commits were split apart, and the revert-before-commit step only reverted `viewsets.py`, not `models.py`).
- **Issue:** This blurs the intended Task 1 vs Task 2 commit boundary (Task 1 was meant to contain only the abstract pattern; Task 2 was meant to add the concrete fixture). It has no functional impact — the final repository state after both commits matches the plan's file/content intent exactly, and both tasks' acceptance criteria were independently verified to pass against the state at each commit.
- **Fix:** Not reverted/rewritten (repo history was not rewritten per the git safety protocol — new commits only, no amend/rebase). Documented here for transparency.
- **Files affected:** `backend/apps/core/models.py`
- **Committed in:** `5ce84ae` (earlier than intended) rather than `261420d`

---

**Total deviations:** 2 (1 auto-fixed bug, 1 process/commit-boundary note with no functional impact)
**Impact on plan:** The `django_filters` fix was necessary for correctness (the app would not have started otherwise). The commit-boundary blur has zero impact on the delivered pattern or its correctness — verified independently via live testing after both commits.

## Issues Encountered
- A benign `UnorderedObjectListWarning` from DRF's `PageNumberPagination` was observed during live verification, since `OwnedModel` defines no default `Meta.ordering`. Not a security or correctness issue for the isolation pattern (which is the point of this plan) — logged in `deferred-items.md` for future phases to address via domain-appropriate `Meta.ordering` on each concrete model (e.g. `Transaction` by `-date`), rather than forcing a generic ordering onto the abstract base now.
- Local host Python has Django 5.2.11 installed globally (vs. the pinned 5.2.16); all migration generation and verification was performed inside the built Docker image using the pinned version, per Plan 01-03's established precedent, to avoid any version-drift risk in the committed migration file.

## User Setup Required

None - no external service configuration required. All verification (Docker build, `makemigrations --check --dry-run`, `manage.py check`, and the full two-user isolation script) was performed automatically inside disposable containers/throwaway sqlite DBs; no host-level Python environment changes were made.

## Next Phase Readiness
- `OwnedModel`/`OwnedQuerySet`/`OwnedManager`/`IsOwner`/`OwnedModelViewSet` exist exactly per RESEARCH.md Pattern 3 (with the one corrected `django_filters` app name) and are proven to work end-to-end, not just defined in the abstract — every later phase's viewsets.py can copy `OwnedModelViewSet` verbatim with zero modification to the scoping/ownership logic.
- `ExampleOwnedRecord` is a deliberately temporary fixture — Phase 3's `Account` model will be the first real `OwnedModel` subclass; `ExampleOwnedRecord` may be deleted or kept as a living example at that point.
- `rest_framework`/`django_filters` are now in `INSTALLED_APPS`; Plan 01-07 will additively wire `allauth`, `allauth.account`, `allauth.headless`, `rest_framework_simplejwt`, `rest_framework_simplejwt.token_blacklist`, and `corsheaders` plus `DEFAULT_AUTHENTICATION_CLASSES` on top of this — no restructuring needed.
- `AUTH-05` is marked complete in `REQUIREMENTS.md` — the isolation *mechanism* is now structurally guaranteed and live-verified, even though only fixture data exists; this satisfies the requirement's "System fully isolates each user's data... even though only one real user exists today" framing.
- No blockers for downstream plans (01-05 storage/admin scoping, 01-06 test infrastructure, 01-07 auth backend, 01-08 cold-start phase gate).

---
*Phase: 01-infrastructure-multi-tenant-foundation*
*Completed: 2026-07-11*

## Self-Check: PASSED

All 9 created/modified files verified present on disk; both task commit hashes (`5ce84ae`, `261420d`) verified present in git log. Isolation behavior was actually exercised (not just read) via a live script inside the built backend Docker image: two real users + two `ExampleOwnedRecord` rows, `for_user()` scoping confirmed at the queryset layer, and 404-not-403 cross-owner behavior confirmed at the DRF/HTTP layer for both retrieve and delete, plus owner auto-assignment on create.
