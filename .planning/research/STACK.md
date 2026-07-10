# Stack Research

**Domain:** Bilingual (Persian/English) personal finance & expense tracking web app — Django + React + PostgreSQL + Redis + Celery + Docker Compose, multi-tenant-capable, Jalali/Gregorian calendar, Iranian financial data sources (cheques, gold/currency/crypto/TSE pricing)
**Researched:** 2026-07-10
**Confidence:** HIGH for widely-documented pieces (Django/DRF/Postgres/Celery/MUI/TanStack Query, license status of Redis/Valkey); MEDIUM for Iran-specific scraping libraries and object-storage comparisons (fast-moving, smaller communities, WebSearch-only verification); LOW/flagged individually where noted (e.g. exact CCXT/Nobitex compatibility, finpy-tse maintenance freshness)

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Django | 5.2 LTS (supported to Apr 2028) — **not** 6.0 | Backend web framework | 5.2 is the current Django LTS; Django 6.0 (released Dec 3 2025) is a normal release with a shorter support window and is only weeks old at time of writing. For a project meant to run in production for real money data, pin to the LTS. Re-evaluate 6.x once it has a track record (note: Django 6.0 ships an experimental built-in "Tasks" framework for background jobs — do not use it in place of Celery; it's not a Celery replacement yet and Celery is a fixed constraint here anyway). |
| Django REST Framework (DRF) | 3.17.x | API layer | See "API Layer" decision below — recommended over Django Ninja and GraphQL for this project. |
| PostgreSQL | 17.x (18.x acceptable if you want newest, both actively supported) | Primary datastore | Native `DATE`/`TIMESTAMPTZ` types, mature `JSONB` for flexible fields (e.g. gamification metadata), range/window functions well-suited to spend-by-category and trend/forecast queries. Use 17 unless you specifically want 18's io_uring-related improvements; both are fully supported and Django/psycopg support both. |
| Valkey (Redis-protocol-compatible) | 8.1.x | Cache + Celery broker/result backend | The project spec says "Redis," but functionally what's needed is a Redis-protocol server. Redis Ltd. relicensed Redis 7.4+ under RSALv2/SSPL (not OSI-approved; Redis 8 added an AGPLv3 option but that carries its own network-copyleft obligations). Valkey is the Linux Foundation–governed BSD-3-Clause fork, ~90%+ command-compatible, works unmodified with `redis-py`/`celery[redis]`, and is now the default "redis" package in Ubuntu 26.04 and other distros. Given this app is explicitly meant to become a real multi-user product, avoid baking in a dependency whose license terms could change again — use the Valkey image (`valkey/valkey`) wherever the compose file would otherwise say `redis`. All code, env vars, and client libraries keep using `redis://` URLs unchanged. |
| Celery | 5.6.x ("Recovery") | Background jobs (price refresh, predictions, reminders, notifications) | Fixed constraint. 5.6 supports Django's DB-backed periodic tasks via `django-celery-beat`, autoretry/backoff primitives, and Python 3.9–3.13. |
| django-celery-beat | 2.7.x (latest 2.x) | DB-backed periodic task schedule, editable from Django admin | Needed so schedule changes (e.g. "check gold price every 10 min during market hours") don't require redeploys. |
| React | 19.2.x | Frontend SPA | Fixed constraint; current stable major. |
| Vite | 6/7.x | Frontend build tool | De facto standard for new React SPAs in 2026; far faster dev server/HMR than CRA (which is EOL) or older Webpack setups. |
| TypeScript | 5.x | Frontend language | Non-negotiable for a data-heavy financial app — money/date fields are exactly where "any" bugs cost real trust. Pairs with OpenAPI-generated types (see below) to keep frontend/backend contracts in sync. |
| MUI (Material UI) | 9.x (`@mui/material`) + MUI X Data Grid Community | Component library / dashboard shell | See "UI Library" decision below. |
| TanStack Query | 5.101.x (`@tanstack/react-query`) | Server-state data fetching/caching | See "Data Fetching" decision below. |
| Docker Compose | v2 (Compose Spec, bundled with Docker Engine) | Local/self-hosted orchestration | Fixed constraint. |

### API Layer Decision — Django REST Framework (not Django Ninja, not GraphQL)

**Recommendation: Django REST Framework 3.17 + drf-spectacular + django-filter.** Confidence: MEDIUM-HIGH.

Rationale, weighed against the alternatives:

- **Django Ninja (1.6.x)** is genuinely faster (Pydantic v2/Rust core) and has nicer async-first ergonomics, and multiple 2026 sources call it "the right default for new Django API projects." That's true for greenfield APIs without heavy auth/permission requirements. This project's constraints point the other way: it needs (a) real multi-tenant row-level permission scoping on every endpoint, (b) mature session/JWT auth glue, (c) rich queryset filtering (date ranges, per-account, per-category) for a dashboard UI, and (d) predictable, widely-documented patterns since this is likely a solo/small-team build. DRF's `permissions.BasePermission` + `get_queryset()` scoping, `django-filter` `FilterSet` integration, and pagination classes are extremely well-trodden for exactly this shape of app. Ninja's ecosystem for these (especially third-party auth packages like `dj-rest-auth`/`allauth` integration and mature `django-filter`-equivalent filtering) is thinner and you'd be assembling more of it yourself.
- **GraphQL (Strawberry or Graphene)** offers flexible client-driven queries, appealing for a dashboard with many different views over the same data (accounts, transactions, cheques, assets, goals). But it adds real complexity this project doesn't need yet: N+1 query management (`strawberry-django`'s `dataloader` patterns), a less mature story for binary file upload (receipt/cheque images — this app's own requirement), and a much smaller pool of "how do I do multi-tenant permission checks per resolver" prior art than DRF has for viewsets. Recommended only if the roadmap later needs highly flexible ad-hoc querying (e.g., a public reporting API for third parties) — not a v1 concern per PROJECT.md.
- DRF also has the best synergy with the recommended frontend data-fetching approach: `drf-spectacular` generates an OpenAPI 3 schema from your DRF viewsets/serializers, which `orval` or `openapi-typescript` can turn directly into typed TanStack Query hooks — giving you an end-to-end typed contract without hand-writing a GraphQL schema layer.

**When to reconsider:** if the team is comfortable writing more auth/permission plumbing by hand and prioritizes raw throughput/async endpoints (e.g., if scraping-heavy price-fetch endpoints need to be exposed synchronously to the frontend), Django Ninja is a legitimate, faster alternative — revisit per-endpoint, not as an all-or-nothing swap (Ninja and DRF can coexist in one Django project if ever needed).

### Object Storage Decision — SeaweedFS (not MinIO, not Garage as primary, not Zenko/CloudServer)

**Recommendation: SeaweedFS with its S3 gateway, in Docker Compose.** Confidence: MEDIUM.

Evaluated against the named candidates:

| Candidate | Verdict | Why |
|---|---|---|
| **SeaweedFS** | **Recommended** | Apache-2.0 licensed (no network-copyleft obligations later if this becomes a real multi-tenant product offered to others), mature, widely deployed, purpose-built for large volumes of small-to-medium files (exactly the receipt/cheque-image use case), ships an S3-compatible gateway that `django-storages`' `S3Boto3Storage` talks to via a custom `endpoint_url` exactly like it would with MinIO — this is close to a drop-in swap. Runs fine as 1-2 containers (`master` + `volume` + `filer`/`s3` service) in Docker Compose for a single-node self-hosted deployment. |
| **Garage** | Viable alternative, not primary | Extremely lightweight (single static binary, ~1GB RAM), masterless design, genuinely the easiest to run for a single self-hosted node. Two reasons it's not the primary pick here: (1) it's AGPL-3.0-licensed — fine for pure personal self-hosting, but this project explicitly intends to become a real multi-user product, and AGPL's network-copyleft trigger is worth avoiding at the storage layer if it's ever exposed as a service others depend on; (2) it's optimized for geo-distributed multi-node clusters, which this single-node deployment doesn't need — its main selling point isn't being used here. Good fallback if resource constraints (e.g. a small VPS) make SeaweedFS's multi-process footprint unattractive. |
| **Zenko CloudServer (scality/cloudserver)** | **Not recommended for production data** | It's an S3 API emulator, primarily designed for local dev/CI (spin up something that speaks S3 for integration tests). It lacks the production storage-engine concerns (multi-volume layout, erasure coding/replication, operational tooling) that Garage and SeaweedFS have. Fine to keep in mind only as a lightweight *test-environment* stand-in, never as the durable store for real receipt images. |

`django-storages` config is identical in shape regardless of which you pick: set `AWS_S3_ENDPOINT_URL` to the gateway URL, `AWS_S3_ADDRESSING_STYLE="path"`, `AWS_S3_SIGNATURE_VERSION="s3v4"`, and standard `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`. Minimum `boto3` 1.4.4 (use current).

### Jalali/Gregorian Calendar Decision — Gregorian storage + conversion at the edges (not native Jalali DB fields as default)

**Recommendation:** Store all dates/timestamps in PostgreSQL as standard Django `DateField`/`DateTimeField` (Gregorian, UTC for timestamps). Convert to/from Jalali only at the API/serialization boundary and in the UI. Confidence: MEDIUM-HIGH (this is standard, if under-documented, practice among Iranian Django teams — flagging as MEDIUM since it's more an architectural inference than a single canonical source).

- **Backend:** `jdatetime` (5.3.x) for Gregorian⇄Jalali conversion. Use it inside DRF serializers (custom `JalaliDateField extends serializers.Field`) to accept Jalali date strings on input (when `Accept-Language`/user locale is Persian) and always store/return Gregorian internally, OR always return ISO Gregorian to the client and let the frontend render Jalali — the latter is cleaner (backend never needs to know the display locale). Rationale for NOT using `django-jalali` (7.4.x, actively maintained, provides `jmodels.JDateField`/`JDateTimeField`) as the default storage layer: it stores Jalali natively in Postgres, which breaks Django's built-in date lookups/aggregates (`TruncMonth`, `__year`, `__range` behave differently against a Jalali-native column), complicates every migration and any future BI/reporting tooling that expects standard SQL date types, and locks the whole schema to one calendar system even though the app must support *both* Jalali and Gregorian per user preference. Storing Gregorian and converting at the edge keeps the DB calendar-agnostic and makes "toggle to Gregorian" a pure frontend/serializer concern, matching the requirement that this is a per-locale *display* toggle, not a per-user permanent choice.
  - Exception: if you want Jalali-aware widgets directly in the **Django admin** (useful for your own debugging/ops), `django-jalali-date` (admin-widget layer, separate from `django-jalali`'s model fields) can render a Jalali datepicker on top of ordinary Gregorian `DateField`s — use this instead of switching model fields.
- **Frontend:** `react-multi-date-picker` (4.5.x) as the single, primary date-picking component across the app. It natively supports Gregorian, Persian/Jalali (and Arabic/Indian) calendars via `react-date-object` locale imports, and — critically — supports **single, multiple, and range** selection modes for free (MIT license). This matters because MUI X's Date Range Picker is a **paid Pro-tier component** (confirmed: Community tier only ships single Date/Time/DateTime pickers); a finance dashboard needs date-range filtering constantly (custom report ranges, "this month," transaction search) and paying for MUI X Pro just for range selection is avoidable by standardizing on `react-multi-date-picker` instead. Style it to match your MUI theme rather than mixing MUI X (single date) + something else (ranges) + a third thing (Jalali) — one library, one set of edge cases.
  - If you specifically want Jalali support *inside* MUI X's own picker components later (e.g. for a Pro feature), the adapter path is `@date-io/date-fns-jalali` + `date-fns-jalali` (actively maintained, TypeScript, npm `4.4.0-0` current) for Persian locale and the standard `AdapterDateFns` for Gregorian, swapped based on active i18n locale. Do **not** reach for `moment-jalaali`/`jalali-moment` for new code — Moment.js itself is in official maintenance-only/deprecated mode; only use those if you're stuck integrating with legacy Moment-based code.

### i18n/RTL Decision

**Recommendation:** `django-modeltranslation` (not `django-parler`) for translatable model fields on the backend; `react-i18next` + MUI's built-in RTL support on the frontend. Confidence: MEDIUM.

- **`django-modeltranslation` vs `django-parler`:** `modeltranslation` adds `field_en`/`field_fa`-style columns to the *same* table and is transparent to existing querysets/admin — appropriate here because your translatable content is small and structural (category names, notification templates, badge/achievement copy), not large volumes of long-form CMS content. `parler` normalizes translations into a separate per-model table, which pays off for many-language CMS-style content but adds join overhead and API complexity you don't need for a two-locale (fa/en) app with a handful of translatable fields. If the set of translatable fields is very small, also consider simply not using either package and hand-rolling `name_en`/`name_fa` columns — evaluate this once you see how many models actually need translation (categories, badges) versus how many are pure user data (never translated).
- Django's own `django.utils.translation` + `.po`/`.mo` files via `django-rosetta` (translator-friendly admin UI for editing `.po` files) handles UI-string translation (error messages, email/notification templates) — this is separate from model-field translation.
- **Frontend:** `react-i18next` (`i18next` 26.x + `react-i18next` 17.x) is the standard React i18n library. Configure `dir` (`ltr`/`rtl`) as a property of each locale entry, set `document.documentElement.dir` on locale change, and drive MUI's direction from the same source: `createTheme({ direction: locale.dir })` plus a `CacheProvider` using `stylis-plugin-rtl` (MUI's documented RTL pattern) so all MUI components — spacing, icons, drawers — flip automatically. Prefer CSS logical properties (`margin-inline-start` etc.) over `margin-left`/`margin-right` in any custom CSS so it doesn't need per-direction overrides — this alone resolves the majority of RTL layout bugs.

### UI Library & Data-Fetching Decision — MUI + TanStack Query (not Ant Design, not Chakra/shadcn as primary)

**Recommendation:** MUI (Material UI) 9.x + MUI X Data Grid (Community tier) for the component library; TanStack Query 5.x for server state; Zustand for lightweight client UI state; React Hook Form + Zod for forms. Confidence: MEDIUM-HIGH.

- **MUI vs Ant Design:** both are legitimate, RTL-capable, enterprise-grade choices in 2026 (Ant Design v6, Nov 2025, now does RTL via CSS logical properties across all components). MUI is recommended primarily because (a) its theming system is more flexible for a product you'll want to visually distinguish rather than look like a stock admin template, (b) its RTL story (`stylis-plugin-rtl` + `theme.direction`) is longer-established and better documented for the fa/en toggle use case specifically, and (c) its component depth (forms, data grid, date pickers, autocomplete) covers this app's dashboard/table/form-heavy surface without needing a second UI kit bolted on. Ant Design is a fine alternative if the team prefers its more opinionated, "looks finished out of the box" dashboard aesthetic and doesn't mind its heavier bundle and less flexible theming.
- **TanStack Query** for all server-state (accounts, transactions, cheques, asset prices, goals) — handles caching, background refetch, stale-while-revalidate, and is the de facto 2026 standard, explicitly recommended for dashboards with heavy client-server data interaction. Pair with `orval` to codegen typed hooks directly from the DRF/`drf-spectacular` OpenAPI schema, so the API contract and the frontend types can't silently drift — valuable in a financial app where a category/serializer field rename should be a compile error in the frontend, not a runtime surprise.
- **Zustand** for small amounts of client-only UI state (active locale, theme mode, sidebar collapsed) — do not use it (or Redux) for server data; that's TanStack Query's job. Keeping this boundary crisp avoids the classic "two sources of truth for the same data" bug class.
- **React Hook Form + Zod** for transaction/cheque/asset entry forms — good performance on larger forms, and Zod schemas can be derived from (or validated against) the same OpenAPI types.
- **Charts:** Recharts or `@mui/x-charts` (Community tier covers line/bar/pie, sufficient for spend-by-category and net-worth-over-time visualizations without needing MUI X Pro).

### Price-Fetching (Gold/Currency/Crypto/TSE) via Celery

**Recommendation:** Per-asset-class provider abstraction, each with its own Celery Beat schedule, `tenacity`-based retry, and a Redis-backed circuit-breaker/stale-fallback — no single library covers all four asset classes. Confidence: MEDIUM (Iran-specific libraries below are smaller projects, verify maintenance status before committing).

| Asset class | Recommended approach | Notes |
|---|---|---|
| Gold / foreign currency (IRR reference rates) | Scrape `tgju.org`-style sources with `httpx` (sync/async HTTP client — prefer over `requests` for new code) + `BeautifulSoup4`/`lxml` for parsing static HTML. No official stable API exists; expect to maintain a scraper. Community projects (`tgju-api`, `tgju-crawl` on PyPI/GitHub) exist as references for endpoint/selector shapes but are unofficial, small, and not guaranteed to keep working — treat any such library as a starting point to fork/vendor rather than a long-term dependency, since when tgju changes markup you'll need to patch it yourself regardless. |
| Crypto | `ccxt` (Python) for globally-quoted reference prices (Binance, Kraken, Coinbase, etc.) via a unified interface across 100+ exchanges — good for USD-denominated crypto valuation. For IRR-denominated crypto pairs specifically relevant to Iranian users, call Nobitex's official REST API directly (`apidocs.nobitex.ir`) via `httpx` rather than relying on CCXT to have first-class Nobitex support — **verify current CCXT exchange coverage for `nobitex` before depending on it** (unconfirmed in this research pass; Nobitex's own documented REST API is the safer bet regardless). |
| Iran stock market (بورس/TSE) | `pytse-client` (0.19.x, actively maintained, releases as recent as March 2025, Python 3.8–3.13) as the primary library — wraps scraping of tsetmc.com into a `Ticker`/market-data interface. `finpy-tse` is a similar alternative with broader market-watch/panel features but appeared less recently maintained in this research pass (verify before choosing over pytse-client) — treat TSE data as inherently fragile regardless of library, since both ultimately depend on scraping the exchange's own site, which changes without notice. |
| JS-rendered/anti-bot sources (if `httpx`+BeautifulSoup stops working for any source) | `playwright` (Python, 1.61.x) headless browser as the fallback tier — heavier (needs browser binaries in the Docker image) but handles JS-rendered pages and basic anti-bot friction that a plain HTTP client can't. Don't reach for Playwright by default; use it only for the specific sources that require it, to keep worker images lighter. |
| Retry/resilience (all sources) | `tenacity` for retry/backoff decorators (`stop_after_attempt`, `wait_exponential`) around each fetch call. For circuit-breaking, don't add a second library (`pybreaker`) that doesn't share state with `tenacity` — instead implement a simple Redis-backed breaker using the cache you already have: on N consecutive failures for a given source, set a `price_source:down:<name>` key with a cooldown TTL (e.g. 15–30 min) and skip attempting that source until it expires, falling back to the last successfully fetched price. Surface `fetched_at`/staleness per asset in the API response so the UI can show "gold price as of 2h ago" instead of silently showing possibly-stale data as current. |

Schedule each provider as its own periodic Celery task (via `django-celery-beat`) with independent intervals (e.g. crypto every few minutes, TSE only during Tehran market hours, gold/currency hourly) — don't build one monolithic "refresh all prices" task, since one slow/broken source shouldn't block or delay the others.

### Authentication & Multi-Tenancy Decision

**Recommendation:** `django-allauth` (headless mode) for account lifecycle (signup, login, email verification, password reset, MFA-ready) + `djangorestframework-simplejwt` for issuing JWTs to the React SPA; shared-database, row-level multi-tenancy (owner/tenant foreign key + queryset scoping) — not schema-per-tenant. Confidence: MEDIUM.

- **`django-allauth` 65.x headless mode** (a first-class feature as of recent 65.x releases, purpose-built for SPA/mobile clients with no server-rendered templates) handles the account-lifecycle plumbing you'd otherwise hand-roll: email verification, password reset flows, and a clear path to add social login or MFA later without a rewrite — relevant since this app is meant to scale from one user to many.
- **`djangorestframework-simplejwt` 5.5.x** issues short-lived access tokens + rotating refresh tokens (enable `ROTATE_REFRESH_TOKENS` + the token-blacklist app) for the React SPA to call the DRF API. Store the access token in memory and the refresh token in an `httpOnly`, `Secure`, `SameSite=Strict` cookie rather than `localStorage` — for a financial app, mitigating XSS-based token theft is worth the minor added complexity of a refresh endpoint that reads the cookie.
- **`dj-rest-auth`** is a legitimate glue layer that reduces boilerplate wiring `allauth` to DRF endpoints, but multiple current sources flag it as "heavily coupled" to `allauth` — a setting change in one often requires a matching change in the other, and it adds its own configuration surface on top of two already-configured packages. Given `allauth`'s headless mode already exposes JSON endpoints directly, evaluate whether you need `dj-rest-auth` at all before adding it — it saves boilerplate but adds a third package's worth of config drift risk for what a thin custom `SimpleJWT`-issuing view (triggered after `allauth` headless login succeeds) can do explicitly.
- **Multi-tenancy model:** use shared-schema, row-level isolation — every domain model (Account, Transaction, Cheque, Asset, Goal) has an owning `ForeignKey` (to `User`, or to a lightweight `Household`/`Tenant` model if you want to support shared-household accounts later) and a DRF permission class / custom manager that scopes `get_queryset()` to the requesting user by default. Do **not** reach for `django-tenants`/schema-per-tenant Postgres multi-tenancy — that pattern exists to give each tenant genuinely separate schemas (strong isolation guarantees for B2B SaaS with compliance requirements), which is a different problem than this app's "each person sees only their own financial data." Schema-per-tenant multiplies migration/ops complexity (every migration must run per-schema) for a benefit this app doesn't need; row-level scoping is simpler to build, test, and evolve, and is what "single user today, many users later" actually requires.

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| drf-spectacular | 0.30.x | OpenAPI 3 schema generation from DRF | Always — powers both interactive API docs and frontend TS/TanStack Query codegen via `orval`. |
| django-filter | 25.2 (CalVer) | Declarative queryset filtering | Any list endpoint needing filters (date range, account, category, status) — nearly every list endpoint in this app. |
| django-storages | 1.14.x | S3-compatible file storage backend | Receipt/cheque image uploads to SeaweedFS. |
| boto3 | current (≥1.4.4 minimum, use latest) | S3 client under django-storages | Required by django-storages' `S3Boto3Storage`. |
| jdatetime | 5.3.x | Gregorian⇄Jalali conversion (Python) | Backend serializer-level date conversion (see Jalali decision above). |
| django-jalali-date | latest | Jalali widget for Django admin only | Only if you want a Jalali-aware Django admin UI; not for model storage. |
| django-modeltranslation | latest (0.19.x line) | Translatable model fields (categories, badges) | Small set of translatable structural fields; see i18n decision above. |
| django-rosetta | latest | Translator UI for `.po` files | UI-string translation workflow (not model fields). |
| djangorestframework-simplejwt | 5.5.x | JWT issuance/refresh for DRF | Auth (see decision above). |
| django-allauth | 65.x | Account lifecycle (signup/verify/reset/MFA-ready) | Auth (see decision above). |
| celery | 5.6.x | Task queue | Fixed constraint. |
| django-celery-beat | 2.7.x | DB-backed periodic task schedule | Price refresh, prediction runs, reminder dispatch. |
| tenacity | current 9.x line | Retry/backoff decorators | Wrapping every external price-fetch call. |
| httpx | current 0.28.x line | HTTP client (sync + async) | All outbound API/scrape requests — prefer over `requests` for new code (native async support, HTTP/2). |
| beautifulsoup4 + lxml | current | HTML parsing for scraping | tgju-style static-HTML sources. |
| playwright | 1.61.x | Headless-browser scraping fallback | Only for JS-rendered/anti-bot sources that plain HTTP+BS4 can't handle. |
| ccxt | current 4.x line (exact patch unverified — confirm at install time) | Unified crypto exchange API client | Global crypto reference pricing. |
| pytse-client | 0.19.x | Tehran Stock Exchange data | بورس holdings pricing. |
| react-i18next + i18next | 17.x / 26.x | Frontend i18n | UI string translation + locale/direction switching. |
| react-multi-date-picker | 4.5.x | Date picking (single/range/multiple, Jalali+Gregorian) | All date input/filter UI (see Jalali decision above). |
| @tanstack/react-query | 5.101.x | Server-state data fetching | All API calls from React. |
| orval | current | OpenAPI → typed TanStack Query hook codegen | Generate frontend API client from `drf-spectacular` schema. |
| zustand | current | Lightweight client UI state | Locale, theme, non-server UI state only. |
| react-hook-form + zod | current | Forms + validation | Transaction/cheque/asset/goal entry forms. |
| @mui/x-charts or recharts | current (Community tier) | Charts | Spend-by-category, net-worth trend, prediction visualizations. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| ruff | Python lint + format | Replaces flake8/black/isort in one fast tool; standard for new Django projects in 2025/2026. |
| django-stubs + mypy | Python static typing | Worth it for a financial app's money/date-handling code paths specifically, even if not applied project-wide. |
| pytest-django | Backend testing | Standard for Django test suites; pairs with `factory_boy` for model fixtures. |
| ESLint + Prettier | Frontend lint/format | Standard. |
| pre-commit | Git hook runner | Wire ruff/mypy/ESLint/Prettier so formatting issues never reach CI. |
| docker compose watch | Live-reload for Compose dev workflow | Built into Compose v2; simplifies local dev loop for both Django and Vite dev servers running in containers. |

## Installation

```bash
# Backend (Python / Django) — requirements.in or pyproject.toml
pip install django==5.2.* djangorestframework==3.17.* drf-spectacular django-filter
pip install djangorestframework-simplejwt django-allauth
pip install celery==5.6.* django-celery-beat redis  # redis-py client works unmodified against Valkey
pip install django-storages boto3
pip install jdatetime django-modeltranslation django-rosetta
pip install httpx beautifulsoup4 lxml playwright ccxt pytse-client tenacity
pip install psycopg[binary]

# Dev
pip install ruff mypy django-stubs pytest-django factory_boy

# Frontend (React / TypeScript)
npm install react@^19 react-dom@^19
npm install @mui/material @mui/x-data-grid @mui/icons-material @emotion/react @emotion/cache stylis-plugin-rtl
npm install @tanstack/react-query
npm install react-i18next i18next
npm install react-multi-date-picker react-date-object
npm install react-hook-form zod @hookform/resolvers
npm install zustand
npm install recharts   # or @mui/x-charts

# Dev
npm install -D vite typescript eslint prettier orval
npx playwright install --with-deps chromium   # backend scraping worker image only, not the frontend
```

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|--------------------------|
| Django REST Framework | Django Ninja | Team prioritizes raw async throughput/Pydantic-v2 DX over mature permission/filter/auth ecosystem; can be mixed per-endpoint with DRF in the same project. |
| Django REST Framework | GraphQL (Strawberry) | A future requirement for highly flexible ad-hoc querying (e.g. third-party reporting API) emerges; not a v1 need. |
| SeaweedFS | Garage | Single small VPS where SeaweedFS's multi-process footprint is unwelcome, and AGPL's network-copyleft clause is acceptable (pure self-hosting, not offered as a service to others). |
| Gregorian storage + edge conversion | `django-jalali` native Jalali model fields | You want the Django admin and raw DB rows to show Jalali dates directly and are willing to give up standard Django date-lookup/aggregate ergonomics. |
| `react-multi-date-picker` | MUI X Date/Time Pickers (Community) + `date-fns-jalali` adapter | You only need single-date pickers (no ranges) and want everything inside one MUI X import; add MUI X Pro if you also want their range picker. |
| `django-modeltranslation` | `django-parler` | The set of translatable model fields grows large or you add more than 2 locales — parler's separate-table model scales better there. |
| MUI | Ant Design | Team prefers Ant Design's more opinionated, ready-made enterprise-dashboard aesthetic and doesn't mind less theming flexibility. |
| `allauth` headless + SimpleJWT | `dj-rest-auth` | You want less custom glue code and are comfortable keeping `allauth` and `dj-rest-auth` settings in lockstep. |
| Row-level (shared schema) multi-tenancy | `django-tenants` (schema-per-tenant) | Requirements later demand hard data-isolation guarantees (e.g. compliance-driven B2B tenants), not just "each user sees their own data." |
| Valkey | Redis (official) | You need a Redis Stack module (RedisSearch/RedisJSON) with no mature Valkey equivalent yet — not a need here. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|--------------|
| MinIO | Explicitly excluded by project constraint. | SeaweedFS (primary) or Garage. |
| Zenko CloudServer / `scality/s3server` as the durable receipt-image store | Built as an S3 API emulator for local dev/CI, not a production storage engine (no real replication/erasure-coding story). | SeaweedFS or Garage; CloudServer only acceptable as a throwaway test double. |
| `moment.js` / `moment-jalaali` for new code | Moment.js is in official maintenance-only/deprecated status; the whole ecosystem has moved on. | `date-fns-jalali` (+ `@date-io/date-fns-jalali` if used inside MUI X), or just `jdatetime` on the backend. |
| Storing dates as native Jalali DB columns via `django-jalali` model fields by default | Breaks standard Django date lookups/aggregates (`TruncMonth`, `__range`, etc.), locks schema to one calendar despite needing to support both. | Gregorian storage, Jalali conversion at API/serializer/UI edges. |
| JWT access/refresh tokens in `localStorage` | XSS-exposed; unacceptable risk surface for a financial app. | `httpOnly` + `Secure` + `SameSite=Strict` cookies for the refresh token; short-lived access token held in memory. |
| `django-tenants` / schema-per-tenant Postgres | Massive ops/migration complexity (every migration runs per-schema) for a problem this app doesn't have (no compliance-driven hard isolation requirement — just per-user data). | Shared-schema row-level scoping via owner FK + queryset filtering. |
| MUI X Date Range Picker (Pro) just for date ranges | It's a paid tier; unnecessary cost when a free alternative covers the same need. | `react-multi-date-picker` for all date/range picking. |
| Treating any single TGJU-scraping or TSE-scraping library as a stable long-term dependency | These are small, unofficial community projects scraping sites that change without notice; upstream maintenance can lapse at any time. | Wrap each source behind your own `PriceProvider` interface with retry + circuit breaker + stale-price fallback (see Price-Fetching section), so swapping the underlying scraper later doesn't ripple through the app. |
| One monolithic "refresh all prices" Celery task | A single slow/broken source (e.g. TSE scraper breaking) blocks/delays unrelated sources (e.g. crypto). | Independent per-asset-class periodic tasks with independent schedules and independent failure handling. |
| Redis 7.4+/8 official images without checking license terms for your use case | RSALv2/SSPL not OSI-approved; AGPLv3 option (Redis 8) carries network-copyleft obligations relevant to a product meant to serve many users. | Valkey (BSD-3-Clause), protocol- and client-compatible. |

## Stack Patterns by Variant

**If deploying to a small self-hosted VPS (1-2 vCPU, ≤4GB RAM):**
- Prefer Garage over SeaweedFS for object storage (lower resource floor).
- Run Celery with a single worker process (`--concurrency=2-4`) and beat in the same container to start; split into separate containers only once task volume justifies it.
- Skip Playwright-based scraping entirely if possible (heavy: needs a full browser + deps in the image) — only add it for the specific source(s) that truly require JS rendering.

**If/when this becomes a real multi-user product (per PROJECT.md's "many users eventually" goal):**
- Revisit Valkey vs managed Redis/Elasticache-equivalent, and SeaweedFS's multi-node clustering (it supports this natively, unlike a single-node Garage setup) for horizontal storage scaling.
- Revisit whether `dj-rest-auth`'s convenience is worth it once you need more account-lifecycle features (social login, org invites) than hand-rolled JWT issuance covers.
- Keep the row-level multi-tenancy model — it scales to "many independent users" fine; only reconsider schema-per-tenant if you ever sell to organizations with contractual data-isolation requirements.

**If a specific Iranian price source's scraper breaks (expect this to happen):**
- The per-source `PriceProvider` + circuit-breaker pattern means the rest of the app degrades gracefully (shows last-known price with a staleness indicator) rather than failing the whole price-refresh task — treat scraper breakage as a known, recurring maintenance cost, not an exceptional failure.

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|------------------|-------|
| Django 5.2 LTS | DRF 3.16+/3.17, Celery 5.6 (min Django 2.2.28), django-allauth 65.x, Python 3.10-3.14 | All current as of this research; DRF 3.16 added explicit Django 5.2 support. |
| Celery 5.6 | Redis/Valkey broker via `redis-py`, Python 3.9-3.13 + PyPy 3.11 | `redis-py` needs no changes to work against Valkey. |
| MUI 9.x | React 19, `@emotion/react` + `@emotion/cache` for RTL via `stylis-plugin-rtl` | Confirm `@mui/x-data-grid` major version matches `@mui/material` major (MUI ships them in lockstep as of v7+). |
| react-multi-date-picker 4.x | `react-date-object` (peer dep) | Must import `persian`, `persian_fa`, `gregorian`, `gregorian_en` from `react-date-object/calendars` and `/locales` explicitly — they're not bundled by default. |
| psycopg 3.x | PostgreSQL 14-18, Django 4.2+ | Prefer `psycopg[binary]` for Docker images to avoid needing build tools in the container. |
| django-storages 1.14.x | boto3 ≥1.4.4 (use current) | S3-compatible endpoint config (`AWS_S3_ENDPOINT_URL`) works identically across SeaweedFS/Garage/AWS. |

## Sources

- WebSearch (verified against official docs/PyPI/npm where noted below) — Django Ninja vs DRF 2026 comparisons: softaims.com, Medium (yogeshkrishnanseeniraj), django-ninja.dev — MEDIUM confidence (community comparisons, not a single canonical source)
- PyPI JSON API (`pypi.org/pypi/<pkg>/json`) — direct version verification for djangorestframework (3.17.1), celery (5.6.3), django-storages (1.14.6), django-jalali (7.4.0), django-allauth (65.18.0), django-ninja (1.6.2), jdatetime (5.3.0), playwright (1.61.0), psycopg (3.3.4) — HIGH confidence (authoritative registry)
- npm registry JSON API (`registry.npmjs.org/<pkg>/latest`) — direct version verification for @mui/material (9.2.0), react (19.2.7), @tanstack/react-query (5.101.2), react-i18next (17.0.9), react-multi-date-picker (4.5.2), date-fns-jalali (4.4.0-0), i18next (26.3.6) — HIGH confidence
- django-rest-framework.org/community/3.16-announcement — DRF 5.1/5.2 support, Python 3.13 — HIGH confidence
- djangoproject.com/weblog/2025/dec/03/django-60-released, docs.djangoproject.com/en/6.0/releases — Django 6.0 release date/features, 5.2 LTS support window — HIGH confidence
- redis.io/blog/what-is-valkey, multiple 2026 Redis-vs-Valkey comparison posts (dev.to/synsun, oneuptime.com, tech-insider.org) — Redis license history and Valkey compatibility — MEDIUM-HIGH confidence (consistent across many independent sources)
- pistack.xyz, rilavek.com, ossalt.com (2026 self-hosted S3 storage comparisons) — Garage vs SeaweedFS architecture/licensing tradeoffs — MEDIUM confidence (WebSearch-synthesized, not a single authoritative doc; licensing claims independently verified against known AGPL/Apache-2.0 status of each project)
- github.com/scality/cloudserver — CloudServer's own description as dev/test-oriented — MEDIUM confidence
- github.com/Glyphack/pytse-client, github.com/ARahimiQuant/finpy-tse, PyPI — TSE library maintenance status — MEDIUM confidence (small projects, verify freshness again before implementation phase)
- apidocs.nobitex.ir, github.com/nobitex/docs-api — Nobitex has an official documented API — MEDIUM confidence (existence confirmed; CCXT's own Nobitex coverage NOT verified in this pass — flagged as open question)
- mui.com/material-ui/customization/right-to-left, mui.com/x/react-date-pickers/calendar-systems — MUI RTL pattern and Jalali adapter names — HIGH confidence (official docs)
- mui.com/x/react-date-pickers (Pro tier boundary for Date Range Picker), dev.to/9haroon MUI Community-vs-Pro comparison — HIGH confidence (official pricing/feature-tier page)
- shahabyazdi.github.io/react-multi-date-picker, github.com/shahabyazdi/react-multi-date-picker — library capabilities (calendars, modes) — HIGH confidence (official docs)
- forum.djangoproject.com, docs.allauth.org/en/dev/headless — allauth headless mode existence/purpose — MEDIUM-HIGH confidence (official docs + community discussion)
- docs.ccxt.com — CCXT scope (100+ exchanges) — HIGH confidence for general library capability; LOW confidence specifically on Nobitex inclusion (not directly confirmed)
- github.com/jd/tenacity, pyresilience docs, various 2025/2026 resilience-pattern posts — tenacity/pybreaker coordination gap — MEDIUM confidence

---
*Stack research for: Bilingual (Persian/English) personal finance / expense tracking web app (Django + React + PostgreSQL + Redis + Celery + Docker Compose)*
*Researched: 2026-07-10*
