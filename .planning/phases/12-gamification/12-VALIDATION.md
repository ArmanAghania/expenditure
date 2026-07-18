---
phase: 12
slug: 12-gamification
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-19
---

# Phase 12 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `12-RESEARCH.md` §Validation Architecture. Task IDs are provisional until `12-*-PLAN.md` frontmatter is finalized; the truth→test mapping is authoritative.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Backend framework** | pytest + pytest-django (existing per-app `tests/` suites). Run in-container. |
| **Frontend framework** | Vitest + Testing Library. Run in-container. |
| **Backend quick run** | `docker compose exec -T backend pytest apps/gamification -x -q` |
| **Backend full suite** | `docker compose exec -T backend pytest -q` |
| **Frontend quick run** | `docker compose exec -T frontend npx vitest run src/features/achievements` |
| **Full suite** | `docker compose exec -T backend pytest -q` + `docker compose exec -T frontend npx vitest run` + `docker compose exec -T frontend npx tsc --noEmit` |

---

## Sampling Rate

- **After every task commit:** the relevant quick-run (`pytest apps/gamification -x -q` or the feature vitest).
- **After every plan wave:** full backend + full frontend suite.
- **Before `/gsd-verify-work`:** both suites green.
- **Max feedback latency:** ~120 seconds.

---

## Per-Task Verification Map

Truth-anchored (task IDs provisional). New-file rows are Wave 0 gaps.

| Req | Load-bearing truth | Threat Ref | Test type | Automated command | Failure mode caught | File Exists | Status |
|-----|--------------------|------------|-----------|-------------------|---------------------|-------------|--------|
| GAME-01 | Streak advances on consecutive Asia/Tehran days that have a created Transaction | — | unit | `pytest apps/gamification/tests/test_streak.py::test_advances -x` | Wrong day-grouping / off-by-one | ❌ W0 | ⬜ pending |
| GAME-01 (D-02) | Back-dating a txn (`date` in past, `created_at` today) does NOT fill old streak days | — | unit | `pytest apps/gamification/tests/test_streak.py::test_no_backdate_farming -x` | Streak farmable via bulk history entry | ❌ W0 | ⬜ pending |
| GAME-01 (D-02) | Streak day boundary is Asia/Tehran, not UTC (a txn created 01:00 Tehran counts to the Tehran day) | — | unit | `pytest apps/gamification/tests/test_streak.py::test_tehran_boundary -x` | UTC boundary mis-buckets late-night logs | ❌ W0 | ⬜ pending |
| GAME-01 (D-03) | A missed day resets the CURRENT streak but longest & total-days are preserved | — | unit | `pytest apps/gamification/tests/test_streak.py::test_pause_preserves_longest_total -x` | Punitive reset erases progress | ❌ W0 | ⬜ pending |
| GAME-02 (D-01) | tier1 awarded when actual<predicted; tier2 only when actual<predicted AND <3mo-avg | — | unit | `pytest apps/gamification/tests/test_underbudget.py -x` | Wrong tier / blended currency | ❌ W0 | ⬜ pending |
| GAME-02 (D-01) | Under-budget evaluates the just-CLOSED Jalali month, never the current partial month | — | unit | `pytest apps/gamification/tests/test_underbudget.py::test_closed_month_only -x` | Off-by-a-month; awarding a not-yet-final month | ❌ W0 | ⬜ pending |
| GAME-03 | goal_progress ≥100% awards the goal-milestone badge exactly once | — | unit | `pytest apps/gamification/tests/test_engagement.py::test_goal_reached -x` | Missed/duplicate goal badge | ❌ W0 | ⬜ pending |
| GAME-03 | Volume thresholds (e.g. 50/250/1000) award at the boundary from the existing txn count | — | unit | `pytest apps/gamification/tests/test_engagement.py::test_volume -x` | Threshold off-by-one / recount drift | ❌ W0 | ⬜ pending |
| GAME-03 | On-time award when `Cheque.resolved_on ≤ due_date` / occurrence paid on-or-before due | — | unit | `pytest apps/gamification/tests/test_engagement.py::test_on_time -x` | Wrong date compared (resolved_on vs due) | ❌ W0 | ⬜ pending |
| GAME-03 (idempotency) | Re-running the reconcile NEVER creates a duplicate EarnedBadge or grows points | T-12-tamper | unit | `pytest apps/gamification/tests/test_awards_idempotency.py -x` | Double-award on every beat run | ❌ W0 | ⬜ pending |
| GAME-03 (backfill) | The FIRST reconcile run awards historical one-time badges exactly once | — | unit | `pytest apps/gamification/tests/test_awards_idempotency.py::test_backfill_once -x` | Backfill duplicates / misses history | ❌ W0 | ⬜ pending |
| GAME-04 (D-05) | Opt-out OFF → reconcile still awards (compute continues); endpoint still returns history | — | unit | `pytest apps/gamification/tests/test_optout.py::test_computes_while_hidden -x` | Turning off loses progress | ❌ W0 | ⬜ pending |
| GAME-04 (D-07) | Points are monotonic (SUM of earned badges); never decrease | — | unit | `pytest apps/gamification/tests/test_points.py::test_monotonic -x` | Points regress / non-cumulative | ❌ W0 | ⬜ pending |
| Security (AUTH-05) | User A's streak/badges/points never reflect User B's data (owner-scoped) | T-12-tenant | unit | `pytest apps/gamification/tests/test_scoping.py::test_owner_isolation -x` | Cross-tenant leak | ❌ W0 | ⬜ pending |
| Security | AchievementsView requires auth (401/403 unauth) & returns only requester rows | T-12-auth | integration | `pytest apps/gamification/tests/test_views.py -x` | Unauthenticated read / IDOR | ❌ W0 | ⬜ pending |
| GAME-04 (D-05) | Frontend hides nav item + Dashboard widget + earn toast when opt-out is OFF | — | component | `npx vitest run src/features/achievements` (opted-out state) | Surfaces leak when disabled | ❌ W0 | ⬜ pending |
| UI (GAME-01/03) | Page renders 5 states (loading / error / empty / opted-out / populated); points via toPersianDigits, NOT formatMoney | — | component | `npx vitest run src/features/achievements/AchievementsPage.test.tsx` | Missing state / money-formatting on points | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `backend/apps/gamification/tests/test_streak.py` — GAME-01/D-02/D-03 (advance, pause, no-backdate, Tehran boundary).
- [ ] `backend/apps/gamification/tests/test_underbudget.py` — GAME-02/D-01 tiering + closed-month window.
- [ ] `backend/apps/gamification/tests/test_engagement.py` — GAME-03 goal / volume / on-time / feature-adoption.
- [ ] `backend/apps/gamification/tests/test_awards_idempotency.py` — no-double-award + backfill-once.
- [ ] `backend/apps/gamification/tests/test_points.py` — monotonic points.
- [ ] `backend/apps/gamification/tests/test_optout.py` — computes-while-hidden.
- [ ] `backend/apps/gamification/tests/test_scoping.py` — owner isolation (AUTH-05).
- [ ] `backend/apps/gamification/tests/test_views.py` — auth + payload shape.
- [ ] `backend/apps/gamification/tests/conftest.py` — factories for transactions with controllable `created_at`, prediction snapshots, goals, cheques/occurrences.
- [ ] `frontend/src/features/achievements/*.test.tsx` — page 5-states, widget, opt-out toggle, earn toast.
- [ ] Framework install: **NONE** — zero new dependency (backend or frontend) this phase.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The daily gamification reconcile beat actually fires on schedule against the live Celery beat and awards this period's badges | GAME-01/02/03 | Celery beat cadence + Asia/Tehran/Jalali boundary is a scheduler/time behavior automated unit tests can only approximate (they call the task body directly with a fixed clock, not the live beat trigger) | With the stack up, confirm the beat entry is registered, trigger the reconcile for the current period, visit `/achievements`, confirm streak/points/badges appear and a second run does not change them (idempotent). |
| Real-browser pass of `/achievements` + Dashboard widget + earn toast + opt-out | GAME-01/03/04 | Visual/RTL/Persian-digit rendering, the paused-streak neutral treatment, earned-vs-locked badge styling, the toast on newly-earned, and that toggling opt-out hides all three surfaces are visual behaviors | Log in EN & FA, confirm the streak hero / points (Persian digits, not money) / badge gallery render; earn something and see the subtle toast; toggle the Settings opt-out OFF and confirm the nav item, widget, and toast all disappear while progress is retained on re-enable. |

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
