---
phase: 10
slug: 10-net-worth-valuation-data-export
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-18
---

# Phase 10 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `10-RESEARCH.md` §Validation Architecture. Task IDs are provisional until `10-*-PLAN.md` frontmatter is finalized; the truth→test mapping is authoritative.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Backend framework** | pytest + pytest-django (existing per-app `tests/` suites). Run in-container. |
| **Frontend framework** | Vitest + Testing Library. Run in-container. |
| **Backend quick run** | `docker compose exec -T backend pytest apps/reporting -x -q` |
| **Backend full suite** | `docker compose exec -T backend pytest -q` |
| **Frontend quick run** | `docker compose exec -T frontend npx vitest run src/features/networth` |
| **Full suite** | `docker compose exec -T backend pytest -q` + `docker compose exec -T frontend npx vitest run` + `docker compose exec -T frontend npx tsc --noEmit` |

---

## Sampling Rate

- **After every task commit:** the relevant quick-run (`pytest apps/reporting -x -q` or the feature vitest).
- **After every plan wave:** full backend + full frontend suite.
- **Before `/gsd-verify-work`:** both suites green.
- **Max feedback latency:** ~120 seconds.

---

## Per-Task Verification Map

Truth-anchored (task IDs provisional). New-file rows are Wave 0 gaps.

| Req | Load-bearing truth | Threat Ref | Test type | Automated command | Failure mode caught | File Exists | Status |
|-----|--------------------|------------|-----------|-------------------|---------------------|-------------|--------|
| NETW-01 | Total = accounts + assets + received − issued cheques − installment debt → default_currency | — | unit | `pytest apps/reporting/tests/test_net_worth.py::test_full_formula -x` | Wrong leg sign / missing leg / no conversion | ❌ W0 | ⬜ pending |
| NETW-01 | Multi-currency legs convert via catalog (Decimal-only) | — | unit | `pytest .../test_net_worth.py::test_multicurrency_pivot -x` | float contamination / blended cross-currency total | ❌ W0 | ⬜ pending |
| NETW-01 | Paying a cheque/installment is net-worth-neutral (no double count) | — | unit | `pytest .../test_net_worth.py::test_no_double_count -x` | Double-counting liability + account move | ❌ W0 | ⬜ pending |
| NETW-01 | Aggregate is_stale/last_successful_fetch_at from union of sources; total never blanked | — | unit | `pytest .../test_net_worth.py::test_aggregate_stale_not_blanked -x` | Total blanked on stale day | ❌ W0 | ⬜ pending |
| NETW-02 | A past trend point is byte-stable after a new rate is ingested (Pitfall 2) | — | unit | `pytest apps/reporting/tests/test_trend.py::test_past_point_stable_after_new_rate -x` | Live-rate join corrupting history | ❌ W0 | ⬜ pending |
| NETW-02 | approximate flag + exact_from boundary correct across the log-start date | — | unit | `pytest .../test_trend.py::test_exact_from_boundary -x` | Approximate region shown as authoritative | ❌ W0 | ⬜ pending |
| NETW-02 | Reconstruction uses cumulative sums + as-of rates, not O(days×queries) | — | unit | `pytest .../test_trend.py::test_reconstruction_query_count -x` | Per-date query blow-up | ❌ W0 | ⬜ pending |
| NETW-02 | Installment outstanding-at-D = schedule − payments(txn.date ≤ D) | — | unit | `pytest .../test_trend.py::test_installment_outstanding_asof -x` | Wrong historical debt | ❌ W0 | ⬜ pending |
| NETW-02 | Cheque pending-as-of via resolved_on (D-04) | — | unit | `pytest apps/cheques/tests/test_resolved_on.py -x` | Cashed cheque still counted pending historically | ❌ W0 | ⬜ pending |
| NETW-02 | Asset quantity-as-of via AssetQuantitySnapshot (D-04) | — | unit | `pytest apps/assets/tests/test_quantity_snapshot.py -x` | Quantity change not reflected historically | ❌ W0 | ⬜ pending |
| EXPORT-01 | ZIP has 4 CSVs, UTF-8 BOM, dual Gregorian+Jalali columns, raw decimals | T-10-export | unit | `pytest apps/reporting/tests/test_export.py::test_zip_shape -x` | Missing BOM / missing Jalali col / formatted money | ❌ W0 | ⬜ pending |
| EXPORT-01 | Localized headers per settings.locale | — | unit | `pytest .../test_export.py::test_localized_headers -x` | Wrong-locale headers | ❌ W0 | ⬜ pending |
| Security | Net-worth + trend + export are owner-scoped (two-user isolation) | T-10-tenant | integration | `pytest apps/reporting/tests/test_isolation.py -x` | Cross-tenant leak | ❌ W0 | ⬜ pending |
| Security | Export requires auth; unauthenticated → 401/403 | T-10-auth | integration | `pytest .../test_export.py::test_requires_auth -x` | Unauthenticated data exfil | ❌ W0 | ⬜ pending |
| UI | Trend renders dashed approximate segment + y=0 ref line; negative total in Attention | — | component | `npx vitest run src/features/networth/Trend.test.tsx` | Approximate region indistinguishable / clamped negatives | ❌ W0 | ⬜ pending |
| UI | Export button: loading state + Blob download + snackbar feedback | — | component | `npx vitest run src/features/networth/ExportButton.test.tsx` | Broken download UX | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `backend/apps/reporting/tests/test_net_worth.py` — NETW-01 formula, multicurrency, no-double-count, aggregate stale.
- [ ] `backend/apps/reporting/tests/test_trend.py` — NETW-02 stability, boundary, query-count, installment as-of.
- [ ] `backend/apps/reporting/tests/test_export.py` — EXPORT-01 ZIP shape, BOM, dual dates, localized headers, auth.
- [ ] `backend/apps/reporting/tests/test_isolation.py` — two-user isolation for all three endpoints.
- [ ] `backend/apps/cheques/tests/test_resolved_on.py` — D-04 cheque transition-date logging + backfill.
- [ ] `backend/apps/assets/tests/test_quantity_snapshot.py` — D-04 quantity log + as-of read.
- [ ] `backend/apps/assets/tests/test_valuation_module.py` — extracted valuation parity with AssetSerializer.
- [ ] `frontend/src/features/networth/*.test.tsx` — trend rendering, negative total, export button.
- [ ] Framework install: `npm install @mui/x-charts@^9.10.0` (frontend — the one new dependency).

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The CSV ZIP opens correctly in Excel with Persian text intact (BOM) and both date columns readable | EXPORT-01 | Excel rendering of UTF-8-BOM + Persian is an external-app behavior automated tests can only approximate (they assert the BOM bytes + columns, not Excel's render) | Export as a fa-locale user, open each CSV in Excel, confirm Persian headers/values render (not mojibake) and both the Gregorian and Jalali date columns are present and correct. |

*All other phase behaviors have automated verification.*

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-07-18 (plan-check PASSED — every load-bearing truth maps to a plan-created automated test)
