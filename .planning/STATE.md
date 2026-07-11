# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-07-10)

**Core value:** Give the user a single, trustworthy picture of "how much money do I actually have and where is it going" across accounts, cheques, installments, and assets — in the language and calendar system (Jalali/Gregorian) they think in.
**Current focus:** Phase 1 — Infrastructure & Multi-Tenant Foundation

## Current Position

Phase: 1 of 12 (Infrastructure & Multi-Tenant Foundation)
Plan: 7 of 8 in current phase
Status: Executing
Last activity: 2026-07-11 — Plan 01-07 (allauth headless + SimpleJWT auth bridge) complete: django-allauth headless's browser client (session+CSRF) now handles signup/login/logout/email-verification/password-reset with mandatory email verification (D-02), bridged into a real SimpleJWT access/httpOnly-refresh-cookie pair via a custom `IssueJWTFromSessionView`/`CookieTokenRefreshView`/`LogoutView` trio (`apps/users/auth_views.py`). Mailpit (dev)/env-var-driven SMTP (prod) email settings wired (D-07/D-08). All 7 of Plan 01-06's RED auth integration tests are now genuinely GREEN — full suite is 12/12 passing, run twice back-to-back inside a live Docker Compose stack to rule out flakiness. The refresh token's `HttpOnly` flag was verified directly from the raw `Set-Cookie` response header, not just asserted. AUTH-01 through AUTH-04 marked Complete in REQUIREMENTS.md (AUTH-05 was already complete via Plan 01-04). Eight Rule 1/Rule 3 deviations were auto-fixed during live verification (see 01-07-SUMMARY.md for full detail): allauth's classic urls needed mounting alongside headless (`accounts/`) since the mandatory-verification stage's internal `reverse()` call needs those URL names to exist even for headless callers; `ACCOUNT_USER_MODEL_USERNAME_FIELD=None` (users.User has no username field); `IssueJWTFromSessionView` needed `SessionAuthentication` scoped to just that one view (DRF doesn't fall back to the Django session user under a JWT-only global auth config); a `conftest.py` autouse fixture restoring the real SMTP backend (Django's own test-environment bootstrap silently swaps `EMAIL_BACKEND` to locmem, which would make every Mailpit-based test assertion vacuous); a `conftest.py` autouse cache-clear fixture (allauth's per-email rate-limit cooldown lives in the cache, not the DB, and isn't reset by pytest-django's transaction rollback); and three of Plan 01-06's own RED test assumptions about the exact request/response contract were corrected against the live, running allauth headless OpenAPI spec.

Progress: [███████░░░] 69%

## Performance Metrics

**Velocity:**
- Total plans completed: 7
- Average duration: ~39 min
- Total execution time: ~4.58 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| Phase 1 | 7 | ~275min | ~39min |

**Recent Trend:**
- Last 5 plans: 01-03 (~35min), 01-04 (~35min), 01-05 (~40min), 01-06 (~50min), 01-07 (~70min)
- Trend: Increasing (01-07's live-verification-driven debugging — allauth headless's actual runtime contract diverged from the plan's own interfaces sample in several places: classic-urls mounting, session-vs-JWT auth scoping, Django's test-environment EMAIL_BACKEND override, and cache-backed rate-limit flakiness — all caught and fixed via real Docker Compose + pytest runs, not left for Plan 01-08 to discover)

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

### Pending Todos

None yet.

### Phase 1 Planning Notes

- SeaweedFS Docker image tag, Mailpit image tag, and the SeaweedFS S3 identity-config (`docker/seaweedfs/s3.json`) schema were flagged in 01-RESEARCH.md as needing live verification at implementation time (LOW/MEDIUM confidence) — **resolved in Plan 01-01**: both tags pinned and confirmed working (`chrislusf/seaweedfs:4.39`, `axllent/mailpit:v1.30.4`), s3.json schema verified against a live container with no changes needed. See 01-01-SUMMARY.md.
- allauth headless's exact response envelope for the "email verification pending" state was MEDIUM confidence — **resolved in Plan 01-07**: verified live against the `/_allauth/openapi.json` spec (`HEADLESS_SERVE_SPECIFICATION=True`) and the actual running suite; the signup contract uses a single `password` field (not `password1`/`password2`), and mandatory verification correctly reports `is_authenticated: false` with a `verify_email` pending flow.
- INFRA-01 is NOT yet marked complete in REQUIREMENTS.md: Plan 01-01 proved the 4 stateful services (db/valkey/seaweedfs/mailpit) reach real cold-start health, Plan 01-02 supplies working backend/frontend Dockerfiles + a live-verified frontend container, Plan 01-03 now supplies the Django app itself (backend/celery-worker/celery-beat/migrate all build and the custom User model's migrations apply cleanly), Plan 01-05 confirms `migrate`'s extended command chain (migrate + bootstrap_storage) and the admin-hardened `backend` service both reach working state from a real cold Compose stack, Plan 01-06 confirms `docker compose exec backend pytest` is now a genuinely working command (fixed a `BUILD_ENV` gap that would have silently blocked it), and Plan 01-07 confirms the full auth flow now works against that same live stack (12/12 pytest green) — but the full `docker compose up` end-to-end (all 8 services reaching Healthy from a true cold start) is only provable once Plan 01-08 runs `scripts/verify_cold_start.sh` — that remains the actual phase-gate proof point.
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
Stopped at: Completed Plan 01-07 (allauth headless + SimpleJWT auth bridge — signup/login/logout/verify/reset all working end-to-end, 12/12 pytest green)
Resume file: .planning/phases/01-infrastructure-multi-tenant-foundation/01-08-PLAN.md (or next unexecuted plan)
