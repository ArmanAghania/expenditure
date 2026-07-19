# Roadmap: Expenditure — Bilingual Personal Finance Tracker

## Overview

Expenditure is built as a disciplined foundation-first, domain-by-domain build: get the boring, hard-to-retrofit parts right immediately (Docker Compose, multi-tenant auth, Decimal money, Jalali/Gregorian dates, RTL/bilingual UI), then layer the daily-use ledger (accounts → transactions/income → notifications → cheques/recurring → attachments), then isolate the highest-risk subsystem (live Iranian/global asset pricing) into its own dedicated phases so scraping fragility never blocks the rest of the app, then deliver the product's core payoff (unified net worth + export), and finally close with goals/prediction and — deliberately last — gamification. Every phase produces an observable, user-verifiable capability; nothing is scoped as an internal-only technical layer.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Infrastructure & Multi-Tenant Foundation** - Full Docker Compose stack runs cold-start clean; users can sign up, log in/out, reset password, with complete data isolation — completed 2026-07-11
- [x] **Phase 2: Locale, Calendar & RTL Foundation** - Bilingual Persian/English UI with correct RTL/LTR rendering and Jalali/Gregorian calendar toggle, before feature UI is built — completed 2026-07-12
- [x] **Phase 3: Accounts & Categories** - Users set up accounts (with currency) and the category structure everything else attaches to — completed 2026-07-13
- [x] **Phase 4: Transactions, Transfers, Income & Reporting** - Users record expenses/income/transfers/income sources and see spend-by-category reporting — completed 2026-07-14
- [x] **Phase 5: Notification Dispatcher Skeleton** - One reusable in-app/email/Telegram notification pipeline that every later reminder feature plugs into — completed 2026-07-16
- [x] **Phase 6: Cheques & Recurring Bills/Installments** - Users track issued/received cheques and recurring bills/installments with due-date reminders
- [x] **Phase 7: Document Attachments & Receipt Storage** - Users attach receipt/document images to transactions and cheques, stored in self-hosted object storage
- [x] **Phase 8: Asset Foundation — Manual Valuation & Currency Holdings** - Users track manually-valued assets and currency holdings, with a stale-price indicator mechanism in place
- [x] **Phase 9: Live Market Pricing — Gold, Crypto & TSE** - Users track gold, crypto, and Iran stock market holdings with periodically-refreshed, gracefully-degrading pricing
- [x] **Phase 10: Net Worth, Valuation & Data Export** - Users see unified net worth across all accounts/assets in their default currency, with history and CSV export
- [x] **Phase 11: Goals & Spend Prediction** - Users set balance-linked savings goals and see next-month spend predictions per category — completed 2026-07-18
- [x] **Phase 12: Gamification** - Users get non-punitive, dismissible feedback on logging streaks and financial-discipline milestones — completed 2026-07-19

## Phase Details

### Phase 1: Infrastructure & Multi-Tenant Foundation
**Goal**: The full stack runs reproducibly via Docker Compose, and users can securely sign up, authenticate, and have their data completely isolated from other users.
**Depends on**: Nothing (first phase)
**Requirements**: INFRA-01, AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05
**Success Criteria** (what must be TRUE):
  1. Running `docker compose up` starts Django, React, PostgreSQL, Valkey, Celery (worker + beat), and object storage, all reporting healthy from a cold start.
  2. User can sign up with email and password.
  3. User can log in and stay logged in across sessions, and log out.
  4. User can reset a forgotten password via an emailed link.
  5. Two different user accounts never see each other's data (isolation verified by an automated two-user test).
**Plans**: 8 plans (5 waves) — all complete
Plans:
- [x] 01-01-PLAN.md — Docker Compose foundation (base+override+prod, healthchecks, cold-start script)
- [x] 01-02-PLAN.md — Backend/frontend Dockerfiles + minimal Vite/React placeholder scaffold
- [x] 01-03-PLAN.md — Django project skeleton, custom User model, settings split
- [x] 01-04-PLAN.md — Core multi-tenancy pattern (OwnedModel/OwnedQuerySet/OwnedModelViewSet + example fixture)
- [x] 01-05-PLAN.md — Admin scoping (superuser-only, non-default path) + SeaweedFS storage bootstrap
- [x] 01-06-PLAN.md — Test infrastructure (pytest-django, conftest, factories, Wave 0 test scaffolds)
- [x] 01-07-PLAN.md — Auth backend (allauth headless + SimpleJWT bridge, Mailpit/SMTP email)
- [x] 01-08-PLAN.md — Cross-user isolation verification + final cold-start proof (phase gate)

**Verification**: Passed 5/5 must-haves — see `01-VERIFICATION.md`. Code review found 1 critical + 5 warning + 2 info issues, all fixed and live-verified — see `01-REVIEW.md`/`01-REVIEW-FIX.md`. One non-blocking item deferred (prod-overlay healthcheck vs. `SECURE_SSL_REDIRECT`) — see `deferred-items.md`.

### Phase 2: Locale, Calendar & RTL Foundation
**Goal**: Users experience the entire app natively in Persian (RTL, Jalali) or English (LTR, Gregorian) before any feature UI is built on top of it.
**Depends on**: Phase 1
**Requirements**: LOCALE-01, LOCALE-02, LOCALE-03, LOCALE-04
**Success Criteria** (what must be TRUE):
  1. User can switch the UI language between Persian and English.
  2. UI renders correctly right-to-left in Persian and left-to-right in English.
  3. Dates display in Jalali calendar by default in Persian locale and Gregorian in English locale, with a manual toggle between the two.
  4. User can set a default currency in settings, used later for aggregate calculations.
**Plans**: 7 plans (4 waves) — all complete
Plans:
- [x] 02-01-PLAN.md — Backend: Jalali/Gregorian date-conversion utility + JalaliDateField (leap-year/Nowruz round-trip tests)
- [x] 02-02-PLAN.md — Backend: UserSettings API (choices constraints, auto-creation signal, RetrieveUpdateAPIView, tests)
- [x] 02-03-PLAN.md — Frontend: package install + Vitest test infra + i18next setup (en/fa locale content)
- [x] 02-04-PLAN.md — Frontend: MUI theme/RTL switching (LocaleProvider) + Persian-digit utility + calendar-config hook
- [x] 02-05-PLAN.md — Frontend: auth state machine (silent-refresh route guard) + API client + UserSettings query hooks
- [x] 02-06-PLAN.md — Frontend: Settings/Login/Signup screens (incl. real allauth+JWT submission wiring, CSRF fix)
- [x] 02-07-PLAN.md — Frontend: AppBar + Router + App composition + D-03 post-login locale sync
**UI hint**: yes

**Verification**: Passed 4/4 must-haves — see `02-VERIFICATION.md`. Code review found 2 critical + 3 warning issues (uncaught 500 on non-string Jalali input; a real effect-ordering race in LocaleSync that could silently corrupt saved locale), all fixed and independently re-verified — see `02-REVIEW.md`/`02-REVIEW-FIX.md`. One human visual-pass item accepted based on existing automated + Playwright evidence — see `02-HUMAN-UAT.md`.

### Phase 3: Accounts & Categories
**Goal**: Users can set up the accounts and category structure that every later feature (transactions, cheques, assets) attaches to.
**Depends on**: Phase 1, Phase 2
**Requirements**: ACCT-01, ACCT-02, ACCT-03, TXN-04
**Success Criteria** (what must be TRUE):
  1. User can create multiple accounts (bank, cash, etc.), each with its own currency.
  2. User can view the current balance of each account.
  3. User can edit or archive an account.
  4. User can create and manage categories for transactions.
**Plans**: 6 plans (4 waves)
Plans:

**Wave 1**
- [x] 03-01-PLAN.md — Backend: Account & Category models, serializers, viewsets, admin, isolation + API tests
- [x] 03-02-PLAN.md — Frontend: formatMoney Decimal-safe utility + accounts/categories i18n content

**Wave 2** *(blocked on Wave 1 completion — depends on 03-01)*
- [x] 03-03-PLAN.md — Frontend: useAccounts/useCategories TanStack Query hooks

**Wave 3** *(blocked on Wave 1 + Wave 2 completion — depends on 03-02, 03-03)*
- [x] 03-04-PLAN.md — Frontend: AccountsPage (list, add/edit dialog, archive/unarchive) + shared currencyOptions
- [x] 03-05-PLAN.md — Frontend: CategoriesPage (twin expense/income lists, delete confirmation)

**Wave 4** *(blocked on Wave 3 completion — depends on 03-04, 03-05, final wire plan)*
- [x] 03-06-PLAN.md — Frontend: AppBar hamburger nav + Router wiring (final wire plan)

Cross-cutting constraints:
- Money is never rendered without going through `formatMoney` (Decimal-safe, currency-aware) — shared by 03-04 and 03-05.
- `CURRENCY_CHOICES`/`CURRENCY_OPTIONS` has exactly one source of truth (backend `CURRENCY_CHOICES` imported verbatim; frontend hoisted into `currencyOptions.ts` by 03-04, consumed by 03-04/03-05/03-06) — no duplicate tuple anywhere.
- All account/category data access goes through the shared `useAccounts`/`useCategories` hooks (03-03), never ad-hoc `fetch()` calls, matching the `apiFetch`-only pattern established in Phase 2.
- Archiving/deleting is reversible-by-default (Undo snackbar), never a blocking confirmation dialog, per D-04 — applies to both 03-04 (accounts) and 03-05 (categories, delete-confirmation exception noted in that plan).
**UI hint**: yes

### Phase 4: Transactions, Transfers, Income & Reporting
**Goal**: Users can record their day-to-day financial activity — expenses, income (including named income sources), and transfers — and see it summarized.
**Depends on**: Phase 3
**Requirements**: TXN-01, TXN-02, TXN-03, TXN-05, TXN-06, INCOME-01, INCOME-02
**Success Criteria** (what must be TRUE):
  1. User can manually record an expense transaction against an account and category.
  2. User can define an income source and log income received from it, linked to an account.
  3. User can transfer money between two of their own accounts without it being counted as income or expense.
  4. User can view spend-by-category reports, per account and overall.
  5. User can search/filter transactions by date range, account, category, and amount.
**Plans**: 10 plans (6 waves)
Plans:

**Wave 1**
- [x] 04-01-PLAN.md — Backend: Transaction & IncomeSource models, migration, admin, IncomeSource CRUD + isolation tests
- [x] 04-02-PLAN.md — Frontend: apiDate Gregorian-wire utility (TDD) + full Phase 4 i18n copy (en/fa)

**Wave 2** *(depends on 04-01)*
- [x] 04-03-PLAN.md — Backend: Transaction API — owned-FK serializer, signed storage, FilterSet, transfer-leg guard

**Wave 3** *(depends on 04-03 / 04-01+04-02)*
- [x] 04-04-PLAN.md — Backend: atomic transfer service + /api/transfers/ pair endpoints (same-currency enforced)
- [x] 04-05-PLAN.md — Frontend: useTransactions (useInfiniteQuery) + useIncomeSources hooks

**Wave 4** *(depends on 04-04 / 04-05)*
- [x] 04-06-PLAN.md — Backend: current_balance annotation, per-currency summary endpoint, ProtectedError→409 mixin
- [x] 04-07-PLAN.md — Frontend: AddTransactionDialog (D-08 type toggle, first date-picker consumer) + Accounts→current_balance
- [x] 04-08-PLAN.md — Frontend: IncomeSourcesPage (archive-only) + category in-use 409 UI copy

**Wave 5** *(depends on 04-06, 04-07, 04-08)*
- [x] 04-09-PLAN.md — Frontend: TransactionsPage — FilterBar + per-currency SummarySection + infinite list (D-09)

**Wave 6** *(depends on 04-09, final wire plan)*
- [x] 04-10-PLAN.md — Frontend: Router/AppBar wiring + mandatory live real-Chrome E2E + REQUIREMENTS.md completion

Cross-cutting constraints:
- Transfers are atomic paired Transaction rows (shared transfer_group), excluded from every category/income aggregate by `kind`, and only mutable pair-level via /api/transfers/ — per-leg mutations 400 (04-03, 04-04, 04-09).
- Report totals are grouped per currency and NEVER blended into one number — rendering a combined total anywhere is a contract violation (D-06/D-07; 04-06, 04-09).
- The wire speaks Gregorian ISO dates exclusively, including filter params; all Jalali conversion happens at the picker boundary via apiDate (04-02, 04-07, 04-09).
- Money is never rendered without formatMoney; amounts travel as strings, never parsed to Number (all frontend plans).
- Every mutating handler: try/catch + Snackbar; archive-with-Undo (no delete) for IncomeSource per D-05 (04-07, 04-08, 04-09).
**UI hint**: yes

**Verification**: Passed 5/5 success criteria, 7/7 requirements — see `04-VERIFICATION.md`. Code review (Opus, 55 files): 0 critical, 1 warning (FilterBar committing invalid amount input into query state), fixed and independently re-verified — see `04-REVIEW.md`/`04-REVIEW-FIX.md`. Two cosmetic/unreachable INFO items logged-not-fixed. Full live real-Chrome E2E pass (11 steps) drove the complete user loop against the running stack — see `04-10-SUMMARY.md`.

### Phase 5: Notification Dispatcher Skeleton
**Goal**: A single, reusable notification pipeline exists so every future reminder-producing feature only ever has to create an event.
**Depends on**: Phase 1
**Requirements**: NOTIF-01, NOTIF-02, NOTIF-03, NOTIF-04
**Success Criteria** (what must be TRUE):
  1. User receives an in-app notification for a test/upcoming due-date event.
  2. User receives an email notification for the same event.
  3. User receives a Telegram bot notification for the same event.
  4. User can configure notification preferences (which channels, how much lead time), and preferences take effect on the next generated event.
**Plans**: 9 plans (4 waves)
Plans:

**Wave 1**
- [x] 05-01-PLAN.md — Backend: apps.notifications skeleton, 6 models, preference auto-create signal + backfill, admin
- [x] 05-02-PLAN.md — Infra: celery-worker -Q queue fix (live-verified) + httpx promotion to base.txt + .env docs
- [x] 05-06-PLAN.md — Frontend: notifications i18n namespace + useNotifications/useNotificationPreferences hooks

**Wave 2** *(depends on Wave 1)*
- [x] 05-03-PLAN.md — Backend: TelegramClient (raw sync httpx) + en/fa message registry + 3 channel adapters
- [x] 05-04-PLAN.md — Backend: notifications/preferences/telegram-linking/test-send API surface
- [x] 05-07-PLAN.md — Frontend: relativeTime util + NotificationBell (badge/dropdown) + AppBar insertion
- [x] 05-08-PLAN.md — Frontend: Settings NotificationsSection (toggles, lead time, Connect Telegram, test button)

**Wave 3** *(depends on 05-03)*
- [x] 05-05-PLAN.md — Backend: idempotent dispatch task + on_commit signal + Telegram polling task + beat schedule + live queue round-trip

**Wave 4** *(depends on all — final wire, NOT autonomous)*
- [x] 05-09-PLAN.md — Live three-channel E2E (real Chrome + Mailpit + REAL Telegram bot; human-action tap-Start + human-verify device-receipt checkpoints; bot-token gate) + REQUIREMENTS.md completion

Cross-cutting constraints:
- Producers only ever create a NotificationEvent — views/models never call channel code; all external I/O (Telegram, SMTP) lives in Celery tasks only (05-03, 05-04, 05-05).
- Dispatch is queued via transaction.on_commit and is idempotent per channel via DeliveryLog status checks before any retry — no double-sends (05-05).
- The Telegram bot token is confined to telegram.py, never logged, never committed; chat_id is never client-writable — linking happens only via the server-side atomic one-time-code claim (05-03, 05-04, 05-05).
- Single poller enforced by cache lock with short-poll timeout=0; getUpdates offset persisted only after processing (05-05).
- NOTIF-01..04 flip in REQUIREMENTS.md only after the full live three-channel pass (05-09).

**Verification**: Passed 4/4 success criteria, 4/4 requirements — see `05-VERIFICATION.md`. The 05-09 live three-channel E2E was genuinely human-verified (user tapped Start on a real Telegram deep link and confirmed on their physical device that the linking message + both test notifications arrived, no duplicates; in-app badge + real Mailpit email + real bot message each with DeliveryLog `sent`; email-OFF preference gating proved `email=skipped`). Code review (Opus, 39 files) found 1 blocker + 2 warnings, all fixed and independently re-verified: CR-01 — the live Telegram bot token was leaking into celery-worker logs via httpx INFO request-line logging (no LOGGING config pinned httpx/httpcore above INFO); fixed with a base.py LOGGING block + behavioral test, confirmed WARNING-level inside the running container. WR-01 (poller offset now advanced per-update so a mid-batch send failure can't re-reply already-processed /start messages) and WR-02 (dispatch idempotency now skips `failed_permanent`/`not_configured`, not just `sent`). See `05-REVIEW.md`/`05-REVIEW-FIX.md`. **Ops note:** the live token already leaked into pre-fix worker logs — rotation via @BotFather is advisable.

### Phase 6: Cheques & Recurring Bills/Installments
**Goal**: Users can track Iranian post-dated cheques and recurring bills/installments end-to-end, with reminders flowing through the shared notification pipeline.
**Depends on**: Phase 3, Phase 5
**Requirements**: RECUR-01, RECUR-02, CHEQ-01, CHEQ-02, CHEQ-03, CHEQ-04
**Success Criteria** (what must be TRUE):
  1. User can define a recurring monthly expense or loan installment with amount, cadence, and due date.
  2. System tracks each recurring item's status each period (paid/unpaid/overdue).
  3. User can record a cheque they've issued (payee, amount, due date, linked account) and one they've received (payer, amount, due date).
  4. User can track and update a cheque's status (pending, cashed, bounced, cancelled).
  5. User is reminded of upcoming cheque and installment due dates via the shared notification system.
**Plans**: 12 plans (7 waves)
Plans:

**Wave 1**
- [x] 06-01-PLAN.md — Backend foundation: django-fsm-2 dep + apps.cheques/apps.recurring in INSTALLED_APPS + Asia/Tehran CELERY_TIMEZONE + beat entries + the 7 notification event-type templates with body interpolation (crash gate closed first)

**Wave 2** *(depends on 06-01)*
- [x] 06-02-PLAN.md — Cheques app: Cheque model + 4-state FSM (django-fsm-2) + cash_cheque atomic service + per-transition @action → 409
- [x] 06-03-PLAN.md — Recurring app: RecurringItem + Occurrence models + pay_occurrence atomic service + CRUD

**Wave 3** *(depends on Wave 2)*
- [x] 06-04-PLAN.md — API routing + cross-app UpcomingView (Asia/Tehran boundary, per-currency Expected strip) + HTTP/isolation tests
- [x] 06-05-PLAN.md — Recurring tasks: Jalali-month cadence + materialize occurrences + escalating dispatch_due_reminders (Tehran boundary, dedupe, {due} context key)

**Wave 4** *(depends on Wave 3)*
- [x] 06-06-PLAN.md — Frontend: 3 i18n namespaces (en+fa) + nav labels
- [x] 06-07-PLAN.md — Frontend: typed hooks (useCheques/useRecurring/useUpcoming) + ledger invalidation + 409 typing

**Wave 5** *(depends on 06-06/06-07)*
- [x] 06-08-PLAN.md — Frontend: shared MarkCashedPaidDialog (D-02 prefilled confirm, D-12 income-source picker)

**Wave 6** *(depends on 06-08)*
- [x] 06-09-PLAN.md — Frontend: Cheques screen (issued/received Tabs, status chips, Cash/Bounce/Cancel)
- [x] 06-10-PLAN.md — Frontend: Recurring screen (Accordion occurrences, installment progress, Mark paid)
- [x] 06-11-PLAN.md — Frontend: combined Upcoming/Due dashboard (Expected strip + overdue/upcoming)

**Wave 7** *(depends on Wave 6, final wire — includes live E2E)*
- [x] 06-12-PLAN.md — Router/AppBar wiring + live real-Chrome E2E + REQUIREMENTS.md completion

Cross-cutting constraints:
- Producers only ever create a NotificationEvent — cheques/recurring never import channel code (the locked Event→Dispatcher→Channel boundary). The 7 reminder event types are registered in messages.py (06-01) before any producer emits them, or render_message ValueErrors and crashes the worker.
- Marking a cheque cashed / an occurrence paid creates a REAL ledger Transaction in one transaction.atomic block (forced-mid-block-failure leaves zero orphan Transactions), via a prefilled confirmation dialog; frontend mutations invalidate the ["accounts"] query key (they move balances).
- A pending cheque NEVER touches the real balance — shown only as a per-currency, never-blended "Expected" figure (D-03).
- The dashboard (request path) and the reminder scan (Celery) both compute "today" in Asia/Tehran so the overdue/upcoming boundary agrees (the worker's TIME_ZONE is UTC; CELERY_TIMEZONE governs only the scheduler).
- Monthly cadence steps by Jalali month (jdatetime), stored Gregorian, short-month clamped (D-11); dates entered/displayed via the Phase 4 calendar_pref convention.

### Phase 7: Document Attachments & Receipt Storage
**Goal**: Users can attach visual proof (receipts/documents) to their financial records, backed by self-hosted object storage.
**Depends on**: Phase 4, Phase 6
**Requirements**: DOCS-01, DOCS-02
**Success Criteria** (what must be TRUE):
  1. User can upload a receipt/document image and attach it to a transaction.
  2. User can upload a receipt/document image and attach it to a cheque.
  3. Uploaded images are stored via the self-hosted S3-compatible object store (not MinIO) running in Docker Compose.
**Plans**: 8 plans (5 waves)
Plans:

**Wave 1**
- [x] 07-01-PLAN.md — Backend foundation: pillow/pillow-heif pins + settings (presigned expiry, INSTALLED_APPS) + documents app scaffold + Docker rebuild/migrate + Attachment model (two nullable FKs + XOR CheckConstraint) + post_delete S3-cleanup signal + admin + conftest
- [x] 07-02-PLAN.md — Frontend foundation: apiFetch FormData fix + useAttachments hooks (double invalidation) + attachments i18n namespace (en+fa)

**Wave 2** *(depends on Wave 1)*
- [x] 07-03-PLAN.md — Backend processing: content-sniff validators (type/size/bomb guard) + process_upload (HEIC→JPEG + EXIF thumbnail) + unit tests
- [x] 07-05-PLAN.md — Frontend components: AttachmentUploader (drag-drop, client pre-validation, staged/immediate) + AttachmentGallery + AttachmentLightbox (presigned viewer)

**Wave 3** *(depends on Wave 2)*
- [x] 07-04-PLAN.md — Backend API: serializers (owned-FK targets, presigned URLs, XOR validate) + MultiPart viewset + routing + Transaction/Cheque list summary + HTTP/isolation/presigned/delete/cascade tests
- [x] 07-06-PLAN.md — Frontend: AttachmentIndicator (row states) + AttachmentsDialog (post-hoc) + DeleteAttachmentConfirm (Destructive, no Undo)

**Wave 4** *(depends on Wave 3)*
- [x] 07-07-PLAN.md — Wire inline attach into AddTransactionDialog + AddChequeDialog + list-row indicators into Transactions/Cheques pages

**Wave 5** *(final wire — includes live E2E)*
- [x] 07-08-PLAN.md — Full-suite gate + live real-Chrome E2E (HEIC+PDF → transaction + cheque, presigned lightbox, delete, cascade) + REQUIREMENTS completion

Cross-cutting constraints:
- File bytes live only in SeaweedFS (never Postgres); Django never proxies the body — it mints a short-lived (600s) presigned URL only after an owner check (D-11).
- Upload type is validated by real content (Pillow decode + %PDF- magic), never client MIME/extension; SVG rejected; 10 MB cap in a validator (settings do NOT cap file uploads); decompression-bomb guard via Image.MAX_IMAGE_PIXELS (D-04/D-06).
- HEIC (and all images) auto-convert to a stored JPEG with an EXIF-correct thumbnail; PDFs stored unparsed with a generic icon (D-05/D-07).
- An Attachment links to exactly one of {transaction, cheque} via a DB CheckConstraint; S3 keys are per-owner UUID paths, never the client filename; delete + parent-cascade remove the S3 objects idempotently via post_delete + on_commit (D-02/D-12).
- New Python dep (pillow/pillow-heif) requires rebuilding backend + celery-worker + celery-beat images AND applying the migration to the live dev DB (Phase-6 lesson) — encoded as explicit acceptance steps in 07-01.
**UI hint**: yes

### Phase 8: Asset Foundation — Manual Valuation & Currency Holdings
**Goal**: Users can track assets that don't require live market-data scraping — manually-valued assets and currency holdings — on a foundation (shared catalog, stale-price mechanism) that live price integrations will plug into next.
**Depends on**: Phase 2, Phase 3
**Requirements**: ASSET-02, ASSET-05, ASSET-06
**Success Criteria** (what must be TRUE):
  1. User can track foreign currency holdings with periodically-refreshed exchange rates.
  2. User can track manually-valued assets (real estate, vehicles) with user-updated valuations.
  3. System shows a visible "stale" indicator when a price source is unavailable, instead of failing silently or breaking.
**Plans**: 8 plans across 5 waves
  - [x] 08-01-PLAN.md — Backend foundation: apps.assets + unscoped price catalog + owner-scoped Asset/ValuationSnapshot + catalog service + admin (D-07 override) [W1]
  - [x] 08-02-PLAN.md — Frontend foundation: useAssets hooks + `assets` i18n namespace (en/fa) [W1]
  - [x] 08-03-PLAN.md — FX adapter + per-source refresh Celery task + beat + BLOCKING pricing-queue `-Q` fix [W2]
  - [x] 08-04-PLAN.md — Serializers + AssetViewSet + routing (value resolution, append-only valuations, isolation) [W2]
  - [x] 08-05-PLAN.md — Reusable generic StalePriceBadge + relative-time helper (ASSET-06) [W2]
  - [x] 08-06-PLAN.md — AssetsPage (unified kind-badged list, 4 states, currency rows, Undo delete) + type-adaptive AddAssetDialog [W3]
  - [x] 08-07-PLAN.md — ManualAssetAccordion (append-only valuation history) + UpdateValuationDialog + neutral DeleteAssetConfirm [W4]
  - [x] 08-08-PLAN.md — Route + nav wiring + full-suite gate + live real-Chrome E2E + REQUIREMENTS completion [W5]

### Phase 9: Live Market Pricing — Gold, Crypto & TSE
**Goal**: Users can track the highest-risk, live-priced assets (gold, crypto, Iran stock market/بورس) with independent periodic refresh and graceful per-source degradation.
**Depends on**: Phase 8
**Requirements**: ASSET-01, ASSET-03, ASSET-04
**Success Criteria** (what must be TRUE):
  1. User can track gold holdings with periodically-refreshed reference pricing.
  2. User can track crypto holdings with periodically-refreshed pricing.
  3. User can track Iran stock market (بورس) holdings with periodically-refreshed pricing.
  4. If one price source fails, only its own assets show the stale indicator from Phase 8 — the rest of the app is unaffected.
**Plans**: 8 plans across 4 waves
Plans:
- [x] 09-01-PLAN.md — backend foundation: gold/crypto/tse kinds + widen symbol (insCode) + unscoped TseInstrument index + instruments.py constant + catalog ignore_age (market-hours) + migration applied live
- [x] 09-02-PLAN.md — frontend foundation: useAssets AssetKind/display fields + useResolveTicker hook + assets i18n en/fa Phase-9 keys
- [x] 09-03-PLAN.md — three fragile-scraper adapters (gold ×10 / crypto ×1 / tse ×1 + browser UA + search) + factories; the D-12 landmine pinned both ways
- [x] 09-04-PLAN.md — serializer KIND_SLUG value/staleness (tse ignore_age) + per-kind display metadata + local-only tse/resolve @action + isolation
- [x] 09-05-PLAN.md — three independent per-source Celery refresh tasks + sync_tse_instruments + 4 STABLE beat entries + per-source isolation proof
- [x] 09-06-PLAN.md — AssetsPage: gold/crypto/tse badges + currency-style live-priced rows + plain-decimal quantity+unit (NOT formatMoney) + filter segments
- [x] 09-07-PLAN.md — AddAssetDialog: grouped-Select kind toggle + gold/crypto/بورس branches + inline ticker-resolve affordance gating the primary
- [x] 09-08-PLAN.md — integration gate: full backend+frontend suites + live pricing queue + per-source live exercise + flip ASSET-01/03/04 Complete

### Phase 10: Net Worth, Valuation & Data Export
**Goal**: Users get the unified, trustworthy net-worth picture that is the product's core value, and can take their data with them.
**Depends on**: Phase 4, Phase 6, Phase 9
**Requirements**: NETW-01, NETW-02, EXPORT-01
**Success Criteria** (what must be TRUE):
  1. User can view total net worth across all accounts and assets, converted to their default currency.
  2. User can view a historical net worth trend over time.
  3. User can export their accounts/transactions/cheques/assets data to CSV.
**Plans**: 8 plans across 4 waves
Plans:
- [x] 10-01-PLAN.md — Assets valuation extraction (apps/assets/valuation.py, as-of aware) + AssetQuantitySnapshot log (D-04)
- [x] 10-02-PLAN.md — Cheque resolved_on transition-date log + backfill (D-04)
- [x] 10-03-PLAN.md — apps/reporting app + net_worth aggregator + NetWorthView (NETW-01)
- [x] 10-04-PLAN.md — Historical trend reconstruction + TrendView (NETW-02)
- [x] 10-05-PLAN.md — CSV/ZIP export + ExportView + two-user isolation suite (EXPORT-01)
- [x] 10-06-PLAN.md — Frontend foundation: @mui/x-charts, net-worth/trend/export hooks, networth i18n
- [x] 10-07-PLAN.md — Net Worth screen (hero total, composition, export button) + route + nav
- [x] 10-08-PLAN.md — Trend LineChart (@mui/x-charts) with honest accuracy boundary (NETW-02)
**UI hint**: yes

### Phase 11: Goals & Spend Prediction
**Goal**: Users can set concrete savings goals tied to real balances and see a forward-looking view of next month's spending.
**Depends on**: Phase 4, Phase 10
**Requirements**: GOAL-01, GOAL-02, GOAL-03, PRED-01, PRED-02
**Success Criteria** (what must be TRUE):
  1. User can create a savings goal with a target amount and deadline.
  2. User can link a goal to one or more specific accounts/assets.
  3. User can view progress toward a goal, derived automatically from linked account/asset balances.
  4. System predicts next month's spending per category, based on recent transaction history and known recurring items.
  5. User can view predicted vs. actual spend per category.
**Plans**: 8 plans (3 waves)
Plans:

**Wave 1**
- [x] 11-01-PLAN.md — Backend foundation: promote `currency_to_irr`, register `apps.goals`/`apps.predictions` + daily prediction beat, multi-currency/stale test fixtures
- [x] 11-06-PLAN.md — Goals frontend: /goals list + card + add/edit dialog (grouped Select-multiple links)
- [x] 11-07-PLAN.md — Predictions frontend: /spend-forecast predicted-vs-actual (reused @mui/x-charts BarChart, delta-only color)

**Wave 2** *(blocked on Wave 1)*
- [x] 11-02-PLAN.md — Goals backend: Goal model + owner-scoped M2M CRUD API (GOAL-01/02) *(depends on 11-01)*
- [x] 11-04-PLAN.md — Predictions backend: immutable PredictionSnapshot + rolling-average/recurring split (PRED-01) *(depends on 11-01)*
- [x] 11-08-PLAN.md — App wiring: `goals`/`predictions` i18n namespaces + routes + AppBar nav *(depends on 11-06, 11-07)*

**Wave 3** *(blocked on Wave 2)*
- [x] 11-03-PLAN.md — Goals backend: per-leg `goal_progress` aggregator + serializer field (GOAL-03) *(depends on 11-01, 11-02)*
- [x] 11-05-PLAN.md — Predictions backend: monthly Jalali-period beat + predicted-vs-actual endpoint (PRED-01/02) *(depends on 11-01, 11-04)*

Cross-cutting constraints:
- Owner-scoped end-to-end — every leg/serializer/APIView/beat task calls `.for_user()`; goal M2M writes validate PKs through an owner-scoped queryset (forged cross-tenant PK → 400); the monthly beat scopes per user (repo Pitfall 7).
- Decimal money only — `money_str` on the wire, `formatMoney` on the display; strings never coerced to `Number()`/`parseFloat()`/float (grep gate == 0), reused from Phase 4/8/10.
- Single-currency aggregation — every per-account-currency leg is converted to `default_currency` before summing; per-currency sums are NEVER blended (goal progress + predictions), with a `-k multicurrency` test on both apps.
- Exact recurring/variable split — the rolling average excludes recurring-originated transactions via `occurrence__isnull` (NOT `transaction__occurrence__isnull`); recurring counted once from the Phase-6 schedule → structurally no double-count.
- Immutable snapshot — the monthly `PredictionSnapshot` is written via idempotent `get_or_create` and NEVER `.update()`d (`.update(` grep gate == 0); PRED-02 compares the LOCKED snapshot for month M against live actuals (D-04).
- Goal progress composes per-leg (does not call `net_worth()` and slice); a stale linked asset still contributes last-known value (total never blanked, reused `StalePriceBadge`).
- No new dependency — `@mui/x-charts` (Phase 10) is reused; each `@mui/icons-material` export name (`TrackChanges`/`Insights`/`Link`/`CalendarMonth`) verified before import.
- Goal delete is reversible-by-default (Undo Snackbar, neutral trash, no confirm dialog); every mutation invalidates its query key.
**UI hint**: yes

### Phase 12: Gamification
**Goal**: Users get light, non-punitive positive feedback on consistent app usage, without pressure or shame mechanics.
**Depends on**: Phase 4, Phase 11
**Requirements**: GAME-01, GAME-02, GAME-03, GAME-04
**Success Criteria** (what must be TRUE):
  1. User sees a streak counter for consecutive days with at least one logged transaction.
  2. User earns badges/points for staying under category budgets.
  3. User earns badges for general engagement (goal milestones, reconciling accounts, etc.).
  4. Gamification mechanics are non-punitive (streaks pause rather than harshly reset) and fully dismissible/optional.
**Plans**: 10 plans (4 waves)
Plans:

**Wave 1**
- [x] 12-01-PLAN.md — gamification app scaffold: `EarnedBadge` model (OwnedModel, append-only, UniqueConstraint owner/badge_slug/period) + code-constant badge catalog + conftest factories
- [x] 12-02-PLAN.md — `UserSettings.gamification_enabled` opt-out field + migration + serializer whitelist
- [x] 12-07-PLAN.md — frontend foundation: `useAchievements` hook + `achievements` i18n (en/fa) + settings type

**Wave 2** *(blocked on Wave 1)*
- [x] 12-03-PLAN.md — streak derive-on-read + monotonic points + `award()` helper (TDD) *(depends on 12-01)*
- [x] 12-08-PLAN.md — /achievements page (5 states) + StreakHero + PointsTally + BadgeGallery *(depends on 12-07)*
- [x] 12-09-PLAN.md — Dashboard widget + earn toast + nav item + /achievements route (opt-out gated) *(depends on 12-07)*
- [x] 12-10-PLAN.md — Settings opt-out toggle + form wiring *(depends on 12-07)*

**Wave 3** *(blocked on Wave 2)*
- [x] 12-04-PLAN.md — award evaluators (under-budget/goal/volume/on-time) + closed-month `period_actual` helper (TDD) *(depends on 12-03)*

**Wave 4** *(blocked on Wave 3)*
- [x] 12-05-PLAN.md — achievements read endpoint + payload + auth/owner-scoping (TDD) *(depends on 12-03, 12-04)*
- [x] 12-06-PLAN.md — daily reconcile Celery beat: idempotent / backfill-once / computes-while-hidden (TDD) *(depends on 12-04, 12-02)*

Cross-cutting constraints:
- Store-almost-nothing — the ONLY new table is the append-only owner-scoped `EarnedBadge` (UniqueConstraint owner/badge_slug/period, `get_or_create`-only = never award twice + free backfill, a structural twin of Phase-11 `PredictionSnapshot`). Streak is derived on read from `Transaction.created_at`; points are derived as `SUM(EarnedBadge.points)` (monotonic).
- Owner-scoped end-to-end (AUTH-05, the primary control) — `EarnedBadge(OwnedModel)`, every read `.for_user()`, the reconcile re-derives ownership per user; the read endpoint takes no client id (no IDOR).
- Streak keys off `created_at` collapsed to **Asia/Tehran** days (NOT `date`, NOT UTC) — back-dating cannot farm a streak; a missed day resets the current streak but preserves+foregrounds longest/total (non-punitive, D-03).
- Under-budget evaluates the **just-closed Jalali month** (never the current partial month) via a new `period_actual` helper, reusing Phase-11 prediction services — tiered (tier1 actual<predicted, tier2 also <3mo-avg).
- Awards are idempotent + backfill-once; the daily reconcile is the single award path (mirrors the Phase-11 beat); it **always computes regardless of the opt-out** (D-05).
- Opt-out (GAME-04/D-05) = one `UserSettings.gamification_enabled` boolean (default ON, + serializer whitelist or it silently resets); the FRONTEND gates the nav item + Dashboard widget + earn toast; the backend keeps computing.
- No email/Telegram (D-06) — earn feedback is a subtle in-app toast via a client-side last-seen compare, NO `NotificationEvent`.
- NO new dependency (backend or frontend); NO `formatMoney` on any Phase-12 surface (points/streaks are plain integers via `toPersianDigits`, grep-gated); NO new hex/type/spacing token (approved UI-SPEC); `@mui/icons-material` export names verified before import.

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Infrastructure & Multi-Tenant Foundation | 8/8 | Complete | 2026-07-11 |
| 2. Locale, Calendar & RTL Foundation | 7/7 | Complete | 2026-07-12 |
| 3. Accounts & Categories | 6/6 | Complete | 2026-07-13 |
| 4. Transactions, Transfers, Income & Reporting | 10/10 | Complete | 2026-07-14 |
| 5. Notification Dispatcher Skeleton | 9/9 | Complete | 2026-07-16 |
| 6. Cheques & Recurring Bills/Installments | 12/12 | Complete | 2026-07-17 |
| 7. Document Attachments & Receipt Storage | 8/8 | Complete | 2026-07-17 |
| 8. Asset Foundation — Manual Valuation & Currency Holdings | 8/8 | Complete | 2026-07-17 |
| 9. Live Market Pricing — Gold, Crypto & TSE | 8/8 | Complete | - |
| 10. Net Worth, Valuation & Data Export | 8/8 | Complete | 2026-07-18 |
| 11. Goals & Spend Prediction | 8/8 | Complete | 2026-07-18 |
| 12. Gamification | 10/10 | Complete | 2026-07-19 |

## Coverage Notes

- REQUIREMENTS.md v1 section contains **51 distinct requirement IDs** across 16 categories (the file's own footer previously said "42 total" — that count was stale/incorrect and has been corrected as part of this roadmap's traceability update).
- All 51 v1 requirements are mapped to exactly one phase below. See REQUIREMENTS.md Traceability table for the full mapping.
- Research flags carried forward from research/SUMMARY.md for planning time:
  - **Phase 9 (Live Market Pricing)**: highest-priority research flag — verify CCXT/Nobitex coverage, `pytse-client` vs `finpy-tse` maintenance status, and tgju.org/TSETMC scraping ToS/legal standing before implementation.
  - **Phase 6 (Cheques)**: validate the cheque status enum (pending/presented/cleared/bounced/cancelled + SAYAD ID) against real Iranian personal-finance app UIs.
  - **Phase 12 (Gamification)**: product-tone review against a "no shame/loss-framing" checklist, not a technical research question.
