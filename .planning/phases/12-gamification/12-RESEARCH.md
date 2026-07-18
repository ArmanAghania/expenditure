# Phase 12: Gamification - Research

**Researched:** 2026-07-19
**Domain:** Django/DRF feedback-layer over existing financial data (streaks, badges, points) + React/MUI read-only surfaces
**Confidence:** HIGH (this is an integration/composition phase over well-understood, already-shipped code — every reuse target was read at source; zero new dependency)

## Summary

Phase 12 is a **derivation-and-award layer** over data Phases 4/6/11 already persist. There is almost no new "domain logic" — every reward maps to an event already in the schema (`Transaction.created_at`, the locked `PredictionSnapshot`, `goal_progress`, `Cheque.resolved_on`, `Occurrence` due-vs-paid, cumulative `Transaction` counts). The central engineering questions are therefore not *what to compute* but *what to persist vs derive*, *what cadence awards run on*, and *how to backfill historical one-time badges idempotently without double-awarding*. [VERIFIED: codebase — all reuse targets read at source]

The codebase hands you an exact, load-bearing template for all of it: **`apps/predictions/tasks.py::build_prediction_snapshots`** is a daily, Asia/Tehran-anchored, per-user, Jalali-period-aware, `get_or_create`-idempotent beat that writes append-only immutable rows under a `UniqueConstraint`. Phase 12's award engine is the same shape with a different row type. `apps/recurring/tasks.py` shows the per-user reminder-scan variant. The `OwnedModel` + `.for_user()` scoping discipline (`apps/core/models.py`, `apps/core/viewsets.py`) and the `UniqueConstraint` + `get_or_create` immutability pattern (`PredictionSnapshot`, `Occurrence`, `NotificationEvent.dedupe_key`) are the two structural safety nets you inherit verbatim. [VERIFIED: apps/predictions/tasks.py, apps/recurring/tasks.py, apps/core/models.py]

**Primary recommendation:** Build a new **`apps/gamification`** app whose *only* stored artifact is an **append-only, owner-scoped `EarnedBadge` row** (idempotency `UniqueConstraint(owner, badge_slug, period)` + `get_or_create`), mirroring `PredictionSnapshot` exactly. **Derive everything else on read**: streak (current/longest/total) from `Transaction.created_at` Tehran-days, and points as the monotonic `SUM` of earned-badge point values. Award badges from a **single daily idempotent Celery reconcile** (`reconcile_gamification`) that is *also* Jalali-period-aware for the month-end under-budget leg — the first run in a new Jalali month evaluates the just-closed month, exactly like `build_prediction_snapshots`. Backfill is then free: the first reconcile run awards all historical one-time badges once, and every subsequent run is a `get_or_create` no-op. The opt-out is one boolean on `UserSettings`; the reconcile ignores it entirely (always computes), only the frontend surfaces read it. This minimizes stored state (nothing to migrate/drift), makes streak always-immediate-and-accurate, and reuses the Phase-11 beat pattern with zero new architectural concepts.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01 (Budget-discipline basis, GAME-02):** "Under budget" is **tiered** and reuses the Phase-11 locked monthly `PredictionSnapshot` — **NO new budget concept**. Evaluated at the **close of each Jalali month, per expense category**, against that category's LOCKED snapshot for the just-completed month: **tier 1** = actual < predicted; **tier 2** = actual < *both* predicted AND the category's 3-month average. A badge + points per qualifying category. Month-end (not live) evaluation is deliberate — rides the immutable snapshot, avoids a "badge you have then lose" mid-month flip (punitive, cuts against GAME-04).
- **D-02 (Streak day, GAME-01):** A streak day is anchored to the **logging-action date** — a day counts if the user **created a transaction on that calendar day** (keyed off `created_at`, in the **Asia/Tehran** day boundary, consistent with cheques/recurring/predictions "today"). **Back-dating does NOT retroactively fill old streak days** — the streak measures real consistency, not the transaction `date`.
- **D-03 (Non-punitive pause, GAME-01/04):** Missing a day is **non-punitive**: the **current** streak resets, but the app **preserves and foregrounds the longest streak / total-days-logged**. Neutral "streak paused — pick it back up" copy (no red/broken-flame/shame). **NO freeze tokens/grace days.**
- **D-04 (Surfaces):** A dedicated **`/achievements` page** (nav item + `ProtectedRoute`, mirroring `/goals`) holding streak hero + badge gallery + points, **plus a compact Dashboard widget** (current streak + latest badge).
- **D-05 (Opt-out):** GAME-04 opt-out = a **Settings toggle, default ON**; OFF **hides all surfaces** (nav item + widget + earn toast) but **keeps computing silently** (re-enabling shows accurate uninterrupted history). NOT per-surface; NOT stop-computing.
- **D-06 (Earn feedback):** Subtle **in-app toast/snackbar only** + the item on `/achievements`. Does **NOT** create a Phase-5 `NotificationEvent` — email/Telegram stay reserved for financial reminders. Suppressed when opt-out is OFF.
- **D-07 (Reward model):** **Discrete named badges + a simple cumulative points tally** (monotonic integer). **No levels, no unlock economy, no spendable points.**
- **D-08 (Engagement-badge families, all mapped to EXISTING events):** streak-milestones (7/30/100), under-budget tier1/tier2 (D-01), goal-milestones (`goals.services.goal_progress` ≥100% / first goal), feature-adoption (first transaction/asset/cheque/export), volume-milestones (cumulative transaction counts, e.g. 50/250/1000), on-time-obligations (`Cheque.resolved_on` ≤ due_date / `Occurrence` paid on-or-before due).

### Claude's Discretion (settle in research/planning)
- Compute cadence & architecture: on-write (signals) vs nightly Celery reconcile vs the month-end Jalali beat. New `apps/gamification` with models for badge **definitions** (fixed catalog), **earned** records (owner-scoped, append-only/idempotent), **streak state**, **points**. Owner-scoped end-to-end, Decimal-safe.
- Exact badge catalog values (thresholds, points-per-event, names/icons/copy). Neutral/celebratory tone, ZWNJ per house convention, bilingual en/fa.
- Empty/first-run states for page + widget.
- Idempotency/backfill: one-time & historical badges awarded on first run without duplicates.

### Deferred Ideas (OUT OF SCOPE)
- Levels / tiers / unlock economy (rejected for v1 — over-engineering).
- Social / competitive / shareable gamification (leaderboards, friend comparisons) — permanently out-of-scope (single-user-private philosophy).
- User-set category budgets (a real budget feature distinct from the Phase-11 forecast) — its own phase if ever wanted.
- Goal-reached `NotificationEvent` (email/Telegram celebration) — intentionally NOT built (D-06).
- A richer game narrative (Fortune-City-style visual artifact) — out-of-scope; badge gallery + points is the proportionate v1.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **GAME-01** | Streak counter for consecutive days with ≥1 logged transaction | **Derive on read** from `Transaction.created_at` → distinct Tehran calendar-days (D-02). `_today()`/Tehran-boundary helper pattern at `apps/predictions/services.py:54-60` + `apps/recurring/tasks.py:63`. Frontend `tehranToday.ts` mirrors for read-derived display. Streak-milestone *badges* persisted by the reconcile (see Architecture Pattern 2 & 3). |
| **GAME-02** | Badges/points for staying under category "budgets" | **Reuse `apps/predictions/services.py`**: `PredictionSnapshot` (locked per-category predicted) + `rolling_average(...,months=3)` (3-mo avg) + `current_month_actual(...)`. Month-end tiering (D-01) folded into the Jalali-period-aware reconcile, mirroring `build_prediction_snapshots` (`apps/predictions/tasks.py:44-73`). |
| **GAME-03** | Engagement badges (goal milestones, feature adoption, volume, on-time) | Per-family existing events (see Architectural Responsibility Map + Don't Hand-Roll): `goals.services.goal_progress`, `Transaction`/`Asset`/`Cheque` first-existence, `Transaction.objects.for_user(u).count()`, `Cheque.resolved_on`/`Occurrence` vs due. Awarded by the reconcile (idempotent, backfilled). |
| **GAME-04** | Non-punitive + fully dismissible/optional | D-03 pause = derive current/longest/total, foreground longest/total. D-05 opt-out = one boolean on `UserSettings` (`apps/users/models.py:62-73`); frontend gates surfaces via `useUserSettingsQuery()`; reconcile always runs. No destructive/red UI (12-UI-SPEC §Color). |
</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Streak current/longest/total (GAME-01) | **API / Backend (derive on read)** | — | Cheap distinct-date query over `Transaction.created_at`; always immediate & accurate, no stored state to drift. Tehran-boundary conversion is a backend concern (D-02). |
| Streak-milestone **badge** award | **API / Backend (Celery reconcile)** | on-write signal (optional) | A crossed milestone must persist even after the current streak pauses (D-03) — it cannot be re-derived from a reset counter. Append-only `EarnedBadge`. |
| Under-budget tiering (GAME-02) | **API / Backend (Celery, Jalali-period beat)** | — | Rides the immutable `PredictionSnapshot`; month-end only (D-01). Reads `predictions.services`. Never request-path (heavy per-category multi-currency sums). |
| Goal-milestone badge (GAME-03) | **API / Backend (Celery reconcile)** | — | `goal_progress` needs live FX/asset valuation → external-price rule forbids request path (CLAUDE.md); progress is derived-on-read (never stored), so only a scan can detect ≥100%. |
| Feature-adoption / volume / on-time badges | **API / Backend (Celery reconcile)** | on-write signal (optional) | Idempotent `get_or_create`; backfill = first run. Volume/on-time are pure existing-row queries. |
| Points tally (D-07) | **API / Backend (derive on read)** | — | `SUM(points)` over append-only `EarnedBadge` rows → monotonic by construction; no denormalized counter to drift. |
| Opt-out flag (GAME-04/D-05) | **API / Backend (`UserSettings` field)** | Frontend gating | One boolean; backend keeps computing, frontend hides surfaces. |
| `/achievements` page, Dashboard widget, Settings toggle, earn toast | **Frontend Server (React/MUI)** | — | Read-only rendering of backend-computed data; gated on the opt-out. |
| "Newly earned since last visit" → toast (D-06) | **Frontend (last-seen compare)** | — | Frontend compares `earned_at` against a client last-seen marker; no server push, no `NotificationEvent`. |

## Standard Stack

### Core — everything is already installed; ZERO new dependency (backend or frontend)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Django + DRF | installed | New `apps/gamification` app, owner-scoped read endpoints | Every prior phase uses it; `OwnedModel`/`OwnedModelViewSet` are the mandated bases |
| Celery + `django_celery_beat` | installed | `reconcile_gamification` daily beat (award engine) | `CELERY_TIMEZONE="Asia/Tehran"` already set (`config/settings/base.py:259`); beat-schedule dict at `base.py:285-345` |
| `jdatetime` | installed | Jalali-period bucket string for under-budget month-end key | Used identically in `predictions`/`recurring` |
| `@mui/material` + `@mui/icons-material` | 9.2.0 | All Phase-12 surfaces | 12-UI-SPEC mandates zero new dep; all 10 glyphs verified present |
| `@tanstack/react-query` | installed | `useAchievementsQuery()` read hook | Mirrors `useSpendForecast.ts` / `useGoals.ts` |
| `react-i18next` | installed | New `achievements` en/fa namespace | Registration pattern at `src/i18n/index.ts` |

**Installation:** none. `python manage.py startapp gamification` under `backend/apps/`, add `"apps.gamification"` to `INSTALLED_APPS` (`config/settings/base.py:23-58`), register its router in `backend/api/urls.py`, add the beat entry to `base.py`'s schedule dict, add the frontend feature dir + i18n namespace + route + nav item. [VERIFIED: config/settings/base.py, backend/api/urls.py, src/i18n/index.ts]

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Derive streak on read | Stored `StreakState(current, longest, last_logged_date)` updated by beat/signal | Stored state must be migrated + kept consistent + backfilled; risks drift if a transaction is deleted. Derive-on-read is always correct and cheap for a single-user app. **Recommend derive; add an optional read-through cache only if a query profile shows a hot path.** |
| Derive points (SUM of earned badges) | Denormalized cumulative `points` integer | Denormalized counter can drift from the append-only truth; a `SUM` over `EarnedBadge` is monotonic by construction (rows are never deleted). **Recommend derive.** |
| DB `BadgeDefinition` table | Python catalog constant (module-level dict/dataclass) | A DB table adds a migration + admin CRUD for data that is fixed, code-reviewed, and i18n-keyed in the frontend anyway. **Recommend a code constant** (`apps/gamification/catalog.py`), mirroring `apps/assets/catalog.py`. Flag as Open Question 1. |
| Nightly reconcile as source of truth | Pure on-write signals | Signals cannot detect the *absence* of an event (a missed streak day) and complicate historical backfill. **Recommend reconcile as truth; signals optional for immediacy only.** |

## Architecture Patterns

### System Architecture Diagram

```
                          EXISTING DATA (Phases 4/6/11) — read-only inputs
   ┌─────────────────────────────────────────────────────────────────────────┐
   │ Transaction.created_at   PredictionSnapshot   goal_progress()            │
   │ Transaction count        rolling_average()    Cheque.resolved_on         │
   │ Asset / Cheque first-row  current_month_actual  Occurrence due vs paid   │
   └───────────────┬─────────────────────────────────────────┬───────────────┘
                   │ (read, .for_user)                        │ (read, .for_user)
                   ▼                                          ▼
   ┌───────────────────────────────┐        ┌──────────────────────────────────┐
   │ DAILY BEAT (Celery)           │        │ REQUEST PATH (DRF, read-only)     │
   │ reconcile_gamification         │        │ AchievementsView                  │
   │  per user:                     │        │  per request.user:                │
   │  • Jalali-period? → month-end  │        │  • derive streak (created_at→     │
   │    under-budget tiering (D-01) │        │    Tehran distinct days)          │
   │  • goal ≥100% (goal_progress)  │        │  • list EarnedBadge (.for_user)   │
   │  • feature-adoption / volume   │        │  • points = SUM(badge.points)     │
   │  • on-time obligations         │        │  • latest badge (widget)          │
   │  • streak-milestone crossings  │        └──────────────┬───────────────────┘
   │  get_or_create(EarnedBadge)    │                       │ JSON (no money;
   │  ── idempotent, backfill-safe  │                       │  plain int counts)
   └───────────────┬───────────────┘                       ▼
                   │ append-only        ┌──────────────────────────────────────┐
                   ▼                     │ FRONTEND (React/MUI, gated on opt-out)│
   ┌───────────────────────────────┐    │  /achievements page  · Dashboard widget│
   │ EarnedBadge (OwnedModel)      │◀───│  Settings toggle · earn toast          │
   │ UniqueConstraint(owner,       │    │  (last-seen compare → toast, D-06)     │
   │   badge_slug, period)         │    └──────────────────────────────────────┘
   └───────────────────────────────┘
```

Data flows one way: existing rows → award engine (writes only append-only `EarnedBadge`) and existing rows → read view (derives streak/points live). No gamification write ever mutates financial data. The opt-out gate lives only at the frontend edge; the beat is unconditional.

### Recommended Project Structure
```
backend/apps/gamification/
├── __init__.py
├── apps.py
├── catalog.py        # fixed BADGE catalog: slug → {family, points, threshold, criteria_key}
├── models.py         # EarnedBadge(OwnedModel) — the ONLY stored table
├── services.py       # compute_streak(user), points_for(user), award helpers, evaluators
├── tasks.py          # reconcile_gamification (daily, Jalali-period-aware, idempotent)
├── views.py          # AchievementsView (APIView, IsAuthenticated, delegates to services)
├── admin.py          # OwnedModelAdmin registration
├── migrations/
└── tests/            # test_streak.py, test_awards_idempotency.py, test_underbudget.py, ...

frontend/src/features/achievements/
├── AchievementsPage.tsx      # 5 states (loading/error/empty/opted-out/populated), mirrors GoalsPage
├── StreakHero.tsx            # Display-role count + flame + longest/total sub-lines
├── BadgeGallery.tsx          # earned-first-then-locked cards
├── AchievementsWidget.tsx    # compact Dashboard card (mounted in UpcomingDuePage)
├── AchievementsToggle.tsx    # Settings Switch (Controller-bound), mirrors NotificationsSection
└── useEarnToast.ts           # last-seen compare → Snackbar
frontend/src/lib/api/useAchievements.ts   # TanStack Query hook, mirrors useSpendForecast.ts
frontend/src/i18n/locales/{en,fa}/achievements.json
```

### Pattern 1: Append-only idempotent award row (mirror `PredictionSnapshot` exactly)
**What:** One owner-scoped `EarnedBadge` table; a `UniqueConstraint` is the structural "never award twice" guarantee; the reconcile only ever `get_or_create`s.
**When to use:** Every badge family (D-08).
```python
# apps/gamification/models.py — mirrors apps/predictions/models.py:23-49 verbatim in shape
from django.db import models
from apps.core.models import OwnedModel

class EarnedBadge(OwnedModel):
    """Append-only, immutable award record. One row per (owner, badge_slug, period).
    `period` = "" for one-time badges (feature-adoption, volume, goal, streak-milestone,
    on-time); a Jalali "YYYY-MM" bucket for repeatable per-month under-budget badges.
    A row is NEVER updated or deleted (mirrors PredictionSnapshot immutability)."""
    badge_slug = models.CharField(max_length=64)   # FK into the code catalog (catalog.py)
    period = models.CharField(max_length=7, blank=True, default="")  # "" = one-time
    points = models.PositiveIntegerField(default=0)  # snapshotted from catalog at award time
    earned_at = models.DateTimeField(auto_now_add=True)  # already on OwnedModel too; explicit read

    class Meta:
        ordering = ["-earned_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["owner", "badge_slug", "period"],
                name="uniq_earned_badge_owner_slug_period",
            ),
        ]
```
```python
# award helper — the ONLY write path (mirrors predictions/tasks.py:65 get_or_create discipline)
def award(user, slug, *, period=""):
    points = catalog.BADGES[slug]["points"]
    EarnedBadge.objects.get_or_create(
        owner=user, badge_slug=slug, period=period,
        defaults={"points": points},
    )
```

### Pattern 2: Derive streak on read (GAME-01/D-02/D-03) — no stored state
**What:** Current/longest/total computed live from `Transaction.created_at` collapsed to Tehran calendar days.
```python
# apps/gamification/services.py
from zoneinfo import ZoneInfo
from django.utils import timezone
from apps.accounting.models import Transaction
TEHRAN = ZoneInfo("Asia/Tehran")

def _logged_days(user):
    """Set of distinct Asia/Tehran calendar dates on which the user CREATED a
    transaction (D-02 — keyed off created_at, NOT the transaction `date`; back-dating
    a historical txn does not fill an old streak day)."""
    stamps = Transaction.objects.for_user(user).values_list("created_at", flat=True)
    return {ts.astimezone(TEHRAN).date() for ts in stamps}

def compute_streak(user, today=None):
    days = _logged_days(user)
    today = today or timezone.now().astimezone(TEHRAN).date()
    total = len(days)                       # total-days-logged (foregrounded, D-03)
    longest = _longest_run(days)            # max consecutive run ever (foregrounded, D-03)
    current = _run_ending_at(days, today)   # consecutive run ending today...
    if current == 0:
        current = _run_ending_at(days, today - ONE_DAY)  # ...or yesterday = active-but-not-logged-today
        paused = current == 0               # a full missed day → paused (neutral, D-03)
    else:
        paused = False
    return {"current": current, "longest": longest, "total": total, "paused": paused}
```
**Note on "paused":** logging *today* keeps the streak active; a streak logged *yesterday but not today* is still "active" (you have until end-of-Tehran-day). "Paused" means the last logged day is strictly before yesterday. Confirm the exact grace semantics with the planner (Open Question 4) — the UI copy is already written for a binary active/paused.

### Pattern 3: Daily Jalali-period-aware reconcile (mirror `build_prediction_snapshots`)
**What:** One `@shared_task`, scheduled daily, derives the Tehran `today` and current Jalali period *in-task*, iterates per user, awards idempotently. The month-end under-budget leg fires only on the first run of a new Jalali period (evaluating the just-closed month).
```python
# apps/gamification/tasks.py — structural twin of apps/predictions/tasks.py:44-73
@shared_task
def reconcile_gamification():
    today = timezone.now().astimezone(TEHRAN).date()
    cur_period = jdatetime.date.fromgregorian(date=today).strftime("%Y-%m")
    prev_period = _prev_jalali_period(cur_period)  # the just-closed month
    for user in get_user_model().objects.all():
        services.award_streak_milestones(user, today)   # 7/30/100 crossings
        services.award_feature_adoption(user)           # first txn/asset/cheque
        services.award_volume(user)                      # cumulative txn count thresholds
        services.award_goal_milestones(user)             # goal_progress ≥ 100%
        services.award_on_time(user)                     # resolved_on ≤ due_date / occurrence
        services.award_under_budget(user, prev_period)   # D-01 tiering vs LOCKED snapshot
```
**Under-budget evaluator (D-01) — reuses `predictions.services`:**
```python
def award_under_budget(user, period):
    default_currency = predictions.services._default_currency(user)
    for snap in PredictionSnapshot.objects.for_user(user).filter(period=period).select_related("category"):
        # actual for the (now-closed) month bounded to that Jalali month:
        actual = _category_actual_for_period(user, snap.category, period, default_currency)
        avg3   = predictions.services.rolling_average(user, snap.category, default_currency, months=3, today=_first_of(period))
        if actual < snap.predicted_amount:
            award(user, "under_budget_t1", period=f"{period}:{snap.category_id}")
            if actual < avg3:
                award(user, "under_budget_t2", period=f"{period}:{snap.category_id}")
```
> **Note:** `current_month_actual` is bounded to the *current* partial month; for a *closed* month you need the full-month `[month_start, month_end]` window. Add a sibling `period_actual(...)` in `predictions.services` (or a thin gamification helper reusing its per-currency `_pivot_sum` machinery) — do NOT re-implement the multi-currency negate/convert logic (Pitfall — Don't Hand-Roll). [VERIFIED: apps/predictions/services.py:203-231]

### Pattern 4: Read-only owner-scoped endpoint (mirror `SpendForecastView`)
```python
# apps/gamification/views.py — mirrors apps/predictions/views.py:16-27
class AchievementsView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        return Response(services.achievements_payload(request.user))  # scoping inside the service
```
`achievements_payload` returns `{streak: {...}, points: <int>, badges: [{slug, family, earned, earned_at, ...}]}` — **plain integer counts, never money strings** (12-UI-SPEC: points are not money; no `formatMoney`).

### Anti-Patterns to Avoid
- **Storing a denormalized `points` counter or `StreakState` table** — derive both; append-only `EarnedBadge` is the single source of truth. Stored counters drift when a transaction is deleted.
- **Awarding in the request path** — goal-milestone needs live FX (external price → Celery-only, CLAUDE.md); under-budget is a heavy per-category multi-currency sum. Only the daily beat writes.
- **Re-implementing the multi-currency/Jalali/`_pivot_sum` logic** — call `predictions.services` and `recurring.cadence`.
- **Using `Transaction.date` for streaks** — D-02 mandates `created_at` (logging-action date). `date` is the user-editable transaction date and would let back-dating farm streaks.
- **A Gregorian `crontab(day_of_month=1)` for month-end** — Jalali month starts drift ~19-21 days from Gregorian; derive the Jalali period in-task (Pitfall 8 lineage, `predictions/tasks.py` docstring).
- **Emitting a `NotificationEvent` on earn** — D-06 forbids it; the toast is frontend-only.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Asia/Tehran "today" boundary | New tz math | `timezone.now().astimezone(ZoneInfo("Asia/Tehran")).date()` — `apps/recurring/tasks.py:63`, `apps/predictions/services.py:54-60`; frontend `lib/date/tehranToday.ts` | UTC default is off by up to a day (Tehran UTC+3:30); every other feature already agrees on this boundary |
| "Under budget" predicted/actual/avg | New budget engine | `predictions.services.rolling_average` / `current_month_actual` / the locked `PredictionSnapshot` | D-01 mandates reuse; the multi-currency negate/convert/pivot is subtle (Pitfall 1/3) |
| Goal ≥100% detection | New progress sum | `goals.services.goal_progress(goal, user, default_currency)` → `progress_pct` | Composes linked-account/asset valuation + staleness correctly (D-08); progress is never stored |
| Idempotent award / "never twice" | Manual exists-check | `UniqueConstraint` + `get_or_create` (the `PredictionSnapshot`/`Occurrence`/`NotificationEvent.dedupe_key` pattern) | A check-then-insert races; the constraint is the guarantee, `get_or_create` is the write |
| Jalali month arithmetic | `relativedelta`/manual | `recurring.cadence.next_jalali_month` + `predictions.services._shift_jalali_months` / `_jalali_month_start` | Jalali months are 29-31 days and drift from Gregorian; hand-rolling clamps day-29/30/31 wrong |
| Owner scoping on every read/award | `.filter(owner=...)` sprinkled | `Model.objects.for_user(user)` (`apps/core/models.py:14-17`) | `.none()` on unauth is the safe default; forgetting a filter is a tenant leak (Pitfall 7) |
| Per-user beat that touches owned data | Trust a bare id | Re-derive ownership inside the task via `.for_user()` (OwnedModel docstring, `core/models.py:33-41`) | A task payload is untrusted like a URL param |
| Persian digits / bilingual counts | `toLocaleString` | `toPersianDigits`/`toEnglishDigits` (`lib/date/persianDigits.ts`) | House rule; `toLocaleString` is banned (12-UI-SPEC) |

**Key insight:** Nearly every "compute" in this phase already exists as a tested service. Phase 12's real new code is *~one model, one idempotent beat, one read view, and the frontend surfaces* — treat it as wiring, not invention.

## Common Pitfalls

### Pitfall 1: Streaks keyed off the wrong field / wrong timezone
**What goes wrong:** Using `Transaction.date` (editable) lets back-dating farm a streak; using the UTC day boundary makes the streak disagree with the dashboard for the first ~3.5h of each Tehran day.
**Why:** `created_at` is a UTC-stored `DateTimeField` (auto_now_add on `OwnedModel`); `date` is a user-set `DateField`.
**How to avoid:** Collapse `created_at` to `.astimezone(TEHRAN).date()` (D-02). Never touch `date` for streaks.
**Warning signs:** A bulk history import inflates the streak; streak flips at midnight UTC not midnight Tehran.

### Pitfall 2: Double-awarding on the first (backfill) reconcile run
**What goes wrong:** A user with 500 existing transactions, goals already at 100%, cheques already cashed — the first reconcile could award the same badge repeatedly, or award it again every night.
**Why:** Missing/weak idempotency key.
**How to avoid:** `UniqueConstraint(owner, badge_slug, period)` + `get_or_create` only (Pattern 1). One-time badges use `period=""`; per-month under-budget uses `period="{jalali}:{category_id}"`. First run awards once; every later run is a no-op.
**Warning signs:** Points grow every night without new activity; duplicate `EarnedBadge` rows.

### Pitfall 3: Under-budget window off-by-a-month
**What goes wrong:** Evaluating the *current* partial month (mid-month flip, punitive — violates D-01/GAME-04) or comparing against the wrong period's snapshot.
**Why:** `current_month_actual` is deliberately bounded to `[month_start, today]` (the partial current month).
**How to avoid:** Evaluate the **just-closed** Jalali period only, on the first reconcile run of the new period; use a full-month `period_actual` window, and read that period's LOCKED `PredictionSnapshot` (Pattern 3 note).
**Warning signs:** A badge appears then disappears mid-month; the badge's `period` is the current month.

### Pitfall 4: "First export" feature-adoption badge has no backfillable source
**What goes wrong:** `ExportView` (`apps/reporting/views.py:53-77`) is a synchronous CSV/ZIP response that **persists no row** — there is no export-event table. A "first export" badge cannot be derived from existing data, and a nightly reconcile cannot know a past export happened.
**Why:** Export leaves no trace.
**How to avoid (pick one, flag for user — Open Question 3):** (a) **Drop "first export"** from the feature-adoption family (simplest; the family still has first-txn/asset/cheque). (b) Award it **on-write** via a hook inside `ExportView.get` (`award(request.user, "feature_export")`) — but it then only counts exports *after* this phase ships (no backfill), which is acceptable for a "getting started" badge. **Recommend (b)** — one line, immediate, and "first export" naturally means "your first export from now on."
**Warning signs:** A locked "first export" badge that can never unlock; a reconcile that queries a non-existent export log.

### Pitfall 5: Opt-out leaking data via the API
**What goes wrong:** Opt-out hides the *frontend* surfaces, but the `/api/gamification/achievements/` endpoint still returns full data; a curious client sees it anyway. Conversely, gating the endpoint on the opt-out would break "re-enable shows uninterrupted history" (D-05).
**Why:** D-05 says "hide surfaces, keep computing" — the endpoint should keep working (so re-enabling is instant), the *frontend* decides whether to render.
**How to avoid:** Keep the endpoint owner-scoped + `IsAuthenticated` (it only ever returns the requester's own data — no cross-tenant risk). Frontend reads `useUserSettingsQuery()` and renders the opted-out notice instead of the gallery when OFF. This is correct per D-05 and the 12-UI-SPEC §2 opted-out state. Document explicitly that the endpoint is intentionally not gated on the toggle.
**Warning signs:** Re-enabling the toggle shows a "starting over" empty state instead of full history.

### Pitfall 6: `settings` reverse accessor & the new `UserSettings` field
**What goes wrong:** Adding `gamification_enabled` but forgetting the serializer/migration, so the frontend toggle never persists.
**Why:** `UserSettingsSerializer` (`apps/users/serializers.py`) explicitly whitelists `["locale", "calendar_pref", "default_currency"]` — a new field is invisible until added there.
**How to avoid:** (1) Add `gamification_enabled = models.BooleanField(default=True)` to `UserSettings` (`apps/users/models.py:62`), (2) migration, (3) add to `UserSettingsSerializer.fields`, (4) extend the frontend `UserSettings` type (`lib/api/useUserSettings.ts`) + `SettingsFormValues` (`NotificationsSection.tsx:34`). Existing rows default to `True` (opt-in-by-default, D-05).
**Warning signs:** Toggle appears to work but resets on reload; PATCH silently ignores the field.

## Code Examples

### Registering the daily beat (mirror the Phase-11 entry)
```python
# config/settings/base.py — append to the beat-schedule dict (near line 342). STABLE name
# (Pitfall 8: never rename or DatabaseScheduler orphans the PeriodicTask row). Default queue.
"reconcile-gamification": {
    "task": "apps.gamification.tasks.reconcile_gamification",
    "schedule": crontab(hour=3, minute=0),  # daily; task derives Jalali period + get_or_creates
},
```
Source: `config/settings/base.py:342-345` (`build-prediction-snapshots` entry). [VERIFIED]

### Frontend read hook (mirror `useSpendForecast.ts`)
```typescript
// src/lib/api/useAchievements.ts
export type Achievements = {
  streak: { current: number; longest: number; total: number; paused: boolean };
  points: number;                 // plain int — NOT money, never formatMoney
  badges: { slug: string; family: string; earned: boolean; earned_at: string | null }[];
};
export function useAchievementsQuery() {
  return useQuery({
    queryKey: ["achievements"],
    queryFn: async (): Promise<Achievements> => {
      const res = await apiFetch("/api/gamification/achievements/");
      if (!res.ok) throw new Error("Failed to load achievements");
      return res.json();
    },
  });
}
```
Source pattern: `src/lib/api/useSpendForecast.ts`. [VERIFIED]

### Earn toast via last-seen compare (D-06 — no server push, no NotificationEvent)
```typescript
// On achievements data load, find badges earned after the client's last-seen marker.
const lastSeen = localStorage.getItem("achievements:lastSeen");  // ISO string
const fresh = badges.filter(b => b.earned && b.earned_at && (!lastSeen || b.earned_at > lastSeen));
// If fresh.length && gamificationEnabled → open a <Snackbar><Alert severity="success">.
// Then set localStorage["achievements:lastSeen"] = now.
```
This satisfies D-06 (subtle in-app) without any backend notification surface. Flag the exact "seen" mechanism (localStorage vs a server `last_seen_at` on UserSettings) as Open Question 5.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Stored streak counter updated on every write | Derive on read from event timestamps | Modern habit-tracker practice | No migration/drift; always accurate; trivial for single-user volume |
| DB-table reward catalog + admin | Code-constant catalog, i18n in frontend | This project's `apps/assets/catalog.py` precedent | Fewer migrations; badge copy lives with the UI namespace |
| Real-time push on earn | Poll-on-load + last-seen compare | Fits D-06 "subtle, in-app" | No websocket/push infra; no NotificationEvent |

**Deprecated/outdated:** none relevant — this phase adds no new library, so there is no version-staleness risk. All patterns are drawn from code shipped in Phases 5/6/11 of this same repo.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Badge catalog as a Python constant (not a DB table) is acceptable | Standard Stack / Open Q1 | If user wants runtime-editable badges, a table is needed — but that contradicts "fixed catalog" (D-08). Low risk. |
| A2 | Points derived as SUM(earned badge points), not a stored counter | Architecture / D-07 | If a future feature needs to award points *without* a badge, a separate ledger is needed. Low — D-07 ties every point to a badge/event. |
| A3 | "First export" is awarded on-write (no backfill) or dropped | Pitfall 4 / Open Q3 | Export leaves no persistent trace — this is a verified structural fact, not an assumption. The *choice* is the open item. |
| A4 | Streak "active" includes "logged yesterday, not yet today"; "paused" = last log strictly before yesterday | Pattern 2 / Open Q4 | If the user expects "must log every calendar day or it pauses at midnight," the grace-day semantics differ. UI copy already fits a binary. |
| A5 | The achievements endpoint is intentionally NOT gated on the opt-out (keeps computing/serving; frontend hides) | Pitfall 5 / D-05 | Verified against D-05 intent ("keep computing," "re-enable shows history"). Confirm with user the endpoint returning data while opted-out is acceptable (it's owner-scoped, no cross-tenant risk). |
| A6 | The daily reconcile iterating all users is fine at current scale (single real user) | Architecture | Mirrors `build_prediction_snapshots` which already does `get_user_model().objects.all()`. No new risk. |

## Open Questions

1. **Badge catalog location — code constant vs DB table.**
   - Known: D-08 fixes the families; `apps/assets/catalog.py` sets a code-constant precedent; the frontend already owns badge copy in the `achievements` i18n namespace.
   - Unclear: whether any badge value must be editable without a deploy.
   - Recommendation: **code constant** (`apps/gamification/catalog.py`); slug is the contract between backend awards and frontend copy.

2. **Points: derived vs stored.**
   - Known: D-07 wants a monotonic cumulative integer; every point ties to a badge/event.
   - Unclear: whether streak *days themselves* grant points (vs only streak-*milestone* badges).
   - Recommendation: **derive `points = SUM(EarnedBadge.points)`**; grant points only via badges (including streak-milestone badges) to keep one source of truth. Decide whether per-day streak points exist (if so, they'd need their own append-only ledger — adds complexity; recommend NOT).

3. **"First export" feature-adoption badge (Pitfall 4).** Drop it, or award on-write in `ExportView` with no backfill? Recommendation: **award on-write** (one line; "first export from now on").

4. **Streak grace semantics (Pattern 2 / A4).** Is a streak "active" through the whole current Tehran day if you logged yesterday (log today to *extend*), or does it "pause" the instant a calendar day passes without a log? Recommendation: **active if last-logged is today or yesterday; paused if strictly older** — matches human habit-tracker expectation and the neutral copy.

5. **Toast "seen" mechanism (D-06).** localStorage last-seen (simple, per-device) vs a server `achievements_last_seen_at` on `UserSettings` (cross-device, one more field). Recommendation: **localStorage** for v1 (single-user, single-device typical); server field is a trivial future upgrade.

6. **Under-budget full-month actual helper.** Add `period_actual(user, category, period, currency)` to `predictions.services` (reuses `_pivot_sum`) vs a gamification-local helper. Recommendation: **add to `predictions.services`** — it's a prediction-domain query and keeps the multi-currency logic in one place.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Django/DRF | new app + endpoint | ✓ | installed | — |
| Celery + django_celery_beat | reconcile beat | ✓ | installed; `CELERY_TIMEZONE="Asia/Tehran"` (base.py:259) | — |
| jdatetime | Jalali period bucket | ✓ | installed | — |
| PostgreSQL | EarnedBadge table + UniqueConstraint | ✓ | Compose | — |
| Valkey (Redis) | Celery broker | ✓ | Compose | — |
| @mui/material 9.2.0, @mui/icons-material 9.2.0 | all surfaces | ✓ | installed; 10 glyphs verified (12-UI-SPEC §Registry) | — |
| @tanstack/react-query, react-i18next | hook + namespace | ✓ | installed | — |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** none — this phase is pure composition over the installed stack.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Backend: **pytest + pytest-django** (per-app `tests/` dirs throughout `backend/apps/*/tests`). Frontend: **Vitest + Testing Library** (`*.test.tsx` beside components). |
| Config file | Backend `pytest.ini`/`pyproject`/`conftest.py` (existing — every app has a `tests/` dir); Frontend `vitest` config (existing — `src/**/*.test.tsx`). |
| Quick run command | Backend: `pytest backend/apps/gamification -x` · Frontend: `vitest run src/features/achievements` |
| Full suite command | Backend: `pytest backend` · Frontend: `vitest run` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| GAME-01 | Streak advances on consecutive Tehran-days with a created txn | unit | `pytest backend/apps/gamification/tests/test_streak.py::test_advances -x` | ❌ Wave 0 |
| GAME-01/D-02 | Back-dating a txn (`date` in past, `created_at` today) does NOT fill old streak days | unit | `pytest .../test_streak.py::test_no_backdate_farming -x` | ❌ Wave 0 |
| GAME-01/D-03 | Missed day → current resets to 0/paused; longest & total preserved | unit | `pytest .../test_streak.py::test_pause_preserves_longest_total -x` | ❌ Wave 0 |
| GAME-01/D-02 | Streak boundary is Asia/Tehran, not UTC (txn created 01:00 Tehran counts to Tehran day) | unit | `pytest .../test_streak.py::test_tehran_boundary -x` | ❌ Wave 0 |
| GAME-02/D-01 | tier1 awarded when actual<predicted; tier2 only when actual<predicted AND <3mo-avg | unit | `pytest .../test_underbudget.py -x` | ❌ Wave 0 |
| GAME-02/D-01 | Under-budget evaluates the just-CLOSED Jalali month, never the current partial month | unit | `pytest .../test_underbudget.py::test_closed_month_only -x` | ❌ Wave 0 |
| GAME-03 | goal_progress ≥100% awards goal-milestone once | unit | `pytest .../test_engagement.py::test_goal_reached -x` | ❌ Wave 0 |
| GAME-03 | volume thresholds (50/250/1000) award at boundary from existing count | unit | `pytest .../test_engagement.py::test_volume -x` | ❌ Wave 0 |
| GAME-03 | on-time award when resolved_on ≤ due_date / occurrence paid on-or-before due | unit | `pytest .../test_engagement.py::test_on_time -x` | ❌ Wave 0 |
| GAME-03 (idempotency) | Re-running reconcile never creates a duplicate EarnedBadge / grows points | unit | `pytest .../test_awards_idempotency.py -x` | ❌ Wave 0 |
| GAME-03 (backfill) | First reconcile run awards historical one-time badges exactly once | unit | `pytest .../test_awards_idempotency.py::test_backfill_once -x` | ❌ Wave 0 |
| GAME-04/D-05 | Opt-out OFF → reconcile still awards (compute continues); endpoint still returns history | unit | `pytest .../test_optout.py::test_computes_while_hidden -x` | ❌ Wave 0 |
| GAME-04/D-05 | Frontend hides nav item + widget + toast when opt-out OFF | component | `vitest run src/features/achievements` (opted-out state) | ❌ Wave 0 |
| GAME-04/D-07 | points is monotonic (SUM of earned badges); never decreases | unit | `pytest .../test_points.py::test_monotonic -x` | ❌ Wave 0 |
| AUTH-05 (tenant) | User A's streak/badges/points never reflect User B's data | unit | `pytest .../test_scoping.py::test_owner_isolation -x` | ❌ Wave 0 |
| GAME-03 | AchievementsView requires auth (401/403 unauth) & returns only requester rows | unit | `pytest .../test_views.py -x` | ❌ Wave 0 |
| GAME-01/03 | Frontend renders 5 states (loading/error/empty/opted-out/populated) | component | `vitest run src/features/achievements/AchievementsPage.test.tsx` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `pytest backend/apps/gamification -x` (+ `vitest run src/features/achievements` for FE tasks).
- **Per wave merge:** `pytest backend` + `vitest run`.
- **Phase gate:** full suite green before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `backend/apps/gamification/tests/test_streak.py` — GAME-01/D-02/D-03 (advance, pause, no-backdate, Tehran boundary)
- [ ] `backend/apps/gamification/tests/test_underbudget.py` — GAME-02/D-01 tiering + closed-month window
- [ ] `backend/apps/gamification/tests/test_engagement.py` — GAME-03 goal/volume/on-time/feature-adoption
- [ ] `backend/apps/gamification/tests/test_awards_idempotency.py` — no-double-award + backfill-once
- [ ] `backend/apps/gamification/tests/test_points.py` — monotonic points
- [ ] `backend/apps/gamification/tests/test_optout.py` — computes-while-hidden
- [ ] `backend/apps/gamification/tests/test_scoping.py` — owner isolation (AUTH-05)
- [ ] `backend/apps/gamification/tests/test_views.py` — auth + payload shape
- [ ] `backend/apps/gamification/tests/conftest.py` — factories for transactions with controllable `created_at`, snapshots, goals, cheques/occurrences
- [ ] `frontend/src/features/achievements/AchievementsPage.test.tsx` + widget/toggle/toast tests
- [ ] Existing test infra covers frameworks — no install needed.

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | `IsAuthenticated` on `AchievementsView` + Settings PATCH (reuse existing JWT bearer; `SpendForecastView` precedent) |
| V3 Session Management | no (inherited) | Existing SimpleJWT/allauth session bridge unchanged; no new session surface |
| V4 Access Control | **yes (primary risk)** | Every read & every award is `Model.objects.for_user(user)`; `EarnedBadge` is `OwnedModel`; Celery task re-derives ownership per user (core/models.py:33-41). Tenant isolation (AUTH-05) is the top control. |
| V5 Input Validation | yes | No new user-supplied compute input — the achievements read takes NO query params (period/user derived server-side, like `predicted_vs_actual`). The only writable input is the boolean opt-out (choices-free bool). |
| V6 Cryptography | no | No secrets, no tokens, no crypto in this phase |
| V12 File/Resource | no | No file upload/download added (export is untouched Phase-10 surface) |

### Known Threat Patterns for Django/DRF + this phase
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cross-tenant data leak (see another user's streak/badges/points) | Information disclosure | `.for_user()` on every query; `EarnedBadge(OwnedModel)`; `OwnedModelAdmin`; per-user beat loop reads scoped querysets (Pitfall 7 / AUTH-05) |
| Opt-out data leak via API while surfaces hidden | Information disclosure | Endpoint is owner-scoped + auth-gated — it only returns the requester's own data, so "hidden but served" is not a cross-tenant leak (Pitfall 5). Documented deliberate position. |
| Award tampering via untrusted task payload | Tampering | The reconcile takes no per-object id from a client; it iterates server-side over `get_user_model().objects.all()` and scopes each read. No task accepts a client-supplied badge slug. |
| IDOR on a badge/achievement id | Elevation / Info disclosure | The read endpoint exposes no addressable-by-id resource (like `UserSettingsView.get_object` = "my own"); there is no `/achievements/{id}/`. |
| No new external surface | — | D-06 forbids email/Telegram; no new outbound channel, no new inbound webhook. The only new endpoint is a read of self-owned data. |

**Net new attack surface:** one authenticated read endpoint returning the caller's own derived data, plus one boolean settings field. No new external integration, no new write of financial data, no new secret. The security posture is fully covered by the inherited owner-scoping discipline.

## Project Constraints (from CLAUDE.md)

- **Money = `DecimalField`, never float.** This phase renders NO money (points/streaks/counts are plain integers — 12-UI-SPEC). Where money is *read* for under-budget (predicted/actual/avg), it flows through `predictions.services` which is already Decimal-safe; gamification stores no money on `EarnedBadge` (only integer `points`). Do not introduce `formatMoney` on any Phase-12 surface.
- **Dates: Gregorian at rest, Jalali/Tehran only at the boundary.** Streak uses `created_at` → Tehran day at compute time; under-budget uses the Jalali-period bucket string exactly as `PredictionSnapshot.period`. No Jalali object is ever stored.
- **Multi-tenancy: `OwnedModel` + `.for_user()`.** `EarnedBadge(OwnedModel)`; every service read scoped; the beat re-derives ownership per user.
- **External/heavy compute only in Celery, never the request path.** Goal-milestone (live FX via `goal_progress`) and under-budget (heavy multi-currency sums) award only in `reconcile_gamification`. The read endpoint does only cheap owned-row queries (streak distinct-dates, badge list, points sum).
- **Notifications: producers only ever create a `NotificationEvent`.** Deliberately NOT used here (D-06) — the earn toast is frontend-only, no event.
- **Reversible/optional-by-default, neutral tone.** Opt-out default ON; paused streak strictly neutral (no red/shame). Awards are append-only (nothing deletable).

## Sources

### Primary (HIGH confidence) — read at source in this session
- `backend/apps/predictions/tasks.py` (build_prediction_snapshots — the beat template), `services.py` (rolling_average / current_month_actual / predicted_vs_actual / Jalali helpers), `models.py` (PredictionSnapshot immutability), `views.py` (SpendForecastView)
- `backend/apps/core/models.py` (OwnedModel / OwnedQuerySet.for_user / Celery ownership convention), `viewsets.py` (OwnedModelViewSet), `dates.py`
- `backend/apps/accounting/models.py` (Transaction: `created_at` via OwnedModel, `date`, `kind`), `goals/models.py` + `goals/services.py` (goal_progress), `cheques/models.py` (resolved_on, FSM), `recurring/models.py` (Occurrence due/period) + `recurring/tasks.py` (per-user scan)
- `backend/apps/notifications/models.py` + `signals.py` (dedupe_key + post_save on_commit pattern), `users/models.py` (UserSettings) + `serializers.py` + `views.py`
- `backend/config/settings/base.py` (INSTALLED_APPS, CELERY_TIMEZONE, beat schedule), `backend/api/urls.py` (router registration), `reporting/views.py` (ExportView — no persistent trace)
- Frontend: `src/features/goals/GoalsPage.tsx` (4-state + Snackbar), `features/settings/NotificationsSection.tsx` (Switch/Controller), `features/dashboard/UpcomingDuePage.tsx` (widget mount + grey.100 Paper), `lib/api/useSpendForecast.ts` / `useUserSettings.ts`, `i18n/index.ts`, `app/AppBar.tsx` + `Router.tsx`, `lib/date/tehranToday.ts` + `persianDigits.ts`
- `.planning/phases/12-gamification/12-CONTEXT.md`, `12-UI-SPEC.md`, `.planning/REQUIREMENTS.md`, `CLAUDE.md`

### Secondary (MEDIUM confidence)
- None required — no external/web research needed; this phase adds no new library and every pattern is drawn from shipped repo code.

### Tertiary (LOW confidence)
- None.

## Metadata

**Confidence breakdown:**
- Standard stack: **HIGH** — zero new dependency; all reuse targets read at source and version-pinned already.
- Architecture: **HIGH** — the reconcile/award pattern is a structural twin of the shipped, tested `build_prediction_snapshots`; only the row type differs.
- Pitfalls: **HIGH** — each is grounded in a specific verified code fact (created_at vs date, current-vs-closed month window, ExportView leaves no row, UserSettingsSerializer whitelist).
- Open questions: honest — 6 flagged, all with recommendations; none block planning.

**Research date:** 2026-07-19
**Valid until:** stable (internal-codebase-derived; no external version drift). Re-verify only if Phase-11 predictions services or the `UserSettings`/`OwnedModel` bases change before execution.
