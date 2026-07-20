---
phase: 15
slug: dashboard-net-worth-front-page
status: approved
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-20
reviewed_at: 2026-07-20
---

# Phase 15 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `15-RESEARCH.md` §Validation Architecture. FULL-STACK: backend pytest (the read-only YearWheel endpoint) + frontend vitest (the merged front page + hook + helper promotion). Task IDs provisional until `gsd-planner` finalizes plans.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework (backend)** | pytest + pytest-django (`DJANGO_SETTINGS_MODULE=config.settings.dev`, `testpaths=["apps"]`) |
| **Framework (frontend)** | Vitest 4.1.10 + @testing-library/react 16.3.2 + jsdom |
| **Config file** | `backend/pyproject.toml` `[tool.pytest.ini_options]`; `frontend/vitest.config.ts` |
| **Quick run (backend)** | `docker compose exec -T backend pytest apps/reporting/tests/test_year_wheel.py -x` |
| **Quick run (frontend)** | `docker compose exec -T frontend npm test -- <file>` (vitest run, no watch) |
| **Full suite** | `docker compose exec -T backend pytest` · `docker compose exec -T frontend npm test` |
| **Estimated runtime** | endpoint quick run < 20s; frontend quick run < 15s |

---

## Sampling Rate

- **After every task commit:** the relevant quick run (backend `pytest apps/reporting/tests/test_year_wheel.py -x`; frontend `npm test -- <touched>`).
- **After every plan wave:** full `pytest` + full `npm test` (both green).
- **Before `/gsd-verify-work`:** full backend + frontend suites green + `npm run build` exit 0, **plus** the merged-front-page real-browser visual pass (RTL + reduced-motion + the now-live YearWheel).
- **Max feedback latency:** < 30s for quick runs.

---

## Per-Task Verification Map

> Task IDs `TBD` until planning. New endpoint tests in `backend/apps/reporting/tests/test_year_wheel.py`; frontend composition/hook/helper tests colocated.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| TBD | endpoint | — | UISC-01 | T-15 IDOR | `.for_user(user)` on every leg — bob's txns never in alice's wheel | integration | `pytest apps/reporting/tests/test_year_wheel.py -k isolation -x` | ❌ W0 | ⬜ pending |
| TBD | endpoint | — | UISC-01 | T-15 authz | endpoint requires auth (401/403 anon) | integration | `pytest apps/reporting/tests/test_year_wheel.py -k requires_auth -x` | ❌ W0 | ⬜ pending |
| TBD | endpoint | — | UISC-01 | — | income[12]/spend[12]+current_month+default_currency; income positive, spend positive magnitude; transfers excluded | unit | `pytest apps/reporting/tests/test_year_wheel.py -x` | ❌ W0 | ⬜ pending |
| TBD | endpoint | — | UISC-01 | T-15 correctness (D-01a) | non-IRR user, no FX snapshot → month degrades to `null` NOT `"0"` (uses net_worth idiom, not predictions._pivot_sum) | unit | `pytest apps/reporting/tests/test_year_wheel.py -k null_degrade -x` | ❌ W0 | ⬜ pending |
| TBD | endpoint | — | UISC-01 | — | Jalali month bucketing: a txn lands in the correct month spoke (Asia/Tehran boundary) | unit | `pytest apps/reporting/tests/test_year_wheel.py -k bucket -x` | ❌ W0 | ⬜ pending |
| TBD | helper | — | UISC-01 | — | `subtractDecimals` promoted to lib/money/; all 3 consumer imports resolve; existing tests pass at new path | regression | `docker compose exec -T frontend npm test -- src/lib/money` | ⚠ moves | ⬜ pending |
| TBD | frontpage | — | UISC-01 | — | movers period delta uses subtractDecimals (no Number()); guards <2 trend points / null → em-dash | unit | `npm test -- src/lib/money` (+ movers util) | ❌ W0 | ⬜ pending |
| TBD | frontpage | — | UISC-01 | — | `useYearWheelQuery` degrades (a11y table) on error/null; wheel never crashes; no null fed into the frozen YearWheel primitive | component | `npm test -- src/features/**/FrontPage*.test.tsx` | ❌ W0 | ⬜ pending |
| TBD | frontpage | — | UISC-01 | — | `/net-worth` redirects to `/`; `/` renders the merged front page | component | `npm test -- src/app/Router.test.tsx` | ❌ W0 | ⬜ pending |
| TBD | frontpage | — | UISC-01 | — | `prefers-reduced-motion` → final-state (same net worth/wheel/ledger, zero motion) | component | `npm test -- <front page>` (mock prefersReducedMotion) | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `backend/apps/reporting/tests/test_year_wheel.py` — endpoint shape, sign convention (income+/expense magnitude), transfer exclusion, Jalali bucketing, D-01a null-degrade, owner-isolation, auth. Reuse `apps/predictions/tests/_builders.py` patterns (`expense_account`/`expense_category`/`variable_expense`/`jmonth_date`) + add an income builder (`kind="income"`, `income_source`, positive amount).
- [ ] Frontend merged-front-page composition test(s) — degrade path (a11y table on null/error), reduced-motion final-state, route redirect.
- [ ] Movers util test — decimal-safe period delta, `<2` points / `null` boundary → em-dash.
- [ ] `decimalMath` promotion regression — existing `decimalMath.test.ts` moves to `lib/money/` and stays green; 3 consumer imports (AssetsPage, PredictedVsActualCard, YearWheel + tests) updated.
- [ ] No framework install — both toolchains present.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The merged almanac front page renders correctly (headline ivory figure + settle count-up, YearWheel now LIVE with real data + RTL mirror, composition ledger gold total + gold-assay, ink-line trend gold endpoint, Stamp due band, conditional pull-quote) | UISC-01 | jsdom can't render SVG/fonts/motion | Open the front page (`/`) in a real browser, EN + FA; verify the full composition + the reduced-motion final-state pass |
| YearWheel shows real 12-month income/spend from the new endpoint, Persian tabular in FA | UISC-01 | Visual + live data | With seeded data, confirm the wheel matches the a11y table; degrade path shows the table when the feed is empty |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references (the endpoint test file + front-page/hook/helper tests)
- [ ] No watch-mode flags (`pytest` / `vitest run`)
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter (after planner binds task IDs)

**Approval:** pending
