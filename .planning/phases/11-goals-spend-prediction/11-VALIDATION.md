---
phase: 11
slug: 11-goals-spend-prediction
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-18
---

# Phase 11 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `11-RESEARCH.md` §Validation Architecture. Task IDs are provisional until `11-*-PLAN.md` frontmatter is finalized; the truth→test mapping is authoritative.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Backend framework** | pytest + pytest-django (existing per-app `tests/` suites). Run in-container. |
| **Frontend framework** | Vitest + Testing Library. Run in-container. |
| **Backend quick run** | `docker compose exec -T backend pytest apps/goals apps/predictions -x -q` |
| **Backend full suite** | `docker compose exec -T backend pytest -q` |
| **Frontend quick run** | `docker compose exec -T frontend npx vitest run src/features/goals src/features/predictions` |
| **Full suite** | `docker compose exec -T backend pytest -q` + `docker compose exec -T frontend npx vitest run` + `docker compose exec -T frontend npx tsc --noEmit` |

---

## Sampling Rate

- **After every task commit:** the relevant quick-run (`pytest apps/goals -x -q` / `pytest apps/predictions -x -q` or the feature vitest).
- **After every plan wave:** full backend + full frontend suite.
- **Before `/gsd-verify-work`:** both suites green.
- **Max feedback latency:** ~120 seconds.

---

## Per-Task Verification Map

Truth-anchored (task IDs provisional). New-file rows are Wave 0 gaps.

| Req | Load-bearing truth | Threat Ref | Test type | Automated command | Failure mode caught | File Exists | Status |
|-----|--------------------|------------|-----------|-------------------|---------------------|-------------|--------|
| GOAL-01 | target ≤ 0 rejected; over-100% progress reported honestly (label may exceed 100%) | T-11-input | unit | `pytest apps/goals/tests/test_goal_crud.py -x` | Non-positive target accepted / progress clamped in data | ❌ W0 | ⬜ pending |
| GOAL-02 | Linking another user's Account/Asset is rejected (owner-scoped M2M PK validation → 400) | T-11-tenant | unit | `pytest apps/goals/tests/test_isolation.py -x` | Cross-tenant link via forged PK | ❌ W0 | ⬜ pending |
| GOAL-02 | Same account/asset may link to multiple goals (no exclusivity constraint) | — | unit | `pytest apps/goals/tests/test_links.py -x` | Spurious uniqueness rejection | ❌ W0 | ⬜ pending |
| GOAL-03 | Progress numerator = Σ(linked account balances + asset values) in default_currency — matches a hand-computed figure | — | unit | `pytest apps/goals/tests/test_progress.py::test_full_formula -x` | Wrong leg / no conversion / blended currency | ❌ W0 | ⬜ pending |
| GOAL-03 | A stale linked asset still contributes last-known value AND flips aggregate is_stale (never blanked) | — | unit | `pytest apps/goals/tests/test_progress.py::test_stale_asset_counts -x` | Progress blanked/zeroed on a stale day | ❌ W0 | ⬜ pending |
| GOAL-03 | Goal progress query count is bounded (no N+1 across linked legs) | — | unit | `pytest apps/goals/tests/test_progress.py::test_query_count -x` | Per-leg query blow-up | ❌ W0 | ⬜ pending |
| PRED-01 | A recurring-originated expense is EXCLUDED from the rolling average via `occurrence__isnull` (NOT `transaction__occurrence__isnull`) — no double-count | — | unit | `pytest apps/predictions/tests/test_split.py -x` | Recurring spend double-counted | ❌ W0 | ⬜ pending |
| PRED-01 | predicted = rolling_avg(variable, last 3 mo) + Σ(recurring due next month), per category, in default_currency | — | unit | `pytest apps/predictions/tests/test_predict.py::test_formula -x` | Wrong average window / missing recurring leg | ❌ W0 | ⬜ pending |
| PRED-01 | <3 months history uses whatever months exist (no crash, no divide-by-zero) | — | unit | `pytest apps/predictions/tests/test_predict.py::test_short_history -x` | Divide-by-zero on sparse history | ❌ W0 | ⬜ pending |
| PRED-01 | Income categories excluded; expense categories only | — | unit | `pytest apps/predictions/tests/test_predict.py::test_expense_only -x` | Income leaking into spend forecast | ❌ W0 | ⬜ pending |
| PRED-01 | Multi-currency user: prediction converts to default_currency (never blends per-account-currency sums) | — | unit | `pytest apps/predictions/tests -k multicurrency -x` | Cross-currency blended prediction | ❌ W0 | ⬜ pending |
| PRED-02 | Snapshot is IMMUTABLE — a second beat run for the same period does NOT overwrite predicted (get_or_create only) | T-11-immutable | unit | `pytest apps/predictions/tests/test_snapshot.py::test_idempotent -x` | Locked forecast overwritten mid-month | ❌ W0 | ⬜ pending |
| PRED-02 | Predicted-vs-actual delta = actual − locked predicted (sign correct) against the accumulating month | — | unit | `pytest apps/predictions/tests/test_current_view.py::test_delta_sign -x` | Wrong delta sign / comparing to recompute not snapshot | ❌ W0 | ⬜ pending |
| PRED-02 | `/spend-forecast` with no snapshot yet → explicit empty state (endpoint returns empty, not 500) | — | integration | `pytest apps/predictions/tests/test_current_view.py::test_no_snapshot -x` | 500 on first visit before first beat | ❌ W0 | ⬜ pending |
| Security | Monthly beat task is owner-scoped (user A's snapshot never reflects user B's spend) | T-11-tenant | unit | `pytest apps/predictions/tests/test_isolation.py -x` | Cross-tenant snapshot leak | ❌ W0 | ⬜ pending |
| Security | Goals + prediction endpoints require auth; unauthenticated → 401/403 | T-11-auth | integration | `pytest apps/goals/tests/test_isolation.py::test_requires_auth apps/predictions/tests/test_current_view.py::test_requires_auth -x` | Unauthenticated data access | ❌ W0 | ⬜ pending |
| UI (GOAL-03) | Money renders via `formatMoney` (Persian digits in fa); over-100% bar fill clamps but label shows true % | — | component | `npx vitest run src/features/goals` | Raw Number() display / clamped label | ❌ W0 | ⬜ pending |
| UI (PRED-02) | Delta color: over=Attention, under=Positive, parity=neutral; value figures stay neutral | — | component | `npx vitest run src/features/predictions` | Whole-chart alarm color / value figures colored | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `backend/apps/goals/tests/test_goal_crud.py` — GOAL-01 target validation, over-100% honest reporting.
- [ ] `backend/apps/goals/tests/test_links.py` — GOAL-02 M2M linkage, overlap allowed.
- [ ] `backend/apps/goals/tests/test_isolation.py` — GOAL-02 owner-scoped M2M + auth-required.
- [ ] `backend/apps/goals/tests/test_progress.py` — GOAL-03 formula, stale-counts, bounded query count.
- [ ] `backend/apps/predictions/tests/test_split.py` — PRED-01 exact recurring/variable split (`occurrence__isnull`).
- [ ] `backend/apps/predictions/tests/test_predict.py` — PRED-01 formula, short-history, expense-only, multicurrency.
- [ ] `backend/apps/predictions/tests/test_snapshot.py` — PRED-02 immutable/idempotent monthly snapshot.
- [ ] `backend/apps/predictions/tests/test_current_view.py` — PRED-02 delta sign, no-snapshot empty, auth.
- [ ] `backend/apps/predictions/tests/test_isolation.py` — beat-task owner scoping (two-user).
- [ ] Shared fixtures: a multi-currency user with FX snapshots + a stale asset (extend `backend/conftest.py`; mirror `apps/assets/tests` + `apps/reporting/tests/test_net_worth.py`).
- [ ] `frontend/src/features/goals/*.test.tsx` — goal card progress, formatMoney, over-100% clamp, add/edit dialog.
- [ ] `frontend/src/features/predictions/*.test.tsx` — predicted-vs-actual bars, delta color, empty states.
- [ ] Framework install: **NONE** — `@mui/x-charts` reused from Phase 10; no new dependency this phase.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The monthly `PredictionSnapshot` beat task actually fires on its schedule against the live Celery beat and produces this month's per-category forecast | PRED-01/PRED-02 | Celery beat cadence + Jalali-month boundary is a scheduler/time behavior automated unit tests can only approximate (they call the task body directly with a fixed clock, not the live beat trigger) | With the stack up, confirm the beat entry is registered (`celery -A config beat` inspect / logs), trigger the task manually for the current period, then visit `/spend-forecast` and confirm the locked forecast appears and does not change on a second run. |

*All other phase behaviors have automated verification.*

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending (plan-check will confirm every load-bearing truth maps to a plan-created automated test)
