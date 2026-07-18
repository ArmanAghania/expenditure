# Phase 12: Gamification - Pattern Map

**Mapped:** 2026-07-19
**Files analyzed:** 26 new/modified (14 backend, 12 frontend)
**Analogs found:** 26 / 26 (24 with a direct in-repo analog; 2 net-new-shape but with a structural template)

> This phase is **wiring, not invention** (12-RESEARCH). Almost every file is a structural twin of a Phase-11 (`apps/predictions`, `/spend-forecast`, `/goals`) or Phase-2/5 (`UserSettings`, Settings toggles) file already shipped in this repo. The planner should treat "copy analog X, change the row/field/namespace" as the default action for nearly every file below.

---

## File Classification

### Backend — new `backend/apps/gamification/`

| New File | Role | Data Flow | Closest Analog | Match Quality |
|----------|------|-----------|----------------|---------------|
| `apps.py` | config | — | `apps/predictions/apps.py` | exact |
| `catalog.py` | constant module | transform (read-only lookup) | `apps/assets/catalog.py` (as a *thin service* precedent) + `apps/users/models.py:52-59` (module-level `*_CHOICES` constant) | role-match (module constant; not a DB table — RESEARCH A1/Open-Q1) |
| `models.py` (`EarnedBadge`) | model | event-driven (append-only award row) | `apps/predictions/models.py:23-49` (`PredictionSnapshot`) | exact |
| `services.py` | service | transform / batch (derive streak, points, evaluators, award) | `apps/predictions/services.py` + `apps/goals/services.py` | exact |
| `tasks.py` (`reconcile_gamification`) | task (Celery beat) | batch / event-driven | `apps/predictions/tasks.py:44-73` (`build_prediction_snapshots`) + `apps/recurring/tasks.py:57-88` (per-user scan) | exact |
| `views.py` (`AchievementsView`) | controller (APIView) | request-response (read-only) | `apps/predictions/views.py:16-27` (`SpendForecastView`) | exact |
| `admin.py` | config (admin) | CRUD (owner-scoped) | `apps/predictions/admin.py` | exact |
| `migrations/0001_initial.py` | migration | — | any app's `0001_initial.py` (auto-generated) | exact |
| `tests/` | test | — | `apps/predictions/tests/` | exact |

### Backend — modified

| Modified File | Change | Analog / Precedent | Match Quality |
|---------------|--------|--------------------|---------------|
| `config/settings/base.py` | add `"apps.gamification"` to `INSTALLED_APPS` (line ~56) + append beat entry to `CELERY_BEAT_SCHEDULE` (line ~345) | INSTALLED_APPS entries `base.py:54-57`; beat entry `base.py:342-345` (`build-prediction-snapshots`) | exact |
| `backend/api/urls.py` | add `path("gamification/achievements/", AchievementsView.as_view(), ...)` before `router.urls` | `urls.py:108-112` (`predictions/current/`) | exact |
| `apps/users/models.py` | add `gamification_enabled = BooleanField(default=True)` to `UserSettings` (after line 73) | `UserSettings` fields `users/models.py:62-73` | exact |
| `apps/users/serializers.py` | add `"gamification_enabled"` to the `fields` whitelist | `users/serializers.py:8-9` | exact |
| `apps/users/migrations/000X_*.py` | new migration for the boolean field | `users/migrations/0002_usersettings_choices.py` | exact |

### Frontend — new `frontend/src/features/achievements/` + `lib/api`

| New File | Role | Data Flow | Closest Analog | Match Quality |
|----------|------|-----------|----------------|---------------|
| `lib/api/useAchievements.ts` | hook (TanStack Query) | request-response | `lib/api/useSpendForecast.ts` | exact |
| `i18n/locales/{en,fa}/achievements.json` | i18n resource | — | `locales/{en,fa}/goals.json` / `predictions.json` | exact |
| `AchievementsPage.tsx` | component (page, 5 states) | request-response | `features/goals/GoalsPage.tsx` | exact |
| `StreakHero.tsx` | component (hero figure) | transform (display) | `features/networth/HeroTotal.tsx` | role-match (Display `h4` hero, no money) |
| `PointsTally.tsx` | component | transform (display) | `features/networth/HeroTotal.tsx` (figure + eyebrow in a `grey.100` Card/Paper) | role-match |
| `BadgeGallery.tsx` + `BadgeCard.tsx` | component | transform (display) | `features/goals/GoalCard.tsx` (card grid) + `UpcomingDuePage` `grey.100 Paper` rows | role-match |
| `AchievementsWidget.tsx` | component (Dashboard widget) | transform (display) | `UpcomingDuePage.tsx:269-320` (`expectedStrip` `grey.100 Paper`) | role-match |
| `AchievementsToggle.tsx` | component (Settings Switch) | request-response (form field) | `features/settings/NotificationsSection.tsx:146-177` (`Controller`+`Switch`) | exact |
| `useEarnToast.ts` | hook | event-driven (last-seen compare → Snackbar) | Snackbar usage in `GoalsPage.tsx:165-178` / `NotificationsSection.tsx:273-279` | role-match |

### Frontend — modified

| Modified File | Change | Analog | Match Quality |
|---------------|--------|--------|---------------|
| `src/i18n/index.ts` | register `achievements` en+fa resource + add to `ns` array | `i18n/index.ts:19,34,56,73,77` (`predictions` registration) | exact |
| `src/app/AppBar.tsx` | add `/achievements` `MenuItem` after Spend forecast, gated on opt-out | `AppBar.tsx:62-65` (`/spend-forecast` item) | exact |
| `src/app/Router.tsx` | add `/achievements` `ProtectedRoute` | `Router.tsx:60-63` (`/spend-forecast` route) | exact |
| `features/settings/SettingsPage.tsx` | mount `AchievementsToggle`, add `gamification_enabled` to form defaults + `mergedSettings` PATCH | `SettingsPage.tsx:44-54,78-88,160` | exact |
| `features/settings/NotificationsSection.tsx` (`SettingsFormValues`) | add `gamification_enabled: boolean` to the shared form type | `NotificationsSection.tsx:34-41` | exact |
| `lib/api/useUserSettings.ts` (`UserSettings` type) | add `gamification_enabled: boolean` | `useUserSettings.ts:4-8` | exact |
| `features/dashboard/UpcomingDuePage.tsx` | mount `<AchievementsWidget/>` in the vertical flow (beneath the Expected strip), gated on opt-out | `UpcomingDuePage.tsx:379-387` | exact |

---

## Pattern Assignments

### `apps/gamification/models.py` — `EarnedBadge` (model, event-driven append-only)

**Analog:** `apps/predictions/models.py:17-49` (`PredictionSnapshot`) — copy the shape verbatim, change fields.

Copy: inherit `OwnedModel` (gives `owner` FK, `created_at`, `updated_at`, and `.objects.for_user()`); the immutability `UniqueConstraint`; the `-...` ordering. Change the columns to `badge_slug`/`period`/`points`.

```python
from django.db import models
from apps.core.models import OwnedModel

class EarnedBadge(OwnedModel):
    badge_slug = models.CharField(max_length=64)          # FK into catalog.py
    period = models.CharField(max_length=7, blank=True, default="")  # "" = one-time; else Jalali "YYYY-MM" (+ ":{cat_id}" for under-budget)
    points = models.PositiveIntegerField(default=0)        # snapshotted from catalog at award time

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["owner", "badge_slug", "period"],
                name="uniq_earned_badge_owner_slug_period",
            ),
        ]
```

**GOTCHAS:**
- `OwnedModel` already provides `created_at` (`core/models.py:50`, `auto_now_add`) — use it as `earned_at`; do NOT add a second timestamp field. RESEARCH's Pattern-1 snippet shows an explicit `earned_at`, but the shipped `PredictionSnapshot` relies on the inherited `created_at` — follow the shipped model (no duplicate field).
- The `UniqueConstraint(owner, badge_slug, period)` IS the "never award twice" guarantee (Pitfall 2). One-time badges use `period=""`; per-month under-budget uses `period="{jalali}:{category_id}"` (Pitfall 3).
- `PredictionSnapshot.period` is `max_length=7` for `"YYYY-MM"`; under-budget's `"{jalali}:{cat_id}"` is longer — **widen `period` to `max_length=32`** (a deviation the planner must make vs the length-7 analog).

---

### `apps/gamification/catalog.py` — badge catalog (constant module, transform)

**Analog:** module-level constant precedent at `apps/users/models.py:52-59` (`LOCALE_CHOICES`/`CURRENCY_CHOICES` — a code constant, not a DB table); the *thin-service* naming/shape precedent is `apps/assets/catalog.py`.

Recommendation (RESEARCH A1/Open-Q1): a module-level `BADGES` dict keyed by slug → `{"family", "points", "threshold"/"criteria_key"}`. The slug is the contract between backend awards and the frontend `achievements` i18n copy (no i18n text lives in the backend). Families from D-08: `streak`, `under_budget`, `goal`, `feature`, `volume`, `on_time`. Slugs must match the `achievements.json` `criteria.*` / `family.*` keys in 12-UI-SPEC Copywriting Contract (e.g. `streak7/30/100`, `under_budget_t1/t2`, `goal_reached`, `volume_50/250/1000`).

**GOTCHA:** copy is NOT stored here — it lives in `achievements.json` (12-UI-SPEC §i18n). The catalog holds only slug → mechanics.

---

### `apps/gamification/services.py` — streak derive + points + award + evaluators (service, transform/batch)

**Analog:** `apps/predictions/services.py` (Tehran-`_today`, Jalali helpers, `.for_user` scoping, `_pivot_sum`) + `apps/goals/services.py:57-145` (`goal_progress`).

**Tehran-boundary + injectable-today helper** — copy `predictions/services.py:50-60` verbatim:
```python
from zoneinfo import ZoneInfo
from django.utils import timezone
TEHRAN = ZoneInfo("Asia/Tehran")

def _today(today=None):
    if today is not None:
        return today
    return timezone.now().astimezone(TEHRAN).date()
```

**Streak derive on read (GAME-01/D-02)** — collapse `Transaction.created_at` to Tehran days:
```python
from apps.accounting.models import Transaction
def _logged_days(user):
    stamps = Transaction.objects.for_user(user).values_list("created_at", flat=True)
    return {ts.astimezone(TEHRAN).date() for ts in stamps}
```

**Award helper (the ONLY write path)** — mirrors the `get_or_create` discipline at `predictions/tasks.py:65`:
```python
def award(user, slug, *, period=""):
    EarnedBadge.objects.get_or_create(
        owner=user, badge_slug=slug, period=period,
        defaults={"points": catalog.BADGES[slug]["points"]},
    )
```

**Points derive on read** — `EarnedBadge.objects.for_user(user).aggregate(Sum("points"))` (monotonic by construction; no stored counter — RESEARCH A2).

**Under-budget evaluator (GAME-02/D-01)** — reuse `predictions.services`:
- read the LOCKED snapshot: `PredictionSnapshot.objects.for_user(user).filter(period=prev_period).select_related("category")` (mirrors `predictions/services.py:251-256`).
- 3-month avg: `predictions.services.rolling_average(user, cat, default_currency, months=3, today=_first_of(prev_period))`.
- default currency: `predictions.services._default_currency(user)` (`services.py:197-200`).

**Goal-milestone evaluator (GAME-03)** — `goals.services.goal_progress(goal, user, default_currency)` returns `progress_pct` as a **string** (`goals/services.py:139-145`); compare via `Decimal(pct) >= 100`, never float.

**GOTCHAS:**
- **D-02 streak keys off `created_at`, NEVER `Transaction.date`** (Pitfall 1). `date` is the user-editable `DateField` (`accounting/models.py:114`); `created_at` is the `auto_now_add` `DateTimeField` on `OwnedModel` (`core/models.py:50`). Back-dating must not farm a streak.
- **`current_month_actual` is bounded to the *partial current* month** (`predictions/services.py:203-231`, `date__lte=today`). For a *closed* month you need a full `[month_start, month_end)` window (Pitfall 3 / RESEARCH Open-Q6). Add a `period_actual(...)` helper to `predictions/services.py` reusing its `_pivot_sum`/`_jalali_month_start`/`_shift_jalali_months` machinery — **do NOT re-implement the multi-currency negate/convert logic**.
- **Every read is `.for_user(user)`** — scoping is never automatic outside an `OwnedModelViewSet` (Pitfall 7 / AUTH-05). This service is called from a task and an `APIView`, so `.for_user` is mandatory on every query.
- Expense sums are stored **negative** (signed-amount convention, `services.py:130-135`) → negate to a positive magnitude before comparing to a predicted amount.

---

### `apps/gamification/tasks.py` — `reconcile_gamification` (Celery beat, batch)

**Analog:** `apps/predictions/tasks.py:44-73` (`build_prediction_snapshots`) — structural twin. Also `apps/recurring/tasks.py:57-66` for the per-user Tehran-today loop.

Copy: the `@shared_task`, the in-task Tehran `today` + Jalali period derivation, the `for user in get_user_model().objects.all():` loop, `get_or_create`-only writes.
```python
@shared_task
def reconcile_gamification():
    today = timezone.now().astimezone(TEHRAN).date()
    cur_period = jdatetime.date.fromgregorian(date=today).strftime("%Y-%m")
    prev_period = _prev_jalali_period(cur_period)      # the just-closed month
    for user in get_user_model().objects.all():
        services.award_streak_milestones(user, today)
        services.award_feature_adoption(user)
        services.award_volume(user)
        services.award_goal_milestones(user)
        services.award_on_time(user)
        services.award_under_budget(user, prev_period)
```

**GOTCHAS:**
- **Jalali period derived IN-TASK, never a Gregorian `crontab(day_of_month=1)`** (Jalali starts drift ~19-21 days — `predictions/tasks.py` docstring, Pitfall). The beat runs DAILY; the under-budget leg is a no-op until the first run of a new Jalali period.
- **First run = free backfill** (Pitfall 2): historical one-time badges (volume, feature-adoption, goal-already-100%) get awarded once via `get_or_create`; every later run is a no-op. Idempotency comes from the `UniqueConstraint`, NOT a manual exists-check (which races).
- **The reconcile ignores the opt-out entirely** — it always computes (D-05 "keep computing silently"). Only the frontend reads the flag. Do NOT gate this task on `gamification_enabled`.
- On-time obligations (D-08): `Cheque.resolved_on <= due_date` (`cheques/models.py:51,69`, `resolved_on` set on cash — status FSM) and `Occurrence` paid-on-or-before (`recurring/models.py:89-95`, `status="paid"`, `transaction` set on pay, `due_date`).

---

### `apps/gamification/views.py` — `AchievementsView` (controller, request-response read-only)

**Analog:** `apps/predictions/views.py:16-27` (`SpendForecastView`) — copy verbatim, change the delegated service.

```python
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from . import services

class AchievementsView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        return Response(services.achievements_payload(request.user))
```

Payload shape (RESEARCH Pattern 4 / 12-UI-SPEC): `{streak: {current, longest, total, paused}, points: <int>, badges: [{slug, family, earned, earned_at}]}` — **plain integer counts, never money strings** (points are not money; no `formatMoney`, no `money_str`).

**GOTCHAS:**
- An `APIView` is NOT an `OwnedModelViewSet` → owner scoping is NOT automatic; it must be enforced inside the service via `.for_user(request.user)` (same note as `SpendForecastView`, Pitfall 7).
- No query params — period/user derived server-side (V5, no untrusted input).
- **Endpoint is intentionally NOT gated on the opt-out** (Pitfall 5 / RESEARCH A5): it stays `IsAuthenticated` + owner-scoped and keeps returning the caller's own data so re-enabling shows uninterrupted history. The *frontend* decides whether to render. Document this deliberately.
- Before the first reconcile there are no badges → return an explicit empty/zero payload (HTTP 200, never 500 — mirrors `SpendForecastView`'s empty-list discipline).

---

### `apps/gamification/admin.py` — (config, owner-scoped CRUD)

**Analog:** `apps/predictions/admin.py` — copy verbatim, change the model.
```python
from apps.core.admin import OwnedModelAdmin, admin_site
from .models import EarnedBadge

class EarnedBadgeAdmin(OwnedModelAdmin):
    list_display = ("badge_slug", "period", "points", "owner")
    list_filter = ("badge_slug", "period")

admin_site.register(EarnedBadge, EarnedBadgeAdmin)
```
**GOTCHA:** an `OwnedModel` MUST register via `OwnedModelAdmin` on `admin_site`, never a bare `admin.ModelAdmin` (T-01-04). No `owner_scoped_fk_fields` needed (no owned FK on `EarnedBadge`).

---

### `apps/gamification/apps.py` — (config)

**Analog:** `apps/predictions/apps.py` — copy verbatim, change `name = "apps.gamification"` and class name.

---

### `config/settings/base.py` — INSTALLED_APPS + beat entry (modified config)

**Analog A — INSTALLED_APPS** (`base.py:54-57`): append `"apps.gamification"` after `"apps.predictions"`.

**Analog B — beat entry** (`base.py:342-345`, `build-prediction-snapshots`): append to `CELERY_BEAT_SCHEDULE`. `CELERY_TIMEZONE="Asia/Tehran"` is already set (`base.py:259`).
```python
"reconcile-gamification": {
    "task": "apps.gamification.tasks.reconcile_gamification",
    "schedule": crontab(hour=3, minute=0),   # daily; task derives Jalali period + get_or_creates
},
```
**GOTCHAS:** the beat-entry name string is STABLE — never rename or `DatabaseScheduler` orphans the `PeriodicTask` row (Pitfall 8). Lands on the default `celery` queue (no `CELERY_TASK_ROUTES` entry needed, same as predictions). Pick a distinct hour from `build-prediction-snapshots` (hour=2) so the under-budget reconcile runs after the snapshot beat.

---

### `backend/api/urls.py` — route (modified)

**Analog:** `urls.py:108-112` (`predictions/current/`). Add a literal `path` BEFORE `router.urls` (file's ordering convention):
```python
from apps.gamification.views import AchievementsView
...
path("gamification/achievements/", AchievementsView.as_view(), name="achievements"),
```

---

### `apps/users/models.py` + `serializers.py` + migration — opt-out field (modified)

**Analog:** `UserSettings` fields (`users/models.py:62-73`) + `UserSettingsSerializer` whitelist (`users/serializers.py:8-9`) + `users/migrations/0002_usersettings_choices.py`.

1. **Model** — add after line 73:
   ```python
   gamification_enabled = models.BooleanField(default=True)
   ```
2. **Serializer** — extend the whitelist to `["locale", "calendar_pref", "default_currency", "gamification_enabled"]`.
3. **Migration** — new `users` migration (mirror `0002`).

**GOTCHAS (Pitfall 6):**
- `UserSettings` is a **plain `models.Model` with a OneToOne to User (`related_name="settings"`)**, NOT an `OwnedModel`. Do not add owner scoping; it is reached via `request.user.settings` (`users/views.py:18`).
- The serializer whitelist is explicit — a new field is invisible to the API until added to `fields` (note `telegram_chat_id` at `models.py:73` is deliberately NOT in the whitelist; do not follow that omission — the toggle MUST be exposed).
- `default=True` → existing rows are opt-in-by-default (D-05). This flows through `UserSettingsView` (`RetrieveUpdateAPIView`, `users/views.py:7-18`) with no view change.

---

### `frontend/src/lib/api/useAchievements.ts` — hook (new)

**Analog:** `lib/api/useSpendForecast.ts` — copy the `useQuery` + `apiFetch` + throw-on-`!ok` idiom verbatim; change the key/type/path.
```typescript
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

export type Achievements = {
  streak: { current: number; longest: number; total: number; paused: boolean };
  points: number;   // plain int — NOT money, never formatMoney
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

---

### `lib/api/useUserSettings.ts` (`UserSettings` type) — (modified)

**Analog:** `useUserSettings.ts:4-8`. Add `gamification_enabled: boolean;` to the `UserSettings` type. The `useUpdateUserSettings` mutation already accepts `Partial<UserSettings>` (line 27) — no other change needed.

---

### `AchievementsPage.tsx` — page, 5 states (new)

**Analog:** `features/goals/GoalsPage.tsx` — copy the `Container maxWidth="md" sx={{ py: 3 }}` shell, the `content` IIFE state-machine (loading `CircularProgress` w/ `aria-label` → error `Alert severity="error"` w/ `common:genericError` → empty centered glyph+heading+body → populated), and the `useTranslation([...])` pattern.

States (12-UI-SPEC §2): loading, error, first-run empty (`EmojiEvents` glyph), **opted-out** (extra state — read `useUserSettingsQuery()`, render `optedOut.*` notice + Settings link instead of the gallery), populated (StreakHero → PointsTally → BadgeGallery).

**GOTCHAS:**
- 5 states, not 4 — the opted-out state is net-new (D-05). Gate it on `settings.gamification_enabled === false`.
- Page heading + streak count both use the **Display role `variant="h4"`** (same as `GoalsPage.tsx:149` heading and `HeroTotal.tsx:56` figure) — no 5th type size.
- Every glyph import MUST be re-verified against the running `@mui/icons-material` before import (the `-Outlined` lesson; `GoalsPage.tsx:11-15` shows the verified-import comment convention).

---

### `StreakHero.tsx` — hero figure (new)

**Analog:** `features/networth/HeroTotal.tsx` — copy the `Card/Paper sx={{ bgcolor: "grey.100" }}` + centered `Stack` + eyebrow(`body2` `text.secondary`) + Display figure(`variant="h4"`) shape. **But strip out all `formatMoney`/`StalePriceBadge`/currency logic** — the streak is a plain integer.

**GOTCHAS:**
- Number is **neutral `text.primary`**, never colored (no negative/Attention branch — unlike `HeroTotal` which colors negatives red). A paused streak is neutral too (muted `text.disabled` flame + neutral count), NEVER red/broken-flame (GAME-04/D-03).
- Render digits via `toPersianDigits` (fa) / ASCII (en), `<bdi>`-wrapped — NOT `formatMoney`, NOT `toLocaleString` (`persianDigits.ts:3`, `HeroTotal.tsx:57` shows the `<bdi>` wrap). Flame glyph = `LocalFireDepartment` (Positive `success.main` tint active, `text.disabled` paused).
- Foreground longest-streak + total-days as two neutral `body2` sub-lines (D-03 — progress never erased).

---

### `PointsTally.tsx` — figure (new)

**Analog:** `HeroTotal.tsx` structure (eyebrow + figure in a `grey.100` surface), Heading role (`variant="h6"`) figure. **GOTCHA:** points are emphatically **not money** — neutral `text.primary`, neutral `Stars` glyph (`text.secondary`), no `formatMoney`, no accent/Positive tint, `<bdi>`-wrapped Persian digits (12-UI-SPEC §Color note, D-07).

---

### `BadgeGallery.tsx` + `BadgeCard.tsx` — card grid (new)

**Analog:** `features/goals/GoalCard.tsx` (card + `Grid`/`Box` map, mirror `GoalsPage.tsx:130-136`); the `grey.100 Paper` locked surface mirrors `UpcomingDuePage.tsx:203`.

Earned-first-then-locked ordering set explicitly (RTL frame-mirror). Earned card: white surface, full-opacity family glyph, Body name, Positive `CheckCircleOutlined` marker. Locked card: `grey.100` surface, reduced-opacity (`text.disabled`) glyph, `LockOutlined` marker, "Not yet earned" caption **+ criterion hint** (never a misleading-empty slot — 12-UI-SPEC §2c). Family glyphs: `LocalFireDepartment`/`PriceCheck`/`TrackChanges`/`AutoAwesome`/`ReceiptLong`/`EventAvailable`.

---

### `AchievementsWidget.tsx` — Dashboard widget (new)

**Analog:** `UpcomingDuePage.tsx:269-320` (`expectedStrip` — a `Paper sx={{ p: 3, bgcolor: "grey.100" }}` compact card in the page's vertical flow). Mounts in `UpcomingDuePage`'s flow beneath the Expected strip.

Content (12-UI-SPEC §3): line 1 current-streak (Heading role count + flame), line 2 latest badge (or first-run empty line), "Go to Achievements" text-link (`useNavigate("/achievements")` — `AppBar.tsx:18` pattern).

**GOTCHA:** conditionally rendered ONLY when `useUserSettingsQuery().data?.gamification_enabled` is true (D-05). Has its own first-run empty state.

---

### `AchievementsToggle.tsx` — Settings Switch (new) + SettingsPage/NotificationsSection wiring (modified)

**Analog:** `features/settings/NotificationsSection.tsx:146-155` — copy the `Controller` + `FormControlLabel` + `Switch` pattern exactly (the Phase-5 notification-toggle mechanism). Wrap in a `Paper sx={{ p: 3, mb: 2 }}` section like the SettingsPage panels (`SettingsPage.tsx:122-158`).

```tsx
<Controller
  name="gamification_enabled"
  control={control}
  render={({ field }) => (
    <FormControlLabel
      control={<Switch checked={field.value} onChange={field.onChange} />}
      label={t("achievements:settings.toggleLabel")}
    />
  )}
/>
```

**Wiring (SettingsPage.tsx):**
- add `gamification_enabled: true` to `defaultValues` (`SettingsPage.tsx:46-53`) and to the hydrate `reset(...)` (line 60-67, from `settingsData.gamification_enabled`).
- include it in `mergedSettings` (line 78-88) so the settings-endpoint PATCH sends it. It routes through the SAME `updateSettings` PATCH as `calendar_pref`/`default_currency` (it's a `UserSettings` field, NOT a notification-pref field — do NOT add it to `PREF_KEYS`).
- add `gamification_enabled: boolean;` to `SettingsFormValues` in `NotificationsSection.tsx:34-41`.

**GOTCHA (Pitfall 6):** the toggle is a `UserSettings` field, saved by the existing dirty-gated Save button. If any of the 5 wiring points (model / migration / serializer / FE type / form) is missed, the toggle silently resets on reload.

---

### `useEarnToast.ts` — last-seen compare → Snackbar (new)

**Analog:** the `Snackbar` + `Alert severity="success"` usage in `NotificationsSection.tsx:273-279` and `GoalsPage.tsx:165-178` (state + `autoHideDuration={5000}` + `onClose`).

Logic (RESEARCH Code Examples / D-06): on achievements load, compare each badge's `earned_at` against a `localStorage["achievements:lastSeen"]` marker; if fresh badges exist AND `gamification_enabled`, open a success Snackbar, then update the marker.

**GOTCHAS:**
- **NO `NotificationEvent`** — this is frontend-only (D-06). Do NOT touch `apps/notifications`.
- Suppressed entirely when opt-out is OFF (D-05).
- Positive `success` palette Alert (same token as the Phase-11 saved Snackbar) — gentle, ~5s, dismissible, never modal.

---

### `i18n/locales/{en,fa}/achievements.json` + `i18n/index.ts` — namespace (new + modified)

**Analog:** `locales/{en,fa}/predictions.json` content; registration at `i18n/index.ts:19,34` (imports), `56,73` (resources), `77` (`ns` array) — add `achievements` in all five spots exactly like `predictions`.

All copy (both locales, `_one`/`_other` plurals, ZWNJ-preserved Persian) is specified verbatim in **12-UI-SPEC §Copywriting Contract** (keys `nav`, `heading`, `streak.*`, `points.*`, `badges.*`, `badge.*`, `family.*`, `criteria.*`, `loading`, `empty.*`, `widget.*`, `optedOut.*`, `settings.*`, `toast.*`). Reuses `common:genericError`/`common:save`.

---

### `AppBar.tsx` + `Router.tsx` — nav + route (modified)

**Analog nav** (`AppBar.tsx:62-65`, `/spend-forecast` item): add a `/achievements` `MenuItem` immediately AFTER Spend forecast (12-UI-SPEC §1 placement), glyph `EmojiEvents fontSize="small" sx={{ mr: 1 }}`, label `t("achievements:nav")`. **GOTCHA:** gate on `useUserSettingsQuery().data?.gamification_enabled` — hidden when OFF (D-05). This is net-new to `AppBar` (no existing nav item is conditionally rendered — the planner adds the `useUserSettingsQuery` import + the conditional).

**Analog route** (`Router.tsx:60-63`, `/spend-forecast`): add `<Route path="/achievements" element={<ProtectedRoute><AchievementsPage/></ProtectedRoute>} />` + the import (`Router.tsx:17` pattern). The route is NOT opt-out-gated (a direct URL shows the opted-out notice — 12-UI-SPEC §2).

---

## Shared Patterns

### Owner scoping (every backend read + award)
**Source:** `apps/core/models.py:14-17` (`OwnedQuerySet.for_user`)
**Apply to:** `EarnedBadge`, `services.py` (every query), `tasks.py` (per-user loop). `.for_user()` returns `.none()` on unauth — the safe default. Never a bare `.filter(owner=...)`. `EarnedBadge` inherits it via `OwnedModel`. AUTH-05 tenant isolation is the top control.

### Idempotent append-only award
**Source:** `apps/predictions/models.py:44-49` (UniqueConstraint) + `apps/predictions/tasks.py:65` (`get_or_create`)
**Apply to:** `EarnedBadge` model + every `award()` call. The constraint is the guarantee; `get_or_create` is the write. A check-then-insert races.

### Asia/Tehran "today" boundary
**Source (backend):** `apps/predictions/services.py:54-60` / `apps/recurring/tasks.py:63`
**Source (frontend):** `lib/date/tehranToday.ts:17-19`
**Apply to:** streak day-collapse, reconcile `today`, Jalali-period derivation. `created_at.astimezone(TEHRAN).date()` — UTC is off by up to 3.5h.

### Jalali period bucket + month arithmetic
**Source:** `apps/predictions/services.py:63-79,190-194` (`_jalali_ym`, `_jalali_month_start`, `_shift_jalali_months`, `_jalali_period`); `apps/recurring/cadence.next_jalali_month`
**Apply to:** under-budget `period`/`prev_period`, closed-month window. Never `relativedelta` or a Gregorian day-1 crontab (Jalali months are 29-31 days).

### Read-only owner-scoped DRF endpoint
**Source:** `apps/predictions/views.py:16-27` (`SpendForecastView`) — `APIView` + `IsAuthenticated` + delegate to a `.for_user`-scoping service; no query params; empty payload not 500.

### Frontend TanStack read hook
**Source:** `lib/api/useSpendForecast.ts` — `useQuery` + `apiFetch` + throw-on-`!ok`; stable `queryKey`.

### Settings Switch (Controller-bound, dirty-gated Save)
**Source:** `features/settings/NotificationsSection.tsx:146-177` + `SettingsPage.tsx:39-116` — `Controller`+`Switch`, saved by the single dirty-gated Save button.

### Persian-digit / no-money display
**Source:** `lib/date/persianDigits.ts` (`toPersianDigits`/`toEnglishDigits`) + `<bdi>` wrap (`HeroTotal.tsx:57`)
**Apply to:** every Phase-12 count (streak/longest/total/points/volume). `formatMoney`/`toLocaleString` are BANNED this phase (points are not money — D-07).

---

## No Analog Found

None — every file has a direct or structural analog. Two files are net-new-*shape* but built on a shipped template:

| File | Role | Note |
|------|------|------|
| `apps/gamification/catalog.py` | constant module | No badge-catalog exists yet, but `users/models.py:52-59` (module `*_CHOICES` constant) and `assets/catalog.py` (thin-service naming) set the precedent; RESEARCH recommends a code constant over a DB table. |
| `useEarnToast.ts` | last-seen-compare hook | The last-seen `localStorage` compare is net-new logic, but the Snackbar/Alert surface it drives is the shipped `GoalsPage`/`NotificationsSection` pattern. |

**Structural deviations the planner must make (analog differs):**
- `EarnedBadge.period` widen to `max_length=32` (vs `PredictionSnapshot.period` `max_length=7`) — under-budget key is `"{jalali}:{cat_id}"`.
- `AchievementsPage` has **5** states (adds opted-out) vs `GoalsPage`'s 4.
- `AppBar`/`AchievementsWidget` add opt-out conditional rendering — no existing nav item / dashboard section is conditionally gated.
- Add a `period_actual(...)` helper to `apps/predictions/services.py` (closed-month full window) — the existing `current_month_actual` is partial-month only.
- "First export" feature-adoption badge has **no backfillable source** (`ExportView` at `apps/reporting/views.py` persists no row — Pitfall 4). Planner must resolve RESEARCH Open-Q3: drop it, or award on-write in `ExportView.get` (no backfill). RESEARCH recommends on-write.

## Metadata

**Analog search scope:** `backend/apps/{predictions,goals,core,users,assets,accounting,cheques,recurring,notifications,reporting}`, `backend/config/settings/base.py`, `backend/api/urls.py`, `frontend/src/{features/{goals,networth,settings,dashboard},lib/api,lib/date,i18n,app}`
**Files scanned:** ~30 (read at source)
**Pattern extraction date:** 2026-07-19
