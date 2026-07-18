---
phase: 11-goals-spend-prediction
plan: 03
subsystem: goals
tags: [goals, progress, valuation, multicurrency, staleness]
requires:
  - "11-01: currency_to_irr promoted to valuation.py + multicurrency/stale fixtures"
  - "11-02: Goal model, M2M links, GoalSerializer, GoalViewSet prefetch"
provides:
  - "goals.services.goal_progress(goal, user, default_currency) per-leg aggregator"
  - "GoalSerializer.progress read-only SerializerMethodField (current/target/progress_pct/is_stale/last_successful_fetch_at)"
affects:
  - "Every goal list/detail API payload now carries an auto-derived progress dict"
tech-stack:
  added: []
  patterns:
    - "Per-leg compose (never call net_worth and slice) — sum only LINKED legs"
    - "One valuation code path reused verbatim (currency_to_irr / value_irr / pivot_irr_to / value_source_triples)"
    - "Stale never blanks — last-known value counts, is_stale flips (D-02/Pitfall 4)"
    - "Bounded account-txn query (single per-currency Sum for all linked accounts)"
key-files:
  created:
    - "backend/apps/goals/services.py"
    - "backend/apps/goals/tests/test_progress.py"
  modified:
    - "backend/apps/goals/serializers.py"
decisions:
  - "Account leg uses ONE per-currency Sum across all linked accounts (not a per-account aggregate) to keep queries bounded under the T-11-perf mandate, while still mirroring net_worth's ACCOUNTS-leg structure"
  - "progress_pct rendered via money_str for a plain, trailing-zero-trimmed, non-scientific decimal string (honest — may exceed 100, never clamped)"
  - "_oldest_fetch reimplemented locally in goals/services (mirrors reporting's shape) rather than importing a private cross-app function"
metrics:
  duration: ~15m
  completed: 2026-07-18
---

# Phase 11 Plan 03: Goal Progress Aggregator Summary

Auto-derived goal progress (GOAL-03): `goal_progress` composes only a goal's LINKED account balances + asset values, converts each currency leg to `default_currency` before summing, and surfaces a wire-ready `progress` dict on `GoalSerializer`. A stale linked asset keeps counting its last-known value while flipping an aggregate `is_stale` flag — the total is never blanked.

## What shipped

- **`goals.services.goal_progress(goal, user, default_currency)`** — per-leg aggregator returning `{current, target, progress_pct, is_stale, last_successful_fetch_at}`. Numerator = Σ linked account balances (per-currency `opening_balance + Σ txn.amount` → IRR) + Σ linked asset `value_irr` (last-known even when stale), the summed IRR total pivoted to `default_currency`. Composes per-leg — never calls the net-worth aggregator (which sums ALL accounts). Explicit `.for_user()` owner scoping; Decimal-only.
- **`GoalSerializer.progress`** — read-only `SerializerMethodField` resolving the request user's `default_currency` from `UserSettings` (fallback `"IRR"`) and delegating to `goal_progress`. Every list/detail payload now carries the dict.
- **`test_progress.py`** — 5 tests: full-formula (hand-computed 7 USD across IRR+USD account+USD asset), multicurrency-not-blended, stale-asset-counts (last-known value kept + `is_stale` True), over-funded (>100% honest), and bounded query-count on the goal list.

## Correctness rules honored

- **Compose per-leg** — `grep -c "net_worth(" services.py` = 0; sums only `goal.accounts.all()` + `goal.assets.all()`.
- **Multi-currency** — each currency leg converted via `currency_to_irr` / `pivot_irr_to` before summing; raw per-currency sums never blended (`test_multicurrency_legs_not_blended`).
- **Stale never blanks** — `value_irr` returns last-known; `is_stale` flips via `catalog.catalog_is_stale` across the collected asset + FX triples; total shown (`test_stale_asset_counts`).
- **Bounded queries** — single per-currency `Sum` for all linked accounts (not per-account); viewset prefetch (`accounts`, `assets`, `assets__valuations`) defeats N+1; trailing `.order_by()` after `.values().annotate()` (`test_query_count`, bound 30).

## Verification

- `manage.py check` — clean (0 issues).
- `makemigrations --check` — no changes (service + serializer field only; no model/migration).
- `pytest apps/goals` — 14 passed (incl. 5 new progress tests).
- `pytest apps/goals -k multicurrency` — 1 selected, passed.

## Deviations from Plan

**1. [Rule 3 - Blocking / bounded-query correctness] Account leg uses one grouped per-currency Sum instead of a per-account aggregate**
- **Found during:** Task 1
- **Issue:** The plan's action sketch used `Transaction.objects.for_user(user).filter(account=acct).aggregate(...)` per linked account — that is a query per account (N+1 across the account legs), contradicting the plan's own "bounded queries / no N+1 across linked legs" mandate (T-11-perf) and the `test_query_count` acceptance.
- **Fix:** Sum all linked accounts' transaction deltas in ONE `.values("account__currency").annotate(Sum).order_by("account__currency")` query (mirroring `net_worth`'s ACCOUNTS leg), combined with prefetched `opening_balance`. Same result, bounded query count.
- **Files modified:** `backend/apps/goals/services.py`
- **Commit:** 9b7f10b

## Self-Check: PASSED

- FOUND: backend/apps/goals/services.py
- FOUND: backend/apps/goals/serializers.py
- FOUND: backend/apps/goals/tests/test_progress.py
- FOUND commit 9b7f10b (service), 85bc769 (serializer), fd8456a (tests)
