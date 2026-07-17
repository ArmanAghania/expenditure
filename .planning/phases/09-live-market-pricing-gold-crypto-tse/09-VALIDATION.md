---
phase: 9
slug: 09-live-market-pricing-gold-crypto-tse
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-17
---

# Phase 9 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `09-RESEARCH.md` §Validation Architecture. Task IDs are provisional until `09-*-PLAN.md` frontmatter is finalized; the truth→test mapping is authoritative. Every adapter test mocks the external source via `httpx.MockTransport` / monkeypatch (mirroring Phase-8 08-03).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pytest + pytest-django (`pytestmark = pytest.mark.django_db`). Frontend: Vitest. |
| **Config file** | `backend/pytest.ini` / `backend/conftest.py` (`alice`/`bob`/`api_client`) + `apps/assets/tests/conftest.py` (`price_source` + new `gold_source`/`crypto_source`/`tse_source`/`tse_instrument` fixtures). Run in-container. |
| **Quick run command** | `docker compose exec -T backend pytest apps/assets/tests/test_gold_adapter.py apps/assets/tests/test_crypto_adapter.py apps/assets/tests/test_tse_adapter.py -x` |
| **Full suite command** | `docker compose exec -T backend pytest apps/assets -q` + `docker compose exec -T frontend npx vitest run` + `docker compose exec -T frontend npx tsc --noEmit` |
| **Estimated runtime** | ~60–120 seconds full suite |

---

## Sampling Rate

- **After every task commit:** the relevant adapter/task test (`-x`, < 30s) + relevant frontend `*.test.ts`.
- **After every plan wave:** `docker compose exec -T backend pytest apps/assets -q` + full frontend suite.
- **Before `/gsd-verify-work`:** full `apps/assets` suite green + a live `celery -A config inspect active_queues` showing `pricing`.
- **Max feedback latency:** ~120 seconds.

---

## Per-Task Verification Map

Truth-anchored (task IDs provisional). New-file rows are Wave 0 gaps; "extend" rows augment an existing Phase-8 test file.

| Truth (failure mode it catches) | Requirement | Threat Ref | Test Type | Automated Command | File Exists | Status |
|--------------------------------|-------------|------------|-----------|-------------------|-------------|--------|
| Gold Toman→Rial ×10 correct (else 10× low valuations) | ASSET-01 | T-09-unit | unit (mock) | `pytest apps/assets/tests/test_gold_adapter.py::test_gold_toman_normalized_to_rial -x` | ❌ W0 | ⬜ pending |
| Crypto `-rls` stored ×1 not ×10 (else 10× high) | ASSET-03 | T-09-unit | unit (mock) | `pytest apps/assets/tests/test_crypto_adapter.py::test_crypto_stored_in_rial_not_toman -x` | ❌ W0 | ⬜ pending |
| TSE `pClosing`/`pDrCotVal` parsed in Rial (else 10× off) | ASSET-04 | T-09-unit | unit (mock) | `pytest apps/assets/tests/test_tse_adapter.py::test_tse_price_rial -x` | ❌ W0 | ⬜ pending |
| Malformed/absurd payload raises → degrade-to-stale (no catalog poisoning) | ASSET-01/03/04 | T-09-scraper | unit | `pytest apps/assets/tests/test_*_adapter.py -k "raises or absurd" -x` | ❌ W0 | ⬜ pending |
| Per-source isolation: gold fails, crypto/tse untouched | ASSET-01/03/04 | T-09-isolation | integration | `pytest apps/assets/tests/test_source_isolation.py -x` | ❌ W0 | ⬜ pending |
| Idempotent upsert per bucket per source (no dup snapshots) | ASSET-01/03/04 | — | integration | `pytest apps/assets/tests/test_refresh_task.py -k idempotent -x` | extend | ⬜ pending |
| tse market-hours staleness: in-hours fail→stale; weekend last-close→NOT stale | ASSET-04 | — | unit | `pytest apps/assets/tests/test_staleness.py -k "tse or ignore_age" -x` | extend | ⬜ pending |
| Serializer value gold/crypto/tse = quantity×rate→IRR→default_currency | ASSET-01/03/04 | — | api | `pytest apps/assets/tests/test_assets_api.py -k "gold or crypto or tse" -x` | extend | ⬜ pending |
| `is_stale` attribution covers own symbol + FX pivot (stale not shown fresh) | ASSET-01/03/04 | — | api | `pytest apps/assets/tests/test_assets_api.py -k stale -x` | extend | ⬜ pending |
| TSE resolve endpoint: local-only, hit→insCode+company, miss→400 (no request-path fetch) | ASSET-04 | T-09-resolve | api | `pytest apps/assets/tests/test_tse_resolve.py -x` | ❌ W0 | ⬜ pending |
| Tenant scoping: alice's gold/crypto/tse invisible to bob; catalog shared | cross-cutting | T-09-tenant | integration | `pytest apps/assets/tests/test_isolation.py -k "gold or crypto or tse" -x` | extend | ⬜ pending |
| Fixed constant URL per adapter (no SSRF) | ASSET-01/03/04 | T-09-ssrf | unit | `pytest apps/assets/tests/test_*_adapter.py -k base_url -x` | ❌ W0 | ⬜ pending |
| insCode fits widened `symbol` (no truncation/DataError) | ASSET-04 | — | model | `pytest apps/assets/tests/test_models.py -k inscode -x` | ❌ W0 | ⬜ pending |
| Frontend: new kind rows render plain-decimal quantity+unit (NOT formatMoney) + value in default_currency + StalePriceBadge | ASSET-01/03/04 | — | unit | `npx vitest run src/features/assets/AssetsPage.test.tsx` | extend | ⬜ pending |
| Frontend: AddAssetDialog 3 branches + ticker-resolve states (validating/valid/not-found) | ASSET-01/03/04 | — | unit | `npx vitest run src/features/assets/AddAssetDialog.test.tsx` | extend | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `backend/apps/assets/tests/test_gold_adapter.py` — ASSET-01 (×10 normalize, raises, base_url).
- [ ] `backend/apps/assets/tests/test_crypto_adapter.py` — ASSET-03 (×1 inverse-landmine, raises, base_url).
- [ ] `backend/apps/assets/tests/test_tse_adapter.py` — ASSET-04 (Rial parse, 403-retryable, base_url).
- [ ] `backend/apps/assets/tests/test_source_isolation.py` — success criterion 4.
- [ ] `backend/apps/assets/tests/test_tse_resolve.py` — local-only resolve, hit/miss.
- [ ] Extend `test_staleness.py` (tse `ignore_age`), `test_refresh_task.py` (3 tasks), `test_assets_api.py` (3 kinds), `test_isolation.py` (3 kinds), `test_models.py` (insCode width).
- [ ] `conftest.py` fixtures: `gold_source`, `crypto_source`, `tse_source`, `tse_instrument`.
- [ ] Frontend: extend `AssetsPage.test.tsx` + `AddAssetDialog.test.tsx` (+ new-kind row / ticker-resolve cases).
- [ ] Framework install: none — pytest/Vitest already present.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Each live source (bonbast gold, Nobitex crypto, TSETMC) actually returns a plausible current price with the expected keys/unit | ASSET-01/03/04 | Depends on live third-party sources of uncertain stability/ToS; automated tests mock them | Trigger each refresh task once against the live source in the running stack; confirm a non-absurd Rial price is stored, `last_successful_fetch_at` bumps, and the stored value matches the source's quote after the per-source Toman/Rial normalization. If a source is blocked, confirm degrade-to-stale + the last-known value still shows. |

*All other phase behaviors have automated verification.*

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-07-17 (plan-check PASSED on re-verification — every load-bearing truth maps to a plan-created automated test)
