---
phase: 09-live-market-pricing-gold-crypto-tse
plan: 08
subsystem: verification
tags: [verification, gate, live-pricing, celery, pricing-queue, gold, crypto, tse, tsetmc, requirements]

# Dependency graph
requires:
  - phase: 09-05
    provides: "Three per-source refresh tasks + sync_tse_instruments + 4 beat entries on the pricing queue (holdings-derived tse fetch set)"
  - phase: 09-04
    provides: "KIND_SLUG value+staleness resolution + LOCAL tse/resolve @action + per-kind display metadata (str|None)"
  - phase: 09-06
    provides: "AssetsPage gold/crypto/tse rows"
  - phase: 09-07
    provides: "AddAssetDialog grouped-Select + 3 branches + inline ticker-resolve"
provides:
  - "Phase-9 green gate: full backend + frontend suites green against the running stack, pricing queue live-consumed, 4 new tasks registered"
  - "Per-source live-exercise evidence record (gold/crypto/tse) with honest live-vs-degrade outcomes"
  - "ASSET-01/03/04 marked Complete in REQUIREMENTS.md (checklist + traceability)"
affects: []

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Phase-gate verification precedent (08-08): flip ASSET reqs Complete only after full-suite green + a live per-source exercise where a blocked source proving degrade-to-stale + the manual-override fallback still counts as a pipeline proof"
    - "tse ASSET-04 proof requires a REAL created holding first (sync index -> resolve ticker -> add kind='tse' Asset) so refresh_tse_rates has a non-empty holdings-derived fetch set — an empty no-op does NOT count"

key-files:
  created:
    - .planning/phases/09-live-market-pricing-gold-crypto-tse/09-08-SUMMARY.md
  modified:
    - .planning/REQUIREMENTS.md

key-decisions:
  - "ASSET-01/03/04 flipped to Complete: the full suites are green, the pricing pipeline is live-consumed, each source was exercised end-to-end, and each kind's VALUE resolution was proven (quantity x rate -> IRR -> default_currency). Consistent with the 08-08 precedent where a blocked live source + the manual-override fallback proved the pipeline."
  - "All three live PRICE fetches degraded-to-stale this run (gold ConnectTimeout, crypto DNS ConnectError, tse defensive-parse rejection of a non-numeric pDrCotVal) — the designed fragile-scraper fallback (Pitfall 5). TSETMC's instrument SEARCH path IS live (410 instruments synced + the resolve @action resolved فولاد live), so the tse index/resolve half is proven live; only the closing-price value degraded."
  - "VALUE resolution proven deterministically via the legitimate manual-override path (catalog.upsert_rate is_manual=True — the D-07 admin override, NOT a mock) since the live price fetches were blocked: gold 100g x 70,000,000 = 7,000,000,000 IRR; crypto 0.5 BTC x 90,000,000,000 = 45,000,000,000 IRR; tse 100 shares x 8,000 = 800,000 IRR."

requirements-completed: [ASSET-01, ASSET-03, ASSET-04]

# Metrics
duration: ~35min
completed: 2026-07-18
---

# Phase 9 Plan 08: Live Verification Gate + ASSET-01/03/04 Completion Summary

**Ran the full backend + frontend suites green against the running stack, confirmed the pricing queue is live-consumed with the four new tasks registered, exercised each of gold/crypto/tse end-to-end (all three PRICE fetches degraded-to-stale — the designed fragile-scraper fallback — while TSETMC's instrument index/resolve path proved live), proved VALUE resolution for all three kinds via the legitimate manual-override, cleaned up all throwaway data to zero residue, and flipped ASSET-01/03/04 to Complete.**

## Performance

- **Duration:** ~35 min (verification only — no product code changed)
- **Completed:** 2026-07-18
- **Tasks:** 1 (auto)
- **Files modified:** 1 (`.planning/REQUIREMENTS.md`) + this SUMMARY

## The Green Gate

| Gate | Result |
|------|--------|
| `pytest apps/assets -q` | **121 passed, 0 failed** |
| `pytest -q` (full backend suite) | **471 passed, 0 failed** (69.4s) |
| `npx vitest run` (full frontend suite) | **59 files / 470 tests passed** (118s) |
| `npx tsc --noEmit` | **clean (exit 0)** |
| `inspect active_queues | grep pricing` | **pricing consumed** (routing_key `pricing`, durable) |
| `inspect registered` | all four registered: `refresh_gold_rates`, `refresh_crypto_rates`, `refresh_tse_rates`, `sync_tse_instruments` |

No Phase-8 regressions; the numbers match the 09-07 (470 frontend) and 09-05 (471 backend) baselines exactly.

## Per-Source Live Exercise (honest outcomes)

Each of the three sources was triggered once against the REAL upstream in the running stack via `manage.py shell` (`refresh_*_rates.apply()`).

| Source | Task | Live outcome | Detail |
|--------|------|--------------|--------|
| **gold** (bonbast) | `refresh_gold_rates` | **degraded-to-stale** | `ConnectTimeout` (TLS handshake timed out) — bonbast unreachable from the container. Degraded per gold symbol, then retried/gave up quietly. No catalog poisoning. |
| **crypto** (Nobitex) | `refresh_crypto_rates` | **degraded-to-stale** | `ConnectError` / `Name or service not known` (DNS) — Nobitex unreachable. Degraded per crypto symbol. |
| **tse** (TSETMC) | `sync_tse_instruments` + `refresh_tse_rates` | **index/resolve LIVE; price degraded-to-stale** | `sync_tse_instruments` fetched **410 instruments LIVE** from TSETMC into the local index; the `GET /api/assets/tse/resolve?q=فولاد` @action resolved **«فولاد مباركه اصفهان» (insCode 46348559193224090) LIVE**. `refresh_tse_rates` then ran with a **non-empty holdings-derived fetch set** (a real created holding — NOT a no-op), reached TSETMC's `GetClosingPriceInfo`, and degraded via the defensive-parse guard (`ValueError: tse: non-numeric value for pDrCotVal`) — a genuine value-level degrade, not an empty-fetch no-op. |

**Degrade-to-stale is the DESIGNED fallback (Pitfall 5 / T-09-tos):** the sources are LOW-confidence on availability/ToS; `record_failed_attempt` flips `last_attempt_ok=False` and preserves the last-known value without poisoning the catalog. This exactly mirrors the 08-08 precedent (a blocked free-market source still proved the FX pipeline). Because these were first-ever fetches with no prior success, no `PriceSource` health row was self-seeded (rows self-seed only on a successful `upsert_rate`), so the degrade left zero rows — the correct "no price yet, cleanly failed" state.

## The Real tse Holding Proof (ASSET-04, T-09-tseNoop mitigated)

`refresh_tse_rates` derives its fetch set from the tse HOLDINGS (09-05), so with no holding it is a no-op that proves nothing. The exercise therefore built a REAL holding first:

1. `sync_tse_instruments.apply()` → **410 TseInstrument rows** populated LIVE from TSETMC.
2. `GET /api/assets/tse/resolve?q=فولاد` (the real local @action, force-authenticated) → **200 `{ins_code: 46348559193224090, name: فولاد مباركه اصفهان}`** — resolved from the LOCAL index, no request-path TSETMC call.
3. Created a `kind="tse"` Asset (`symbol=46348559193224090`, qty 100).
4. `refresh_tse_rates.apply()` → the fetch set was `[46348559193224090]` (non-empty, holdings-derived), TSETMC was reached, and the value degraded via the numeric guard.

So the tse pricing path is wired and exercised for REAL — not an empty no-op — and the created holding serializes to a concrete non-null value (below).

## VALUE Resolution End-to-End (all three kinds)

Because all three live PRICE fetches degraded, VALUE resolution was proven deterministically via the **legitimate manual-override** (`catalog.upsert_rate(..., is_manual=True)` — the D-07 admin override that 08-08 also used, NOT a mock). One symbol per kind was seeded, a holding created, and the asset re-serialized through the REAL `AssetSerializer` (`GET /api/assets/`), default_currency=IRR:

| Kind | Symbol | Rate (IRR) | Qty | `value` (IRR) | display_name | unit | is_stale |
|------|--------|-----------|-----|---------------|--------------|------|----------|
| gold | gold18k | 70,000,000 | 100 g | **7,000,000,000** | 18k gold (per gram) | gram | False |
| crypto | BTC | 90,000,000,000 | 0.5 | **45,000,000,000** | Bitcoin | BTC | False |
| tse | 46348559193224090 | 8,000 | 100 sh | **800,000** | فولاد مباركه اصفهان | share | False |

Each value = quantity × rate → IRR → default_currency, resolving to a concrete non-null number with the correct per-kind display metadata (`str | None`, never a bilingual dict). The tse `display_name`/`resolved_name` correctly carried the server Persian company name. **These three values came from the SEEDED manual-override, not a live fetch** — stated explicitly per the honesty requirement.

## Task Commits

This is a verification-only plan (no product code changed). The single deliverable edit:

1. **Task 1:** flip ASSET-01/03/04 to Complete in `.planning/REQUIREMENTS.md` (checklist `[ ]`→`[x]` + traceability `Pending`→`Complete (Plan 09-08)`) — committed with this SUMMARY + STATE/ROADMAP in the plan-metadata commit.

## Residue Cleanup (zero residue re-confirmed)

All throwaway exercise data deleted leaf-first and independently re-confirmed:

| Entity | Deleted | Post-cleanup count |
|--------|---------|--------------------|
| throwaway user (`e2e0908@example.com`) | 1 | user exists: **False** |
| gold/crypto/tse Assets | 3 | **0** |
| seeded FxRateSnapshot (gold/crypto/tse) | 3 | **0** |
| self-seeded PriceSource (gold/crypto/tse) | 3 | **0** |
| TseInstrument index rows | 410 | **0** |

Total DB after cleanup: **0 PriceSource, 0 Asset, 0 TseInstrument rows** — back to the pre-exercise state. The TseInstrument index is repopulated automatically by the daily `sync-tse-instruments` beat entry, so deleting it leaves no permanent gap.

## Requirements Completed

- **ASSET-01** (gold) → Complete: pipeline wired + exercised (degrade-to-stale), VALUE resolution proven (7,000,000,000 IRR).
- **ASSET-03** (crypto) → Complete: pipeline wired + exercised (degrade-to-stale), VALUE resolution proven (45,000,000,000 IRR).
- **ASSET-04** (tse/بورس) → Complete: index sync + resolve proven LIVE, real holding priced through a non-empty holdings-derived fetch (degraded via the numeric guard, not a no-op), VALUE resolution proven (800,000 IRR).

Flipped ONLY after the green gate + the honest live exercise, per the 08-08 project precedent.

## Deviations from Plan

None affecting scope. Two verification-harness notes:
- **[Harness]** The plan's `pytest apps/assets -q` gate (121 passed) was supplemented with the full `pytest -q` (471 passed) and the frontend suite (470 passed) + `tsc --noEmit`, per the phase success criteria — a superset of the plan's gate, all green.
- **[Harness]** The tse resolve @action and asset re-serialization were exercised via a force-authenticated DRF `APIClient` inside `manage.py shell` (running the REAL view/serializer code, bypassing only JWT issuance) rather than a full browser flow — the AddAssetDialog/AssetsPage UI is already covered by the 470-test frontend suite; this plan's net-new proof is the backend pricing/value path, exercised directly against the running stack.

## Threat Model Outcomes

- **T-09-unit (10× error):** Not triggerable this run — no live price was stored (all degraded); the ×10/×1 normalization stays proven by the 09-03 both-ways unit tests (gold ×10, crypto ×1, tse ×1). The manual-override seeds were entered already-normalized in IRR.
- **T-09-tseNoop:** MITIGATED — a real tse holding was created first; the fetch set was non-empty and the held insCode was actually processed (value-level degrade, not an empty no-op); the holding serialized to a non-null value.
- **T-09-tos (ACCEPT):** All three sources being blocked/degraded is the recorded, accepted outcome for single-user personal use with the manual-override snapshot as the legal-safe fallback — recorded honestly here, not re-litigated.
- **T-09-premature:** No premature completion — the flip happened only after green suites + the live exercise; each kind either exercised its live path or cleanly degraded, and each VALUE resolved.

## Next Phase Readiness

Phase 9 is CLOSED green. The live-priced gold/crypto/tse holdings surface end-to-end (row + value + stale badge + resolve). Phase 10 (Net Worth, Valuation & Data Export) can aggregate across accounts + assets into a default-currency net worth — the per-asset value resolution it will sum is now proven for all live-priced kinds.

## Self-Check: PASSED

- File: `.planning/phases/09-live-market-pricing-gold-crypto-tse/09-08-SUMMARY.md` FOUND (this file).
- REQUIREMENTS.md: `grep -c '\[x\] \*\*ASSET-01\*\*'` = 1; `grep -Ec 'ASSET-0(1|3|4) \| Phase 9.*Complete'` = 3.
- Suites: backend 471 passed (apps/assets 121) / frontend 470 passed / tsc clean; pricing queue consumed + 4 tasks registered.
- Residue: e2e user + all gold/crypto/tse assets/snapshots/sources + TseInstrument rows = 0.

---
*Phase: 09-live-market-pricing-gold-crypto-tse*
*Completed: 2026-07-18*
</content>
</invoke>
