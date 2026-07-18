# Phase 11: Goals & Spend Prediction - Pattern Map

**Mapped:** 2026-07-18
**Files analyzed:** 26 new/modified (backend goals app, backend predictions app, frontend goals + predictions features, wiring)
**Analogs found:** 26 / 26 (every file has a concrete in-repo analog — this phase is composition-and-reuse, zero greenfield primitives)

> Reuse discipline is the whole point of this phase (RESEARCH §Don't Hand-Roll). Every "new" computation is a re-composition of Phase 4/6/8/9/10 code. The executor should COPY the cited analog's structure verbatim and adapt, never invent a second code path.

---

## File Classification

### Backend — Goals (new `backend/apps/goals/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|-------------------|------|-----------|----------------|-------|
| `apps/goals/models.py` | model | CRUD | `apps/assets/models.py:116-159` (Asset OwnedModel) + `apps/recurring/models.py:19-65` (FK/category) | exact |
| `apps/goals/serializers.py` | serializer | CRUD + progress | `apps/accounting/serializers.py:13-44` (SerializerMethodField) + `apps/core/serializer_fields.py:25-34` (owner-scoped PK) | exact |
| `apps/goals/services.py` | service | transform/aggregate | `apps/reporting/services.py:118-247` (`net_worth`) + `apps/assets/valuation.py` | exact |
| `apps/goals/viewsets.py` | viewset | request-response CRUD | `apps/assets/viewsets.py:20-29` (OwnedModelViewSet + prefetch) | exact |
| `apps/goals/admin.py` | config | — | `apps/assets/admin.py:16-25` (`OwnedModelAdmin` + `owner_scoped_fk_fields`) | exact |
| `apps/goals/apps.py` | config | — | `apps/reporting/apps.py` | exact |
| `apps/goals/migrations/0001_initial.py` | migration | — | `apps/assets/migrations/0001_initial.py` (generated) | exact |
| `apps/goals/tests/*` | test | — | `apps/reporting/tests/test_net_worth.py` (FX/stale fixtures) | role-match |

### Backend — Predictions (new `backend/apps/predictions/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|-------------------|------|-----------|----------------|-------|
| `apps/predictions/models.py` | model | append-only snapshot | `apps/assets/models.py:144-181` (ValuationSnapshot/AssetQuantitySnapshot) + `apps/recurring/models.py:68-109` (Occurrence uniq period) | exact |
| `apps/predictions/services.py` | service | aggregate/transform | `apps/accounting/viewsets.py:128-160` (per-category Sum) + `apps/recurring/cadence.py` (Jalali month) | exact |
| `apps/predictions/tasks.py` | task | Celery beat, idempotent | `apps/recurring/tasks.py:57-104` (`materialize_recurring_occurrences` get_or_create) | exact |
| `apps/predictions/views.py` | view | request-response read | `apps/reporting/views.py:20-28` (`NetWorthView` APIView) | exact |
| `apps/predictions/admin.py` / `apps.py` / `migrations/` / `tests/` | config/migration/test | — | same as goals above | exact |

### Modified backend (registration/wiring)

| Modified File | Role | Change | Analog |
|---------------|------|--------|--------|
| `config/settings/base.py` | config | add 2 `INSTALLED_APPS` + 1 `CELERY_BEAT_SCHEDULE` entry | base.py:44-52 (apps), :277-329 (beat) |
| `api/urls.py` | route | add 2 literal `path()` before `router.urls` | api/urls.py:90-104 (reporting paths) |

### Frontend — Goals (new `frontend/src/features/goals/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|-------------------|------|-----------|----------------|-------|
| `lib/api/useGoals.ts` | hook | query + mutations | `lib/api/useAssets.ts:127-212` (query + CRUD mutations) | exact |
| `features/goals/GoalsPage.tsx` | component | list + states | `features/assets/AssetsPage.tsx:112-597` | exact |
| `features/goals/GoalCard.tsx` | component | display | `AssetsPage.tsx:369-451` (renderRow card) + `StalePriceBadge` | role-match |
| `features/goals/AddEditGoalDialog.tsx` | component | form | `features/assets/AddAssetDialog.tsx` (grouped `Select` + RHF + date picker) | exact |
| `i18n/locales/{en,fa}/goals.json` | config | — | `i18n/locales/{en,fa}/networth.json` | exact |

### Frontend — Predictions (new `frontend/src/features/predictions/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|-------------------|------|-----------|----------------|-------|
| `lib/api/useSpendForecast.ts` | hook | query | `lib/api/useNetWorth.ts:67-90` (`useNetWorthQuery`) | exact |
| `features/predictions/SpendForecastPage.tsx` | component | read-only view + states | `features/networth/NetWorthPage.tsx:27-60` | exact |
| `features/predictions/PredictedVsActualCard.tsx` | component | BarChart | `features/networth/Trend.tsx:95-163` (@mui/x-charts) | role-match |
| `i18n/locales/{en,fa}/predictions.json` | config | — | `i18n/locales/{en,fa}/networth.json` | exact |

### Modified frontend (wiring)

| Modified File | Role | Change | Analog |
|---------------|------|--------|--------|
| `i18n/index.ts` | config | add goals + predictions imports/resources/ns (3 sites) | index.ts:16-17,49-50,65,69 |
| `app/Router.tsx` | route | add `/goals` + `/spend-forecast` ProtectedRoutes | Router.tsx:46-53 |
| `app/AppBar.tsx` | nav | add 2 `MenuItem`s after Net worth | AppBar.tsx:50-53 |

---

## Pattern Assignments

### `apps/goals/models.py` (model, CRUD)

**Analog:** `apps/assets/models.py:116-141` (Asset), `apps/recurring/models.py:39-59` (FK + category + Decimal + DateField).

- Inherit `OwnedModel` (from `apps.core.models`) — gives `owner`/`created_at`/`updated_at` + `.for_user()` manager for free.
- Money `target` = `DecimalField(max_digits=20, decimal_places=3)` (the repo-wide 20/3 ceiling, Asset/RecurringItem use it — never float).
- `currency` = `CharField(max_length=10, choices=CURRENCY_CHOICES)` snapshotted on the row (RESEARCH Open Q5 / A4 — like every money row carries its currency, so a later `default_currency` change doesn't reinterpret the target).
- `deadline` = `DateField()` — Gregorian at rest (D-10; Jalali only at the display boundary, mirroring RecurringItem.start_date/next_due_date).
- M2M: `accounts = models.ManyToManyField("accounting.Account", related_name="goals", blank=True)` and `assets = models.ManyToManyField("assets.Asset", related_name="goals", blank=True)`. Overlap allowed (no unique constraint — D-02).
- `class Meta: ordering = ["deadline", "-id"]` (explicit ordering, mirrors RecurringItem.Meta).

Import shape (mirror `apps/recurring/models.py:1-4`):
```python
from django.db import models
from apps.core.models import OwnedModel
from apps.users.models import CURRENCY_CHOICES
```

### `apps/goals/serializers.py` (serializer, CRUD + progress)

**Analog:** `apps/accounting/serializers.py:13-44` (SerializerMethodField for a computed field) + `apps/core/serializer_fields.py:25-34` (`OwnedPrimaryKeyRelatedField`).

- Owner-scoped M2M validation — use `OwnedPrimaryKeyRelatedField(many=True, queryset=Account.objects.all())` / `...(many=True, queryset=Asset.objects.all())`. The field's `get_queryset()` already re-scopes to `request.user` via `.for_user()` (serializer_fields.py:31-34), so a forged cross-owner PK 400s as "does not exist" (Pitfall 5 / GOAL-02). **This is the security-critical control** — do NOT use a bare `PrimaryKeyRelatedField`.
- `progress = serializers.SerializerMethodField()` returning the `goal_progress(...)` dict (mirrors `AccountSerializer.current_balance`, serializers.py:18/25-36). Pass `default_currency` from `self.context` / user settings.
- `read_only_fields = ["owner", "created_at", "updated_at"]`.
- `validate_target`: reject `<= 0` (mirror `ValuationSnapshotSerializer.validate_value`, assets/serializers.py:62-65).

```python
from apps.core.serializer_fields import OwnedPrimaryKeyRelatedField
# ...
accounts = OwnedPrimaryKeyRelatedField(many=True, queryset=Account.objects.all())
assets = OwnedPrimaryKeyRelatedField(many=True, queryset=Asset.objects.all())
progress = serializers.SerializerMethodField()
```

### `apps/goals/services.py` (service, per-leg aggregate → default_currency)

**Analog (COPY the leg structure):** `apps/reporting/services.py:118-247` (`net_worth`) — specifically the ACCOUNTS leg (:139-165) and the ASSETS leg (:167-171), and the staleness block (:219-239). Reuse `apps/assets/valuation.py` primitives verbatim.

Key adaptations from `net_worth`:
- `net_worth` sums ALL accounts per-currency; a Goal sums only the goal's LINKED accounts (`goal.accounts.all()`) and LINKED assets (`goal.assets.all()`). This is why you compose per-leg — you CANNOT call `net_worth()` and slice (RESEARCH Anti-Patterns / Alternatives Considered).
- Account balance leg = `opening_balance + Sum(txn.amount)` per linked account (the Phase-4 rule, `apps/accounting/serializers.py:25-36`), then `× rate_as_of(currency, FX_SLUG, None)`.
- Asset leg = `value_irr(asset, as_of=None)` (never blanks — returns last-known even when stale) + `value_source_triples(asset, default_currency)` for the stale set.
- Pivot the summed IRR total via `pivot_irr_to(total_irr, default_currency, None)`.
- `is_stale = any(catalog.catalog_is_stale(slug=s, symbol=sy, ignore_age=ig) for (s,sy,ig) in triples)` — copied from services.py:236-239.
- A missing-rate leg degrades to `Decimal("0")` contribution but keeps the total shown and flips `is_stale` (Pitfall 4 — never blank).
- Return wire-ready dict: `{"current": money_str(current), "target": money_str(goal.target), "progress_pct": <raw ratio>, "is_stale": bool, "last_successful_fetch_at": <oldest ISO>, ...}` — use `money_str` for money (services.py returns via `money_str`, valuation.py:36-58), and `_oldest_fetch(triples)` shape (services.py:106-115) for the stamp.

Import block (copy from services.py:42-56, trimmed to goals' legs):
```python
from decimal import Decimal
from django.db.models import Sum
from apps.accounting.models import Transaction
from apps.assets import catalog
from apps.assets.valuation import (
    FX_SLUG, money_str, pivot_irr_to, rate_as_of, value_irr, value_source_triples,
)
```

> **RESEARCH Open Q1 (flag for planner):** `apps/reporting/services._to_irr` (services.py:95-103) does exactly the account-currency→IRR step goals need but is private. Recommendation: promote it to a public `currency_to_irr(amount, currency, as_of)` in `valuation.py` and reuse in BOTH reporting and goals (one code path, no drift). Low-risk refactor.

> **Pitfall 1 (order_by):** any `.values().annotate(Sum)` in this service MUST end with an explicit `.order_by(...)` — Transaction/Account have `Meta.ordering` that leaks into GROUP BY (services.py:141-148 does this).

### `apps/goals/viewsets.py` (viewset, request-response CRUD)

**Analog:** `apps/assets/viewsets.py:20-29`.

- `class GoalViewSet(OwnedModelViewSet)` — `.for_user()` scoping + `perform_create(owner=...)` are automatic (core/viewsets.py:22-33). Never a bare `ModelViewSet`.
- `get_queryset` override shape (super() FIRST, then prefetch): `return super().get_queryset().prefetch_related("accounts", "assets", "assets__valuations").order_by("deadline")` — the prefetch prevents N+1 on progress (Pitfall 7; mirrors AssetViewSet.get_queryset:26-29 and net_worth's `prefetch_related("valuations")`).

### `apps/goals/admin.py` / `apps.py` / migration

**Analog:** `apps/assets/admin.py:16-25`, `apps/reporting/apps.py`.
- `class GoalAdmin(OwnedModelAdmin)` with `owner_scoped_fk_fields` for the M2M/FK (core/admin.py:22 mandate — never a bare `admin.ModelAdmin` over an OwnedModel). Register on the shared `admin_site` (assets/admin.py imports `admin_site` from `apps.core.admin`).
- `apps.py`: copy `apps/reporting/apps.py` verbatim, change `name = "apps.goals"`.

---

### `apps/predictions/models.py` (model, append-only snapshot)

**Analog:** `apps/assets/models.py:144-159` (ValuationSnapshot append-only) + `apps/recurring/models.py:103-109` (Occurrence uniqueness constraint for idempotency).

- `class PredictionSnapshot(OwnedModel)`.
- Fields: `period = CharField(max_length=7)` (Jalali "YYYY-MM" — the natural dedupe key, mirrors `Occurrence.period`, models.py:89), `category = ForeignKey("accounting.Category", on_delete=PROTECT)`, `predicted_amount = DecimalField(max_digits=20, decimal_places=3)`, `currency = CharField(max_length=10, choices=CURRENCY_CHOICES)`.
- **Immutability = uniqueness constraint** (the whole PRED-02 discipline): `constraints = [models.UniqueConstraint(fields=["owner", "period", "category"], name="uniq_prediction_period_category")]` — mirrors `uniq_recurring_period` (recurring/models.py:105-108) and `uniq_snapshot_bucket` (assets/models.py:82-86). The task only ever `get_or_create`s against this — NEVER `.update()`.
- `class Meta: ordering = ["-period", "-id"]` (mirror ValuationSnapshot).

### `apps/predictions/services.py` (service, per-category prediction + actual)

**Analog:** `apps/accounting/viewsets.py:141-146` (per-category expense Sum) + `apps/recurring/cadence.py:34-57` (Jalali month step) + the recurring-vs-variable split.

Three composable, testable functions (structure the average as a swappable step, D-03):
1. **`rolling_average(user, category, months=3, default_currency)`** — variable-only expense history. Copy the Phase-4 aggregation (viewsets.py:141-146) but:
   - filter `kind="expense", occurrence__isnull=True` (EXACT recurring-vs-variable split — Pitfall 2). ⚠️ From a `Transaction` queryset the path is **`occurrence__isnull`** (the `related_name` on Occurrence.transaction, recurring/models.py:98), NOT `transaction__occurrence__isnull` as D-03 literally writes. Using D-03's path silently matches nothing → double-count. Add a test asserting a recurring-originated expense is excluded.
   - group `.values("account__currency", ...)` and **convert each currency leg to `default_currency`** before averaging (Pitfall 3 — Phase-4 sums are per-currency and never blended). Expense sums are negative under signed storage → negate to positive magnitude (viewsets.py:26-44 `_group_by_currency` negate rule).
   - end with explicit `.order_by(...)` (Pitfall 1).
   - `< 3` months uses whatever months exist (no divide-by-zero).
2. **`recurring_next_month(user, category, default_currency)`** — Σ scheduled recurring due next Jalali month. Read the materialized `Occurrence` schedule (authoritative, RESEARCH Pattern 3), NOT `RecurringItem.next_due_date` (a moving cursor):
   ```python
   next_month_occ = (Occurrence.objects.for_user(user)
       .filter(due_date__gte=start_next, due_date__lt=start_after_next)
       .values("recurring_item__category_id", "recurring_item__currency")
       .annotate(s=Sum("expected_amount"))
       .order_by("recurring_item__category_id"))  # Pitfall 1
   ```
   Use `next_jalali_month` (cadence.py:34) for the month window; convert each currency to `default_currency`.
3. **`current_month_actual(user, month_start, today, default_currency)`** — reuse viewsets.py:141-146 bounded to the current Jalali month, expense-only, per-currency → default_currency (RESEARCH Code Examples block).

Expense categories only (income excluded — D-03).

### `apps/predictions/tasks.py` (Celery beat, idempotent monthly)

**Analog:** `apps/recurring/tasks.py:57-104` (`materialize_recurring_occurrences`) — the idempotent get_or_create + Asia/Tehran anchor discipline.

```python
from zoneinfo import ZoneInfo
import jdatetime
from celery import shared_task
from django.utils import timezone

@shared_task
def build_prediction_snapshots():
    today = timezone.now().astimezone(ZoneInfo("Asia/Tehran")).date()   # tasks.py:63 rule
    period = jdatetime.date.fromgregorian(date=today).strftime("%Y-%m") # Jalali YYYY-MM
    for user in <owner-scoped iteration>:                                # per-user, Pitfall 5
        default_currency = getattr(getattr(user, "settings", None), "default_currency", "IRR")
        for cat in <expense categories, .for_user(user)>:
            predicted = rolling_average(...) + recurring_next_month(...)  # in default_currency
            PredictionSnapshot.objects.get_or_create(          # NEVER .update() — immutable
                owner=user, period=period, category=cat,
                defaults={"predicted_amount": predicted, "currency": default_currency},
            )
```
- Owner-scope EVERY read with `.for_user(user)` (Pitfall 5 — mirror recurring/tasks.py:165-174 per-user loop + core/models.py:35-41 Celery ownership convention).
- Schedule DAILY and derive the current Jalali-month period inside the task (RESEARCH Open Q2 — a Gregorian `crontab(day_of_month=1)` ≠ Jalali month start; the first write per period wins, later runs are no-ops). This mirrors how materialize runs daily and get_or_creates.
- Optionally run after `materialize_recurring_occurrences` so next-month Occurrences exist (A1 / Open Q4). Default queue `celery`.

### `apps/predictions/views.py` (view, request-response read)

**Analog:** `apps/reporting/views.py:20-28` (`NetWorthView`).
```python
class SpendForecastView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        return Response(services.predicted_vs_actual(request.user))
```
- Reads the LOCKED snapshot for the current period + live `current_month_actual` Sum, returns `[{category, predicted, actual, delta}]`. Owner scoping is NOT automatic in an APIView — enforce it inside the service via `.for_user(user)` (views.py:1-8 mandate).
- No-snapshot-yet → explicit empty response, never 500 (Pitfall 6 / UI-SPEC §3 empty state).
- `period` is derived server-side (no untrusted query param — V5).

---

### `lib/api/useGoals.ts` (hook, query + mutations)

**Analog:** `lib/api/useAssets.ts:127-212` (query + create/update/delete mutations + shared `invalidateAssets`).

- `useGoalsQuery()` — `useQuery` keyed `["goals"]`, throw-on-!ok, follow DRF pagination `next` if paginated (useAssets.ts:127-146). Money fields typed `string | null` — NEVER `Number()` (useNetWorth.ts:14-37 typedoc discipline).
- `useCreateGoal` / `useUpdateGoal` / `useDeleteGoal` — `useMutation` with `apiMutationError` on !ok and `onSuccess: () => invalidateGoals(queryClient)` (useAssets.ts:148-188). A shared `invalidateGoals` helper keyed `["goals"]` (useAssets.ts:123-125).
- Progress arrives pre-pivoted in the goal payload (server does all math). Type `progress: { current: string|null; target: string; progress_pct: string; is_stale: boolean; last_successful_fetch_at: string|null }`.

### `lib/api/useSpendForecast.ts` (hook, query)

**Analog:** `lib/api/useNetWorth.ts:67-76` (`useNetWorthQuery`).
```ts
export function useSpendForecastQuery() {
  return useQuery({
    queryKey: ["spend-forecast"],
    queryFn: async (): Promise<SpendForecast> => {
      const res = await apiFetch("/api/predictions/current/");
      if (!res.ok) throw new Error("Failed to load spend forecast");
      return res.json();
    },
  });
}
```
Type every money field `string | null` (useNetWorth.ts:14-37).

### `features/goals/GoalsPage.tsx` (component, list + states)

**Analog:** `features/assets/AssetsPage.tsx:112-597` — copy the whole scaffold:
- `Container maxWidth="md" sx={{ py: 3 }}`, heading + CTA flex row (`justifyContent: space-between`, AssetsPage.tsx:500-514).
- Four visually-distinct states via an IIFE `content` (loading `CircularProgress` w/ aria-label / error `Alert severity="error"` `common:genericError` / empty centered glyph+heading+body+CTA / populated list) — AssetsPage.tsx:453-498.
- Add/Edit dialog + Snackbar with reversible **Undo** delete (AssetsPage.tsx:155-189, 581-594) — copy the `deletedAsset`-carrying `SnackbarState` pattern for goal Undo (UI-SPEC §5). Neutral trash, no confirm dialog.
- `useUserSettingsQuery()` → `default_currency` + `useLocale()` for `formatMoney` (AssetsPage.tsx:113-116).

### `features/goals/GoalCard.tsx` (component, display)

**Analog:** `AssetsPage.tsx:369-451` (renderRow card layout) + `StalePriceBadge` (assets/StalePriceBadge.tsx, reused verbatim).
- `Card`/`Paper` secondary surface (`bgcolor: "grey.100"`, `p: 2/3`), start block = name + progress, end block = actions (AssetsPage.tsx:387-446).
- Progress = determinate `LinearProgress value={Math.min(rawPct, 100)}` (clamp visual, label shows true % — UI-SPEC §2a / RTL table). Raw % via `toPersianDigits` in fa (NOT formatMoney — plain ratio). Money figures via `formatMoney(value, default_currency, locale)`.
- `StalePriceBadge` beside the current figure when `is_stale` (same props shape `{isStale, lastSuccessfulFetchAt}` the net-worth aggregate uses; AssetsPage.tsx:423-426). Total never blanked.
- Deadline via `apiToDateObject(iso, calendar, dateLocale).format(...)` (Trend.tsx:56-57). `CalendarMonth`/`Link`/`TrackChanges` glyphs — **verify each exact `@mui/icons-material` export before import** (Pitfall 8 / UI-SPEC Note #8; AssetsPage.tsx:29-34 shows the verified-import convention).

### `features/goals/AddEditGoalDialog.tsx` (component, form)

**Analog:** `features/assets/AddAssetDialog.tsx` (the closest — grouped `Select` + `react-hook-form` + `react-multi-date-picker` + digit normalization).
- `Dialog fullWidth maxWidth="xs"` (AddAssetDialog.tsx:400).
- **Linked accounts & assets** = `Select multiple` with `ListSubheader` groups (Accounts / Assets) + `MenuItem`s — mirror the grouped kind `Select` (AddAssetDialog.tsx:405-424) but with `multiple` + checkbox rows + chip `renderValue` (UI-SPEC §2b). Populate from `useAccounts` + `useAssets` queries.
- Target amount `TextField` `dir="ltr"`, `toEnglishDigits` on change, `amountPatternFor(default_currency)` (AddAssetDialog.tsx:469-494, 33/488-491).
- Deadline via `Controller` + `DatePicker` + `useCalendarConfig` + `dateObjectToApi()` (AddAssetDialog.tsx:772-788, 34-35). Wire is Gregorian ISO.
- RHF `useForm` + `handleSubmit` + `isDirty`-gated primary (AddAssetDialog.tsx:196-202, 319-389). `onSaved`/`onError` callbacks bubble to the page Snackbar.

### `features/predictions/SpendForecastPage.tsx` (component, read-only + states)

**Analog:** `features/networth/NetWorthPage.tsx:27-60`.
- `Container maxWidth="md"`, Display heading + "This month" sub-label (`predictions:period`, current month in `calendar_pref`). NO CTA (read-only, D-04).
- Four states IIFE (loading/error/empty/populated) — copy NetWorthPage.tsx:34-60. Empty = no snapshot yet → `Insights` glyph + `predictions:empty.*` (Pitfall 6).

### `features/predictions/PredictedVsActualCard.tsx` (component, BarChart)

**Analog:** `features/networth/Trend.tsx:95-163` (the ONLY existing `@mui/x-charts` usage — LineChart → BarChart).
- `import { BarChart } from "@mui/x-charts"`, `layout="horizontal"`, fixed-height `Box` (Trend.tsx:97, CHART_HEIGHT:38).
- **Every axis + tooltip numeral routes through `valueFormatter` → `formatMoney`/`toPersianDigits`** — NEVER raw `toLocaleString` (Trend.tsx:81-93, 107; Pitfall 8.4). Copy the `valueFormatter: (v) => formatMoney(String(v), currency, locale)` shape (Trend.tsx:107).
- Category axis order set **explicitly** so RTL mirrors the frame not the data (Trend.tsx:66-67 comment; `yAxis=[{ data: categoryNames, scaleType: "band" }]`).
- Predicted series = neutral token (`theme.palette.text.disabled`/`grey.500`), Actual = `theme.palette.primary.main` (Trend.tsx:115/124 color-from-theme, no new hex). Per-category **delta** is the only colored element (over=`error.main` `+`, under=`success.main` `−`, parity=neutral) — mirror AssetsPage.tsx:328-367 gain/loss delta coloring.
- Fallback: stock `LinearProgress` bar-list (UI-SPEC §3a, non-blocking).

---

## Shared Patterns

### Owner scoping (V4 — critical, applies to ALL backend files)
**Source:** `apps/core/models.py:5-49` (`OwnedModel`/`OwnedQuerySet.for_user`), `apps/core/viewsets.py:22-33` (`OwnedModelViewSet`).
- Every owned model inherits `OwnedModel`; every CRUD viewset extends `OwnedModelViewSet` (scoping is structural, not a forgettable `.filter`).
- APIViews (SpendForecastView) + Celery tasks are NOT auto-scoped — call `.for_user(user)` on EVERY owned leg explicitly (reporting/views.py:1-8, recurring/tasks.py:165-174, core/models.py:35-41).
- M2M/FK write validation via `OwnedPrimaryKeyRelatedField` (core/serializer_fields.py:25-34) — the top threat this phase (cross-tenant link, Pitfall 5).

### Money = Decimal, strings on the wire
**Source:** `apps/assets/valuation.py:36-58` (`money_str`), `frontend/src/lib/money/formatMoney.ts` + `useNetWorth.ts:14-37`.
- Backend: `DecimalField(20,3)`; every money figure leaves as a plain string via `money_str` (degrades to null on overflow, never 500).
- Frontend: type every money field `string | null`, NEVER `Number()`/`parseFloat` in the display pipeline; render via `formatMoney(value, currency, locale)`. Chart geometry may `Number()` for plotting only (Trend.tsx:71-76).

### Aggregation order_by (Pitfall 1)
**Source:** `apps/accounting/viewsets.py:145`, `apps/reporting/services.py:141-148`.
- EVERY `.values().annotate(Sum)` ends with an explicit `.order_by(...)` — Transaction/Category/Occurrence all have `Meta.ordering` that leaks into GROUP BY and splits per-category sums.

### Multi-currency conversion (Pitfall 3 — the under-specified point)
**Source:** `apps/reporting/services._to_irr` (services.py:95-103) + `apps/assets/valuation.pivot_irr_to`.
- Phase-4 sums are per-`account__currency` and NEVER blended. Convert every per-currency leg to `default_currency` (via `rate_as_of`/`pivot_irr_to`) before summing — for the rolling average, the recurring leg, the actual, AND goal progress. D-03's formula omits this; make it explicit.

### Jalali dates
**Source:** `apps/recurring/cadence.py:34-57` (backend month step), `frontend/src/lib/date/` (`useCalendarConfig`, `apiToDateObject`, `dateObjectToApi`).
- Gregorian at rest, Jalali only at the display/scheduling boundary. Use `next_jalali_month` for month windows (never Gregorian `relativedelta`). jdatetime 5.3.0 lacks `j_days_in_month` (worked around in cadence.py).

### Celery beat stable-name rule (Pitfall 8)
**Source:** `config/settings/base.py:277-329`.
- Add ONE `CELERY_BEAT_SCHEDULE` entry (e.g. `build-prediction-snapshots`); pick the name once and NEVER rename it (DatabaseScheduler orphans the old PeriodicTask row). Default `celery` queue (no `CELERY_TASK_ROUTES` entry needed).

### Literal-path-before-router routing
**Source:** `backend/api/urls.py:55-105`.
- Add the two prediction/goal-progress literal `path()`s BEFORE `+ router.urls` (goals CRUD registers via `router.register("goals", GoalViewSet, ...)`; the SpendForecastView is a literal path like the reporting views at :90-104).

### i18n namespace registration (3 edit sites)
**Source:** `frontend/src/i18n/index.ts:16-17, 49-50, 65, 69`.
- Add `goals` + `predictions` at: the import block (both en/fa), both `resources` maps, and the `ns` array. Copy an existing namespace JSON (`networth.json`) as the file skeleton; fill from UI-SPEC §Copywriting Contract.

---

## No Analog Found

None. Every Phase-11 file maps to a concrete in-repo analog (this phase is deliberately composition-and-reuse — RESEARCH Summary). The only genuinely-new artifacts are the two model tables and the beat entry, and each mirrors an existing one (ValuationSnapshot / Occurrence / the FX refresh beat).

**Design points to resolve in planning (not missing analogs — flagged by RESEARCH Open Questions):**
1. Promote `reporting._to_irr` → public `valuation.currency_to_irr` vs reimplement in goals (recommend promote).
2. Beat expresses a Jalali-month boundary by running daily + deriving the period in-task (recommend).
3. Explicit conversion rate/date for prediction & goal (current rate `as_of=None`; predictions lock it at snapshot-compute time).
4. Recurring leg reads materialized `Occurrence` (recommend) vs `RecurringItem` cadence.
5. Goal `currency` snapshot field (recommend — like every money row).

---

## Metadata

**Analog search scope:** `backend/apps/{core,goals?,predictions?,assets,reporting,recurring,accounting,users}`, `backend/api`, `backend/config/settings`, `frontend/src/{lib/api,features/{assets,networth},i18n,app}`.
**Files scanned:** ~30 (models, serializers, services, viewsets, views, tasks, cadence, settings, urls, admin + 6 frontend hooks/components/wiring).
**Pattern extraction date:** 2026-07-18
