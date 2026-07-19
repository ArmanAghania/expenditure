# Requirements: Expenditure — Bilingual Personal Finance Tracker

**Defined:** 2026-07-10
**Core Value:** Give the user a single, trustworthy picture of "how much money do I actually have and where is it going" across accounts, cheques, installments, and assets — in the language and calendar system (Jalali/Gregorian) they think in.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Authentication & Multi-Tenancy

- [x] **AUTH-01**: User can sign up with email and password
- [x] **AUTH-02**: User can log in and stay logged in across sessions
- [x] **AUTH-03**: User can log out
- [x] **AUTH-04**: User can reset password via email
- [x] **AUTH-05**: System fully isolates each user's data (multi-tenant capable), even though only one real user exists today

### Locale & Currency

- [x] **LOCALE-01**: User can switch the UI language between Persian and English
- [x] **LOCALE-02**: UI renders correctly right-to-left in Persian and left-to-right in English
- [x] **LOCALE-03**: Dates display in Jalali calendar by default in Persian locale and Gregorian in English locale, with a manual toggle between the two
- [x] **LOCALE-04**: User can set a default currency in settings, used for all aggregate calculations (income, spend, net worth) across multi-currency accounts/assets

### Accounts

- [x] **ACCT-01**: User can create multiple accounts (bank, cash, etc.), each with its own currency
- [x] **ACCT-02**: User can view the current balance of each account
- [x] **ACCT-03**: User can edit or archive an account

### Transactions & Categories

- [x] **TXN-01**: User can manually record an expense transaction against an account and category
- [x] **TXN-02**: User can manually record an income transaction against an account and category
- [x] **TXN-03**: User can transfer money between two of their own accounts without it being counted as income or expense
- [x] **TXN-04**: User can create and manage categories for transactions
- [x] **TXN-05**: User can view spend-by-category reports, per account and overall
- [x] **TXN-06**: User can search/filter transactions by date range, account, category, and amount

### Income Sources

- [x] **INCOME-01**: User can define income sources (jobs/clients)
- [x] **INCOME-02**: User can log income received from a specific source, linked to an account

### Recurring Bills & Installments

- [x] **RECUR-01**: User can define a recurring monthly expense or loan installment with amount, cadence, and due date
- [x] **RECUR-02**: System tracks each recurring item's status each period (paid/unpaid/overdue)

### Notifications

- [x] **NOTIF-01**: User receives an in-app notification for upcoming bill, installment, or cheque due dates
- [x] **NOTIF-02**: User receives an email notification for the same events
- [x] **NOTIF-03**: User receives a Telegram bot notification for the same events
- [x] **NOTIF-04**: User can configure notification preferences (which channels, how much lead time)

### Cheques

- [x] **CHEQ-01**: User can record a cheque they've issued (payee, amount, due date, linked account)
- [x] **CHEQ-02**: User can record a cheque they've received (payer, amount, due date)
- [x] **CHEQ-03**: User can track a cheque's status (pending, cashed, bounced, cancelled)
- [x] **CHEQ-04**: User is reminded of upcoming cheque due dates via the shared notification system

### Assets & Live Pricing

- [x] **ASSET-01**: User can track gold holdings with periodically-refreshed reference pricing
- [x] **ASSET-02**: User can track foreign currency holdings with periodically-refreshed exchange rates
- [x] **ASSET-03**: User can track crypto holdings with periodically-refreshed pricing
- [x] **ASSET-04**: User can track Iran stock market (بورس) holdings with periodically-refreshed pricing
- [x] **ASSET-05**: User can track manually-valued assets (real estate, vehicles) with user-updated valuations
- [x] **ASSET-06**: System shows a visible "stale" indicator when a price source is unavailable, instead of failing silently or breaking

### Net Worth & Valuation

- [x] **NETW-01**: User can view total net worth across all accounts and assets, converted to their default currency
- [x] **NETW-02**: User can view a historical net worth trend over time

### Goals

- [x] **GOAL-01**: User can create a savings goal with a target amount and deadline
- [x] **GOAL-02**: User can link a goal to one or more specific accounts/assets
- [x] **GOAL-03**: User can view progress toward a goal, derived automatically from linked account/asset balances

### Spend Prediction

- [x] **PRED-01**: System predicts next month's spending per category, based on recent transaction history and known recurring items
- [x] **PRED-02**: User can view predicted vs. actual spend per category

### Gamification

- [x] **GAME-01**: User sees a streak counter for consecutive days with at least one logged transaction
- [x] **GAME-02**: User earns badges/points for staying under category budgets
- [x] **GAME-03**: User earns badges for general engagement (goal milestones, reconciling accounts, etc.)
- [x] **GAME-04**: Gamification mechanics are non-punitive (e.g. streaks pause rather than harshly reset) and fully dismissible/optional

### Documents & Storage

- [x] **DOCS-01**: User can upload a receipt/document image and attach it to a transaction or cheque
- [x] **DOCS-02**: Uploaded images are stored via a self-hosted S3-compatible object storage service (not MinIO) running in Docker Compose

### Data Export

- [x] **EXPORT-01**: User can export their accounts/transactions/cheques/assets data to CSV

### Infrastructure

- [x] **INFRA-01**: The entire stack (Django, React, PostgreSQL, Redis/Valkey, Celery, object storage) runs via a single `docker compose up` for local/self-hosted deployment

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

Populated during roadmap creation. See .planning/ROADMAP.md for full phase details (goals, success criteria, dependencies).

| Requirement | Phase | Status |
|-------------|-------|--------|
| INFRA-01 | Phase 1: Infrastructure & Multi-Tenant Foundation | Complete (Plan 01-08) |
| AUTH-01 | Phase 1: Infrastructure & Multi-Tenant Foundation | Complete (Plan 01-07) |
| AUTH-02 | Phase 1: Infrastructure & Multi-Tenant Foundation | Complete (Plan 01-07) |
| AUTH-03 | Phase 1: Infrastructure & Multi-Tenant Foundation | Complete (Plan 01-07) |
| AUTH-04 | Phase 1: Infrastructure & Multi-Tenant Foundation | Complete (Plan 01-07) |
| AUTH-05 | Phase 1: Infrastructure & Multi-Tenant Foundation | Complete (Plan 01-04) |
| LOCALE-01 | Phase 2: Locale, Calendar & RTL Foundation | Complete |
| LOCALE-02 | Phase 2: Locale, Calendar & RTL Foundation | Complete |
| LOCALE-03 | Phase 2: Locale, Calendar & RTL Foundation | Complete |
| LOCALE-04 | Phase 2: Locale, Calendar & RTL Foundation | Complete |
| ACCT-01 | Phase 3: Accounts & Categories | Complete (Plan 03-06) |
| ACCT-02 | Phase 3: Accounts & Categories | Complete (Plan 03-06) |
| ACCT-03 | Phase 3: Accounts & Categories | Complete (Plan 03-06) |
| TXN-04 | Phase 3: Accounts & Categories | Complete (Plan 03-06) |
| TXN-01 | Phase 4: Transactions, Transfers, Income & Reporting | Complete (Plan 04-10) |
| TXN-02 | Phase 4: Transactions, Transfers, Income & Reporting | Complete (Plan 04-10) |
| TXN-03 | Phase 4: Transactions, Transfers, Income & Reporting | Complete (Plan 04-10) |
| TXN-05 | Phase 4: Transactions, Transfers, Income & Reporting | Complete (Plan 04-10) |
| TXN-06 | Phase 4: Transactions, Transfers, Income & Reporting | Complete (Plan 04-10) |
| INCOME-01 | Phase 4: Transactions, Transfers, Income & Reporting | Complete (Plan 04-10) |
| INCOME-02 | Phase 4: Transactions, Transfers, Income & Reporting | Complete (Plan 04-10) |
| NOTIF-01 | Phase 5: Notification Dispatcher Skeleton | Complete (Plan 05-09) |
| NOTIF-02 | Phase 5: Notification Dispatcher Skeleton | Complete (Plan 05-09) |
| NOTIF-03 | Phase 5: Notification Dispatcher Skeleton | Complete (Plan 05-09) |
| NOTIF-04 | Phase 5: Notification Dispatcher Skeleton | Complete (Plan 05-09) |
| RECUR-01 | Phase 6: Cheques & Recurring Bills/Installments | Complete (Plan 06-12) |
| RECUR-02 | Phase 6: Cheques & Recurring Bills/Installments | Complete (Plan 06-12) |
| CHEQ-01 | Phase 6: Cheques & Recurring Bills/Installments | Complete (Plan 06-12) |
| CHEQ-02 | Phase 6: Cheques & Recurring Bills/Installments | Complete (Plan 06-12) |
| CHEQ-03 | Phase 6: Cheques & Recurring Bills/Installments | Complete (Plan 06-12) |
| CHEQ-04 | Phase 6: Cheques & Recurring Bills/Installments | Complete (Plan 06-12) |
| DOCS-01 | Phase 7: Document Attachments & Receipt Storage | Complete (Plan 07-08) |
| DOCS-02 | Phase 7: Document Attachments & Receipt Storage | Complete (Plan 07-08) |
| ASSET-02 | Phase 8: Asset Foundation — Manual Valuation & Currency Holdings | Complete (Plan 08-08) |
| ASSET-05 | Phase 8: Asset Foundation — Manual Valuation & Currency Holdings | Complete (Plan 08-08) |
| ASSET-06 | Phase 8: Asset Foundation — Manual Valuation & Currency Holdings | Complete (Plan 08-08) |
| ASSET-01 | Phase 9: Live Market Pricing — Gold, Crypto & TSE | Complete (Plan 09-08) |
| ASSET-03 | Phase 9: Live Market Pricing — Gold, Crypto & TSE | Complete (Plan 09-08) |
| ASSET-04 | Phase 9: Live Market Pricing — Gold, Crypto & TSE | Complete (Plan 09-08) |
| NETW-01 | Phase 10: Net Worth, Valuation & Data Export | Complete (Plan 10-03/10-07) |
| NETW-02 | Phase 10: Net Worth, Valuation & Data Export | Complete (Plan 10-04/10-07) |
| EXPORT-01 | Phase 10: Net Worth, Valuation & Data Export | Complete (Plan 10-05/10-07) |
| GOAL-01 | Phase 11: Goals & Spend Prediction | Complete |
| GOAL-02 | Phase 11: Goals & Spend Prediction | Complete |
| GOAL-03 | Phase 11: Goals & Spend Prediction | Complete |
| PRED-01 | Phase 11: Goals & Spend Prediction | Complete |
| PRED-02 | Phase 11: Goals & Spend Prediction | Complete |
| GAME-01 | Phase 12: Gamification | Complete |
| GAME-02 | Phase 12: Gamification | Complete |
| GAME-03 | Phase 12: Gamification | Complete |
| GAME-04 | Phase 12: Gamification | Complete |

**Coverage:**
- v1 requirements: 51 total (corrected from a stale "42" recorded at initial definition — recount during roadmap creation found 51 distinct REQ-IDs across 16 categories)
- Mapped to phases: 51
- Unmapped: 0 ✓

---
*Requirements defined: 2026-07-10*
*Last updated: 2026-07-10 after roadmap creation (traceability populated, coverage corrected to 51/51)*
