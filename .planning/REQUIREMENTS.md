# Requirements: Expenditure — Bilingual Personal Finance Tracker

**Defined:** 2026-07-10
**Core Value:** Give the user a single, trustworthy picture of "how much money do I actually have and where is it going" across accounts, cheques, installments, and assets — in the language and calendar system (Jalali/Gregorian) they think in.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Authentication & Multi-Tenancy

- [ ] **AUTH-01**: User can sign up with email and password
- [ ] **AUTH-02**: User can log in and stay logged in across sessions
- [ ] **AUTH-03**: User can log out
- [ ] **AUTH-04**: User can reset password via email
- [ ] **AUTH-05**: System fully isolates each user's data (multi-tenant capable), even though only one real user exists today

### Locale & Currency

- [ ] **LOCALE-01**: User can switch the UI language between Persian and English
- [ ] **LOCALE-02**: UI renders correctly right-to-left in Persian and left-to-right in English
- [ ] **LOCALE-03**: Dates display in Jalali calendar by default in Persian locale and Gregorian in English locale, with a manual toggle between the two
- [ ] **LOCALE-04**: User can set a default currency in settings, used for all aggregate calculations (income, spend, net worth) across multi-currency accounts/assets

### Accounts

- [ ] **ACCT-01**: User can create multiple accounts (bank, cash, etc.), each with its own currency
- [ ] **ACCT-02**: User can view the current balance of each account
- [ ] **ACCT-03**: User can edit or archive an account

### Transactions & Categories

- [ ] **TXN-01**: User can manually record an expense transaction against an account and category
- [ ] **TXN-02**: User can manually record an income transaction against an account and category
- [ ] **TXN-03**: User can transfer money between two of their own accounts without it being counted as income or expense
- [ ] **TXN-04**: User can create and manage categories for transactions
- [ ] **TXN-05**: User can view spend-by-category reports, per account and overall
- [ ] **TXN-06**: User can search/filter transactions by date range, account, category, and amount

### Income Sources

- [ ] **INCOME-01**: User can define income sources (jobs/clients)
- [ ] **INCOME-02**: User can log income received from a specific source, linked to an account

### Recurring Bills & Installments

- [ ] **RECUR-01**: User can define a recurring monthly expense or loan installment with amount, cadence, and due date
- [ ] **RECUR-02**: System tracks each recurring item's status each period (paid/unpaid/overdue)

### Notifications

- [ ] **NOTIF-01**: User receives an in-app notification for upcoming bill, installment, or cheque due dates
- [ ] **NOTIF-02**: User receives an email notification for the same events
- [ ] **NOTIF-03**: User receives a Telegram bot notification for the same events
- [ ] **NOTIF-04**: User can configure notification preferences (which channels, how much lead time)

### Cheques

- [ ] **CHEQ-01**: User can record a cheque they've issued (payee, amount, due date, linked account)
- [ ] **CHEQ-02**: User can record a cheque they've received (payer, amount, due date)
- [ ] **CHEQ-03**: User can track a cheque's status (pending, cashed, bounced, cancelled)
- [ ] **CHEQ-04**: User is reminded of upcoming cheque due dates via the shared notification system

### Assets & Live Pricing

- [ ] **ASSET-01**: User can track gold holdings with periodically-refreshed reference pricing
- [ ] **ASSET-02**: User can track foreign currency holdings with periodically-refreshed exchange rates
- [ ] **ASSET-03**: User can track crypto holdings with periodically-refreshed pricing
- [ ] **ASSET-04**: User can track Iran stock market (بورس) holdings with periodically-refreshed pricing
- [ ] **ASSET-05**: User can track manually-valued assets (real estate, vehicles) with user-updated valuations
- [ ] **ASSET-06**: System shows a visible "stale" indicator when a price source is unavailable, instead of failing silently or breaking

### Net Worth & Valuation

- [ ] **NETW-01**: User can view total net worth across all accounts and assets, converted to their default currency
- [ ] **NETW-02**: User can view a historical net worth trend over time

### Goals

- [ ] **GOAL-01**: User can create a savings goal with a target amount and deadline
- [ ] **GOAL-02**: User can link a goal to one or more specific accounts/assets
- [ ] **GOAL-03**: User can view progress toward a goal, derived automatically from linked account/asset balances

### Spend Prediction

- [ ] **PRED-01**: System predicts next month's spending per category, based on recent transaction history and known recurring items
- [ ] **PRED-02**: User can view predicted vs. actual spend per category

### Gamification

- [ ] **GAME-01**: User sees a streak counter for consecutive days with at least one logged transaction
- [ ] **GAME-02**: User earns badges/points for staying under category budgets
- [ ] **GAME-03**: User earns badges for general engagement (goal milestones, reconciling accounts, etc.)
- [ ] **GAME-04**: Gamification mechanics are non-punitive (e.g. streaks pause rather than harshly reset) and fully dismissible/optional

### Documents & Storage

- [ ] **DOCS-01**: User can upload a receipt/document image and attach it to a transaction or cheque
- [ ] **DOCS-02**: Uploaded images are stored via a self-hosted S3-compatible object storage service (not MinIO) running in Docker Compose

### Data Export

- [ ] **EXPORT-01**: User can export their accounts/transactions/cheques/assets data to CSV

### Infrastructure

- [ ] **INFRA-01**: The entire stack (Django, React, PostgreSQL, Redis/Valkey, Celery, object storage) runs via a single `docker compose up` for local/self-hosted deployment

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Refinements

- **REFINE-01**: Sub-categories / category hierarchy
- **REFINE-02**: Rule-based (non-ML) auto-categorization suggestions
- **REFINE-03**: Goal projected-completion-date derived from contribution velocity
- **REFINE-04**: Configurable reminder lead-time per reminder type (beyond a basic default)

### Multi-User Collaboration

- **COLLAB-01**: Shared/family budgets or goals with multi-participant visibility

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Automatic bank statement/SMS transaction import | Iranian bank SMS formats are numerous, inconsistent, and change without notice — high fragility, high maintenance burden. Ship manual entry well first. |
| Receipt OCR / line-item extraction | Persian-script OCR on real-world receipts is not a solved problem; image storage alone (DOCS-01) already covers most practical value at near-zero complexity. |
| ML-based auto-categorization | Needs meaningful transaction volume to be accurate, is opaque when wrong, and conflicts with a manual-entry-first, single-user-at-launch product. Deferred to v2 as a deterministic rule engine instead (REFINE-02). |
| Full envelope/zero-based budgeting engine | Not requested; would change the transaction/budget data model substantially. Revisit only on explicit demand. |
| In-app bill payment / money movement | This is a tracking tool, not a payments product — actually moving money requires banking-grade compliance entirely outside scope. |
| Native mobile apps | Responsive web app covers the v1 need; native app investment (build pipelines, app store review, push infra) isn't justified pre-validation. |
| Social/competitive gamification (leaderboards, friend comparisons) | Conflicts with the single-user-first, private-by-default product philosophy. |
| Payments/subscription billing for other users | Building multi-user-capable architecture now, but monetizing/onboarding other users is not a v1 concern. |

## Traceability

Populated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| _(pending roadmap)_ | | |

**Coverage:**
- v1 requirements: 42 total
- Mapped to phases: 0
- Unmapped: 42 ⚠️ (pending roadmap creation)

---
*Requirements defined: 2026-07-10*
*Last updated: 2026-07-10 after initial definition*
