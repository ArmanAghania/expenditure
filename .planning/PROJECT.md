# Expenditure — Bilingual Personal Finance Tracker

## What This Is

A bilingual (Persian/English) personal finance and expense tracking web application, built to production quality for a single user today but architected as a proper multi-user, multi-tenant app from day one. It tracks accounts and balances, income sources, recurring bills and loan installments, Iranian post-dated cheques (issued and received), assets with live pricing (gold, currency, crypto, Iran stock market/بورس, plus manually-valued assets like real estate/cars), savings goals linked to specific accounts, next-month spending predictions per category, and gamifies consistent app usage.

## Core Value

Give the user a single, trustworthy picture of "how much money do I actually have and where is it going" across accounts, cheques, installments, and assets — in the language and calendar system (Jalali/Gregorian) they think in.

## Requirements

### Validated

- ✓ User can create an account and log in (multi-user capable, single user for now) — Phase 1 (AUTH-01..05): signup with required email verification, login/logout, password reset, and full cross-user data isolation all live-verified against a real Docker Compose stack (12/12 tests, independently re-run by a separate verifier agent).
- ✓ Entire stack runs via `docker compose up` for local/self-hosted deployment (Django, React, PostgreSQL, Redis, Celery, object storage service) — Phase 1 (INFRA-01): cold-start proof (`scripts/verify_cold_start.sh`) genuinely reaches all-healthy from a `down -v` state; Redis fulfilled by Valkey (protocol-compatible, avoids Redis Ltd.'s relicensing), object storage by SeaweedFS (not MinIO, per original request).
- ✓ UI fully supports Persian and English, including RTL layout — Phase 2 (LOCALE-01/02): header-based language toggle usable pre- and post-login, dynamic MUI RTL theme switching (emotion cache + `@mui/stylis-plugin-rtl`) with `document.dir`/`lang` kept in lockstep, live-verified via a real Playwright browser pass plus component tests.
- ✓ Dates display in Jalali calendar by default when locale is Persian, with a toggle to Gregorian (and vice versa for English locale) — Phase 2 (LOCALE-03): backend `jdatetime`-based Gregorian↔Jalali conversion utility with live-confirmed leap-year/Nowruz-boundary round-trip tests; strict per-account `UserSettings.calendar_pref` setting.
- ✓ User can set a default currency (in settings) used for aggregate calculations (income, spending, net worth) across accounts/assets in other currencies — Phase 2 (LOCALE-04): curated IRR/USD/EUR/gold picker, config-driven not hardcoded, persisted via `UserSettings.default_currency`.

### Active

- [ ] User can create multiple accounts (bank, cash, etc.) and track balances per account
- [ ] User can record transactions (income/expense) against a specific account, manually entered
- [ ] User can categorize transactions and see spend by category per account and overall
- [ ] User can track income sources (jobs/clients) and log income received from each
- [ ] User can define recurring monthly expenses and loan installments with due dates and amounts
- [ ] User gets reminded of upcoming installments/bills/cheque due dates via in-app notification, email, and Telegram bot
- [ ] System predicts next month's spending per category (v1: rolling average/trend of recent months adjusted for known recurring items; documented path toward seasonality-aware forecasting as more history accumulates)
- [ ] User can track cheques they've issued (payee, amount, due date, status: pending/cashed/bounced)
- [ ] User can track cheques they've received (payer, amount, due date, status)
- [ ] User can track assets: gold, foreign currency, crypto, Iran stock market (بورس) holdings with live/periodically-refreshed prices via APIs or scraping
- [ ] User can track manually-valued assets (real estate, vehicles) with user-updated valuations
- [ ] User can create savings goals linked to one or more specific accounts/assets and see progress toward the target
- [ ] User gets gamified feedback on consistency: daily logging streaks, budget-discipline badges/points (staying under category budgets, hitting goals), and general engagement badges
- [ ] User can upload receipt/document images (e.g. against transactions or cheques) stored via a self-hosted S3-compatible object store (not MinIO) running in Docker Compose

### Out of Scope

- Automatic bank statement/SMS parsing for transaction import — v1 is manual entry only; revisit once manual flow is solid
- Payments/subscription billing for other users — building multi-user-capable architecture now, but monetization/onboarding others is not a v1 concern
- Native mobile apps — web app (responsive) only for v1

## Context

- User is the primary and (for now) only user of the app, based in an Iranian financial context — cheques (چک), Jalali calendar, gold/currency/TSE asset tracking, and Telegram-bot notifications are all standard expectations there, not edge cases.
- Requested stack is fixed: Django (backend/API), React (frontend), PostgreSQL (primary DB), Redis (cache/broker), Celery (background jobs — price refresh, predictions, reminders), and a self-hosted S3-compatible object storage service running in Docker Compose (explicitly not MinIO — candidate alternatives like Garage or SeaweedFS to be evaluated in stack research).
- Live/periodic pricing needs multiple sources: gold/currency (e.g. tgju.org-style references), crypto exchange APIs, and Iran stock market (بورس) data — some of these may require scraping rather than clean APIs; this is a known technical risk to research.
- Prediction is expected to start simple (recent-month rolling average, recurring-item aware) and grow toward statistical/seasonality-aware forecasting later — there isn't yet enough transaction history for a seasonal model to be meaningful at launch.
- Goals are linked to specific accounts/assets rather than being abstract targets, so goal progress is derived from real account/asset balances.

## Constraints

- **Tech stack**: Django + React + PostgreSQL + Redis + Celery + self-hosted S3-compatible storage (not MinIO), all via Docker Compose — fixed by user request, not open for reconsideration.
- **Locale**: Must support Persian (RTL) and English (LTR) UI, and Jalali/Gregorian calendar display, from the start — not a bolt-on later.
- **Data model**: Must be multi-tenant/multi-user capable from the outset even though only one user exists today — avoid single-user shortcuts that would require a rewrite to add real auth/isolation later.
- **External data**: Live asset pricing depends on third-party APIs/scraping of varying reliability (especially Iran-specific sources) — needs graceful degradation (stale-price fallback) rather than hard failures.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Build multi-user-capable auth/data model even though only one user exists now | User explicitly wants this shippable to production for many users eventually | ✓ Good — Phase 1's `OwnedModel`/`OwnedQuerySet`/`OwnedModelViewSet` pattern proven end-to-end with real cross-user isolation tests |
| Manual transaction entry only for v1 | Bank SMS/statement parsing is high complexity/fragility; ship a solid manual flow first | — Pending (Phase 4) |
| Jalali calendar primary in Persian locale, with Gregorian toggle | Matches how the user actually thinks about dates in Iranian financial context | ✓ Good — Phase 2's `jdatetime`-based conversion utility live-verified with leap-year/Nowruz round-trip tests; strict per-account setting, not per-session |
| Goals link to specific accounts/assets rather than abstract targets | Makes goal progress concretely derived from real balances | — Pending (Phase 11) |
| Prediction starts as rolling-average/trend, statistical model deferred | No usage history yet to support a meaningful seasonal model | — Pending (Phase 11) |
| Object storage: self-hosted S3-compatible service in Docker Compose, explicitly not MinIO | User preference; exact provider (e.g. Garage, SeaweedFS) to be settled during stack research | ✓ Good — settled on SeaweedFS (Apache-2.0, S3-gateway); live-verified working in Phase 1's Docker Compose stack |
| Redis role fulfilled by Valkey, not Redis | Redis Ltd.'s 2024 relicensing (RSALv2/SSPL) conflicts with the "many users eventually" production goal; Valkey is a protocol-compatible drop-in fork | ✓ Good — Phase 1's cache/Celery broker live-verified working against `valkey/valkey` with zero code changes needed |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-07-12 after Phase 2 (Locale, Calendar & RTL Foundation) completion*
