# Architecture Research

**Domain:** Bilingual personal finance / expense tracking web app (Django + React + Postgres + Redis + Celery + S3-compatible storage, Docker Compose)
**Researched:** 2026-07-10
**Confidence:** MEDIUM-HIGH (patterns verified against Django ecosystem tooling and Celery/Docker official docs; specifics of Iranian data sources and exact object-storage provider deferred to STACK.md)

## Standard Architecture

### System Overview

```
┌───────────────────────────────────────────────────────────────────────────┐
│                         Client (Browser)                                   │
│   React SPA — RTL/LTR aware, Jalali/Gregorian toggle, i18n (fa/en)         │
└───────────────────────────────┬────────────────────────────────────────────┘
                                 │ HTTPS (nginx reverse proxy)
┌────────────────────────────────▼───────────────────────────────────────────┐
│                          API Layer (Django + DRF)                          │
│  ┌───────────┐ ┌────────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────┐ │
│  │ users/    │ │ accounts/  │ │ ledger/  │ │ cheques/ │ │ recurring/    │ │
│  │ auth      │ │            │ │ (tx+xfer)│ │          │ │ (installments)│ │
│  └───────────┘ └────────────┘ └──────────┘ └──────────┘ └───────────────┘ │
│  ┌───────────┐ ┌────────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────┐ │
│  │ assets/   │ │ valuation/ │ │ goals/   │ │ predict/ │ │ notifications/│ │
│  │ (holdings │ │ (default-  │ │          │ │          │ │ (dispatcher)  │ │
│  │ +prices)  │ │  currency  │ │          │ │          │ │               │ │
│  │           │ │  aggregate)│ │          │ │          │ │               │ │
│  └───────────┘ └────────────┘ └──────────┘ └──────────┘ └───────────────┘ │
│  ┌───────────────────────────┐                                            │
│  │ gamification/              │   All apps depend on users/ for ownership  │
│  └───────────────────────────┘   scoping; valuation/ depends on accounts/  │
│                                    + assets/; goals/ depends on valuation/  │
└──────────────┬───────────────────────────────┬─────────────────────────────┘
               │ ORM                            │ .delay() / apply_async()
┌──────────────▼───────────────┐   ┌────────────▼─────────────────────────────┐
│  PostgreSQL (system of record)│   │        Celery (worker + beat)            │
│  - owner-scoped domain tables │   │  queues: pricing | notifications | default│
│  - append-only price snapshots│   │  beat: per-source price refresh,         │
│  - django-celery-beat schedule│   │  prediction recompute, reminder scans    │
└───────────────┬────────────────┘   └────────────┬──────────────────────────┘
                │                                   │
┌───────────────▼────────────────┐   ┌─────────────▼──────────────────────────┐
│  Redis (broker + cache)         │   │  External integrations (adapters)       │
│  - Celery broker/result backend │   │  gold/currency source, crypto exchange  │
│  - "current price" read cache   │   │  API, TSE data source, Email SMTP,      │
│  - per-user rate-limit locks    │   │  Telegram Bot API                       │
└──────────────────────────────────┘   └──────────────────────────────────────┘
┌───────────────────────────────────────────────────────────────────────────┐
│  Self-hosted S3-compatible object storage (receipts/documents)             │
└───────────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|-----------------|------------------------|
| `users` | Auth, session/JWT, per-user settings (default currency, locale, calendar pref), Telegram chat linkage | Django's built-in auth user (or a thin custom user model) + DRF token/JWT auth |
| `accounts` | Bank/cash/other holding containers, per-account currency, current balance (derived) | Django app; balance computed from `ledger` transactions, cached via signal or nightly job |
| `ledger` | Transactions (income/expense) and inter-account Transfers, categorization | Django app; `Transaction` + `Transfer` models, DB transaction-wrapped writes |
| `categories` | Hierarchical income/expense categories, system defaults + user overrides | Django app; owner-nullable FK for shared defaults |
| `cheques` | Issued/received post-dated cheques with status lifecycle | Django app; `django-fsm-2` for state transitions |
| `recurring` | Recurring bills and loan installments, next-due computation | Django app; schedule fields + a "materialize next occurrence" task |
| `assets` | Shared asset/price catalog + per-user holdings + manual valuations | Django app; catalog table is NOT owner-scoped (prices are global), holdings ARE owner-scoped |
| `valuation` | Default-currency aggregation across accounts/assets; net worth | Service/module (not necessarily a "feature" app) reading latest price snapshots at request time |
| `goals` | Savings goals linked to accounts/assets, progress derivation | Django app; depends on `valuation` for cross-currency progress |
| `predictions` | Next-month spend prediction per category | Django app; Celery task reads `ledger` + `recurring`, writes prediction snapshots |
| `notifications` | Single dispatcher fanning events out to in-app/email/Telegram | Django app; `NotificationEvent` model + Celery task + channel adapter interface |
| `gamification` | Streaks, budget-discipline badges, engagement points | Django app; reads `ledger` + `goals`, writes `Badge`/`Streak` state |
| `documents` (cross-cutting) | Receipt/attachment upload against transactions/cheques | `django-storages` with S3-compatible backend, generic relation or explicit FKs |
| `core`/`common` | Shared abstractions: owner-scoped base model/manager, money/currency helpers, Jalali↔Gregorian conversion utilities | Shared Django app with no models (or minimal), imported everywhere |

## Recommended Project Structure

```
backend/
├── config/                    # Django project settings/urls/asgi/wsgi
│   ├── settings/
│   │   ├── base.py
│   │   ├── dev.py
│   │   └── prod.py
│   └── celery.py              # Celery app instance + beat schedule wiring
├── apps/
│   ├── core/                  # OwnedModel base class, currency/date helpers, i18n scaffolding
│   ├── users/                 # Auth, UserSettings (default_currency, locale, calendar)
│   ├── accounts/              # Account model + balance derivation
│   ├── categories/            # Category tree
│   ├── ledger/                # Transaction, Transfer
│   ├── cheques/                # Cheque + FSM transitions
│   ├── recurring/             # RecurringItem/Installment + materialization task
│   ├── assets/                # Asset (shared catalog), AssetHolding, AssetPriceSnapshot,
│   │                          #   ManualValuation, per-source fetch adapters
│   ├── valuation/             # No user-facing model; pure aggregation service + Celery cache warm task
│   ├── goals/                  # Goal + GoalLink (account/asset allocation)
│   ├── predictions/            # PredictionSnapshot + recompute task
│   ├── notifications/          # NotificationEvent, NotificationPreference, channel adapters
│   ├── gamification/           # Streak, Badge, BadgeAward
│   └── documents/               # Attachment model + S3-compatible storage config
├── api/                        # DRF routers/viewsets/serializers, thin — delegates to apps/*
└── manage.py

frontend/
├── src/
│   ├── locales/               # fa.json, en.json (i18next or similar)
│   ├── lib/date/              # Jalali/Gregorian conversion + display helpers
│   ├── features/              # one folder per domain, mirrors backend apps
│   │   ├── accounts/ transactions/ cheques/ assets/ goals/ predictions/ gamification/
│   └── app/                   # routing, RTL/LTR theme switch, auth context
```

### Structure Rationale

- **One Django app per bounded domain concept**, not per "screen." This keeps migrations independent per concern (e.g. you can iterate on `cheques` FSM logic without touching `ledger` migrations) and lets `valuation`/`predictions` import from `ledger`/`assets` cleanly via normal Python imports rather than cross-app signal spaghetti.
- **`valuation` is deliberately not a CRUD app** — it has no primary model of its own (aside from maybe a cache/snapshot table for performance). Modeling it as a service avoids the temptation to store pre-converted "everything in default currency" fields directly on `Account`/`AssetHolding`, which would go stale the moment the user changes their default currency or a price/FX rate updates.
- **`assets` catalog is intentionally NOT owner-scoped** — gold/currency/crypto/TSE prices are the same for every user. Only `AssetHolding` (how much of X does user Y own) and `ManualValuation` are owner-scoped. This is the single most important data-model decision for this domain: fetching and storing prices once and serving all users from that shared series avoids N× redundant external API calls as the user base grows, and is correct even at N=1 today.
- **`api/` is a thin DRF layer** over the domain apps rather than embedding business logic in serializers/viewsets, so Celery tasks and the API share the same domain logic (e.g. "create a transfer" is one function called by both a viewset and, later, an import/automation feature).

## Conceptual Data Model

This is deliberately conceptual — field-level schema belongs in a data-model/spec document, not architecture research.

```
User (Django auth) ──1:1── UserSettings (default_currency, locale, calendar_pref)
  │
  ├─1:N─ Account (name, account_type, currency, owner)
  │         │
  │         ├─1:N─ Transaction (account FK, amount, category FK?, direction, occurred_at, source_document FK?)
  │         │         (income/expense; a Transfer is modeled as a *paired* set of two
  │         │          Transactions — one negative on source Account, one positive on
  │         │          destination Account — created atomically inside one Transfer
  │         │          "envelope" row so reports can exclude transfers from
  │         │          category spend but balances still move correctly)
  │         │
  │         └─N:M─ GoalLink ─N:M─ Goal (target_amount, target_date, owner)
  │
  ├─1:N─ Cheque (direction: issued|received, payee/payer, amount, currency,
  │                due_date, linked_account FK, status: FSM[pending → cleared|bounced|cancelled])
  │
  ├─1:N─ RecurringItem (kind: bill|installment, amount, schedule, linked_account FK,
  │                       category FK, next_due_date, remaining_count?)
  │
  ├─1:N─ AssetHolding (asset FK → shared Asset catalog, quantity, owner)
  ├─1:N─ ManualValuation (asset FK, value, currency, valued_at, owner)   [real estate/car]
  │
  ├─1:1── GamificationProfile (streak_count, points) ─N:M─ BadgeAward ─N:1─ Badge (catalog)
  │
  └─1:N─ NotificationEvent (event_type, payload, dedupe_key, created_at)
              └─N:1 per delivered channel─ NotificationDeliveryLog (channel, status)

Asset (SHARED, not owner-scoped): symbol, asset_type [gold|currency|crypto|tse_stock|manual],
  display_unit
  └─1:N─ AssetPriceSnapshot (asset FK, price, quote_currency, source, fetched_at, is_stale)
         (append-only time series; "current price" is the latest successful snapshot,
          cached in Redis/denormalized pointer for fast reads)

Currency-as-Asset: model each currency pair (e.g. USD→IRR, EUR→IRR) as an Asset row with
  asset_type=currency. FX rates then reuse the exact same AssetPriceSnapshot mechanism as
  gold/crypto/stocks — one fetch/normalize/store/stale-fallback pipeline instead of two.
```

**Multi-tenant isolation:** do NOT reach for schema-per-tenant (`django-tenants`) or a separate `Tenant`/`Organization` model. This app has one owner per row of user data, not organizations with members. The correct, much simpler pattern is: a shared Postgres schema, every owned model has a non-null `owner = FK(User, on_delete=CASCADE)`, and a shared `OwnedModel` abstract base + custom manager that defaults queries to `request.user` at the viewset layer (enforced in DRF `get_queryset`, never trusted from client input). This scales to many thousands of users on one Postgres instance and is trivial to reason about; schema-per-tenant would add operational complexity (migration fan-out, connection routing) with no benefit for single-owner personal data. **Confidence: HIGH** — this is standard Django SaaS practice for "many independent owners of private data" as distinct from "many organizations with shared, permissioned data."

**Double-entry-ish transfers:** a full general-ledger double-entry engine (chart of accounts, debits/credits, journal entries — as in `django-ledger`) is over-engineering for this domain; it exists to produce GAAP-style financial statements for businesses, not personal net-worth tracking. Instead, model a `Transfer` as an atomic pair of `Transaction` rows (one per account) linked by a `transfer_id`, created inside a single `transaction.atomic()` block, and excluded from income/expense category reporting by a `kind` discriminator (`income`/`expense`/`transfer`). This gets the correctness benefit double-entry is prized for (money is conserved, both sides always move together) without the conceptual and UI overhead of a chart of accounts. **Confidence: MEDIUM** — verified against multiple Django accounting library READMEs (django-ledger, django-jacc) showing the pattern spectrum; the "paired transaction" simplification is a standard recommendation for personal-finance-scale apps rather than business accounting.

**Cheque/status lifecycle:** use `django-fsm-2` (the maintained successor to the original `django-fsm`) to declare `pending → cleared`, `pending → bounced`, `pending → cancelled` as `@transition`-decorated methods rather than a bare `CharField` mutated ad hoc from views/tasks. This centralizes valid-transition enforcement and gives a single place to hook side effects (e.g. emit a `NotificationEvent` on `bounced`). **Confidence: HIGH** (official package docs).

**Time-series price storage:** a plain indexed PostgreSQL table (`AssetPriceSnapshot` with a composite index on `(asset_id, fetched_at DESC)`) is sufficient at this scale — a handful of asset types, price refresh intervals measured in minutes-to-hours, single-tenant-scale query volume. Do **not** add TimescaleDB as a Postgres extension dependency for v1: it adds an extra piece of infrastructure (extension install/upgrade path, hypertable migration semantics) that only pays off at high-frequency/high-cardinality ingestion (order of thousands of writes/sec) which this app is nowhere near. Revisit only if price history queries become a measured bottleneck or retention/downsampling logic becomes hard to hand-roll. **Confidence: MEDIUM** (general time-series-DB tradeoff research, not project-specific benchmarking).

## Celery Task Architecture

### Periodic (Celery Beat) — scheduled by data source characteristics

| Task | Cadence | Rationale |
|------|---------|-----------|
| `refresh_gold_currency_prices` | Every 30–60 min | tgju.org-style sources update infrequently intraday; hourly is more than sufficient for personal net-worth tracking and reduces scrape load. |
| `refresh_crypto_prices` | Every 2–5 min | Crypto is volatile and users expect near-live pricing; most exchange/aggregator APIs (e.g. CoinGecko-style) tolerate this cadence on free tiers but still need per-source rate limiting (see below). |
| `refresh_tse_prices` | Every 5–15 min, **restricted to Tehran market hours/days** via crontab (`day_of_week='sat-wed'`, `hour='9-12'` as an approximation of TSE trading hours) | Fetching outside market hours wastes calls and returns stale/closed-market data; a fixed weekly crontab is a reasonable v1 approximation — it will not account for Iranian public holidays, which is an accepted limitation to document, not solve, in v1. |
| `materialize_recurring_occurrences` | Daily | Rolls forward `RecurringItem.next_due_date` and creates the "expected" installment/bill instances reminders and predictions read from. |
| `dispatch_due_reminders` | Daily (fixed local hour) | Scans cheques/installments/bills due within the reminder window and creates `NotificationEvent`s — a single scan, not one job per reminder type, so the dedupe/window logic lives in one place. |
| `recompute_predictions` | Daily (nightly) | Safety-net batch recompute for all users/categories; see on-demand note below for the interactive path. |
| `recompute_gamification_streaks` | Daily | Evaluates whether "did the user log something today" streaks continue or break. |
| `prune_or_downsample_price_snapshots` | Weekly | Retention/downsampling job (e.g. keep raw granularity 90 days, daily-close beyond that) so the append-only price table doesn't grow unbounded — plan for this from day one even if the initial dataset is small. |

### On-demand (triggered by request/event, not beat)

- `dispatch_notification(event_id)` — queued the moment a `NotificationEvent` is created (from any producer: cheque FSM transition, recurring reminder scan, prediction anomaly, etc.), not on a schedule.
- `recompute_prediction_for_user_category(user_id, category_id)` — optionally fired right after a transaction is created/edited/deleted for faster feedback than waiting for the nightly batch; keep this **optional/deferred** for v1 (nightly batch is enough to start) to avoid recompute-storm complexity (multiple edits in quick succession triggering redundant recomputes) — if added later, debounce via a short `countdown=` delay plus an idempotency/dedupe key.
- `manual_refresh_asset_price(asset_id)` — user-triggered "refresh now" button; must be rate-limited per-user (e.g. a Redis key with a short TTL) so a user mashing refresh can't bypass the source's rate limits.
- `process_uploaded_document(document_id)` — thumbail/virus-scan/whatever post-processing once a receipt is uploaded.

### Queue topology and rate limiting

Route tasks into at least three Celery queues via `task_routes`:

- **`pricing`** — all price-fetch tasks. Run this queue's worker(s) with **low concurrency** (e.g. `--concurrency=1` or 2) dedicated to this queue. This is the load-bearing recommendation from current Celery guidance: Celery's built-in `rate_limit` throttles *per worker process*, not globally across all workers, so it does not reliably enforce a single global rate limit against an external API if multiple workers/processes consume the same queue. A dedicated low-concurrency worker (or, if stricter global limits are needed later, a Redis-based token-bucket lock or the `celery-heimdall` package) is the simpler, more correct fix for this domain's modest external-source call volumes. **Confidence: MEDIUM-HIGH** (Celery issue tracker and community guidance consistently note per-worker rate-limit semantics).
- **`notifications`** — fast, should never be blocked behind slow price-fetch I/O.
- **`default`** — predictions, gamification, cleanup, document processing.

Use `django-celery-beat`'s database-backed scheduler (`DatabaseScheduler`) rather than the static file-based schedule, so cadences (e.g. adjusting TSE market-hour windows, or pausing a source known to be rate-limiting) can be tuned from the Django admin without a redeploy.

## Notification Delivery Architecture

**Pattern: Event → Dispatcher → Channel Adapters (fan-out), not duplicated per-channel logic.**

**What:** Any producer of a reminder (cheque due-soon scan, installment/bill scan, prediction anomaly, gamification milestone) does exactly one thing: create a `NotificationEvent` row (`owner`, `event_type`, `context` payload, `dedupe_key`). It never calls email/Telegram/in-app code directly. A single Celery task, `dispatch_notification(event_id)`, is queued whenever an event is created (via a `post_save` signal or an explicit call at the point of creation — signal is fine here since the side effect, "notify someone," is exactly what should always happen). That task:

1. Loads the event and the user's `NotificationPreference` (per-channel opt-in: in-app/email/Telegram).
2. Renders one channel-agnostic message (title + body + optional deep link) from the event's type + context — one template per event type, not one per (event type × channel).
3. Loops over enabled channels and calls a common interface, logging each attempt to `NotificationDeliveryLog` for retry/audit.

**When to use:** Any time one underlying fact ("cheque #123 is due in 3 days") must reach a variable, user-configurable set of destinations. This is exactly this app's requirement (in-app + email + Telegram from day one, with room for more channels later).

**Trade-offs:** Slightly more indirection than "just call `send_mail()` from the view" for a single channel, but pays for itself immediately here since three channels are required from day one — without this pattern, "who should be notified about what" logic would otherwise be re-derived three times (once per channel) or, worse, only partially implemented per channel as they're added ad hoc.

**Example:**
```python
# notifications/channels.py
class NotificationChannel(Protocol):
    def send(self, user: User, message: RenderedMessage) -> bool: ...

class InAppChannel:
    def send(self, user, message) -> bool:
        Notification.objects.create(owner=user, title=message.title, body=message.body)
        return True

class EmailChannel:
    def send(self, user, message) -> bool:
        return bool(send_mail(message.title, message.body, None, [user.email]))

class TelegramChannel:
    def send(self, user, message) -> bool:
        if not user.settings.telegram_chat_id:
            return False
        return telegram_bot.send_message(user.settings.telegram_chat_id, message.body)

CHANNELS = {"in_app": InAppChannel(), "email": EmailChannel(), "telegram": TelegramChannel()}

# notifications/tasks.py
@shared_task(queue="notifications", autoretry_for=(Exception,), retry_backoff=True)
def dispatch_notification(event_id):
    event = NotificationEvent.objects.select_related("owner__settings").get(pk=event_id)
    message = render_message(event)  # one render, channel-agnostic
    prefs = event.owner.notification_preference
    for channel_name, enabled in prefs.enabled_channels().items():
        if not enabled:
            continue
        ok = CHANNELS[channel_name].send(event.owner, message)
        NotificationDeliveryLog.objects.create(event=event, channel=channel_name, success=ok)
```

**Confidence:** MEDIUM — the specific dispatcher/adapter shape is a synthesis of standard fan-out/observer patterns rather than a single named canonical Django package (no single dominant "django-notification-dispatcher" library was found), but the underlying pattern (event → renderer → pluggable channel adapters) is well established in notification-system design generally and directly verified against how existing Django+Telegram integration examples structure bot dispatch.

## Docker Compose Service Topology

### Services

| Service | Image/Build | Depends on | Notes |
|---------|-------------|------------|-------|
| `nginx` | nginx (reverse proxy) | `backend` (healthy), `frontend` build artifact | Routes `/api/*` → backend, `/` → built React static assets; TLS termination here or delegate to the user's own front door in self-hosted deployment. |
| `backend` | Django + gunicorn (same image for API and Celery) | `db` (healthy), `redis` (healthy), `object-storage` (healthy) | Runs migrations via a one-off `entrypoint`/init command, not inline in `command:` on every boot in prod. |
| `celery-worker-pricing` | same image as `backend`, `command: celery -A config worker -Q pricing --concurrency=1` | `db`, `redis`, `object-storage` | Isolated, low-concurrency queue for rate-limited external fetches. |
| `celery-worker-default` | same image, `-Q default,notifications` | `db`, `redis`, `object-storage` | Handles everything else; can scale concurrency up freely since it's not rate-limit sensitive. |
| `celery-beat` | same image, `command: celery -A config beat --scheduler django_celery_beat.schedulers:DatabaseScheduler` | `db`, `redis` | Single instance only — never run more than one beat process. |
| `db` | postgres (pinned version) | — | Named volume for data; healthcheck via `pg_isready`. |
| `redis` | redis (pinned version) | — | Named volume if persistence desired for beat schedule cache; healthcheck via `redis-cli ping`. |
| `object-storage` | Garage or SeaweedFS (finalized in STACK.md) | — | S3-compatible API port exposed internally; named volume for object data. |
| `frontend` (dev only) | Node/Vite dev server | — | Hot-reload dev server; in prod this is a **build stage**, not a running service — its output (static files) is copied into the image `nginx` serves from, or into a shared volume. |
| `flower` (optional) | same Celery image, `command: celery flower` | `redis` | Ops convenience for queue visibility; not required for v1 but low-cost to include. |

### Dev vs. Prod: one base file + overrides, not two divergent files

Use Docker Compose's native multi-file merge feature rather than maintaining fully separate dev/prod compose files:

- `docker-compose.yml` — base: service definitions, image build contexts, environment variable **names** (values via `.env`), internal networking, healthchecks.
- `docker-compose.override.yml` — auto-loaded in dev: bind-mounts source code into `backend`/`celery-*` for live reload, runs `manage.py runserver`/Vite dev server instead of gunicorn/built assets, exposes `db`/`redis` ports to the host for debugging with local tools.
- `docker-compose.prod.yml` — explicitly invoked via `-f docker-compose.yml -f docker-compose.prod.yml`: no source bind-mounts, gunicorn + built frontend assets, restart policies (`restart: unless-stopped`), and any resource limits.

This is the standard, officially documented Compose pattern for "one topology, two environments" and avoids the drift risk of hand-maintaining two full files. **Confidence: HIGH** (Docker's own compose file-merge behavior; widely used in the Django+Celery+Postgres+Redis reference projects surveyed).

### Internal networking

- Only `nginx` needs a host-exposed port in production. `backend`, `db`, `redis`, `object-storage`, and all `celery-*` services communicate over the Compose-internal network by service name — never expose Postgres/Redis ports to the host in prod.
- Use `depends_on: condition: service_healthy` (not just default start-ordering) for `db`/`redis`/`object-storage` dependents, since Django/Celery will fail fast if they connect before Postgres/Redis finish initializing.

## Data Flow

### Live Asset Pricing Flow

```
Celery Beat (per-source schedule)
    ↓
[Source Adapter: fetch()]  ── try primary API → on failure/timeout, try scrape fallback
    ↓ (raw response)
[Source Adapter: normalize()]  → common shape {asset_symbol, price, quote_currency, fetched_at, source}
    ↓
[Sanity check]  → reject/flag if price deviates implausibly (e.g. >X%) from last snapshot
    ↓ (on success)                              ↓ (on total failure)
[Store: AssetPriceSnapshot.objects.create(...)]   [Mark Asset.last_fetch_status=failed;
    ↓ append-only, never overwrite                  do NOT write a new snapshot]
[Update "current price" pointer]                              │
    (denormalized latest-snapshot FK or Redis cache key)       │
    ↓                                                          │
[Valuation service, at READ time] ←───────────────────────────┘
    reads latest successful snapshot regardless of when fetch last ran;
    computes `stale_since = now - snapshot.fetched_at` and surfaces it to the API response
    ↓
[AssetHolding.quantity × latest price]  → per-asset current value
    ↓
[Currency conversion via currency-as-Asset FX snapshots]  → converted to user's default_currency
    ↓
[Net worth aggregation]  = Σ(account balances, converted) + Σ(asset valuations, converted)
    ↓
[Goals progress] reads the same converted valuations for accounts/assets a goal is linked to
```

**Where stale-price handling and scraping fallback live:** entirely inside the per-source fetch adapter and the valuation read path — **never** in the request/response cycle itself. The API/valuation layer only ever reads already-stored snapshots; it never calls an external price source synchronously. This is the key architectural guarantee: a slow or down third-party source can only ever produce *stale* data (annotated as such in the API response so the frontend can show "prices as of X"), never a slow or broken page load for the user. Retry/backoff for transient fetch errors belongs in the Celery task itself (`autoretry_for` + `retry_backoff=True`), not in the valuation layer.

### Transaction / Net-Worth Flow

```
User creates Transaction (or Transfer) via API
    ↓
[ledger service] validates account ownership, wraps Transfer in transaction.atomic()
    ↓
[Account balance] recomputed (either via signal on save, or read-time aggregate — recommend
    read-time SUM() with a cached/denormalized balance refreshed by signal for fast reads,
    since balance-on-every-read is simplest to keep correct and this app's per-account
    transaction volume is low)
    ↓
[valuation service] includes updated balance in next net-worth read
    ↓                                              ↓
[predictions] (nightly batch reads          [goals] (progress recompute reads
 ledger history + recurring items)           account/asset valuations)
    ↓
[gamification] (daily streak recompute reads whether a transaction was logged today)
```

### Reminder / Notification Flow

```
Celery Beat: dispatch_due_reminders (daily scan across cheques + recurring items)
    ↓
[NotificationEvent created per due item] (dedupe_key prevents re-notifying same due date twice)
    ↓ (signal or explicit .delay())
[dispatch_notification task] renders one message, reads NotificationPreference
    ↓
[fan out to enabled channels: in-app / email / Telegram] (see Notification Delivery Architecture)
    ↓
[NotificationDeliveryLog] records success/failure per channel for audit/retry
```

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|---------------------------|
| 1 user (today) | Exactly the architecture above; no special-casing single-user — this is the point of building multi-tenant-shaped data from day one. |
| Tens–low hundreds of users (friends/family self-hosting) | Shared `Asset`/`AssetPriceSnapshot` catalog already amortizes external API load across all users — this is the single biggest win of the shared-catalog design. Watch Celery `pricing` queue throughput if many users each hold different obscure TSE symbols (more distinct symbols to fetch, not more fetches per user). |
| Thousands+ users | Single Postgres + single Redis + single Celery topology remains appropriate; first real bottlenecks are (a) price snapshot table growth (mitigated by the retention/downsampling task already planned), and (b) `celery-worker-default` throughput for nightly batch prediction/gamification recompute across all users (mitigate by scaling worker concurrency/replica count for that queue only — `pricing` stays low-concurrency regardless of user count since it's bounded by distinct assets, not users). |

### Scaling Priorities

1. **First bottleneck:** unbounded growth of `AssetPriceSnapshot` (an append-only table fed by several-minutes-cadence crypto fetches) — mitigate with the weekly retention/downsampling Celery task from day one, not as a later fire-fight.
2. **Second bottleneck:** nightly batch jobs (`recompute_predictions`, `recompute_gamification_streaks`) scanning all users — mitigate by chunking into per-user sub-tasks (`chord`/`group` fan-out) so one slow user's data doesn't serialize behind everyone else's, once user count grows meaningfully. Not needed for v1.

## Anti-Patterns

### Anti-Pattern 1: Building a full general-ledger accounting engine

**What people do:** Reach for `django-ledger`-style chart-of-accounts/journal-entry/debit-credit modeling because "it's the correct accounting way."
**Why it's wrong:** This app tracks personal net worth and spending, not GAAP financial statements for a business. A full ledger engine adds a chart-of-accounts UI concept, journal entry double-posting for every single transaction, and reconciliation concepts users won't understand or need.
**Instead:** Paired-`Transaction` transfers (see Conceptual Data Model) get money-conservation correctness without the accounting-domain UI/UX overhead.

### Anti-Pattern 2: Schema-per-tenant multi-tenancy (`django-tenants` style)

**What people do:** Assume "multi-tenant" means separate schemas/databases per tenant, because that's the common pattern for B2B SaaS with organizations.
**Why it's wrong:** This app has individual owners of private data, not organizations with members and cross-member permissions. Schema-per-tenant adds migration fan-out and connection-routing complexity for zero benefit here.
**Instead:** Shared schema, `owner` FK on every owned model, enforced queryset scoping at the API layer.

### Anti-Pattern 3: Calling external price/FX APIs synchronously inside a request/response cycle

**What people do:** "Refresh now" buttons or valuation reads that call the gold/crypto/TSE source directly inline.
**Why it's wrong:** Ties API response time and reliability to third-party uptime and rate limits; a slow scrape source makes the whole app feel broken.
**Instead:** All fetches happen in Celery tasks that only ever write to `AssetPriceSnapshot`; all reads (including "refresh now") only ever read the latest stored snapshot, optionally *queuing* a background refresh and returning immediately with the current (possibly stale, clearly labeled) value.

### Anti-Pattern 4: Storing pre-converted "default currency" amounts as source of truth

**What people do:** Add a `amount_in_default_currency` field directly on `Transaction`/`AssetHolding`, computed once at write time.
**Why it's wrong:** Goes stale the instant the user changes their default currency setting or a later FX/price update arrives; requires a backfill migration every time.
**Instead:** Store only original amount + currency; convert at read time in the `valuation` service using the latest FX snapshot (itself just another `Asset`'s price series).

### Anti-Pattern 5: Duplicating "who to notify and how" per channel

**What people do:** Each reminder-producing feature (cheques, installments, predictions) calls `send_mail()` and a Telegram HTTP call directly, inline, each with its own opt-in checks.
**Why it's wrong:** Three (or more) parallel, drifting implementations of the same "should this user be notified" logic; adding a fourth channel means touching every producer.
**Instead:** Event → Dispatcher → Channel Adapters pattern (see Notification Delivery Architecture) — producers only ever create a `NotificationEvent`.

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|----------------------|-------|
| Gold/currency reference source (e.g. tgju.org-style) | Celery periodic task, API if available else scrape adapter, normalized into `AssetPriceSnapshot` | Likely scrape-fallback candidate; treat as an `Asset` catalog entry like any other source, isolate scrape parsing behind the adapter so source-format breakage is a one-file fix. |
| Crypto exchange/aggregator API | Celery periodic task, dedicated low-concurrency `pricing` queue | Confirm exact API/rate limits during stack research; design adapter to accept swapping providers without touching the rest of the pipeline. |
| Iran stock market (بورس/TSE) data source | Celery periodic task, market-hours-restricted crontab | Likely the highest-risk source for scraping fragility and holiday-calendar gaps; flagged for deeper phase-specific research. |
| Telegram Bot API | `TelegramChannel` adapter, outbound HTTP call keyed by user's linked `telegram_chat_id` | Requires a one-time "link your Telegram" flow (user starts a chat with the bot, bot captures `chat_id`) — a small onboarding feature, not just a notification detail. |
| Email (SMTP/transactional provider) | `EmailChannel` adapter via Django's `send_mail`/`EmailMultiAlternatives` | Standard Django email backend config; self-hosted deployment needs either its own SMTP relay or a transactional email provider credential. |
| Self-hosted S3-compatible object storage | `django-storages` custom/S3 backend pointed at the in-Compose object-storage service endpoint | Provider choice (Garage/SeaweedFS/etc.) deferred to STACK.md; architecture only requires an S3-compatible API surface. |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|----------------|-------|
| `ledger` ↔ `valuation` | Direct Python import/read (same process, ORM query) | No API boundary needed internally; `valuation` is a read-only aggregator over `accounts`/`assets`. |
| `cheques`/`recurring` ↔ `notifications` | `NotificationEvent` creation only (no direct channel calls) | This is the one boundary that must stay decoupled — producers never import `EmailChannel`/`TelegramChannel` directly. |
| `assets` (fetch adapters) ↔ `assets` (storage/valuation) | Celery task boundary | Fetch/normalize code and read/valuation code should not share mutable state; the only contract between them is the `AssetPriceSnapshot` table. |
| API layer (`api/`) ↔ domain apps | Thin serializer/viewset calling into domain service functions | Keeps business logic reusable from Celery tasks and future automation (e.g. eventual bank-import) without duplicating it in views. |

## Build Order / Component Dependency Graph

```
Users/Auth + UserSettings (default currency, locale, calendar)
Object storage service (infra — stand up in Compose early; wire into features opportunistically)
    │
    ├──> Accounts ──┬──> Categories ──> Transactions (+ Transfers)  ──────────┐
    │               │                          │                             │
    │               ├──> Cheques (FSM)  ───────┤                             ▼
    │               │        │                 │                     Predictions
    │               ├──> Recurring/Installments │                     (needs tx history +
    │               │        │                 │                      recurring items)
    │               │        ▼                 ▼
    │               │   NotificationEvent producers ──> Notification Dispatcher
    │               │                                    (build skeleton early, in parallel;
    │               │                                     wire producers as each domain lands)
    │               │
    │               └──> (balances feed Valuation layer, below)
    │
    ├──> Assets (catalog + holdings + price snapshots + fetch adapters)
    │        │
    │        ▼
    └──> Valuation / Default-Currency Aggregation Layer
              │
              ├──> Goals (progress derived from real account/asset balances)
              └──> Net Worth view

Gamification  ← depends on Transactions + Goals + Categories (built last — a feedback layer
                on top of everything else, has nothing to read until those exist)
```

**Sequencing notes:**
- **Auth/Settings and the object-storage service are infrastructure, not features** — stand both up in the very first phase since almost everything else FKs to `owner` or eventually attaches a document.
- **Accounts before Transactions before Predictions** is a hard dependency chain — predictions need transaction history, transactions need accounts to move money between.
- **Cheques and Recurring/Installments can be built in parallel with each other** (both depend only on Accounts + Categories, not on each other), but both should land *after* a first working Transactions flow so the FSM/reminder patterns aren't being designed and validated against a moving-target core domain.
- **The Notification dispatcher skeleton (Event model, dispatch task, channel adapter interface) is worth building early** — even before Cheques/Recurring exist — so that each subsequent reminder-producing feature only ever needs to add "create a NotificationEvent," never touch delivery mechanics.
- **Assets is an independent track** from Accounts/Transactions (different data, different external integrations) and can be developed in parallel by the time Accounts exists; it converges with the ledger side only at the Valuation layer.
- **Valuation must exist before Goals** are meaningful, since goal progress is explicitly defined (per PROJECT.md) as derived from real account/asset balances, not an abstract number.
- **Predictions require real transaction history to be useful** — this is a product/data reality, not just a code dependency: even once the recompute task exists, its output is low-value until several months of data accumulate. Build the mechanism early enough to start collecting a v1 rolling-average baseline, but do not expect meaningful predictions at launch.
- **Gamification is last** by nature — it is entirely a feedback layer over Transactions/Goals/Categories and has no independent data of its own to justify earlier investment.

## Sources

- [django-ledger](https://github.com/arrobalytics/django-ledger) — double-entry accounting engine reference (used to justify NOT adopting a full ledger for this domain)
- [django-jacc](https://github.com/kajala/django-jacc) — simpler debit/credit Django accounting pattern reference
- [django-fsm-2](https://github.com/django-commons/django-fsm-2) — maintained finite-state-machine library for Django model status lifecycles
- [Celery — Time Limits and Rate Limits (DeepWiki)](https://deepwiki.com/celery/celery/3.5-time-limits-and-rate-limits) — per-worker vs. global rate-limit semantics
- [Rate Limiting Celery Tasks — Appliku](https://appliku.com/post/rate-limiting-celery-tasks/) — dispatcher/queue-based throttling patterns for external API calls
- [celery-heimdall](https://pypi.org/project/celery-heimdall/) — global rate limiting / unique-task alternative if per-worker limits prove insufficient later
- [django-money-rates](https://github.com/evonove/django-money-rates) and related django-money ecosystem — currency conversion caching/persistence best practices (avoid hardcoding, avoid per-request upstream calls, cache + persist for audit and fallback)
- [TimescaleDB vs. PostgreSQL comparison — pgbench.com](https://pgbench.com/comparisons/postgres-vs-timescaledb/) and [Tiger Data](https://www.tigerdata.com/learn/the-best-time-series-databases-compared) — informed the "plain indexed table is sufficient at this scale" recommendation
- [Building Resilient REST API Integrations: Cache-Aside, Stale Fallback — Medium](https://medium.com/@oshiryaeva/building-resilient-rest-api-integrations-cache-aside-stale-fallback-and-background-refresh-9028e5497dfb) — stale-fallback/graceful-degradation pattern informing the pricing data flow
- [Docker Compose Django/Celery/Redis/Postgres reference stacks — saasitive.com](https://saasitive.com/tutorial/django-celery-redis-postgres-docker-compose/), [TestDriven.io](https://testdriven.io/courses/django-celery/docker/), [farhad0085/django-postgres-nginx-redis-celery-react-docker](https://github.com/farhad0085/django-postgres-nginx-redis-celery-react-docker) — service topology and dependency patterns
- Docker Compose multi-file merge (`docker-compose.yml` + `docker-compose.override.yml` + explicit `-f` prod overlay) — official Docker Compose file-merging behavior, standard practice across all reference stacks surveyed
- Project context: `/Users/arman/Projects/expenditure/.planning/PROJECT.md`

---
*Architecture research for: Bilingual personal finance / expense tracking web app*
*Researched: 2026-07-10*
