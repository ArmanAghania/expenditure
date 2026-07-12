---
phase: 03-accounts-categories
plan: 01
subsystem: api
tags: [django, drf, postgres, owned-model, multi-tenancy]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: OwnedModel/OwnedQuerySet/OwnedManager/IsOwner/OwnedModelViewSet/OwnedModelAdmin base chain
  - phase: 02-locale-calendar-rtl-foundation
    provides: CURRENCY_CHOICES (apps.users.models) reused verbatim for Account.currency
provides:
  - apps.accounting Django app (Account, Category models) registered in INSTALLED_APPS and migrated
  - /api/accounts/ and /api/categories/ live DRF CRUD endpoints
  - Cross-user isolation proven at ORM and HTTP layers for both models
  - Copied-template isolation test suite precedent for Phase 4+ domain models
affects: [04-transactions, 06-cheques-recurring, 08-assets, 09-live-pricing]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "OwnedModel -> OwnedModelViewSet -> OwnedModelAdmin chain applied to a real domain model for the first time"
    - "opening_balance immutability enforced via serializer.update() silently dropping the field, not a 400 rejection"
    - "Category expense/income split modeled as one model + category_type CharField choices, filtered via DjangoFilterBackend, not two separate models"

key-files:
  created:
    - backend/apps/accounting/models.py
    - backend/apps/accounting/serializers.py
    - backend/apps/accounting/viewsets.py
    - backend/apps/accounting/admin.py
    - backend/apps/accounting/migrations/0001_initial.py
    - backend/apps/accounting/tests/test_account_isolation.py
    - backend/apps/accounting/tests/test_category_isolation.py
    - backend/apps/accounting/tests/test_accounts_api.py
    - backend/apps/accounting/tests/test_categories_api.py
  modified:
    - backend/config/settings/base.py
    - backend/api/urls.py

key-decisions:
  - "Account.currency imports CURRENCY_CHOICES from apps.users.models rather than duplicating the tuple (D-02)"
  - "opening_balance stored as DecimalField(max_digits=20, decimal_places=3) -- 3 places covers all 4 currencies' display precision without truncation"
  - "Category modeled as one flat model with category_type choices (expense/income), filtered via DjangoFilterBackend query param, not two separate models/tables"
  - "AccountSerializer.update() silently strips opening_balance from validated_data rather than rejecting with 400, matching the frontend's disabled-field UX (D-01)"

patterns-established:
  - "Every future OwnedModel subclass follows Account/Category's exact shape: subclass OwnedModel, expose via OwnedModelViewSet with zero get_queryset/perform_create overrides, register admin via OwnedModelAdmin on the shared admin_site"
  - "Isolation test suites for new domain models copy test_account_isolation.py/test_category_isolation.py's structure (5 tests: list-own-only, retrieve/update/delete-404-not-403, ORM for_user() exclusion)"

requirements-completed: [ACCT-01, ACCT-02, ACCT-03, TXN-04]

# Metrics
duration: 25min
completed: 2026-07-12
---

# Phase 3 Plan 01: Backend Account/Category Models Summary

**Account and Category models (both OwnedModel subclasses) with full DRF CRUD at /api/accounts/ and /api/categories/, live-migrated and isolation-proven via a 20-test copied-template suite.**

## Performance

- **Duration:** 25 min
- **Started:** 2026-07-12T20:20:00Z (approx)
- **Completed:** 2026-07-12T20:48:36Z
- **Tasks:** 3
- **Files modified:** 15

## Accomplishments
- `apps.accounting` Django app created, registered in `INSTALLED_APPS`, migrated cleanly against live Postgres
- `Account` (name, currency, opening_balance DecimalField, is_archived) and `Category` (name, category_type) models built on `OwnedModel`, both with real, tested migrations
- Full DRF CRUD surface at `/api/accounts/` and `/api/categories/`, both routed through `OwnedModelViewSet` with zero `get_queryset`/`perform_create` overrides
- Both models registered in the superuser-only admin via `OwnedModelAdmin`
- 20/20 new isolation + API tests pass; full backend suite 54/54 green, no regressions

## Task Commits

Each task was committed atomically:

1. **Task 1: Create `apps.accounting` app — Account and Category models + migration** - `2753fbc` (feat)
2. **Task 2: Serializers, viewsets, admin, and URL routing** - `0c512d6` (feat)
3. **Task 3: Isolation + API tests** - `99c8061` (test)

**Plan metadata:** (this commit, following SUMMARY)

## Files Created/Modified
- `backend/apps/accounting/models.py` - `Account`/`Category` models, both `OwnedModel` subclasses
- `backend/apps/accounting/migrations/0001_initial.py` - generated migration, applies cleanly
- `backend/apps/accounting/serializers.py` - `AccountSerializer` (opening_balance immutable on update), `CategorySerializer`
- `backend/apps/accounting/viewsets.py` - `AccountViewSet`, `CategoryViewSet` (category_type filter via `DjangoFilterBackend`)
- `backend/apps/accounting/admin.py` - `AccountAdmin`/`CategoryAdmin`, registered on shared `admin_site`
- `backend/apps/accounting/tests/test_account_isolation.py` / `test_category_isolation.py` - copied-template cross-user isolation tests
- `backend/apps/accounting/tests/test_accounts_api.py` / `test_categories_api.py` - currency/category_type validation, immutability, archive/unarchive, filtering, delete
- `backend/config/settings/base.py` - added `apps.accounting` to `INSTALLED_APPS`
- `backend/api/urls.py` - router registrations for `/api/accounts/` and `/api/categories/`

## Decisions Made
- Reused `CURRENCY_CHOICES` from `apps.users.models` verbatim for `Account.currency` (D-02) — no duplicate tuple.
- Chose `decimal_places=3` for `opening_balance` as the storage precision ceiling across all 4 currencies (IRR=0, USD/EUR=2, XAU=3 display places) — never truncates; display-layer rounding is Plan 03-02's `formatMoney()` job.
- Modeled `Category` as one model with a `category_type` choices field (expense/income) rather than two separate models, filtered via `DjangoFilterBackend`'s `filterset_fields = ["category_type"]` — one CRUD surface, per D-03's discretion note.
- `AccountSerializer.update()` silently drops `opening_balance` from `validated_data` rather than raising a 400, matching the frontend's disabled-field UX for edit mode (D-01).

## Deviations from Plan

None - plan executed exactly as written. All files, model shapes, serializer/viewset/admin patterns, and test structures match the plan's `<action>` blocks verbatim.

Two of the plan's own acceptance-criteria grep counts (`CURRENCY_CHOICES` expected 1, `FloatField` expected 0) don't match literally because the plan's own verbatim docstring/comment text (also specified in the plan) mentions those words in prose (e.g. "never FloatField (PITFALLS.md Pitfall 1)" as a comment, and "CURRENCY_CHOICES verbatim (D-02)" in the class docstring). The underlying substance both criteria check — no duplicate currency tuple, no actual `FloatField` field on the model — is satisfied; this is a plan-authoring artifact, not a code defect, so no fix was needed.

## Issues Encountered
None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- `/api/accounts/` and `/api/categories/` are live, tested, and isolation-proven — ready for Plan 03-02 (formatMoney utility + i18n content) and Plan 03-03 (useAccounts/useCategories TanStack Query hooks) to build on.
- No blockers. Phase 4 (Transactions) can attach to `Account`/`Category` rows once built.

---
*Phase: 03-accounts-categories*
*Completed: 2026-07-12*

## Self-Check: PASSED

All created files confirmed present on disk; all 4 commits (2753fbc, 0c512d6, 99c8061, 1fb8887) confirmed in git log.
