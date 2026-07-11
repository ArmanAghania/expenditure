# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-07-10)

**Core value:** Give the user a single, trustworthy picture of "how much money do I actually have and where is it going" across accounts, cheques, installments, and assets — in the language and calendar system (Jalali/Gregorian) they think in.
**Current focus:** Phase 1 — Infrastructure & Multi-Tenant Foundation

## Current Position

Phase: 1 of 12 (Infrastructure & Multi-Tenant Foundation) — COMPLETE
Plan: 8 of 8 in current phase (all plans complete)
Status: Phase complete — ready for Phase 2
Last activity: 2026-07-11 — Plan 01-08 (cross-user isolation + cold-start phase gate) complete: independently re-verified, live, both of Phase 1's closing proofs. `bash scripts/verify_cold_start.sh` re-run from a genuinely cold `docker compose down -v` state exits 0, with all 9 services (db, valkey, seaweedfs, mailpit, migrate, backend, celery-worker, celery-beat, frontend) reaching healthy/exited-0 (COLD START OK). The full backend pytest suite re-run against the live stack: 12/12 passed. `apps/core/tests/test_isolation.py` re-run alone with `--create-db` (fresh test DB): 5/5 passed, confirming the cross-user isolation guarantee is deterministic, not order-dependent on leftover state. Task 1 (real `.env` + two cold-start-blocking fixes: `django_celery_beat` missing from `INSTALLED_APPS`, frontend healthcheck IPv6/localhost bug) had already been implemented and committed in a prior session (`f881a6c`, `d490c75`); this session treated those commits as claims to re-verify live rather than trust at face value, and confirmed they hold. Task 2 required zero code changes — `test_isolation.py` (Plan 01-06/01-04) was already correct and deterministic. One operational (non-code) deviation: a pre-existing unrelated host container pair (`qc-app-db-1`/`qc-app-web-1`, different project, same host) occupying ports 5432/8000 was temporarily stopped for the verification run and restarted immediately after — no repo file changed. **All 6 of Phase 1's requirements (INFRA-01, AUTH-01 through AUTH-05) are now genuinely proven true, and all 5 of ROADMAP.md's Phase 1 success criteria are closed.** See 01-08-SUMMARY.md for full verification evidence (literal cold-start script output + final pytest summary lines).

Progress: [██████████] 100% of Phase 1 (8/8 plans complete)

## Performance Metrics

**Velocity:**
- Total plans completed: 8
- Average duration: ~37 min
- Total execution time: ~5.0 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| Phase 1 | 8 | ~300min | ~37min |

**Recent Trend:**
- Last 5 plans: 01-04 (~35min), 01-05 (~40min), 01-06 (~50min), 01-07 (~70min), 01-08 (~25min)
- Trend: Phase 1 closed out with a lightweight verification-only plan (01-08) after 01-07's heavier live-debugging session — Task 1's cold-start fixes were already implemented/committed in a prior session and only needed independent live re-verification here; Task 2 needed no code changes at all, confirming the foundation built across Plans 01-01 through 01-07 was solid enough that the phase-gate plan found nothing left to fix.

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
- [Plan 01-06]: `pytest-django` configured via `backend/pyproject.toml` + `backend/conftest.py`; `UserFactory`/`UserSettingsFactory` added (no `ExampleOwnedRecordFactory` — direct `.objects.create()` calls are clearer for a one-field throwaway fixture, per the plan's pre-documented rationale). All four Wave-0 integration test files written with real assertions per 01-VALIDATION.md's Per-Task Verification Map: `test_signup.py`/`test_login_logout.py`/`test_password_reset.py` (AUTH-01..04, targeting allauth headless + SimpleJWT bridge endpoints — RED until Plan 01-07) and `test_isolation.py` (AUTH-05, targeting `ExampleOwnedRecord` — already GREEN today via `force_authenticate()`, independent of Plan 01-07's JWT work). Live-verified inside a real cold Docker Compose stack: `docker compose exec backend pytest` collects and runs all 12 tests, 7 RED for the expected reason (missing allauth/JWT endpoints), 5 GREEN, zero collection/import/fixture errors. Two deviations auto-fixed during that live verification: (1) deferred an `allauth.account.models.EmailAddress` import to function scope in `test_login_logout.py` since it was crashing pytest **collection** (not just failing a test) because `allauth.account` isn't in `INSTALLED_APPS` yet; (2) added `build.args.BUILD_ENV=dev` to `docker-compose.override.yml`'s `backend` service, since the base compose file's `build:` block had no `args:` and was silently defaulting to the Dockerfile's `ARG BUILD_ENV=prod` — meaning `pytest`/`factory_boy`/`httpx` (correctly pinned in `requirements/dev.txt` since Plan 01-03) were never actually being installed into the container the dev stack runs, so `docker compose exec backend pytest` would have failed with "command not found" before this fix.
- [Plan 01-07]: allauth headless's browser client (session+CSRF, `HEADLESS_CLIENTS=("browser",)`) bridged into SimpleJWT via `apps/users/auth_views.py`'s `IssueJWTFromSessionView`/`CookieTokenRefreshView`/`LogoutView`, exactly per the locked stack decision — allauth's own native JWT strategy (`HEADLESS_TOKEN_STRATEGY`) is never enabled, and `SessionAuthentication` is scoped to exactly one view (`IssueJWTFromSessionView`), never added to `REST_FRAMEWORK`'s global `DEFAULT_AUTHENTICATION_CLASSES`. Mailpit (dev)/env-var SMTP (prod) fully wired (D-07/D-08). Eight Rule 1/Rule 3 deviations auto-fixed during live verification — most notably: (1) allauth's classic urls need mounting at `accounts/` even in this headless-only-frontend project, since the mandatory-email-verification login stage calls `reverse("account_email_verification_sent")` unconditionally and 500s without it; (2) `ACCOUNT_USER_MODEL_USERNAME_FIELD=None` required since `users.User` has no username field; (3) `IssueJWTFromSessionView` needed `authentication_classes=[SessionAuthentication]` scoped to itself, since DRF doesn't fall back to the Django session user under a JWT-only global auth config; (4) a `conftest.py` autouse fixture restoring the real SMTP `EMAIL_BACKEND`, since Django's own test-environment bootstrap (`setup_test_environment()`) unconditionally swaps it to `locmem`, silently defeating every Mailpit-based email-dispatch assertion in the suite; (5) a `conftest.py` autouse `cache.clear()` fixture, since allauth's per-email rate-limit cooldown lives in the cache (not the DB) and isn't reset by pytest-django's per-test transaction rollback — without it, repeated suite runs within the cooldown window would flake. Live-verified: full 12/12 pytest suite green (run twice back-to-back), and the refresh token's `HttpOnly` flag confirmed directly from the raw `Set-Cookie` response header text, not just the parsed cookie object's boolean attribute. AUTH-01 through AUTH-04 marked complete in REQUIREMENTS.md.
- [Plan 01-08 — PHASE 1 COMPLETE]: Phase gate re-verified live, not trusted from prior commit messages: `bash scripts/verify_cold_start.sh` re-run from a genuinely cold `down -v` state, exit 0, all 9 services (db, valkey, seaweedfs, mailpit, migrate, backend, celery-worker, celery-beat, frontend) healthy/exited-0 (`COLD START OK`). Full pytest suite re-run against the live stack: 12/12 passed. `test_isolation.py` re-run alone with `--create-db`: 5/5 passed, confirming determinism. Task 1's implementation (real `.env`, `django_celery_beat` INSTALLED_APPS fix, frontend healthcheck IPv6 fix) had already been committed in a prior session (`f881a6c`, `d490c75`) — this plan independently re-proved those fixes hold rather than assuming so. Task 2 required zero code changes. One operational (non-repo) deviation: a pre-existing unrelated host container pair on ports 5432/8000 was temporarily stopped for the verification run and restarted immediately after. **INFRA-01 and AUTH-05 (re-)confirmed complete in REQUIREMENTS.md — all 6 of Phase 1's requirements and all 5 of ROADMAP.md's Phase 1 success criteria are now genuinely proven true, not just implemented. Phase 1 is complete.**

### Pending Todos

None yet.

### Phase 1 Planning Notes

- SeaweedFS Docker image tag, Mailpit image tag, and the SeaweedFS S3 identity-config (`docker/seaweedfs/s3.json`) schema were flagged in 01-RESEARCH.md as needing live verification at implementation time (LOW/MEDIUM confidence) — **resolved in Plan 01-01**: both tags pinned and confirmed working (`chrislusf/seaweedfs:4.39`, `axllent/mailpit:v1.30.4`), s3.json schema verified against a live container with no changes needed. See 01-01-SUMMARY.md.
- allauth headless's exact response envelope for the "email verification pending" state was MEDIUM confidence — **resolved in Plan 01-07**: verified live against the `/_allauth/openapi.json` spec (`HEADLESS_SERVE_SPECIFICATION=True`) and the actual running suite; the signup contract uses a single `password` field (not `password1`/`password2`), and mandatory verification correctly reports `is_authenticated: false` with a `verify_email` pending flow.
- INFRA-01 is now marked **Complete** in REQUIREMENTS.md as of Plan 01-08: `bash scripts/verify_cold_start.sh`, re-run from a genuinely cold `down -v` state, exits 0 with all 9 services (db, valkey, seaweedfs, mailpit, migrate, backend, celery-worker, celery-beat, frontend) reaching healthy/exited-0 — the full `docker compose up` end-to-end cold-start proof point is closed.
- AUTH-01 through AUTH-04 (signup/login/logout/password-reset flows) are now marked **Complete** in REQUIREMENTS.md as of Plan 01-07: the allauth-headless + SimpleJWT bridge is implemented and live-verified end-to-end (mandatory verification blocks login, JWT bridge mints a genuinely httpOnly refresh cookie, refresh rotation works, logout blacklists and a reused token is rejected, password reset via a real emailed key changes the password) — all 7 of Plan 01-06's RED integration tests are GREEN. Combined with AUTH-05 (Plan 01-04), all of Phase 1's `AUTH-*` requirements are now complete.
- AUTH-05 (system fully isolates each user's data) is marked **Complete** in REQUIREMENTS.md as of Plan 01-04: the `OwnedModel`/`OwnedModelViewSet` structural isolation mechanism is implemented and live-verified end-to-end (two-user cross-owner access test, queryset + HTTP layers), even though only the temporary `ExampleOwnedRecord` fixture exists as a concrete example — every real domain model in Phase 3+ inherits this same mechanism. Plan 01-06 additionally re-proved this same guarantee via a real, committed pytest suite (`apps/core/tests/test_isolation.py`), not just a one-off verification script, and documented it as the template every later domain model's own isolation suite must copy.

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
Stopped at: Completed Plan 01-08 (cross-user isolation + cold-start phase gate — Phase 1 COMPLETE, all 6 requirements and all 5 ROADMAP.md success criteria genuinely proven true, not just implemented)
Resume file: Phase 1 fully closed. Next: Phase 2 (Locale, Calendar & RTL Foundation) — run `/gsd-plan-phase 2` (or `/gsd-discuss-phase 2` first) when ready to continue.
