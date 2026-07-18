---
phase: 11-goals-spend-prediction
verified: 2026-07-18T17:33:11Z
status: human_needed
score: 5/5 requirements verified (23/23 automated truths)
overrides_applied: 0
human_verification:
  - test: "Live Celery beat fires on schedule and locks the current Jalali period's forecast"
    expected: "With the stack up, the `build-prediction-snapshots` beat entry is registered; triggering it for the current period writes one PredictionSnapshot per expense category, and a second trigger the same period does NOT change the locked figures; /spend-forecast then renders the locked forecast."
    why_human: "Celery beat cadence + Jalali-month boundary is a scheduler/time behavior. Automated tests call the task body directly with a fixed clock, not the live beat trigger. (Recorded as manual-only in 11-VALIDATION.md.)"
  - test: "Real browser pass of /goals and /spend-forecast"
    expected: "Goals: LinearProgress bar clamps at 100% while the label shows the true raw % (may exceed 100%); StalePriceBadge appears beside the current figure when a linked asset is stale and the total is never blanked; money renders with Persian digits in fa. Spend forecast: per-category BarChart renders; the delta is the only colored element (over=Attention, under=Positive, parity=neutral); empty state shows before the first beat."
    why_human: "Visual appearance, RTL/Persian-digit rendering, chart layout, and color semantics cannot be verified programmatically."
---

# Phase 11: Goals & Spend Prediction Verification Report

**Phase Goal:** Users can set concrete savings goals tied to real balances and see a forward-looking view of next month's spending.
**Verified:** 2026-07-18T17:33:11Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User can create a savings goal with target (>0) + deadline (GOAL-01) | ✓ VERIFIED | `Goal(OwnedModel)` target `DecimalField(20,3)`, `deadline DateField`; `GoalSerializer.validate_target` rejects `<= 0`; `GoalViewSet(OwnedModelViewSet)` registered at `/api/goals/`. `test_goal_crud.py` green. |
| 2 | User can link a goal to accounts/assets, overlap allowed (GOAL-02) | ✓ VERIFIED | M2M `accounts`/`assets` via `OwnedPrimaryKeyRelatedField`. `test_links.py` (overlap allowed) + `test_isolation.py` (`test_link_foreign_account_rejected`/`test_link_foreign_asset_rejected` → 400) green. |
| 3 | Forged cross-tenant PK is rejected (400) | ✓ VERIFIED | `OwnedPrimaryKeyRelatedField.get_queryset()` re-scopes to `for_user(request.user)`; foreign PK resolves to "does not exist" → 400. Tests assert 400. |
| 4 | User can view progress auto-derived from linked balances (GOAL-03) | ✓ VERIFIED | `goals.services.goal_progress` composes ONLY linked account balances + linked asset values, each per-leg converted to default_currency; exposed via `progress` `SerializerMethodField`. `test_progress.py` (formula, stale-counts, query-count) green. |
| 5 | Stale linked asset still contributes last-known value AND flips is_stale; total never blanked | ✓ VERIFIED | `value_irr(asset)` returns last-known even when stale; `is_stale` computed via `catalog_is_stale` over `stale_triples`; total never blanked (services.py:109-129). |
| 6 | Goal progress query count is bounded (no N+1) | ✓ VERIFIED | `GoalViewSet.get_queryset` prefetches `accounts, assets, assets__valuations`; single delta `Sum` over all linked accounts. `test_progress::test_query_count` green. |
| 7 | Recurring expense EXCLUDED from rolling average via `occurrence__isnull=True` (not the wrong `transaction__occurrence__isnull`) (PRED-01) | ✓ VERIFIED | services.py:119 real query uses `occurrence__isnull=True`. `grep` for `transaction__occurrence__isnull` appears ONLY in a test docstring, ABSENT from all query code. `test_split.py` green. |
| 8 | predicted = rolling_avg(variable, last 3 Jalali mo) + Σ(recurring next month), per category, default_currency | ✓ VERIFIED | `predict_category = rolling_average(...) + recurring_next_month(...)`; recurring reads materialized `Occurrence.expected_amount` over the next Jalali month. `test_predict::test_formula` green. |
| 9 | <3 months history → no divide-by-zero; income excluded (expense only) | ✓ VERIFIED | Denominator = distinct Jalali months with data, `n_months==0 → ZERO`; `kind="expense"` filter; beat iterates `category_type="expense"`. `test_predict` short-history/expense-only green. |
| 10 | Multi-currency: every leg converted to default_currency, never blended | ✓ VERIFIED | `_pivot_sum` converts each `account__currency`/`recurring_item__currency` leg to IRR then pivots once. Goal progress does the same per-currency (services.py:100-112). Tests `-k multicurrency` green. |
| 11 | PredictionSnapshot is IMMUTABLE — second beat run does not overwrite (PRED-02) | ✓ VERIFIED | `UniqueConstraint(owner, period, category)`; beat writes via `get_or_create` only; `.update(` count in real code == 0 (only in a docstring). `test_snapshot::test_idempotent` (same pk, original figure) green. |
| 12 | predicted-vs-actual returns per-category {predicted, actual, delta}, delta = actual − locked predicted | ✓ VERIFIED | `predicted_vs_actual` reads locked snapshot, `delta = actual - predicted`. `test_current_view::test_delta_sign` green. |
| 13 | /spend-forecast with no snapshot → empty (200, not 500); requires auth | ✓ VERIFIED | Returns explicit `[]`; `SpendForecastView` `permission_classes=[IsAuthenticated]`. `test_current_view` no-snapshot + requires-auth green. |
| 14 | Beat task owner-scoped (A's snapshot never reflects B's spend) | ✓ VERIFIED | Iterates per-user, all compute reads `.for_user(user)`. `predictions/test_isolation.py` green. |
| 15 | Frontend↔backend contract match (built in separate waves) | ✓ VERIFIED | `GoalProgress` keys {current,target,progress_pct,is_stale,last_successful_fetch_at} == `goal_progress` return. `SpendForecastRow` {category,category_name,predicted,actual,delta} == `predicted_vs_actual` row. Paths `/api/goals/`, `/api/predictions/current/` match `api/urls.py`. |
| 16 | Routes + nav + i18n wired | ✓ VERIFIED | Router: `/goals` + `/spend-forecast` ProtectedRoute-gated. AppBar: Goals (TrackChanges) then Spend forecast (Insights) after Net worth. i18n: goals+predictions namespaces imported, in both resource maps, in `ns` array; all 4 locale files present. |

**Score:** 5/5 requirement IDs delivered; 16/16 goal truths verified.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `backend/apps/goals/models.py` | Goal(OwnedModel) target/currency/deadline/M2M | ✓ VERIFIED | Substantive, all fields present |
| `backend/apps/goals/services.py` | `goal_progress` per-leg aggregator | ✓ VERIFIED | Per-leg conversion, stale handling, bounded queries |
| `backend/apps/goals/serializers.py` | OwnedPrimaryKeyRelatedField + validate_target + progress field | ✓ VERIFIED | All present + wired to service |
| `backend/apps/goals/viewsets.py` | GoalViewSet + prefetch | ✓ VERIFIED | Registered `/api/goals/` |
| `backend/apps/predictions/models.py` | PredictionSnapshot unique(owner,period,category) | ✓ VERIFIED | UniqueConstraint present |
| `backend/apps/predictions/services.py` | rolling_average/recurring_next_month/predicted_vs_actual | ✓ VERIFIED | `occurrence__isnull=True`, per-leg pivot |
| `backend/apps/predictions/tasks.py` | build_prediction_snapshots (get_or_create, Jalali in-task) | ✓ VERIFIED | Registered in CELERY_BEAT_SCHEDULE |
| `backend/apps/predictions/views.py` | SpendForecastView (IsAuthenticated) | ✓ VERIFIED | Delegates to service |
| `frontend/.../useGoals.ts` | query+mutations, money string\|null | ✓ VERIFIED | Contract matches backend |
| `frontend/.../useSpendForecast.ts` | query, money string\|null | ✓ VERIFIED | Contract matches backend |
| `frontend/.../GoalCard.tsx` | LinearProgress+formatMoney+StalePriceBadge | ✓ VERIFIED | All present |
| `frontend/.../PredictedVsActualCard.tsx` | reused BarChart, delta-only color, valueFormatter | ✓ VERIFIED | All present |
| Router / AppBar / i18n | routes+nav+namespaces | ✓ VERIFIED | All 3 sites wired |

### Key Link Verification

| From | To | Via | Status |
|------|-----|-----|--------|
| api/urls.py | GoalViewSet | `router.register("goals", ...)` | ✓ WIRED |
| api/urls.py | SpendForecastView | literal `predictions/current/` before `router.urls` | ✓ WIRED |
| goals/serializers.py | goal_progress | `get_progress` SerializerMethodField | ✓ WIRED |
| goals/services.py | assets.valuation (currency_to_irr/value_irr/pivot_irr_to) | per-leg conversion | ✓ WIRED |
| predictions/tasks.py | PredictionSnapshot | `get_or_create` (never `.update`) | ✓ WIRED |
| settings/base.py | build_prediction_snapshots | CELERY_BEAT_SCHEDULE entry (stable task string) | ✓ WIRED |
| GoalCard.tsx | formatMoney / StalePriceBadge | string figures + stale props | ✓ WIRED |
| PredictedVsActualCard.tsx | formatMoney | chart `valueFormatter` | ✓ WIRED |
| useSpendForecast.ts | /api/predictions/current/ | throw-on-!ok useQuery | ✓ WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| GoalCard progress | `progress.current/target/progress_pct` | `goal_progress` → real Account balances + Asset valuations, per-leg FX | ✓ FLOWING |
| PredictedVsActualCard | `rows[].predicted/actual/delta` | `predicted_vs_actual` → locked PredictionSnapshot + live Transaction Sum | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Goals + predictions backend tests | `pytest apps/goals apps/predictions -q` | 25 passed | ✓ PASS |
| Frontend feature tests | `vitest run src/features/goals src/features/predictions` | 16 passed | ✓ PASS |
| `transaction__occurrence__isnull` absent from query code | grep apps/ | only in test docstring | ✓ PASS |
| `.update(` count in predictions real code | grep apps/predictions | 0 (docstring only) | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan(s) | Description | Status | Evidence |
|-------------|----------------|-------------|--------|----------|
| GOAL-01 | 11-02, 11-06, 11-08 | Create goal w/ target + deadline | ✓ SATISFIED | Goal model, validate_target>0, GoalViewSet, AddEditGoalDialog |
| GOAL-02 | 11-02 | Link goal to accounts/assets | ✓ SATISFIED | Owner-scoped M2M, forged-PK 400, overlap allowed |
| GOAL-03 | 11-01, 11-03, 11-06 | View auto-derived progress | ✓ SATISFIED | goal_progress service + progress field + GoalCard |
| PRED-01 | 11-01, 11-04, 11-05, 11-07 | Predict next-month per-category spend | ✓ SATISFIED | rolling_average + recurring_next_month, expense-only, multi-currency |
| PRED-02 | 11-05, 11-07, 11-08 | View predicted vs actual per category | ✓ SATISFIED | immutable snapshot + predicted_vs_actual + PredictedVsActualCard |

All 5 declared requirement IDs map to real code paths. No orphaned requirements — REQUIREMENTS.md maps exactly GOAL-01/02/03 + PRED-01/02 to Phase 11, all claimed by plans.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| predictions/services.py | 274 | `return rows` (empty list) | ℹ️ Info | Intentional empty-safe contract (no-snapshot → 200 not 500). Not a stub. |
| predictions/PredictedVsActualCard.tsx | 44 | `noPrediction` null-branch effectively unreachable | ℹ️ Info | See nuance below — defensive, type-safe, harmless. |

No TODO/FIXME/placeholder/stub implementations found in phase code.

### PRED-01 Empty-Treatment Nuance (judged)

**Classification: PASS (requirement satisfied) — minor cosmetic divergence noted as INFO.**

UI-SPEC §3a specifies a category with no `PredictionSnapshot` renders a neutral "Not enough history to predict yet" empty row, and the frontend types `predicted/actual/delta` as `string | null` with a `noPrediction` branch. However:

- The daily beat (`build_prediction_snapshots`) iterates **every** expense category and `get_or_create`s a snapshot for each — a no-history category gets `predicted_amount = 0` (a real, non-null snapshot), not an absent one.
- `predicted_vs_actual` iterates only snapshots and emits `money_str(predicted)` — always a string, never `null`.
- Therefore the frontend's `predicted == null` branch is effectively **unreachable** after the first beat of a period. A no-history category surfaces as `predicted="0.000"` (a zero bar) rather than a "not enough history" neutral row; a category with genuinely no snapshot (e.g. created mid-month before the next beat) is simply absent from the list.

This does not fail PRED-01: the system genuinely predicts per-category next-month spend from recent variable history + recurring items, and the user can view predicted-vs-actual. The divergence is a UI-SPEC §3a UX detail (neutral empty row vs. zero bar), not a ROADMAP success criterion or REQ-ID obligation. The frontend null-handling is defensive and type-safe — harmless dead-ish code. **Minor-gap, non-blocking; flagged for optional future alignment, not a phase blocker.**

### Human Verification Required

1. **Live Celery beat firing** — With the stack up, confirm the `build-prediction-snapshots` beat entry is registered, trigger it for the current Jalali period, confirm one immutable snapshot per expense category is written, and that a second trigger the same period does not change the locked figures. Then visit `/spend-forecast` and confirm the locked forecast renders. (Recorded manual-only in 11-VALIDATION.md — unit tests approximate with a fixed clock, not the live scheduler.)

2. **Browser pass of /goals and /spend-forecast** — Verify visual/RTL/color behavior: LinearProgress clamps at 100% while the label shows the true raw % (>100% for over-funded); StalePriceBadge appears with a stale linked asset and the total is never blanked; Persian digits in fa; the per-category delta is the only colored element (over=Attention, under=Positive, parity=neutral); empty states render before the first beat.

### Gaps Summary

No blocking gaps. All 5 requirement IDs (GOAL-01/02/03, PRED-01/02) are delivered by real, substantive, wired code with data flowing end-to-end. All three correctness guarantees hold in actual code: (a) `occurrence__isnull=True` split with the wrong path absent; (b) per-leg default-currency conversion in both goal progress and prediction (never blended); (c) immutable snapshot via `get_or_create` only, `.update(` == 0. Owner-scoping and auth confirmed on M2M, beat task, and both endpoints. Frontend/backend contracts match exactly. Automated suites green (backend 25, frontend 16 for this phase; full suite reported 576 + 508 green, tsc clean, no pending migrations).

Status is `human_needed` (not `passed`) solely because two verification items require a human: the live Celery-beat schedule firing (a time/scheduler behavior automated tests can only approximate — explicitly logged as manual-only in the phase validation contract) and a visual browser pass of the two new screens.

---

_Verified: 2026-07-18T17:33:11Z_
_Verifier: Claude (gsd-verifier)_
