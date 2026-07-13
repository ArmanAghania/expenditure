---
phase: 4
slug: transactions-transfers-income-reporting
status: approved
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-13
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Backend: pytest + pytest-django (config `backend/pyproject.toml`, fixtures `backend/conftest.py`) — 55 green at Phase 3 close. Frontend: Vitest (jsdom, jest-dom) — 95 green at Phase 3 close. |
| **Config file** | `backend/pyproject.toml` / `frontend/vitest.config.ts` (both exist — no Wave 0 install) |
| **Quick run command** | `docker compose exec -T backend pytest apps/accounting -x -q` / `docker compose exec -T frontend npx vitest run src/features/transactions src/lib/api src/lib/date` |
| **Full suite command** | `docker compose exec -T backend pytest -q && docker compose exec -T frontend npx vitest run && docker compose exec -T frontend npx tsc --noEmit` |
| **Estimated runtime** | Quick: ~20-40s each. Full: ~2-4 min combined. |

---

## Sampling Rate

- **After every task commit:** Run the touched side's quick command (per-task `<automated>` blocks are narrower still — single test file)
- **After every plan wave:** Run the full suite command
- **Before `/gsd-verify-work`:** Full suite green + plan 04-10's live browser pass complete
- **Max feedback latency:** ~240 seconds (full suite); per-task feedback < 60s

---

## Per-Task Verification Map

Tests are written inside each implementation task (`tdd="true"` with `<behavior>` blocks) rather than a separate Wave 0 plan — every test file below is created RED-first by the task listed.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 04-01-01 | 01 | 1 | INCOME-01, TXN-01/02/03 (schema) | T-04-04 | DB constraints: transfer_group iff transfer, amount ≠ 0 | migration + suite | `docker compose exec -T backend python manage.py makemigrations accounting --check --dry-run && docker compose exec -T backend pytest apps/accounting -x -q` | ✅ existing suite | ⬜ pending |
| 04-01-02 | 01 | 1 | INCOME-01 | T-04-01 | Zero-override OwnedModelViewSet routing | route check | `reverse('income-source-list')` one-liner (see plan) | n/a | ⬜ pending |
| 04-01-03 | 01 | 1 | INCOME-01 | T-04-01/02 | 404-not-403, owner read-only | integration (API) | `docker compose exec -T backend pytest apps/accounting/tests/test_income_sources_api.py -x -q` | ❌ created in-task | ⬜ pending |
| 04-02-01 | 02 | 1 | TXN-06 (date boundary) | T-04-05 | Gregorian-only wire; round-trip safe | unit (Vitest, TDD) | `docker compose exec -T frontend npx vitest run src/lib/date/apiDate.test.ts` | ❌ created in-task | ⬜ pending |
| 04-02-02 | 02 | 1 | all (copy) | — | N/A | unit (Vitest) | `docker compose exec -T frontend npx vitest run src/i18n` | ✅ extend i18n.test.ts | ⬜ pending |
| 04-03-01 | 03 | 2 | TXN-01, TXN-02 | T-04-06/07/08 | Scoped FK 400s; sign computed server-side; transfer-leg guard | integration (API, TDD) | `docker compose exec -T backend pytest apps/accounting/tests/test_transactions_api.py -x -q` | ❌ created in-task | ⬜ pending |
| 04-03-02 | 03 | 2 | AUTH-05 regression | T-04-06/10 | Cross-owner FK write path → 400; access → 404 | integration (API, TDD) | `docker compose exec -T backend pytest apps/accounting/tests/test_transaction_isolation.py -x -q` | ❌ created in-task | ⬜ pending |
| 04-03-03 | 03 | 2 | TXN-06 | T-04-09 | Parameterized ORM filters; garbage date never silently succeeds | integration (API, TDD) | `docker compose exec -T backend pytest apps/accounting/tests/test_filters.py -x -q` | ❌ created in-task | ⬜ pending |
| 04-04-01 | 04 | 3 | TXN-03 | T-04-11 | Forced mid-pair failure persists ZERO rows (atomicity proof) | service (pytest, TDD) | `docker compose exec -T backend pytest apps/accounting/tests/test_transfers.py -x -q` | ❌ created in-task | ⬜ pending |
| 04-04-02 | 04 | 3 | TXN-03 | T-04-12/13/14 | Cross-owner 400/404; cross-currency 400; pair-level ops | integration (API, TDD) | `docker compose exec -T backend pytest apps/accounting/tests/test_transfers.py -x -q` | ❌ same file | ⬜ pending |
| 04-05-01 | 05 | 3 | TXN-06 | T-04-15/16 | apiFetch-only; string amounts; double invalidation | unit (Vitest, TDD) | `docker compose exec -T frontend npx vitest run src/lib/api/useTransactions.test.ts` | ❌ created in-task | ⬜ pending |
| 04-05-02 | 05 | 3 | INCOME-01 | T-04-15 | No delete mutation exists (D-05) | unit (Vitest, TDD) | `docker compose exec -T frontend npx vitest run src/lib/api/useIncomeSources.test.ts` | ❌ created in-task | ⬜ pending |
| 04-06-01 | 06 | 4 | TXN-05 (D-02 balance) | — | Decimal-only arithmetic; fallback path | integration (API, TDD) | `docker compose exec -T backend pytest apps/accounting/tests/test_accounts_api.py -x -q` | ✅ extend | ⬜ pending |
| 04-06-02 | 06 | 4 | TXN-05, INCOME-02 | T-04-17/19 | Owner-scoped aggregates; per-currency, never blended; GROUP BY regression | integration (API, TDD) | `docker compose exec -T backend pytest apps/accounting/tests/test_reports.py -x -q` | ❌ created in-task | ⬜ pending |
| 04-06-03 | 06 | 4 | TXN-01 (Pitfall 1) | T-04-18 | ProtectedError → 409 in_use, no 500/stack trace | integration (API, TDD) | `docker compose exec -T backend pytest apps/accounting/tests/test_categories_api.py -x -q` | ✅ extend | ⬜ pending |
| 04-07-01 | 07 | 4 | TXN-01 (display) | — | current_balance display via formatMoney | component (Vitest) | `docker compose exec -T frontend npx vitest run src/features/accounts src/lib/money` | ✅ extend | ⬜ pending |
| 04-07-02 | 07 | 4 | TXN-01/02/03, INCOME-02 | T-04-20/21 | Unsigned amount input; Gregorian submit; same-currency To picker; D-04 gating | component (Vitest, TDD) | `docker compose exec -T frontend npx vitest run src/features/transactions/AddTransactionDialog.test.tsx` | ❌ created in-task | ⬜ pending |
| 04-08-01 | 08 | 4 | INCOME-01 | T-04-24 | No delete affordance; archive+Undo with failure branch | component (Vitest, TDD) | `docker compose exec -T frontend npx vitest run src/features/income-sources` | ❌ created in-task | ⬜ pending |
| 04-08-02 | 08 | 4 | TXN-01 (Pitfall 1 UI) | T-04-23 | 409 branch renders i18n copy, never raw response body | component (Vitest, TDD) | `docker compose exec -T frontend npx vitest run src/features/categories src/lib/api/useCategories.test.ts` | ✅ extend + ❌ new | ⬜ pending |
| 04-09-01 | 09 | 5 | TXN-05, TXN-06 | T-04-25/26 | Jalali pick → Gregorian query param (verified pair); per-currency panels, no blending | component (Vitest, TDD) | `docker compose exec -T frontend npx vitest run src/features/transactions/FilterBar.test.tsx src/features/transactions/SummarySection.test.tsx` | ❌ created in-task | ⬜ pending |
| 04-09-02 | 09 | 5 | TXN-05, TXN-06, INCOME-02 | T-04-25/27 | Pair-level delete routing; formatMoney-only amounts; two distinct empty states | component (Vitest, TDD) | `docker compose exec -T frontend npx vitest run src/features/transactions/TransactionsPage.test.tsx` | ❌ created in-task | ⬜ pending |
| 04-10-01 | 10 | 6 | all 7 (wiring) | T-04-28 | ProtectedRoute gating on both routes | full suites | `docker compose exec -T backend pytest -q && docker compose exec -T frontend npx vitest run && docker compose exec -T frontend npx tsc --noEmit` | ✅ | ⬜ pending |
| 04-10-02 | 10 | 6 | all 7 (live proof) | T-04-28/29 | Logged-out bounce; data cleanup | live browser E2E (real Chrome) | grep gate on REQUIREMENTS.md (see plan) + scripted Playwright pass | n/a | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements — both test harnesses exist and are green. No separate Wave 0 plan: every new test file is created RED-first inside its own implementation task (`tdd="true"`), per the Per-Task Verification Map's "File Exists" column.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| RTL rendering of the date-picker popup + Transactions screen in `fa` (popup anchoring, bar direction, digit rendering) | TXN-05/TXN-06 (visual) | jsdom cannot verify visual anchoring/mirroring — same standing convention as Phases 2/3 | Plan 04-10 Task 2 step 10: toggle to fa in the live browser pass, screenshot; full visual sign-off remains the standing human-verification item |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (N/A — in-task RED-first creation)
- [x] No watch-mode flags (all `vitest run`, `pytest -x -q`)
- [x] Feedback latency < 240s (per-task < 60s)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-07-13
