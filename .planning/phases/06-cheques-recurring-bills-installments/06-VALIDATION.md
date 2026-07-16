---
phase: 6
slug: cheques-recurring-bills-installments
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-07-16
updated: 2026-07-17
---

# Phase 6 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Tests are created INSIDE each plan's tdd tasks (no separate Wave 0 plan — matches the Phase 3-5 precedent where TDD tasks author their own tests); the map below records which plan/task creates each test.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework (backend)** | pytest + pytest-django (`backend/pyproject.toml`, `backend/conftest.py`) |
| **Framework (frontend)** | Vitest + jsdom + jest-dom |
| **Config file** | `backend/pyproject.toml` (pytest); frontend vitest config |
| **Quick run (backend)** | `docker compose run --rm backend pytest apps/cheques apps/recurring -x` |
| **Quick run (frontend)** | `docker compose run --rm frontend npm run test -- <feature>` |
| **Full suite (backend)** | `docker compose run --rm backend pytest` |
| **Full suite (frontend)** | `docker compose run --rm frontend npm run test && docker compose run --rm frontend npx tsc --noEmit` |
| **Estimated runtime** | backend ~60-90s; frontend ~30-60s |

---

## Sampling Rate

- **After every task commit:** backend → `pytest apps/cheques apps/recurring -x`; frontend → `npm run test -- <touched feature>`
- **After every plan wave:** full backend `pytest` + full frontend `npm run test` + `tsc --noEmit`
- **Before `/gsd-verify-work`:** full suites green + the live real-Chrome E2E (06-12)
- **Max feedback latency:** ~90 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 06-01-01 | 01 | 1 | CHEQ-04 | T-06-02 | django-fsm-2 + apps load; Tehran tz + stable beat names | integration | `pytest`/`manage.py check` | ❌ W0 | ⬜ pending |
| 06-01-02 | 01 | 1 | CHEQ-04 | T-06-01 | render_message resolves all 7 event types (no worker crash) | unit | `pytest apps/notifications/tests/test_messages.py -x` | ❌ W0 | ⬜ pending |
| 06-02-01 | 02 | 2 | CHEQ-03 | T-06-03/05 | protected FSM; bounce emits one deduped event | unit | `pytest apps/cheques/tests/test_fsm.py -x` | ❌ W0 | ⬜ pending |
| 06-02-02 | 02 | 2 | CHEQ-01/02/03 | T-06-05/06/07 | atomic cash: signed ledger row, zero orphans on failure; received needs income_source | integration | `pytest apps/cheques/tests/test_cash_service.py -x` | ❌ W0 | ⬜ pending |
| 06-02-03 | 02 | 2 | CHEQ-03 | T-06-03 | @action cash/bounce/cancel → 409 on illegal transition | integration | `pytest apps/cheques -x` | ❌ W0 | ⬜ pending |
| 06-03-01 | 03 | 2 | RECUR-01/02 | T-06-09 | occurrence idempotency constraint; plain-CharField status | unit | `pytest apps/recurring/tests/test_recurring_models.py -x` | ❌ W0 | ⬜ pending |
| 06-03-02 | 03 | 2 | RECUR-02 | T-06-10/11 | atomic pay: expense row, zero orphans on failure | integration | `pytest apps/recurring/tests/test_pay_service.py -x` | ❌ W0 | ⬜ pending |
| 06-03-03 | 03 | 2 | RECUR-01/02 | T-06-08/09 | CRUD + pay @action → 409 on already-paid; no cheques import | integration | `pytest apps/recurring -x` | ❌ W0 | ⬜ pending |
| 06-04-01 | 04 | 3 | CHEQ-01/02/RECUR-02 | T-06-13 | UpcomingView per-currency, owner-scoped, never blended | integration | `pytest apps/recurring/tests/test_upcoming.py -x` | ❌ W0 | ⬜ pending |
| 06-04-02 | 04 | 3 | CHEQ-01/02/03 | T-06-14 | HTTP CRUD + transitions 409 + balance effect (D-01/D-03) | integration | `pytest apps/cheques/tests/test_cheque_api.py apps/cheques/tests/test_cheque_transitions_api.py -x` | ❌ W0 | ⬜ pending |
| 06-04-03 | 04 | 3 | CHEQ-01/02/03/RECUR-01/02 | T-06-12 | two-user isolation 404 incl. @action; cross-owner FK 400 | integration | `pytest apps/cheques/tests/test_cheque_isolation.py apps/recurring/tests/test_recurring_api.py -x` | ❌ W0 | ⬜ pending |
| 06-05-01 | 05 | 3 | RECUR-02 | — | Jalali-month step + Esfand/day-31 clamp | unit | `pytest apps/recurring/tests/test_cadence.py -x` | ❌ W0 | ⬜ pending |
| 06-05-02 | 05 | 3 | RECUR-02 | T-06-15 | idempotent materialization; overdue flip | integration | `pytest apps/recurring/tests/test_materialize.py apps/recurring/tests/test_overdue.py -x` | ❌ W0 | ⬜ pending |
| 06-05-03 | 05 | 3 | CHEQ-04/RECUR-02 | T-06-16/17/19 | escalating per-stage dedupe; producer-only boundary; every type renders | integration | `pytest apps/recurring/tests/test_reminders.py -x` | ❌ W0 | ⬜ pending |
| 06-06-01 | 06 | 4 | CHEQ-01/02/03/RECUR-01/02 | — | valid JSON namespaces (en+fa) | unit | `python3 -m json.tool < .../en/cheques.json` | ❌ W0 | ⬜ pending |
| 06-06-02 | 06 | 4 | CHEQ-03/RECUR-02 | — | 3 namespaces registered + resolve in both locales | unit | `npm run test -- i18n` | ❌ W0 | ⬜ pending |
| 06-07-01 | 07 | 4 | CHEQ-01/03 | T-06-20/21 | cash mutation → /cash/ + invalidates accounts/transactions; 409 typed | unit | `npm run test -- useCheques` | ❌ W0 | ⬜ pending |
| 06-07-02 | 07 | 4 | RECUR-01/02 | T-06-21 | pay mutation → /pay/ + invalidates ledger; useUpcoming reads endpoint | unit | `npm run test -- useRecurring` | ❌ W0 | ⬜ pending |
| 06-08-01 | 08 | 5 | CHEQ-03/RECUR-02 | T-06-22/23/24 | posts to transition endpoint only (never /transactions/); D-12 income source; 409 refetch | component | `npm run test -- MarkCashedPaidDialog` | ❌ W0 | ⬜ pending |
| 06-09-01 | 09 | 6 | CHEQ-03 | T-06-25 | no status field; bounce/cancel neutral buttons | component | `npx tsc --noEmit` | ❌ W0 | ⬜ pending |
| 06-09-02 | 09 | 6 | CHEQ-01/02/03 | T-06-26 | Tabs; pending-only transitions; Cash opens confirm; delete+Undo; 4 states | component | `npm run test -- ChequesPage` | ❌ W0 | ⬜ pending |
| 06-10-01 | 10 | 6 | RECUR-01 | T-06-28 | kind toggle locked in edit; conditional installment count; expense category | component | `npx tsc --noEmit` | ❌ W0 | ⬜ pending |
| 06-10-02 | 10 | 6 | RECUR-02 | T-06-27 | Accordion items; occurrence status (overdue at read); Mark paid opens confirm | component | `npm run test -- RecurringPage` | ❌ W0 | ⬜ pending |
| 06-11-01 | 11 | 6 | RECUR-02 | — | future+past due relative-time buckets; fa digits | unit | `npm run test -- dueRelativeTime` | ❌ W0 | ⬜ pending |
| 06-11-02 | 11 | 6 | CHEQ-04/RECUR-02 | T-06-29/30 | Expected strip neutral/never-blended (D-03); overdue-first; quick actions | component | `npm run test -- UpcomingDuePage` | ❌ W0 | ⬜ pending |
| 06-12-01 | 12 | 7 | all six | T-06-31 | Dashboard index; routes ProtectedRoute-gated; full suites green | integration | `npm run test && npx tsc --noEmit` | ❌ W0 | ⬜ pending |
| 06-12-02 | 12 | 7 | all six | T-06-32 | live real-Chrome E2E: cash→txn+balance, pay→txn, 409, reminder→bell; requirements flipped after pass | e2e (non-mocked) | `docker compose run --rm backend pytest && docker compose run --rm frontend npm run test` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Tests are authored within each plan's tdd tasks (RED→GREEN), so there is no separate Wave 0 scaffold plan. Test files each plan creates:
- 06-01: `apps/notifications/tests/test_messages.py` (extend for the 7 Phase-6 types)
- 06-02: `apps/cheques/tests/{__init__,conftest,test_fsm,test_cash_service}.py`
- 06-03: `apps/recurring/tests/{__init__,conftest,test_recurring_models,test_pay_service}.py`
- 06-04: `apps/cheques/tests/{test_cheque_api,test_cheque_transitions_api,test_cheque_isolation}.py`, `apps/recurring/tests/{test_recurring_api,test_upcoming}.py`
- 06-05: `apps/recurring/tests/{test_cadence,test_materialize,test_overdue,test_reminders}.py`
- 06-06: `frontend/src/i18n/i18n.test.ts` (extend)
- 06-07: `frontend/src/lib/api/{useCheques,useRecurring}.test.ts`
- 06-08: `frontend/src/features/shared/MarkCashedPaidDialog.test.tsx`
- 06-09: `frontend/src/features/cheques/ChequesPage.test.tsx`
- 06-10: `frontend/src/features/recurring/RecurringPage.test.tsx`
- 06-11: `frontend/src/features/dashboard/{UpcomingDuePage.test.tsx,dueRelativeTime.test.ts}`

Two-user isolation tests (the non-negotiable project rule) are in 06-04 (`test_cheque_isolation.py` + `test_recurring_api.py` isolation cases).

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Full cheque + recurring + reminder user loop against the live stack | CHEQ-01/02/03/04, RECUR-01/02 | Real balance movement, real ledger writes, real in-app reminder delivery, and RTL/visual correctness can only be proven end-to-end in a real browser driving the running Compose stack (Phase 2-5 precedent — mocked suites miss wiring gaps) | 06-12 Task 2: real Chrome via playwright-core `channel:"chrome"`; signup→Mailpit→login→Dashboard; create cheque+recurring; cash→real Transaction+balance move; mark-paid→real Transaction; illegal transition→409; trigger due-soon scan→NotificationEvent→in-app bell; delete throwaway data. A real Telegram send is NOT required (Phase 5 proved the channel). |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or are covered by a plan-authored test
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covered by per-plan tdd task test authorship
- [x] No watch-mode flags (vitest run mode via `npm run test`; pytest one-shot)
- [x] Feedback latency < 90s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-07-17
