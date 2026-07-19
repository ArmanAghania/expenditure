# Expenditure — Bilingual Personal Finance Tracker

## What This Is

A bilingual (Persian/English) personal finance and expense tracking web application, built to production quality for a single user today but architected as a proper multi-user, multi-tenant app from day one. **As of v1.0 it is feature-complete for the initial MVP:** it tracks accounts and balances, income sources, transactions/transfers with spend-by-category reporting, recurring bills and loan installments with due-date reminders (in-app/email/Telegram), Iranian post-dated cheques (issued and received), receipt/document attachments in self-hosted object storage, assets with live pricing (gold, currency, crypto, Iran stock market/بورس) and manually-valued assets, a unified net-worth picture with historical trend and CSV export, savings goals linked to real balances with auto-derived progress, next-month per-category spend prediction with predicted-vs-actual, and a non-punitive, fully-optional gamification layer (streaks, budget-discipline and engagement badges/points) — all in the language and calendar system (Jalali/Gregorian) the user thinks in.

## Core Value

Give the user a single, trustworthy picture of "how much money do I actually have and where is it going" across accounts, cheques, installments, and assets — in the language and calendar system (Jalali/Gregorian) they think in.

*(Verified at v1.0: shipping all 12 phases confirmed this is the right ONE thing — the net-worth aggregation (Phase 10) is the literal embodiment of "how much do I have", and every later feature (goals, prediction, gamification) reinforces "where is it going" without diluting it.)*

## Requirements

### Validated (all shipped in v1.0 — 51/51 v1 requirements)

- ✓ **Infrastructure & multi-tenant auth** (INFRA-01, AUTH-01..05) — v1.0 (Phase 1): cold-start Docker Compose stack (Django/React/PostgreSQL/Valkey/Celery/SeaweedFS); signup+email-verify, login/logout, password reset, and full cross-user isolation via the `OwnedModel`/`.for_user()` pattern.
- ✓ **Locale, calendar & RTL** (LOCALE-01..04) — v1.0 (Phase 2): Persian/English toggle, MUI RTL theme switching, Jalali-default/Gregorian-toggle dates (`jdatetime`, leap-year/Nowruz-verified), config-driven default currency.
- ✓ **Accounts & categories** (ACCT-01..03, TXN-04) — v1.0 (Phase 3): multi-account with per-account currency, current balance, edit/archive, category management.
- ✓ **Transactions, transfers, income & reporting** (TXN-01/02/03/05/06, INCOME-01/02) — v1.0 (Phase 4): expenses/income/atomic transfers, named income sources, spend-by-category reporting (per-currency, never blended), date/account/category/amount filtering.
- ✓ **Notification dispatcher** (NOTIF-01..04) — v1.0 (Phase 5): one reusable Event→Dispatcher→Channel pipeline (in-app/email/Telegram), idempotent, preference-configurable — live three-channel human-verified.
- ✓ **Cheques & recurring bills/installments** (RECUR-01/02, CHEQ-01..04) — v1.0 (Phase 6): 4-state cheque FSM, recurring items + occurrences, Jalali-month cadence, due-date reminders through the shared pipeline.
- ✓ **Document attachments** (DOCS-01/02) — v1.0 (Phase 7): receipt/image upload attached to transactions/cheques, stored in SeaweedFS via short-lived presigned URLs; content-sniffed validation, HEIC→JPEG.
- ✓ **Asset foundation** (ASSET-02/05/06) — v1.0 (Phase 8): manual-valued assets + currency holdings on a shared catalog with the reusable stale-price indicator.
- ✓ **Live market pricing** (ASSET-01/03/04) — v1.0 (Phase 9): gold/crypto/TSE holdings with independent per-source Celery refresh and graceful per-source degradation.
- ✓ **Net worth, valuation & export** (NETW-01/02, EXPORT-01) — v1.0 (Phase 10): unified net worth in default currency, on-demand historical trend (byte-stable across rate refreshes), CSV/ZIP export.
- ✓ **Goals & spend prediction** (GOAL-01/02/03, PRED-01/02) — v1.0 (Phase 11): balance-linked savings goals with auto-derived progress; immutable monthly per-category prediction snapshot with predicted-vs-actual.
- ✓ **Gamification** (GAME-01..04) — v1.0 (Phase 12): non-punitive streaks, budget-discipline + engagement badges/points, fully dismissible; all tied to real financial actions, no social/leaderboards.

### Active (v1.1 candidates — not yet committed)

*(Deferred ideas surfaced during v1.0; none blocking. Promote via `/gsd-new-milestone`.)*
- [ ] Full-data export — extend the CSV ZIP beyond accounts/transactions/cheques/assets to recurring items, goals, categories, income sources.
- [ ] Seasonality-aware / statistical spend forecasting (the v1 rolling-average step was deliberately structured to be swappable).
- [ ] Projected-completion-date / on-track-behind goal pace (REFINE-03 — explicitly deferred from Phase 11).
- [ ] Gamification levels/tiers (deferred as over-engineering for the single-user MVP; revisit if engagement novelty fades).
- [ ] Bank statement/SMS parsing for transaction import (still out of scope for now — see below).

### Out of Scope

- Automatic bank statement/SMS parsing for transaction import — v1 is manual entry only; revisit once the manual flow has real usage history.
- Payments/subscription billing for other users — architecture is multi-user-capable, but monetization/onboarding is not a near-term concern.
- Native mobile apps — responsive web only.
- **Social/competitive gamification** (leaderboards, friend comparisons) — confirmed permanently out during Phase 12: conflicts with the single-user-first, private-by-default philosophy; the research also shows self-referential streaks/badges drive retention, not social comparison.
- **User-set category budgets** — considered during Phase 12; "under budget" reuses the Phase-11 prediction instead. A real budget feature would be its own capability/phase.

## Context

- **Shipped v1.0 (2026-07-19):** all 12 phases, ~23.7k LOC (≈8.7k Python backend, ≈15k TypeScript/React frontend), 1,144 automated tests (616 backend + 528 frontend), across ~9 days and 102 execution plans.
- **Final stack:** Django + DRF + React + PostgreSQL + **Valkey** (Redis-compatible, avoids Redis Ltd. relicensing) + Celery (worker + beat) + **SeaweedFS** (Apache-2.0 S3 gateway, not MinIO), all via Docker Compose. `@mui/material` + `@mui/x-charts` frontend.
- User is the primary and (for now) only user, in an Iranian financial context — cheques (چک), Jalali calendar, gold/currency/TSE assets, Telegram-bot notifications are standard expectations, not edge cases.
- **Known deferred/tech-debt at close** (see `.planning/v1.0-MILESTONE-AUDIT.md`): 4 human-UAT items (live beats + browser/RTL visual passes; automated-green), an ops action to **rotate the Telegram bot token** that leaked into pre-fix worker logs, a `notifications/test_polling` ordering flake, and two non-blocking Nyquist-coverage gaps (Phase 3 no VALIDATION.md, Phase 7 non-compliant).
- Live pricing depends on third-party APIs/scraping of varying reliability — handled via per-source Celery refresh + stale-price fallback (never hard failure).

## Constraints

- **Tech stack**: Django + React + PostgreSQL + Valkey + Celery + SeaweedFS, all via Docker Compose — fixed by user request. (Redis→Valkey and object-store→SeaweedFS settled during v1.0.)
- **Locale**: Persian (RTL) + English (LTR) UI and Jalali/Gregorian calendar from the start — not a bolt-on.
- **Data model**: multi-tenant/multi-user capable from the outset even with one user today.
- **External data**: live asset pricing must degrade gracefully (stale-price fallback), never hard-fail.
- **Money**: `DecimalField` everywhere, never float; exchange rates snapshotted at write time; points/streaks are plain integers (not money).
- **Dates**: stored Gregorian; Jalali conversion only at the API/UI boundary; "today" is Asia/Tehran consistently across all periodic compute.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Build multi-user-capable auth/data model though only one user exists now | Shippable to many users eventually | ✓ Good — `OwnedModel`/`.for_user()` proven end-to-end; held across all 12 phases incl. goals/predictions/gamification (two-user isolation suites green) |
| Manual transaction entry only for v1 | SMS/statement parsing is fragile; ship a solid manual flow first | ✓ Good — v1.0 (Phase 4); import stays a v1.1+ candidate |
| Jalali calendar primary in Persian, Gregorian toggle | Matches how the user thinks about dates | ✓ Good — `jdatetime` conversion, per-account setting; Asia/Tehran "today" reused across cheques/recurring/predictions/gamification |
| Goals link to specific accounts/assets, not abstract targets | Progress derived from real balances | ✓ Good — v1.0 (Phase 11) `goal_progress` composes linked legs through the shared valuation, no divergent copy |
| Prediction starts rolling-average/trend, statistical model deferred | No usage history yet for a seasonal model | ✓ Good — v1.0 (Phase 11); averaging step structured to be swappable (v1.1 candidate) |
| Object storage: SeaweedFS (not MinIO) | User preference; Apache-2.0 S3 gateway | ✓ Good — live-verified in Docker Compose |
| Redis role fulfilled by Valkey | Redis Ltd. relicensing conflicts with the production goal | ✓ Good — cache/broker live-verified, zero code changes |
| On-demand net worth + immutable snapshots (no write-time NetWorthSnapshot) | One aggregator for current+historical; byte-stable history | ✓ Good — v1.0 (Phase 10) reconstruction byte-stable across rate refreshes |
| Gamification: non-punitive, self-referential, tied to real actions; no social, no game economy | Research + single-user-private philosophy | ✓ Good — v1.0 (Phase 12) streaks pause (never shame), fully optional, badges tied to real events; reuses prediction/goal services |
| DRF is snake_case with no camelizing renderer | Simplicity | ⚠️ Revisit — a FE camelCase lookup-key mismatch (badge family) slipped past unit tests in Phase 12 (caught at verification, fixed). A camelize boundary is a v1.1 hardening candidate. |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-07-19 after v1.0 milestone (all 12 phases shipped)*
