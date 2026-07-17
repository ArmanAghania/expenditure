---
phase: 8
slug: 08-asset-foundation-manual-valuation-currency-holdings
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-17
---

# Phase 8 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `08-RESEARCH.md` §Validation Architecture. Task IDs below are provisional until `08-*-PLAN.md` frontmatter is finalized; the requirement→test mapping is authoritative.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Backend: pytest + pytest-django (existing `backend/conftest.py`, per-app `tests/`). Frontend: Vitest (existing `*.test.ts` beside hooks). |
| **Config file** | `backend/pyproject.toml` (pytest); frontend Vitest config (existing). Run in-container against the running stack. |
| **Quick run command** | `docker compose exec -T backend pytest apps/assets -x -q` |
| **Full suite command** | `docker compose exec -T backend pytest -q` + `docker compose exec -T frontend npx vitest run` + `docker compose exec -T frontend npx tsc --noEmit` |
| **Estimated runtime** | ~60–120 seconds full suite |

---

## Sampling Rate

- **After every task commit:** Run `docker compose exec -T backend pytest apps/assets -x -q` (+ the relevant frontend `*.test.ts` for frontend tasks).
- **After every plan wave:** Run the full suite command.
- **Before `/gsd-verify-work`:** Full suite must be green.
- **Max feedback latency:** ~120 seconds.

---

## Per-Task Verification Map

Requirement-anchored (task IDs provisional — planner assigns final `{08}-{plan}-{task}`). Every row is a Wave 0 gap (new `apps.assets` app; pytest/Vitest infra already present).

| Item | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| Currency value resolves quantity × latest rate → IRR → default_currency | ASSET-02 | — | value derived from owner-scoped queryset only | unit | `pytest apps/assets/tests/test_assets_api.py::test_currency_value_resolves -x` | ❌ W0 | ⬜ pending |
| `refresh_fx_rates` idempotent upsert + bumps `last_successful_fetch_at` (re-run ⇒ no dup) | ASSET-02 | T-08-scraper | idempotent on natural key | integration | `pytest apps/assets/tests/test_refresh_task.py::test_refresh_idempotent -x` | ❌ W0 | ⬜ pending |
| Task uses backoff/jitter + capped retries; source failure sets `last_attempt_ok=False`, no crash | ASSET-02 | T-08-scraper | failure degrades, never crashes worker | unit | `pytest apps/assets/tests/test_refresh_task.py::test_failure_degrades_not_crash -x` | ❌ W0 | ⬜ pending |
| Task runs on the `pricing` queue the worker actually consumes (route ↔ `-Q` match) | ASSET-02 | T-08-queue | task actually executes | integration/live | `pytest apps/assets/tests/test_refresh_task.py::test_task_executes_end_to_end -x` | ❌ W0 | ⬜ pending |
| "Update valuation" APPENDS a dated snapshot; current = latest by as_of_date; priors immutable | ASSET-05 | — | append-only, no destructive overwrite | unit | `pytest apps/assets/tests/test_valuation.py::test_update_appends_snapshot -x` | ❌ W0 | ⬜ pending |
| Manual asset created with its first valuation snapshot atomically | ASSET-05 | — | atomic create | unit | `pytest apps/assets/tests/test_valuation.py::test_manual_create_seeds_first_snapshot -x` | ❌ W0 | ⬜ pending |
| Rate age > 24h OR last attempt failed ⇒ `is_stale=True`, value STILL returned (last-known) | ASSET-06 | — | never null/zero on stale | unit | `pytest apps/assets/tests/test_staleness.py::test_stale_still_returns_last_value -x` | ❌ W0 | ⬜ pending |
| Never-fetched source ⇒ `is_stale=True`, value degrades to last snapshot/manual override, no crash | ASSET-06 | — | graceful degradation | unit | `pytest apps/assets/tests/test_staleness.py::test_never_fetched_is_stale -x` | ❌ W0 | ⬜ pending |
| Admin manual override writes a snapshot the catalog treats identically to a fetched one | ASSET-06 (D-07) | T-08-admin | override path owner-safe | unit | `pytest apps/assets/tests/test_catalog.py::test_manual_override_snapshot -x` | ❌ W0 | ⬜ pending |
| Two-user isolation: alice never sees bob's assets/valuations via API or admin | cross-cutting | T-08-tenant | tenant scoping end-to-end | integration | `pytest apps/assets/tests/test_isolation.py -x` | ❌ W0 | ⬜ pending |
| No `FloatField` in `apps.assets`; rates/quantities/values round-trip as Decimal strings | cross-cutting | — | Decimal-only money | unit | `pytest apps/assets/tests/test_models.py::test_no_float_fields -x` | ❌ W0 | ⬜ pending |
| Historical valuation reconstructable from append-only log; latest-rate change doesn't rewrite a past snapshot | cross-cutting | — | snapshot-at-write immutability | unit | `pytest apps/assets/tests/test_valuation.py::test_history_immutable -x` | ❌ W0 | ⬜ pending |
| `StalePriceBadge` renders neutral chip + relative time from `lastSuccessfulFetchAt`; value shown alongside | ASSET-06 | — | N/A | unit | `npx vitest run src/features/assets/StalePriceBadge.test.tsx` | ❌ W0 | ⬜ pending |
| `useAssets` hooks invalidate `["assets"]` on create/update-valuation; money stays a string | ASSET-02/05 | — | N/A | unit | `npx vitest run src/lib/api/useAssets.test.ts` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `backend/apps/assets/tests/conftest.py` — shared fixtures (a seeded `PriceSource`/`FxRateSnapshot`, a currency `Asset`, a manual `Asset`+`ValuationSnapshot`); reuse root `alice`/`bob`.
- [ ] `backend/apps/assets/tests/test_refresh_task.py` — idempotency, failure-degradation, queue end-to-end (mock adapter via `httpx.MockTransport` or monkeypatch, mirroring `apps/notifications` `test_polling.py`).
- [ ] `backend/apps/assets/tests/test_staleness.py` — age-based + failure-based + never-fetched.
- [ ] `backend/apps/assets/tests/test_valuation.py` — append-only, immutability, seed-on-create.
- [ ] `backend/apps/assets/tests/test_assets_api.py` — value resolution + gain/loss + default-currency pivot.
- [ ] `backend/apps/assets/tests/test_isolation.py` — two-user API + admin scoping.
- [ ] `backend/apps/assets/tests/test_catalog.py` — manual override path.
- [ ] `backend/apps/assets/tests/test_models.py` — no-float guard.
- [ ] `frontend/src/lib/api/useAssets.test.ts` + `frontend/src/features/assets/StalePriceBadge.test.tsx`.
- [ ] Framework install: none — pytest/Vitest already present.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The live free-market FX adapter actually fetches a plausible current USD/EUR→IRR rate from the real source | ASSET-02 | Depends on a live third-party source of uncertain stability/ToS; automated tests mock the adapter | Trigger `refresh_fx_rates` against the live source once in the running stack; confirm a non-absurd rate is stored and `last_successful_fetch_at` bumped. If the source is blocked, confirm the manual-override path yields a working rate and the stale badge appears. |

*All other phase behaviors have automated verification.*

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-07-17 (plan-check PASSED — every load-bearing truth maps to a plan-created automated test)
