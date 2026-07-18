# Phase 11: Goals & Spend Prediction - Research

**Researched:** 2026-07-18
**Domain:** Django/DRF aggregation + Celery snapshot cadence + React/MUI display (bilingual finance)
**Confidence:** HIGH (every claim below is grounded in a file/line inspected this session; the few genuinely-open design points are flagged)

## Summary

Phase 11 is almost entirely a **composition-and-reuse** phase, not a greenfield one. Both features stand on machinery that already exists and is battle-tested in Phases 4/6/8/9/10:

- **Goal progress (GOAL-03)** is a per-*leg* re-slice of the Phase-10 net-worth aggregator. `apps/assets/valuation.py` already exposes the exact pure functions needed (`value_irr`, `pivot_irr_to`, `rate_as_of`, `value_source_triples`, `money_str`). The one gap: the net-worth aggregator sums **all** accounts per-currency, but a Goal needs the balance of **specific linked** accounts. There is **no existing single-account-in-default-currency helper** — it must be composed from `Account.opening_balance + Sum(transactions.amount)` (the Phase-4 `txn_sum` pattern) plus the valuation primitives.
- **Spend prediction (PRED-01)** = the Phase-4 per-category `Sum("amount")` aggregation (`apps/accounting/viewsets.py:141-146`) split by the **`Occurrence.transaction` OneToOne** (confirmed present, `related_name="occurrence"`) into variable vs recurring, plus the materialized `Occurrence` schedule for next month. The snapshot (PRED-02) mirrors the append-only, idempotent-`get_or_create`, Jalali-month, Asia/Tehran-anchored beat-task discipline already used by `apps/recurring/tasks.py` and `apps/assets/tasks.py`.

**Primary recommendation:** Create **`apps/goals`** (Goal model + M2M + progress-computing serializer via an extracted per-leg aggregator) and **`apps/predictions`** (PredictionSnapshot model + monthly idempotent beat + read endpoints). Reuse `apps/assets/valuation.py` primitives verbatim; do **not** duplicate the private `apps/reporting/services._to_irr` — promote it or reimplement thinly. The single biggest non-obvious design point the planner must resolve up front: **prediction and goal figures must be converted to `default_currency`** (the Phase-4 per-category sums are per-currency and never blended), and D-03's formula glosses over this.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01 (Goal progress semantics):** Progress = current linked balance ÷ target, both in `default_currency` ("reach this balance by this date"). Absolute linked balance IS progress — funds present at creation count immediately. Target + deadline stored in `default_currency`. UI shows raw progress % + neutral deadline — NO on-track/behind pace or projected completion (v2 / REFINE-03). No starting-balance snapshot.
- **D-02 (Goal linkage):** `Goal` → M2M many accounts and/or assets. Denominator = target; numerator = Σ(each linked account balance + asset value), each converted to `default_currency`, reusing Phase-10 conversion + `apps/assets/valuation.py` (`value_irr`/`pivot_irr_to`) — the SAME leg functions the net-worth aggregator uses. Stale linked asset → surface stale indicator, value still counts (last-known, never blanked). Same account/asset MAY link to multiple goals (overlap allowed, no exclusivity).
- **D-03 (Prediction method):** `predicted[category] = rolling_avg(last 3 months of NON-recurring transactions in category) + Σ(scheduled recurring amounts due next month in category)`. Recurring-originated tx identified EXACTLY via `Occurrence.transaction` OneToOne back-link (exclude from average, count once from schedule). Expense categories only. <3 months history uses whatever exists. Structure averaging as a replaceable step (v2 seasonality).
- **D-04 (Cadence + comparison):** Monthly Celery beat writes an IMMUTABLE per-category `PredictionSnapshot` for the coming month. PRED-02 compares the LOCKED snapshot for month M vs actual spend accumulating in M. On-demand recompute is NOT the source of truth. Heavy compute stays in Celery, never the request path.
- **D-05 (Reused/locked):** rolling-average NOT seasonal; Decimal everywhere; per-category sums reuse Phase-4 + Phase-10 conversion; owner-scoped end-to-end (`.for_user()`).

### Claude's Discretion
- App boundaries (new `apps/goals`, prediction in `apps/reporting` vs new `apps/predictions`).
- The exact averaging structure (must be swappable).
- Whether to use `LinearProgress` vs the reused `@mui/x-charts` `BarChart` (UI-SPEC already resolved: `LinearProgress` for goals, `BarChart` for predicted-vs-actual, with a bar-list fallback).
- Snapshot scheduling mechanism (see Open Questions — Jalali-month boundary in a Gregorian crontab).

### Deferred Ideas (OUT OF SCOPE)
- Seasonality-aware / statistical forecasting → v2 (structure the averaging step swappable).
- Projected-completion-date / on-track-behind pace → v2 (REFINE-03).
- Envelope-style link exclusivity → rejected for v1 (overlap allowed).
- Goal-reached notifications (`NotificationEvent` at 100%) → not required; note only.
- Gamification of goals/streaks → Phase 12.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| GOAL-01 | Create goal with target + deadline (in `default_currency`) | `Goal(OwnedModel)` + `OwnedModelViewSet` CRUD (`apps/core/viewsets.py:22-33`); target as `DecimalField(20,3)`; deadline `DateField` (Gregorian at rest); currency snapshotted on the row |
| GOAL-02 | Link goal to one-or-more accounts/assets (M2M) | `ManyToManyField(Account)` + `ManyToManyField(Asset)`; owner-scope the write via serializer `PrimaryKeyRelatedField(queryset=...for_user(user))` (see Pitfall 5) |
| GOAL-03 | Auto-derived progress from linked balances | Compose per-leg: account balance (`opening_balance + Sum(transactions.amount)`, `apps/accounting/serializers.py:25-36`) + `value_irr(asset)` → `pivot_irr_to(..., default_currency)`; stale via `value_source_triples` + `catalog.catalog_is_stale` |
| PRED-01 | Predict next-month per-category spend from history + recurring | Phase-4 per-category `Sum("amount")` (`apps/accounting/viewsets.py:141-146`) split by `occurrence__isnull` + `Occurrence` due next month (`expected_amount`, `recurring_item.category`) |
| PRED-02 | View predicted-vs-actual per category | Immutable `PredictionSnapshot` (locked predicted) vs live current-month actual `Sum("amount")`; two read endpoints the `/spend-forecast` screen consumes |
</phase_requirements>

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Goal CRUD + link validation | API / Backend (`apps/goals` viewset+serializer) | — | Owned-model CRUD with owner-scoped M2M validation; no client-side money math (D-01) |
| Goal progress aggregation | API / Backend (goals service, request path) | Database | Per-leg balance + valuation reuse; light enough for the request path (unlike price *fetches*, which stay in Celery). N+1-bounded via prefetch |
| Prediction compute (rolling avg + recurring) | **Celery** (monthly beat) | Database | D-04: heavy/locked compute is a beat task writing an immutable snapshot; NEVER request-path recompute |
| Predicted-vs-actual read | API / Backend (predictions viewset) | Database | Reads the locked snapshot + a live current-month actual `Sum` |
| External price freshness for goal assets | **Celery** (existing Phase-8/9 refresh tasks) | — | Goals only *read* `catalog.latest_rate` / staleness; they never fetch (project rule) |
| Goal/forecast display, i18n, charts | Frontend (React/MUI) | — | Two new screens; money arrives pre-pivoted as strings; UI does zero conversion |

---

## Standard Stack

**No new dependency, backend or frontend.** Everything is already installed and in use.

### Core (reuse verbatim)
| Module / Symbol | Location | Purpose | Why Standard |
|---|---|---|---|
| `value_irr(asset, as_of=None)` | `apps/assets/valuation.py:122-145` | Asset → IRR (price-kinds: qty×rate; manual: snapshot×fx) | The single asset-value code path; net-worth reuses it (10-01) |
| `pivot_irr_to(irr, default_currency, as_of=None)` | `apps/assets/valuation.py:148-160` | IRR → `default_currency` display pivot | Identity for IRR; degrades to None (never crashes) |
| `rate_as_of(symbol, slug, as_of)` | `apps/assets/valuation.py:61-81` | symbol→IRR rate; IRR passes through ×1 | as_of=None = current `catalog.latest_rate` path |
| `value_source_triples(asset, default_currency)` | `apps/assets/valuation.py:163-183` | `(slug,symbol,ignore_age)` staleness triples for an asset | Feeds `catalog.catalog_is_stale` for the aggregate stale flag |
| `money_str(value)` | `apps/assets/valuation.py:36-58` | Decimal → plain wire string; None-safe | Never float, never sci-notation; the money wire format |
| `catalog.catalog_is_stale(slug,symbol,ignore_age)` | `apps/assets/catalog.py` (used `services.py:236-239`) | Per-source current staleness | Drives the reused `StalePriceBadge` |
| Phase-4 per-category aggregation | `apps/accounting/viewsets.py:141-146` | `filter(kind="expense").values("account__currency","category_id","category__name").annotate(total=Sum("amount")).order_by(...)` | The exact historical/actual spend query to reuse |
| `Occurrence.transaction` OneToOne | `apps/recurring/models.py:95-101` | Exact recurring-vs-variable discriminator | `related_name="occurrence"` — see Pitfall 2 for the precise filter path |
| `next_jalali_month` / `_days_in_jalali_month` | `apps/recurring/cadence.py:34-57` | Jalali month stepper (jdatetime 5.3.0) | The month-boundary primitive for "next month" windows |
| `OwnedModel` / `.for_user()` | `apps/core/models.py:5-49` | Owner scoping base + queryset | Every owned model + Celery ownership convention |
| `OwnedModelViewSet` | `apps/core/viewsets.py:22-33` | Auto owner-scoped CRUD | Goal CRUD base |

### Supporting (frontend, reuse verbatim)
| Symbol | Location | Purpose |
|---|---|---|
| `formatMoney(value, currency, locale)` | `frontend/src/lib/money/formatMoney.ts:125` | Every money figure (string in → string out) |
| `StalePriceBadge` (`{isStale, lastSuccessfulFetchAt}`) | `frontend/src/features/assets/StalePriceBadge.tsx:13-17` | Goal stale indicator, verbatim |
| `useNetWorthQuery` idiom | `frontend/src/lib/api/useNetWorth.ts:67-90` | TanStack `useQuery` throw-on-!ok pattern to copy |
| `@mui/x-charts` `BarChart` | (installed v9.10.0; `LineChart` used in `features/networth/Trend.tsx:13`) | Predicted-vs-actual bars |
| `useCalendarConfig` / `apiToDateObject` | `frontend/src/lib/date/` (used `Trend.tsx:56-57`) | Deadline + "this month" display in `calendar_pref` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|---|---|---|
| Composing per-leg goal aggregator from valuation.py | Calling `net_worth()` and slicing | REJECTED — `net_worth()` sums ALL accounts per-currency; it cannot isolate a goal's *specific* linked accounts. Must compose per-leg. |
| New `apps/predictions` | Put snapshot in `apps/reporting` | Reporting is already the net-worth home; a separate `predictions` app keeps the snapshot model + beat + endpoints cohesive. Discretion — either is defensible. |
| `@mui/x-charts` `BarChart` | Stock `LinearProgress` bar-list | UI-SPEC names both acceptable; BarChart reuses the Phase-10 investment (preferred), bar-list is the simplest-correct fallback. |

**Installation:** none — `npm install` / `pip install` add nothing this phase.

**Version verification:** No registry check performed because **zero packages are added**. jdatetime is pinned at 5.3.0 and `j_days_in_month` is confirmed absent (worked around in `cadence.py:12-13`, `20-31`) `[VERIFIED: apps/recurring/cadence.py]`. `@mui/x-charts` v9.10.0 installed Phase 10 `[CITED: 11-UI-SPEC.md, 10-UI-SPEC.md]`.

---

## Architecture Patterns

### System Data Flow

```
                          ┌─────────────────── GOALS (request path) ───────────────────┐
  POST/PATCH /api/goals/  │  GoalViewSet (OwnedModelViewSet)                            │
  ────────────────────────►    → GoalSerializer  (validate M2M owner-scoped)           │
                          │        └─ writes Goal + goal_accounts + goal_assets M2M     │
  GET /api/goals/         │  GoalViewSet.list → GoalSerializer.get_progress(goal)       │
  ────────────────────────►     └─► goals.services.goal_progress(goal, user):          │
                          │            Σ account_value_irr(acct)   [opening+Σtxn]×rate  │
                          │          + Σ value_irr(asset)          [valuation.py]       │
                          │          → pivot_irr_to(total, default_currency)            │
                          │          → is_stale (value_source_triples + FX triples)     │
                          │          → {current, target, progress_pct, is_stale, ...}   │
                          └─────────────────────────────────────────────────────────────┘

                          ┌────────────── PREDICTION (Celery beat, D-04) ──────────────┐
  beat (Asia/Tehran) ─────►  predictions.tasks.build_prediction_snapshots():           │
                          │    for each user (owner-scoped):                            │
                          │      period = current Jalali month (jdatetime)              │
                          │      for each EXPENSE category:                             │
                          │        avg  = rolling_average(cat, 3 months,                │
                          │                 exclude occurrence__isnull=False)           │
                          │        rec  = Σ Occurrence due-next-month in cat            │
                          │        predicted = (avg + rec) → default_currency           │
                          │        get_or_create PredictionSnapshot  ← IMMUTABLE        │
                          └─────────────────────────────────────────────────────────────┘
                                              │ writes (append-only)
                                              ▼
  GET /api/predictions/current/  ── reads locked snapshot(period=this month)
  ────────────────────────────────  + live actual Sum("amount") this month
        → [{category, predicted, actual, delta}]  → /spend-forecast screen
```

### Recommended Structure
```
backend/apps/goals/
├── models.py          # Goal(OwnedModel) + M2M to Account, Asset
├── services.py        # goal_progress(goal, user) — the per-leg aggregator
├── serializers.py     # GoalSerializer (owner-scoped M2M + SerializerMethodField progress)
├── viewsets.py        # GoalViewSet(OwnedModelViewSet)
├── migrations/
└── tests/

backend/apps/predictions/
├── models.py          # PredictionSnapshot(OwnedModel) — immutable per (owner, period, category)
├── services.py        # rolling_average() [swappable], recurring_next_month(), current-month actuals
├── tasks.py           # build_prediction_snapshots @shared_task (monthly beat)
├── views.py           # PredictionCurrentView(APIView) — predicted-vs-actual
├── migrations/
└── tests/

frontend/src/features/goals/           # GoalsPage, GoalCard, AddEditGoalDialog
frontend/src/features/predictions/     # SpendForecastPage, PredictedVsActualCard
frontend/src/lib/api/useGoals.ts       # CRUD + progress hooks
frontend/src/lib/api/useSpendForecast.ts
frontend/src/i18n/locales/{en,fa}/{goals,predictions}.json
```

### Pattern 1: Per-leg goal aggregator (compose, don't call `net_worth()`)
**What:** Goal progress sums only the goal's *linked* legs, converting each to `default_currency`.
**When:** GOAL-03, in the request path (serializer method → service).
```python
# apps/goals/services.py — SKETCH grounded in the Phase-10 primitives.
# Source: apps/reporting/services.py:139-171, apps/assets/valuation.py
from decimal import Decimal
from apps.assets import catalog
from apps.assets.valuation import (
    FX_SLUG, money_str, pivot_irr_to, rate_as_of, value_irr, value_source_triples,
)
from apps.accounting.models import Transaction

def _account_balance_irr(account, user):
    # opening_balance + Σ txn.amount (signed storage → one Sum) — the Phase-4 rule.
    txn_sum = (Transaction.objects.for_user(user)
               .filter(account=account)
               .aggregate(s=models.Sum("amount"))["s"] or Decimal("0"))
    balance = account.opening_balance + txn_sum
    rate = rate_as_of(account.currency, FX_SLUG, None)   # symbol→IRR, IRR passes ×1
    return None if rate is None else balance * rate       # None → degrade this leg to 0

def goal_progress(goal, user, default_currency):
    total_irr = Decimal("0")
    triples = set()
    for acct in goal.accounts.all():                      # prefetch_related upstream
        total_irr += _account_balance_irr(acct, user) or Decimal("0")
        if acct.currency and acct.currency != "IRR":
            triples.add((FX_SLUG, acct.currency, False))
    for asset in goal.assets.all():
        total_irr += value_irr(asset, as_of=None) or Decimal("0")   # never blanks
        triples |= value_source_triples(asset, default_currency)
    if default_currency != "IRR":
        triples.add((FX_SLUG, default_currency, False))
    current = pivot_irr_to(total_irr, default_currency, None)
    is_stale = any(catalog.catalog_is_stale(slug=s, symbol=sy, ignore_age=ig)
                   for (s, sy, ig) in triples)
    return {"current": money_str(current), "is_stale": is_stale, ...}
```
**Note:** `apps/reporting/services._to_irr` (services.py:95-103) does exactly the `rate_as_of`-then-multiply step but is **private**. Recommend promoting it to `valuation.py` as a public `currency_to_irr(amount, currency, as_of)` and reusing it in BOTH reporting and goals (one code path, no drift — matches the whole "Don't Hand-Roll" discipline of Phase 10). See Open Question 1.

### Pattern 2: Exact recurring-vs-variable split
**What:** Variable-only expense history for the rolling average.
```python
# The reverse OneToOne accessor on Transaction is `occurrence` (related_name, models.py:98).
# Querying Transaction directly, the path is `occurrence`, NOT `transaction__occurrence`.
variable = (Transaction.objects.for_user(user)
            .filter(kind="expense", occurrence__isnull=True))     # exclude recurring-originated
# recurring-originated (for reference) = .filter(occurrence__isnull=False)
```
> ⚠️ CONTEXT.md D-03 writes `transaction__occurrence__isnull=False`. That path is only valid from a model that *has* a `transaction` FK. When filtering the `Transaction` queryset itself (which is what the average needs), the correct lookup is **`occurrence__isnull`**. Flag for the planner.

### Pattern 3: Recurring due next month (from the materialized schedule)
**What:** Σ scheduled recurring amounts due next Jalali month, per category.
```python
# Occurrences are materialized today+45 days ahead (apps/recurring/tasks.py:40, 58-104),
# so next month's rows exist by the time a monthly beat runs. Use expected_amount +
# recurring_item.category. RecurringItems are ALWAYS expenses (models.py:36 docstring).
next_month_occ = (Occurrence.objects.for_user(user)
                  .filter(due_date__gte=start_next, due_date__lt=start_after_next)
                  .values("recurring_item__category_id", "recurring_item__currency")
                  .annotate(s=Sum("expected_amount"))
                  .order_by("recurring_item__category_id"))   # explicit order_by — Pitfall 1
```
**When to use:** Prefer `Occurrence` (the authoritative materialized schedule) over recomputing from `RecurringItem.next_due_date` (which the materialize task keeps advancing forward — it is not a reliable "next month" cursor).

### Pattern 4: Immutable monthly snapshot, idempotent get_or_create
**What:** D-04 locked forecast; mirrors `Occurrence` materialization idempotency.
```python
# apps/predictions/tasks.py — mirrors apps/recurring/tasks.py:63, 87-96 and the
# OwnedModel Celery ownership convention (apps/core/models.py:35-41).
today = timezone.now().astimezone(ZoneInfo("Asia/Tehran")).date()
period = jdatetime.date.fromgregorian(date=today).strftime("%Y-%m")   # Jalali "YYYY-MM"
PredictionSnapshot.objects.get_or_create(          # NEVER .update() — immutable (Pitfall 2)
    owner=user, period=period, category=cat,
    defaults={"predicted_amount": predicted, "currency": default_currency},
)
```

### Anti-Patterns to Avoid
- **Calling `net_worth()` for goal progress** — it cannot isolate the goal's specific linked accounts (sums all per-currency).
- **Blending per-currency sums** — the Phase-4 report is deliberately per-`account__currency` and *never* blended (`viewsets.py:26-44`). Prediction & goal totals MUST convert each currency leg to `default_currency` before summing. See Pitfall 3.
- **Filtering `Transaction` by `transaction__occurrence`** — wrong path; use `occurrence__isnull`.
- **Updating a `PredictionSnapshot`** — it is the locked source of truth; only `get_or_create`.
- **Gregorian `crontab(day_of_month=1)` as "start of month"** — Jalali month ≠ Gregorian month. See Open Question 2.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Asset → default_currency value + staleness | A second valuation path | `value_irr` + `pivot_irr_to` + `value_source_triples` | One code path (10-01); a copy drifts against net-worth |
| currency amount → IRR | Inline `amount * rate` | Promote `reporting._to_irr` → public `currency_to_irr` and reuse | Avoids a 3rd copy of the same rate-lookup-and-multiply |
| Jalali month arithmetic | Gregorian `relativedelta(months=1)` | `apps/recurring/cadence.py` (`next_jalali_month`) | Jalali months drift ~19-21 days vs Gregorian; jdatetime 5.3.0 lacks `j_days_in_month` |
| Recurring-vs-variable classification | A heuristic (note text / amount matching) | `Occurrence.transaction` OneToOne (`occurrence__isnull`) | Exact, not heuristic — the whole point of D-03 |
| Per-category spend Sum | New aggregation | The Phase-4 `values().annotate(Sum)` (viewsets.py:141-146) | Signed-storage negate rule + Pitfall-4 `order_by` already solved |
| Money string formatting | `str(Decimal)` / float | `money_str` (backend) / `formatMoney` (frontend) | Handles overflow-degrade-to-null, sci-notation, per-currency decimals |
| Owner scoping | Manual `.filter(owner=...)` | `OwnedModel.for_user()` + `OwnedModelViewSet` | Structurally hard to forget (core discipline) |
| Stale indicator UI | New chip | `StalePriceBadge` verbatim (`{isStale, lastSuccessfulFetchAt}`) | Source-agnostic; already handles Jalali relative time |

**Key insight:** This phase's correctness is defined by *reusing exactly one* of each existing primitive. Every "new" computation here is a re-composition of Phase 4/8/9/10 code — the risk is drift from a second copy, not missing functionality.

---

## Runtime State Inventory

Phase 11 is **additive/greenfield** (two new models, two new apps, two new screens) — not a rename/refactor/migration. No existing stored data, service config, OS-registered state, secrets, or build artifacts are renamed or relocated.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None — new tables only (`goals_goal`, M2M join tables, `predictions_predictionsnapshot`) | Fresh migrations |
| Live service config | **One addition:** a new `CELERY_BEAT_SCHEDULE` entry (`build-prediction-snapshots`). DatabaseScheduler syncs it to a `PeriodicTask` DB row on beat startup (Pitfall-8 stable-name rule applies — pick the name once, never rename) | Add beat entry + ensure the worker consumes the task's queue (default `celery`) |
| OS-registered state | None | — |
| Secrets/env vars | None | — |
| Build artifacts | None (two new Django apps must be added to `INSTALLED_APPS` in `config/settings/base.py`) | Register apps |

---

## Common Pitfalls

### Pitfall 1: `Meta.ordering` leaking into `GROUP BY` (repo Pitfall 4/6)
**What goes wrong:** `Transaction` (`ordering=["-date","-id"]`) and `Category`/`Occurrence` all have `Meta.ordering`. A `.values().annotate(Sum)` without a trailing `.order_by()` leaks those columns into `GROUP BY`, splitting per-category sums into per-(category,date) rows.
**How to avoid:** Every aggregation in this phase MUST end with an explicit `.order_by(...)` — exactly as `viewsets.py:145` and `services.py:141-148` already do.
**Warning signs:** Category totals that look "too granular" or duplicate category rows.

### Pitfall 2: Reverse-OneToOne filter path
**What goes wrong:** Copying D-03's `transaction__occurrence__isnull` literally onto a `Transaction` queryset silently matches nothing (or errors), so the average would include recurring transactions → double-count.
**How to avoid:** From `Transaction`, use `occurrence__isnull` (the `related_name`, `models.py:98`). Add a test asserting a recurring-originated expense is excluded from the average.

### Pitfall 3: Multi-currency blending (the under-specified design point)
**What goes wrong:** The Phase-4 report groups by `account__currency` and never blends. If prediction/goal code sums raw `amount` across accounts of different currencies, IRR and USD figures get added directly → garbage.
**How to avoid:** Convert every per-currency leg to `default_currency` (via `rate_as_of`/`pivot_irr_to`) before summing — for BOTH the rolling average, the recurring leg, AND the current-month actual. Store snapshots in `default_currency`. **Flag: D-03's formula omits this; the planner must make the conversion explicit.** (Open Question 3.)

### Pitfall 4: Stale asset blanks the goal (repo Pitfall 5 / D-02)
**What goes wrong:** A stale linked asset returns None and the leg (or whole goal) reads zero.
**How to avoid:** `value_irr` returns last-known even when stale; only `catalog_is_stale` flips the flag. Degrade a missing-rate leg to `Decimal("0")` contribution but keep the total shown and set `is_stale=True` — never blank (`services.py:169-171, 234-239`).

### Pitfall 5: Owner-scoping the M2M and the Celery task (repo Pitfall 7)
**What goes wrong:** A `Goal` could link another user's Account/Asset via a forged PK; a beat task could compute across the wrong owner.
**How to avoid:** In `GoalSerializer`, set each M2M field's `queryset` to `Account.objects.for_user(request.user)` / `Asset.objects.for_user(request.user)` (DRF validates membership against it). In the beat task, iterate per user and scope every read with `.for_user(user)` (mirror `apps/recurring/tasks.py:66`, and the `OwnedModel` Celery convention `core/models.py:35-41`).

### Pitfall 6: Snapshot missing on first visit
**What goes wrong:** A user opens `/spend-forecast` before the monthly beat has ever run → no snapshot.
**How to avoid:** The endpoint returns an explicit empty state (UI-SPEC §3 "No forecast yet"); the beat should be idempotent `get_or_create` so it can be run daily and the snapshot appears as soon as the month rolls (Open Question 2).

### Pitfall 7: N+1 on goal progress
**What goes wrong:** `list` over many goals × many linked assets triggers per-asset valuation queries.
**How to avoid:** `GoalViewSet.get_queryset` → `prefetch_related("accounts", "assets", "assets__valuations")` (mirrors `net_worth`'s `prefetch_related("valuations")`, `services.py:169`). Acceptable for personal-finance scale; still prefetch.

### Pitfall 8: `@mui/icons-material` export names (STATE.md / UI-SPEC Note #8)
**What goes wrong:** Importing `TrackChanges`/`Insights`/`Link`/`CalendarMonth` by an assumed name; some glyphs ship only `-Outlined` variants.
**How to avoid:** Verify each exact export against the installed package before importing.

---

## Code Examples

### Current-month actual per category (PRED-02 — reuse Phase-4)
```python
# Source: apps/accounting/viewsets.py:141-146 (adapted, bounded to the current Jalali month,
# converted to default_currency per Pitfall 3, expense-only, owner-scoped).
actual = (Transaction.objects.for_user(user)
          .filter(kind="expense", date__gte=month_start, date__lte=today)
          .values("account__currency", "category_id", "category__name")
          .annotate(total=Sum("amount"))
          .order_by("account__currency", "category_id"))   # Pitfall 1
# expense sums are negative (signed storage) → negate to a positive magnitude,
# then per-currency → default_currency before summing per category.
```

### Predicted-vs-actual bar chart (frontend, reuse @mui/x-charts)
```tsx
// Source pattern: frontend/src/features/networth/Trend.tsx:98-150 (LineChart → BarChart).
// valueFormatter routes every numeral through formatMoney (Persian digits in fa) —
// NEVER raw toLocaleString (UI-SPEC / PITFALLS 8.4). Category order set explicitly so
// RTL mirrors the frame, not the data.
import { BarChart } from "@mui/x-charts";
<BarChart
  layout="horizontal"
  yAxis={[{ data: categoryNames, scaleType: "band" }]}       // explicit order
  series={[
    { data: predicted, color: theme.palette.text.disabled,   // neutral
      valueFormatter: (v) => formatMoney(String(v), currency, locale) },
    { data: actual, color: theme.palette.primary.main,       // accent
      valueFormatter: (v) => formatMoney(String(v), currency, locale) },
  ]}
/>
```

### i18n namespace registration (add two)
```ts
// Source: frontend/src/i18n/index.ts:16-17, 49-50, 69 — add goals + predictions
// imports, both resources maps (en/fa), and the ns array. Three edit sites.
```

---

## State of the Art

Nothing in this phase is fast-moving or newly-deprecated — it composes stable in-repo code. The relevant "state" is purely internal:

| Old (pre-Phase-11) | Phase-11 addition | Impact |
|---|---|---|
| `net_worth()` sums all accounts per-currency | Per-leg goal aggregator (linked-only) | New composition; reuses the same valuation primitives |
| `PredictionSnapshot` does not exist | Immutable monthly per-category snapshot | New append-only table, same discipline as `ValuationSnapshot`/`Occurrence` |
| `reporting._to_irr` is private | (Recommended) promote to public `currency_to_irr` | Shared by reporting + goals; avoids a 3rd copy |

**Deprecated/outdated:** none applicable.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Next-month `Occurrence` rows exist when the monthly beat runs (materialize horizon is today+45d) | Pattern 3 | If beat ordering leaves them unmaterialized, the recurring leg under-counts. Mitigation: the prediction beat could call materialization first, or compute directly from `RecurringItem` cadence. Flagged in Open Q4. |
| A2 | `@mui/x-charts` v9.10.0 exports `BarChart` with `layout="horizontal"` | Code Examples | UI-SPEC asserts it (CITED); executor must confirm the export + prop against the installed version. Fallback: stock `LinearProgress` bar-list (UI-SPEC-sanctioned). |
| A3 | Recurring items are always expenses (so their category is an expense category) | Pattern 3 | `models.py:36` docstring says so; if a future income recurring existed it would wrongly enter the expense forecast. Low risk in v1. |
| A4 | Storing `predicted_amount` already converted to `default_currency` at compute time is acceptable (vs storing per-currency legs) | Pitfall 3 | If `default_currency` changes after the snapshot is written, the locked figure reflects the old currency. This is *consistent* with snapshot-at-write semantics (the whole app snapshots), but confirm with the user. |

---

## Open Questions

1. **Promote `reporting._to_irr` to a shared public helper?**
   - What we know: `_to_irr` (services.py:95-103) does exactly the account-currency→IRR step goals need; it is private.
   - What's unclear: whether to promote it to `valuation.py` (`currency_to_irr`) or reimplement in `goals/services.py`.
   - Recommendation: **Promote** — one code path, matches the Phase-10 "no second copy" discipline. Low-risk refactor; net-worth already reuses valuation primitives.

2. **How does the monthly beat express a *Jalali*-month boundary?**
   - What we know: `CELERY_BEAT_SCHEDULE` uses Gregorian `crontab` in Asia/Tehran (`settings/base.py:277-329`). Jalali month-start ≠ Gregorian day 1.
   - What's unclear: exact scheduling.
   - Recommendation: schedule **daily** (or a few times a day), compute the *current* Jalali month period inside the task, and `get_or_create` the snapshot (idempotent, mirrors `Occurrence` materialization). This guarantees the snapshot exists as soon as a new Jalali month begins, with no Gregorian/Jalali boundary mismatch, and satisfies "written monthly, immutable" (the first write per period wins; later runs are no-ops).

3. **Multi-currency: what rate/date converts the prediction & goal to `default_currency`?**
   - What we know: Phase-4 sums are per-currency; predictions/goals must be single-currency to compare/display.
   - What's unclear: D-03 omits conversion entirely. Which as_of — current rate at compute time?
   - Recommendation: convert every leg using the **current** rate (`as_of=None`) at snapshot-compute time for predictions (locked with the snapshot), and current rate at read time for goal progress (goals are live). Make this explicit in the plan and test a mixed-currency user.

4. **Recurring leg: read materialized `Occurrence`s or compute from `RecurringItem` cadence?**
   - What we know: `Occurrence` is the authoritative materialized schedule (45d horizon); `RecurringItem.next_due_date` is a moving cursor.
   - Recommendation: read `Occurrence` due next month (Pattern 3). Optionally have the prediction beat run *after* `materialize_recurring_occurrences` (both on the default queue) to guarantee freshness; or defensively call materialization first.

5. **Goal `target` currency field.**
   - What we know: D-01 stores target in `default_currency`, which is mutable per user.
   - Recommendation: snapshot `currency` on the `Goal` row (like every money row in the app carries its currency) so a later `default_currency` change doesn't silently reinterpret the target. Confirm with user (A4).

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Celery + Valkey broker | Monthly prediction beat (D-04) | ✓ | in use (Phase 6/8/9 beat tasks) | — |
| Celery beat (DatabaseScheduler) | Snapshot scheduling | ✓ | in use (`settings/base.py:277`) | — |
| jdatetime | Jalali month boundaries | ✓ | 5.3.0 (pinned; `j_days_in_month` absent, worked around) | — |
| `@mui/x-charts` | Predicted-vs-actual bars | ✓ | 9.10.0 (Phase 10) | Stock `LinearProgress` bar-list |
| `@mui/material` / `@mui/icons-material` | Both screens | ✓ | 9.2.0 | — |
| PostgreSQL | New tables + M2M | ✓ | in use | — |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** `@mui/x-charts` BarChart export/prop unverified against 9.10.0 → bar-list fallback exists.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Backend framework | pytest + pytest-django (`backend/pyproject.toml:1-4`, `DJANGO_SETTINGS_MODULE="config.settings.dev"`, `testpaths=["apps"]`, `python_files=["test_*.py"]`) |
| Backend config | `backend/pyproject.toml` `[tool.pytest.ini_options]`; shared fixtures `backend/conftest.py` |
| Frontend framework | Vitest 4.1.10 + Testing Library (`frontend/package.json` `"test": "vitest run"`) |
| Quick run (backend) | `pytest apps/goals apps/predictions -x` |
| Quick run (frontend) | `npx vitest run src/features/goals src/features/predictions` |
| Full suite | `pytest` (backend) / `npm test` (frontend) |

### Nyquist Truths → Observable Behaviors (must be tested)
| Req | Nyquist truth (the thing that must be true) | Test type | Automated command |
|-----|---------------------------------------------|-----------|-------------------|
| GOAL-03 | Progress numerator = Σ(linked account balances + asset values) in `default_currency` — matches a hand-computed figure | unit | `pytest apps/goals/tests/test_progress.py -x` |
| GOAL-03 | A **stale** linked asset still contributes last-known value AND flips `is_stale` (never blanked) | unit | `pytest apps/goals/tests/test_progress.py::test_stale_asset_counts -x` |
| GOAL-02 | Linking another user's Account/Asset is rejected (owner-scoped M2M) | unit | `pytest apps/goals/tests/test_isolation.py -x` |
| GOAL-02 | Same account/asset may link to multiple goals (no exclusivity) | unit | `pytest apps/goals/tests/test_links.py -x` |
| GOAL-01 | target ≤ 0 rejected; over-100% progress reported honestly (>100%) | unit | `pytest apps/goals/tests/test_goal_crud.py -x` |
| PRED-01 | A recurring-originated expense is **excluded** from the rolling average (`occurrence__isnull`) — no double-count | unit | `pytest apps/predictions/tests/test_split.py -x` |
| PRED-01 | predicted = rolling_avg(variable) + Σ(recurring due next month), per category, in `default_currency` | unit | `pytest apps/predictions/tests/test_predict.py -x` |
| PRED-01 | <3 months history uses whatever months exist (no crash, no divide-by-zero) | unit | `pytest apps/predictions/tests/test_predict.py::test_short_history -x` |
| PRED-01 | Income categories excluded; expense-only | unit | `pytest apps/predictions/tests/test_predict.py::test_expense_only -x` |
| PRED-02 | Snapshot is **immutable** — a second beat run for the same period does NOT overwrite predicted | unit | `pytest apps/predictions/tests/test_snapshot.py::test_idempotent -x` |
| PRED-02 | Predicted-vs-actual delta = actual − locked predicted (sign correct) | unit | `pytest apps/predictions/tests/test_current_view.py -x` |
| PRED-02 | `/spend-forecast` with no snapshot yet → explicit empty state (endpoint returns empty, not 500) | integration | `pytest apps/predictions/tests/test_current_view.py::test_no_snapshot -x` |
| D-05 | Multi-currency user: predictions & goal progress convert correctly to `default_currency` | unit | `pytest apps/{goals,predictions}/tests/ -k multicurrency` |
| D-04 | Beat task is owner-scoped (user A's snapshot never reflects user B's spend) | unit | `pytest apps/predictions/tests/test_isolation.py -x` |
| Frontend | Money renders via `formatMoney` (Persian digits in fa); over-100% bar clamps but label shows true % | component | `npx vitest run src/features/goals` |
| Frontend | Delta color: over=Attention, under=Positive, parity=neutral | component | `npx vitest run src/features/predictions` |

### Sampling Rate
- **Per task commit:** `pytest apps/<app> -x` (backend) / `npx vitest run src/features/<feature>` (frontend)
- **Per wave merge:** `pytest` + `npm test`
- **Phase gate:** full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `apps/goals/tests/` — new (test_progress, test_isolation, test_links, test_goal_crud)
- [ ] `apps/predictions/tests/` — new (test_split, test_predict, test_snapshot, test_current_view, test_isolation)
- [ ] Frontend `src/features/goals/*.test.tsx`, `src/features/predictions/*.test.tsx` — new
- [ ] Reusable fixtures for a multi-currency user with FX snapshots + a stale asset (extend `backend/conftest.py`; `apps/assets/tests` and `apps/reporting/tests/test_net_worth.py` already build stale/FX fixtures to mirror)

*Framework already present — no install needed.*

---

## Security Domain

`security_enforcement` is not set in `.planning/config.json` → treated as **enabled**.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Inherited — `IsAuthenticated` on every viewset/APIView (allauth+JWT bridge) |
| V3 Session Management | no (inherited) | Existing JWT flow unchanged |
| V4 Access Control | **yes (critical)** | `OwnedModel.for_user()` on every read/write; owner-scoped M2M querysets in the serializer; owner-scoped beat task (repo Pitfall 7). A goal linking another user's account/asset is the top threat. |
| V5 Input Validation | yes | Goal `target > 0`, valid deadline, ≥1 link; M2M PKs validated against `.for_user()` queryset; no untrusted range/param on the prediction read (period derived server-side) |
| V6 Cryptography | no | No new crypto/secrets |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cross-tenant link (goal → other user's Account/Asset via forged PK) | Elevation / Information Disclosure | Serializer M2M `queryset=...for_user(request.user)`; DRF rejects non-member PKs → 400 |
| Cross-tenant snapshot leak in beat task | Information Disclosure | Iterate per user, scope every read `.for_user(user)` (core/models.py:35-41 convention) |
| Money precision / float coercion | Tampering | Decimal end-to-end; `money_str`/`formatMoney`; strings on the wire (never `Number()`) |
| Divide-by-zero / missing rate → 500 | DoS | Validate `target > 0`; `value_irr`/`pivot_irr_to` degrade to None, never raise |
| Immutable-record tampering (overwriting a locked forecast) | Tampering / Repudiation | `get_or_create` only; never `.update()` a `PredictionSnapshot` |

---

## Sources

### Primary (HIGH confidence — files inspected this session)
- `backend/apps/reporting/services.py` — net-worth aggregator, `_to_irr`, `_oldest_fetch`, per-currency account balance pattern, Pitfall-4 `order_by` discipline
- `backend/apps/assets/valuation.py` — `value_irr`, `pivot_irr_to`, `rate_as_of`, `value_source_triples`, `money_str`
- `backend/apps/recurring/models.py` — `Occurrence.transaction` OneToOne (`related_name="occurrence"`), `RecurringItem` fields
- `backend/apps/recurring/tasks.py` + `cadence.py` — Jalali-month cadence, Asia/Tehran anchoring, idempotent materialization, today+45d horizon
- `backend/apps/accounting/viewsets.py:141-146` + `models.py` + `serializers.py:25-36` — per-category Sum, signed storage, current_balance pattern
- `backend/config/settings/base.py:241-329` — `CELERY_BEAT_SCHEDULE`, `CELERY_TIMEZONE`, `CELERY_TASK_ROUTES`, Pitfall-8 stable-name rule
- `backend/apps/core/{models,viewsets}.py` — `OwnedModel`/`for_user`/`OwnedModelViewSet`, Celery ownership convention
- `backend/apps/users/models.py` — `UserSettings.default_currency`
- `backend/apps/assets/models.py` — `Asset` (kind/symbol/quantity), `ValuationSnapshot`
- `backend/api/urls.py`, `backend/config/urls.py` — literal-path-before-router registration for APIViews
- `frontend/src/lib/api/useNetWorth.ts`, `features/networth/Trend.tsx`, `i18n/index.ts`, `app/{Router,AppBar}.tsx`, `features/assets/StalePriceBadge.tsx`, `lib/money/formatMoney.ts`
- `backend/pyproject.toml`, `frontend/package.json`, `.planning/config.json` — test framework + workflow flags

### Secondary (CITED — planning docs)
- `.planning/phases/11-goals-spend-prediction/11-CONTEXT.md` (D-01..D-05)
- `.planning/phases/11-goals-spend-prediction/11-UI-SPEC.md` (approved UI contract, `@mui/x-charts` v9.10.0)

### Tertiary (LOW confidence)
- None — every claim is grounded in an inspected repo file.

---

## Metadata

**Confidence breakdown:**
- Standard stack / reuse map: HIGH — every primitive read directly from source
- Architecture patterns: HIGH — composed from existing, verified patterns
- Pitfalls: HIGH — derived from the repo's own PITFALLS discipline visible in the code
- Open design points (currency conversion, Jalali-month scheduling): flagged explicitly — these are genuine planning decisions, not knowledge gaps

**Research date:** 2026-07-18
**Valid until:** ~2026-08-18 (stable in-repo composition; only invalidated by structural changes to `valuation.py`, `reporting/services.py`, or the recurring schedule)
