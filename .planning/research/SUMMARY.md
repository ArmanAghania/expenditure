# Project Research Summary

**Project:** Expenditure — Bilingual Persian/English Personal Finance Tracker
**Domain:** Personal finance / expense tracking web app, Iranian financial context (cheques, gold/currency/crypto/TSE assets), multi-tenant-capable from day one
**Researched:** 2026-07-10
**Confidence:** MEDIUM-HIGH overall

## Executive Summary

This is a data-integrity-critical personal finance tracker, not a market-validation MVP — the user has already specified a full v1 feature set based on genuine personal need, and it must be built to production quality with real money data from day one. Across all four research streams, one throughline dominates: **build the boring, correct foundation first (Decimal money, Gregorian-storage/Jalali-at-edges dates, owner-scoped row-level multi-tenancy, Docker Compose with real health checks), then layer the domain features (accounts → transactions → cheques/recurring → assets/pricing → goals), and put both of the genuinely fragile, high-risk subsystems — Iranian price scraping and gamification tone — in their own dedicated, late-arriving phases** rather than bundling them into general CRUD work. The recommended stack (Django 5.2 LTS + DRF + PostgreSQL + Valkey + Celery + SeaweedFS + React/MUI/TanStack Query) is conventional and well-documented everywhere except the Iran-specific data-source libraries, which are the one area of the whole project where "verify at implementation time, don't trust the research" applies literally.

The single most important architectural decision is the **shared, unscoped asset/price catalog** (gold/currency/crypto/TSE prices are the same for every user; only holdings are owner-scoped) combined with a **per-asset-class PriceProvider abstraction** that has its own Celery Beat schedule, retry/backoff, and a Redis-backed circuit-breaker with stale-price fallback — because Iranian gold/currency (tgju.org-style) and TSE (tsetmc.com) data sources are confirmed to be unofficial, reverse-engineered scrapes with no stable API, documented 403 behavior, and undetermined ToS/legal standing. This is the project's highest genuine technical and legal risk and should be scoped, staffed, and estimated as its own phase, isolated so that one broken source degrades gracefully (visible "stale" indicator) rather than breaking the whole app or, worse, silently misleading the user about their net worth.

The second major risk cluster is correctness-under-the-hood bugs that are invisible with a single user/tester but catastrophic later: money-as-float, mutable exchange-rate references that make historical reports change on re-view, Jalali/Gregorian calendar leap-year and library-boundary bugs, and missing tenant-scoping in the Django admin or Celery task bodies. All four are cheap to prevent at the schema/pattern level in an early foundation phase and expensive (or impossible) to retrofit once real data exists — this is the primary argument for a dedicated, disciplined early phase covering Docker Compose, the owner-scoped base model/manager, Decimal fields, and the Gregorian-storage Jalali-conversion pattern, before any feature work begins. Gamification, by contrast, is low technical risk but carries real product-tone risk (loss-framed streak mechanics actively alienate a solo user managing real financial stress) and has a hard data dependency on transactions/categories/goals already existing — it should be sequenced last, built deliberately non-punitive, and made fully optional.

## Key Findings

### Recommended Stack

Backend: **Django 5.2 LTS** (not 6.0 — too new for a production money app) + **Django REST Framework 3.17** (chosen over Django Ninja and GraphQL for its mature permission/queryset-scoping and filtering ecosystem, critical for per-endpoint multi-tenant enforcement) + **PostgreSQL 17.x** + **Celery 5.6** with **django-celery-beat** (DB-backed schedules, editable without redeploy). Cache/broker: **Valkey 8.1** (BSD-3-Clause, Redis-protocol-compatible fork) instead of official Redis, to avoid RSALv2/SSPL/AGPL licensing risk given the product's "many users eventually" ambition — this is a drop-in swap, no code changes needed. Object storage: **SeaweedFS** (Apache-2.0, S3-gateway, drop-in for `django-storages`) recommended over Garage (AGPL-3.0, better fit only for very small single-node VPS) and explicitly not MinIO or Zenko/CloudServer (dev/test tool only).

Frontend: **React 19 + Vite + TypeScript + MUI 9.x** (chosen over Ant Design/Chakra for RTL theming maturity) + **TanStack Query 5.x** for server state + **Zustand** for UI-only state + **React Hook Form + Zod**. **`react-multi-date-picker`** is the single date-picking library for the whole app (handles Jalali+Gregorian+ranges for free; MUI X's range picker is paid Pro-tier). Auth: **django-allauth (headless) + djangorestframework-simplejwt**, refresh token in httpOnly cookie (never localStorage). Price-fetching has no single library: `httpx`+BeautifulSoup for tgju-style scraping, `ccxt`/direct Nobitex API for crypto, `pytse-client` for TSE, `playwright` only as a JS-rendering fallback tier, all wrapped in `tenacity` retry + a hand-rolled Redis circuit breaker.

### Expected Features

**Must have (table stakes):** multi-account balances, three transaction types (income/expense/transfer — transfers must never double-count), flat categories with spend-by-category reporting, net worth aggregation in one default currency, recurring bills/installments with due-date tracking, multi-channel reminders (in-app/email/Telegram), manual transaction entry, per-account multi-currency (not forced conversion at entry), and — Iran-specific — cheque lifecycle tracking (issued/received), Jalali-default calendar with Gregorian toggle, and gold/currency/TSE asset tracking with reference pricing.

**Should have (differentiators):** the unified cross-feature view (cheques + installments + accounts + assets in one net-worth picture — genuinely rare among both Western tools like YNAB/Firefly III and Iranian apps, which silo cheques separately) is the project's actual competitive edge and is mostly a payoff of integration quality, not a new primitive. Gamification tied to real financial actions (not app-open vanity metrics) and goal progress with a projected-completion-date (v1.x extension of the prediction infrastructure) are secondary differentiators.

**Defer (v2+):** envelope/zero-based budgeting (changes the data model substantially, not requested), shared/family budgets (needs a permissions layer beyond multi-tenancy), receipt OCR (Persian-script OCR is not a solved problem — store the image, skip parsing), bank/SMS auto-import (fragile, out of scope per PROJECT.md), and any social/competitive gamification (conflicts with single-user-first privacy posture). CSV export is not explicitly scoped but is a near-term v1.x add expected of any self-hosted finance tool.

The cheque status lifecycle (pending → presented → cleared/bounced/cancelled, SAYAD ID field) is synthesized from TallyPrime and general Iranian bookkeeping sources — **flagged as needing validation against real Iranian personal-finance app screenshots (Hello, Poolaki, Parmis)** since no single canonical "personal cheque tracker" status enum was found.

### Architecture Approach

One Django app per bounded domain concept (users, accounts, ledger, cheques, recurring, assets, valuation, goals, predictions, notifications, gamification, documents), with a thin `api/` layer delegating to domain service functions so Celery tasks and viewsets share logic. The two most important structural decisions: (1) the **assets catalog is shared/unscoped** while `AssetHolding` is owner-scoped — prices fetched once serve all users, avoiding N× redundant external calls; (2) **valuation is a read-time aggregation service with no primary model**, never storing pre-converted "default currency" amounts on rows, so changing a user's default currency or an FX rate never requires a backfill. Transfers are modeled as a paired-transaction pattern (not full double-entry/general-ledger accounting — that's over-engineering for personal net worth). Cheque status uses `django-fsm-2` for transition-enforced states. Multi-tenancy is shared-schema, row-level (`owner` FK + scoped manager/queryset), explicitly not schema-per-tenant.

**Major components:**
1. `assets` + `valuation` — shared price catalog, owner-scoped holdings, currency-as-Asset FX snapshots, read-time aggregation (never synchronous external calls in the request cycle)
2. `notifications` — Event → Dispatcher → Channel Adapter fan-out (in-app/email/Telegram), built as a skeleton early so every reminder-producing feature (cheques, recurring, predictions) only ever creates a `NotificationEvent`
3. Celery queue topology — dedicated low-concurrency `pricing` queue (external rate-limit sensitive, per-worker Celery rate limits don't enforce globally), separate `notifications` queue (must not queue behind slow price fetches), `default` for everything else
4. `core`/`common` — owner-scoped base model/manager, Decimal money helpers, Gregorian↔Jalali conversion utilities, imported everywhere from day one

### Critical Pitfalls

1. **Money as float instead of Decimal** — use `DecimalField` everywhere (amounts, prices, quantities, rates); convert via `Decimal(str(x))` at every external-data ingestion boundary; never let a float touch a money calculation. Foundation-phase, expensive to retrofit.
2. **Mutable exchange-rate references break historical reports** — snapshot the rate used onto every transaction/valuation row at write time (append-only rate log); never join to a "current rate" table for historical views, or past reports silently change value when re-viewed.
3. **Jalali/Gregorian dual-calendar bugs** — Gregorian storage only, Jalali conversion at serializer/UI edges only; never use a Jalali object as a model `default=`; write leap-year (Esfand 29/30) and Nowruz-boundary round-trip tests before other date-dependent features build on top.
4. **Asset-price scraping treated as a reliable API** — tgju/TSETMC sources are unofficial scrapes with documented 403 behavior and unverified ToS standing; build a source-adapter interface with per-source health tracking and stale-price fallback from day one, and split into independent per-source Celery tasks so one broken source never blocks others.
5. **Missing tenant/user scoping leaks data across users** — the most dangerous class of bug because it produces zero visible symptoms with one real user; requires a scoped base manager, an explicit Django admin audit (admin is the most common leak vector), Celery tasks that re-validate ownership from `user_id` (never trust a bare object ID), and a two-user integration test suite written now even though there's only one real user today.

## Implications for Roadmap

Based on combined research, this should be a **fine-grained, multi-phase build**, not a small number of broad phases — the domain has several genuinely independent subsystems (ledger, cheques, recurring, assets/pricing, goals, notifications, gamification) that share only a few cross-cutting foundations (auth/multi-tenancy, Jalali/RTL, Docker Compose, notification dispatch skeleton). Suggested phase structure:

### Phase 1: Infrastructure & Multi-Tenant Foundation
**Rationale:** Every other phase depends on a reliable dev environment and on the owner-scoping pattern being correct from the first model — retrofitting either is high-cost/high-risk per Pitfalls research.
**Delivers:** Docker Compose (base + override + prod files, real health checks, cold-start tested, object-storage bootstrap automated — not a manual README step), Django project skeleton with `OwnedModel` base + scoped manager, `django-allauth` headless + SimpleJWT auth (httpOnly refresh cookie), UserSettings (default currency, locale, calendar pref), Decimal-money convention established and enforced (lint/CI check), initial two-user isolation integration test.
**Addresses:** Auth + multi-tenant data model (table stakes, foundation for everything).
**Avoids:** Pitfall 7 (tenant leaks), Pitfall 9 (Compose divergence/startup races), Pitfall 1 (float money).

### Phase 2: Jalali/Gregorian Calendar & Bilingual/RTL Foundation
**Rationale:** Cross-cutting and touches every date-bearing/text-bearing model going forward; research explicitly warns against retrofitting this after other features exist ("near-total rewrite" if physical CSS/native date handling ships first).
**Delivers:** `jdatetime`-based backend conversion utilities, Gregorian-only DB convention enforced, `react-multi-date-picker` integrated as the single date-input component, `react-i18next` + MUI RTL (`stylis-plugin-rtl`) wired with CSS logical properties as the default convention, round-trip leap-year/Nowruz test coverage.
**Uses:** `jdatetime`, `react-multi-date-picker`, `react-i18next`, `django-modeltranslation`.
**Implements:** `core`/`common` date-conversion utilities (Architecture).

### Phase 3: Accounts, Categories & Core Ledger (Transactions/Transfers)
**Rationale:** Hard dependency chain — everything downstream (cheques, recurring, predictions, goals, net worth) needs a working accounts+transactions core; this is "the core daily-use loop" per Features research.
**Delivers:** Account model + balance derivation, Category tree, Transaction + paired-Transaction Transfer pattern (atomic, excluded from category-spend reporting), spend-by-category reporting, manual entry UX.
**Addresses:** Multiple accounts, transactions, categories, transfers, spend-by-category (all table stakes).
**Avoids:** Pitfall 1 (Decimal enforced here in practice), general-ledger over-engineering anti-pattern.

### Phase 4: Notification Dispatcher Skeleton
**Rationale:** Architecture research explicitly recommends building this skeleton early, before Cheques/Recurring exist, so every subsequent reminder-producing feature only ever adds "create a NotificationEvent."
**Delivers:** `NotificationEvent` model, `dispatch_notification` Celery task, channel adapter interface (in-app/email/Telegram stubs), `NotificationPreference`.
**Implements:** Event → Dispatcher → Channel Adapter pattern (Architecture).
**Avoids:** Pitfall — duplicating "who to notify and how" per channel (Anti-Pattern 5).

### Phase 5: Cheques & Recurring Bills/Installments
**Rationale:** Can be built in parallel with each other (both depend only on Accounts+Categories from Phase 3), but should land after a working transactions flow so FSM/reminder patterns aren't validated against a moving core. Iranian-context table stakes.
**Delivers:** Cheque model with `django-fsm-2` status lifecycle (pending/presented/cleared/bounced/cancelled, SAYAD ID field), RecurringItem model + materialization task, both wired to the Phase 4 notification dispatcher with configurable lead-time reminders.
**Addresses:** Cheque tracking, recurring bills/installments, multi-channel reminders (table stakes).
**Research flag:** validate the cheque status enum against real Iranian personal-finance app UIs before finalizing the field/status model.

### Phase 6: Asset Tracking & Price-Fetching (High-Risk, Isolated Phase)
**Rationale:** Both Pitfalls and Architecture research independently insist this be its own phase specifically because of scraping fragility, ToS uncertainty, and the need for graceful degradation as an explicit acceptance criterion — not bundled into general asset CRUD.
**Delivers:** Shared/unscoped Asset catalog + owner-scoped AssetHolding + append-only AssetPriceSnapshot, per-asset-class PriceProvider adapters (tgju-style scrape, ccxt/Nobitex crypto, pytse-client TSE) each with independent Celery Beat schedule, `tenacity` retry, Redis-backed circuit breaker, stale-price UI indicator, currency-as-Asset FX handling, manual valuations for real estate/vehicles, dedicated `pricing` Celery queue with low concurrency.
**Addresses:** Asset tracking with live pricing, multi-currency net worth (table stakes, HIGH implementation cost per Features prioritization).
**Avoids:** Pitfall 5 (scraping fragility), Pitfall 6 (idempotency/retry storms), Pitfall 2 (mutable exchange rates), Anti-Pattern 3 (synchronous external calls in request cycle), Anti-Pattern 4 (storing pre-converted amounts).
**Research flag:** highest-priority candidate for `/gsd-research-phase` — confirm CCXT/Nobitex compatibility, current tgju/TSE library maintenance status, and explicitly review ToS/legal standing of scraping tgju.org/TSETMC before implementation.

### Phase 7: Net Worth Aggregation & Valuation
**Rationale:** Requires both Accounts (Phase 3) and Assets (Phase 6) plus the default-currency setting; this is the payoff phase that unifies the ledger and asset tracks.
**Delivers:** `valuation` service (read-time aggregation, no primary model), net worth view, default-currency conversion across accounts/assets.
**Implements:** Valuation-as-service pattern (Architecture) — the project's core differentiator ("single, trustworthy picture").

### Phase 8: Goals & Next-Month Spend Prediction
**Rationale:** Goals require Valuation (Phase 7) to be meaningful (linked-balance pattern, not manual-target); predictions require real transaction history from Phase 3, though output stays low-value until months of data accumulate — build the mechanism now to start collecting a baseline.
**Delivers:** Goal + GoalLink models with linked-balance progress derivation, rolling-average/trend prediction per category with recurring-item awareness, nightly recompute batch.
**Addresses:** Goals linked to accounts/assets, next-month spend prediction (table stakes).

### Phase 9: Gamification (Sequenced Last)
**Rationale:** Both Features and Pitfalls research independently converge on this being a late-phase, additive-only feature — it has no independent data of its own and is entirely a feedback layer over Transactions/Categories/Goals; building it earlier produces meaningless rewards.
**Delivers:** Streak tracking (pause not zero-out on missed days), budget-discipline badges, engagement badges — tied strictly to real financial actions, non-loss-framed copy, fully dismissible/opt-out.
**Addresses:** Gamified feedback (table stakes per PROJECT.md, but explicitly last in build order).
**Avoids:** Pitfall 10 (punitive/loss-framed mechanics alienating a solo user) — requires explicit product-tone review against a "no shame language" checklist before release.
**Research flag:** tone/UX risk, not technical risk — treat the "no loss-framing" checklist as an acceptance criterion, not a research question.

### Phase Ordering Rationale

- Foundation (auth/multi-tenancy, Decimal, Compose) and Calendar/RTL both come before any feature work because both are cross-cutting and Pitfalls research explicitly calls retrofitting either "expensive to impossible" once real data/components exist.
- Accounts → Transactions → (Cheques/Recurring in parallel) → Assets (independent track) → Valuation → Goals/Predictions → Gamification mirrors the hard dependency graph in Architecture research almost exactly; Assets and the Ledger track are independent of each other until they converge at Valuation, so they could in principle be parallelized by a larger team, but for a solo/small build the safer sequence is Ledger-first (lower external-dependency risk) then Assets (isolated specifically to contain its fragility).
- The Notification dispatcher is deliberately pulled forward (Phase 4, before Cheques/Recurring) per Architecture's explicit recommendation, so no reminder-producing feature ever needs to touch delivery mechanics directly.
- Gamification is last in every one of the four research documents independently (Features dependency graph, Architecture build-order graph, Pitfalls phase mapping) — this is the strongest cross-document consensus in the entire research set.

### Research Flags

Needs deeper research during planning (`/gsd-research-phase`):
- **Phase 6 (Asset Tracking & Price-Fetching):** highest priority — verify CCXT/Nobitex coverage, confirm current maintenance status of `pytse-client` vs. `finpy-tse`, and resolve the tgju.org/TSETMC scraping ToS/legal question before committing to the approach at multi-user scale.
- **Phase 5 (Cheques):** moderate — validate the synthesized status enum (pending/presented/cleared/bounced/cancelled + SAYAD ID) against real Iranian personal-finance app screenshots; no canonical source confirms this exact model.
- **Phase 9 (Gamification):** low technical risk but flag for a product-tone review pass rather than technical research — the mechanics (streaks/badges) are well-documented, but the "avoid punitive framing for a solo user" guidance needs deliberate design review, not further research.

Phases with standard, well-documented patterns (skip research-phase):
- **Phase 1 (Infrastructure/Auth/Multi-tenancy):** Django+DRF+Celery+Docker Compose+row-level scoping is extremely well-trodden; HIGH confidence throughout.
- **Phase 3 (Ledger/Transactions):** paired-transaction transfer pattern and Decimal money handling are standard, well-documented Django practices.
- **Phase 4 (Notification Dispatcher):** event→dispatcher→adapter fan-out is a well-established general pattern, even though no single named Django package implements it verbatim.
- **Phase 7 (Valuation):** read-time aggregation service pattern is a direct, low-risk consequence of the shared-catalog/no-precomputed-amounts decisions already validated in architecture research.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH for core (Django/DRF/Postgres/Celery/MUI/TanStack Query, Redis-vs-Valkey licensing); MEDIUM for Iran-specific scraping libraries and object-storage comparisons (smaller communities, WebSearch-synthesized) |
| Features | MEDIUM-HIGH — table stakes verified against multiple shipped products (Firefly III, YNAB, Actual); Iranian-specific items (cheque status model, gamification engagement stats) rest on industry blogs/app-directory descriptions rather than direct product testing or peer-reviewed studies |
| Architecture | MEDIUM-HIGH — core patterns (shared-schema multi-tenancy, paired-transaction transfers, valuation-as-service, notification dispatcher) verified against Django ecosystem tooling and official docs; the notification dispatcher shape and per-source Celery queue topology are reasoned synthesis rather than a single canonical reference |
| Pitfalls | MEDIUM-HIGH — money/Celery/Django-multi-tenancy/RTL/Compose pitfalls are HIGH (well-documented, cross-verified); Iran-specific data-source legal/ToS risk and gamification psychology are explicitly flagged MEDIUM/LOW by the pitfalls research itself |

**Overall confidence:** MEDIUM-HIGH

### Gaps to Address

- **Iran price-source legal/ToS risk (Pitfall 5, LOW confidence specifically on the legal question):** no authoritative ToS text for tgju.org or TSETMC was reviewed in this research pass. This must be directly verified — ideally by a native-Persian-reading legal or ToS review — before Phase 6 relies on scraping in any way exposed beyond personal/single-user use, since the multi-tenant future changes the risk calculus (scraping on behalf of many users vs. one).
- **CCXT/Nobitex compatibility (STACK.md, unconfirmed):** verify at Phase 6 implementation time whether CCXT has usable Nobitex support, or plan to call Nobitex's documented REST API directly from the start.
- **TSE library maintenance freshness (`pytse-client` vs `finpy-tse`):** both are small community projects; re-check release activity immediately before Phase 6 starts, not based on this research's snapshot.
- **Cheque status enum validation:** the lifecycle model (pending/presented/cleared/bounced/cancelled + SAYAD ID) is a synthesis, not a confirmed canonical source — validate against 1-2 real Iranian personal-finance apps (Hello, Poolaki, Parmis) during Phase 5 design.
- **Gamification tone in a Persian/Iranian cultural context specifically:** the "avoid loss-framing" guidance is general fintech-gamification critique, not Iran-specific or Persian-language-specific research — worth a lightweight sanity check against how Iranian consumer apps handle streak/badge tone, if time allows, though the general principle (non-punitive, real-action-tied, dismissible) is unlikely to be culturally inverted.
- **Object storage choice (SeaweedFS vs. Garage) resource footprint on the actual deployment target:** STACK.md recommends SeaweedFS as primary but flags Garage as the better fit for a small single-node VPS — confirm actual deployment hardware before Phase 1 locks this in, since STACK's own "variant" guidance depends on it.

## Sources

### Primary (HIGH confidence)
- PyPI JSON API — direct version verification for djangorestframework, celery, django-storages, django-jalali, django-allauth, django-ninja, jdatetime, playwright, psycopg
- npm registry JSON API — direct version verification for @mui/material, react, @tanstack/react-query, react-i18next, react-multi-date-picker, date-fns-jalali, i18next
- djangoproject.com/weblog (Django 6.0 release, 5.2 LTS support window)
- django-rest-framework.org/community/3.16-announcement
- mui.com/material-ui/customization/right-to-left, mui.com/x/react-date-pickers (official RTL/calendar-system/pricing-tier docs)
- Central Bank of Iran (cbi.ir) — SAYAD cheque inquiry system, official regulator source
- TallyPrime official docs — post-dated cheque management module
- Firefly III official docs — account types, feature set
- Actual Budget official blog — Actual vs. YNAB comparison
- Monarch Money help docs — linked-balance goal-tracking pattern
- django-fsm-2, django-ledger, django-jacc GitHub repos — state-machine and accounting-pattern references
- Docker Compose official multi-file merge behavior

### Secondary (MEDIUM confidence)
- redis.io/blog/what-is-valkey + multiple 2026 Redis-vs-Valkey comparison posts — license history and compatibility
- pistack.xyz, rilavek.com, ossalt.com — Garage vs. SeaweedFS self-hosted storage comparisons
- Netguru Fintech Gamification Guide, 11:FS gamification critique, Trophy/NerdSip gamification-backfire posts
- github.com/Glyphack/pytse-client, github.com/ARahimiQuant/finpy-tse — TSE library maintenance status
- apidocs.nobitex.ir — official Nobitex API existence (CCXT coverage unconfirmed)
- GitGuardian/Vinta Software — Celery idempotency and retry-storm patterns
- Multi-Tenant SaaS with Django (Medium/Viget) — isolation strategy comparisons
- Better-i18n.com, LeanCode, dev.to RTL/bidi guides

### Tertiary (LOW confidence, needs validation)
- TGJU/TSETMC community scraper libraries (tgju-api, tgju-crawl, tsetmc-api, tse-client) — small unofficial projects, markup/endpoint stability not guaranteed
- Iranian personal-finance app descriptions (Parmis, Neou, Hello, Poolaki) — app-directory/blog descriptions, not direct product testing; cheque status enum needs validation against these
- Iran price-source ToS/legal standing — no authoritative source reviewed, flagged as an open item requiring direct verification

---
*Research completed: 2026-07-10*
*Ready for roadmap: yes*
