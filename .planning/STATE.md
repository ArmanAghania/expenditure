# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-07-10)

**Core value:** Give the user a single, trustworthy picture of "how much money do I actually have and where is it going" across accounts, cheques, installments, and assets — in the language and calendar system (Jalali/Gregorian) they think in.
**Current focus:** Phase 1 — Infrastructure & Multi-Tenant Foundation

## Current Position

Phase: 1 of 12 (Infrastructure & Multi-Tenant Foundation)
Plan: 5 of 8 in current phase
Status: Executing
Last activity: 2026-07-11 — Plan 01-05 (Django admin hardening + SeaweedFS bootstrap) complete: `SuperuserAdminSite` (is_superuser-gated custom AdminSite, mounted only at non-default `settings.ADMIN_URL`) and `OwnedModelAdmin` (owner-scoped FK dropdown base for every later owned-model admin registration) implemented exactly per RESEARCH.md Pattern 4, closing Pitfall 7's admin-panel leak vector; `User`/`UserSettings` registered against the custom admin site. `bootstrap_storage` idempotent management command chained into the `migrate` service closes Pitfall 9's manual SeaweedFS bucket-setup step. Live-verified (not just grepped) against a real Docker Compose stack: superuser login reaches the admin index and lists both registered models; a non-superuser with `is_staff=True` is bounced back to the login form with an error; `migrate` run twice back-to-back creates the bucket then reports "already exists, skipping" both exiting 0; bucket presence confirmed via a live `list_buckets()` call.

Progress: [█████░░░░░] 50%

## Performance Metrics

**Velocity:**
- Total plans completed: 5
- Average duration: ~31 min
- Total execution time: ~2.58 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| Phase 1 | 5 | ~155min | ~31min |

**Recent Trend:**
- Last 5 plans: 01-01 (~25min), 01-02 (~20min), 01-03 (~35min), 01-04 (~35min), 01-05 (~40min)
- Trend: Stable (slight increase due to 01-05's live Docker Compose verification depth)

*Updated after each plan completion*

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- [Roadmap]: Fine granularity (12 phases) chosen to isolate high-risk asset/price-fetching work (Phases 8-9) from the core ledger, and to keep the notification dispatcher (Phase 5) ahead of cheques/recurring (Phase 6) per research consensus.
- [Roadmap]: Corrected a stale requirement count in REQUIREMENTS.md — the v1 section actually contains 51 distinct requirement IDs, not the previously recorded 42; traceability and coverage counts updated accordingly.
- [Plan 01-01]: Pinned `chrislusf/seaweedfs:4.39` and `axllent/mailpit:v1.30.4` as current exact image tags after live-pulling and functionally testing both (SeaweedFS s3.json identity config confirmed working via boto3 create_bucket/list_buckets; Mailpit's `/mailpit readyz` healthcheck confirmed exit 0) — RESEARCH.md's placeholder `:latest` tags replaced with verified pins, no schema changes needed.
- [Plan 01-02]: `backend/Dockerfile` installs zero OS build toolchain (no gcc/libpq-dev) since `psycopg[binary]` ships prebuilt wheels — confirmed via hadolint (clean). `frontend` pins the minimal dependency set only (react@^19, react-dom@^19, vite@^6, typescript@^5, @vitejs/plugin-react) per interfaces block; MUI/TanStack Query/i18next deliberately deferred to Phase 2+. Live-verified (not just written): `docker build ./frontend` + `docker run` served real HTTP 200 placeholder content on port 5173; `docker build ./backend` confirmed failing at the exact expected point (missing `backend/requirements/*.txt`), matching the plan's own documented expectation for Plan 01-03.
- [Plan 01-03]: `AUTH_USER_MODEL = "users.User"` set before any migration exists anywhere in the project, per RESEARCH.md Open Question 3. Custom `UserManager(BaseUserManager)` (email-based `create_user`/`create_superuser`) required and implemented exactly per the plan-checker-revised `<interfaces>` block, since `AbstractUser`'s inherited manager expects a `username` positional arg that no longer exists once `username = None`. `redis==5.2.1` pinned in `requirements/base.txt` for the Valkey-backed `CACHES`/Celery broker. Both fixes live-verified inside the built backend Docker image (Django 5.2.16): `manage.py migrate` applied `0001_initial` against a throwaway sqlite DB, then `User.objects.create_user(email=..., password=...)` and `create_superuser(email=..., password=...)` both succeeded in a Django shell — not just confirmed via grep. `docker compose build migrate backend celery-worker celery-beat` all succeed now that `backend/requirements/*.txt` exists, closing the gap Plan 01-02 documented as expected.
- [Plan 01-04]: `OwnedModel`/`OwnedQuerySet.for_user()`/`OwnedManager` + `IsOwner` + `OwnedModelViewSet` implemented exactly per RESEARCH.md Pattern 3 — this is the mandatory base every domain model/viewset in every later phase (except Phase 6's shared Asset catalog) must inherit. Corrected a bug in the plan's own interfaces text: the correct `INSTALLED_APPS` entry for the `django-filter` package is `"django_filters"` (plural), not `"django_filter"` — discovered via a live `ModuleNotFoundError` inside the Docker image, not assumed. `ExampleOwnedRecord` (temporary Phase-1 fixture, deleted or repurposed once Phase 3's `Account` model exists) proves the pattern end-to-end via a real, migrated, routed DRF endpoint. Live-verified with two real users and two fixture rows: `for_user()` queryset scoping excludes cross-owner rows and returns empty for `None`/unauthenticated; the DRF endpoint returns 404 (not 403) for cross-owner retrieve AND delete by ID; `perform_create()` cannot be tricked into assigning the wrong owner. `AUTH-05` marked complete in REQUIREMENTS.md.
- [Plan 01-05]: `SuperuserAdminSite`/`OwnedModelAdmin` implemented exactly per RESEARCH.md Pattern 4 — admin mounted only at `settings.ADMIN_URL` (default `internal-admin-x7q2/`), gated to `is_superuser` at the login-form level (not just post-login), closing Pitfall 7's admin-panel leak vector. `User`/`UserSettings` registered against the custom `admin_site`; `UserSettings` deliberately uses a plain `admin.ModelAdmin` (has a `user` OneToOne, not an `owner` FK — no FK-scoping mechanism applies). `bootstrap_storage` idempotent management command chained into `migrate`'s command closes Pitfall 9's manual SeaweedFS bucket-setup step; added `seaweedfs` to `migrate`'s `depends_on` (Rule 3 fix) since the original plan's `depends_on` didn't account for the new live S3 call. Live-verified (not just grepped) against a real Docker Compose stack: full HTTP login flows for both a superuser (reaches admin index, 200) and a non-superuser with `is_staff=True` (bounced to login with an error, confirming `is_superuser` — not `is_staff` — is the actual gate); `migrate` run twice back-to-back proved idempotency; bucket presence confirmed via a live `list_buckets()` call.

### Pending Todos

None yet.

### Phase 1 Planning Notes

- SeaweedFS Docker image tag, Mailpit image tag, and the SeaweedFS S3 identity-config (`docker/seaweedfs/s3.json`) schema were flagged in 01-RESEARCH.md as needing live verification at implementation time (LOW/MEDIUM confidence) — **resolved in Plan 01-01**: both tags pinned and confirmed working (`chrislusf/seaweedfs:4.39`, `axllent/mailpit:v1.30.4`), s3.json schema verified against a live container with no changes needed. See 01-01-SUMMARY.md.
- allauth headless's exact response envelope for the "email verification pending" state is MEDIUM confidence — Plan 01-07 instructs enabling `HEADLESS_SERVE_SPECIFICATION` to verify against the live OpenAPI spec during implementation.
- INFRA-01 is NOT yet marked complete in REQUIREMENTS.md: Plan 01-01 proved the 4 stateful services (db/valkey/seaweedfs/mailpit) reach real cold-start health, Plan 01-02 supplies working backend/frontend Dockerfiles + a live-verified frontend container, Plan 01-03 now supplies the Django app itself (backend/celery-worker/celery-beat/migrate all build and the custom User model's migrations apply cleanly), and Plan 01-05 confirms `migrate`'s extended command chain (migrate + bootstrap_storage) and the admin-hardened `backend` service both reach working state from a real cold Compose stack — but the full `docker compose up` end-to-end (all 8 services reaching Healthy from a true cold start) is only provable once Plan 01-08 runs `scripts/verify_cold_start.sh` — that remains the actual phase-gate proof point.
- AUTH-05 (custom User model, email-based auth) has its foundational model/manager/migration in place as of Plan 01-03; full AUTH-01 through AUTH-04 (signup/login/logout/password-reset flows) still depend on Plan 01-07's allauth-headless + SimpleJWT bridge.
- AUTH-05 (system fully isolates each user's data) is now marked **Complete** in REQUIREMENTS.md as of Plan 01-04: the `OwnedModel`/`OwnedModelViewSet` structural isolation mechanism is implemented and live-verified end-to-end (two-user cross-owner access test, queryset + HTTP layers), even though only the temporary `ExampleOwnedRecord` fixture exists as a concrete example — every real domain model in Phase 3+ inherits this same mechanism.

### Blockers/Concerns

- [Phase 9 — Live Market Pricing]: Research flags tgju.org/TSETMC scraping ToS/legal standing as unverified and CCXT/Nobitex + pytse-client/finpy-tse maintenance status as needing a fresh check immediately before implementation. Recommend `/gsd-research-phase` before planning Phase 9.
- [Phase 6 — Cheques]: Status enum (pending/presented/cleared/bounced/cancelled + SAYAD ID) is a research synthesis, not confirmed canonical — validate against real Iranian personal-finance app UIs during phase planning.
- [Phase 12 — Gamification]: Needs a deliberate product-tone review against a non-punitive/"no shame language" checklist as an acceptance criterion, not a technical concern.

## Deferred Items

Items acknowledged and carried forward from previous milestone close:

| Category | Item | Status | Deferred At |
|----------|------|--------|-------------|
| *(none)* | | | |

## Session Continuity

Last session: 2026-07-11
Stopped at: Completed Plan 01-05 (Django admin hardening + SeaweedFS bootstrap)
Resume file: .planning/phases/01-infrastructure-multi-tenant-foundation/01-06-PLAN.md (or next unexecuted plan)
