---
phase: 17
slug: ledger-screens
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-22
---

# Phase 17 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Frontend-only re-skin of the 7 ledger screens (UISC-03). Derived from `17-RESEARCH.md` §Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.10 + @testing-library/react + @testing-library/jest-dom [VERIFIED: package.json] |
| **Config file** | `frontend/vitest.config.*` (present; existing per-screen tests run) — confirm filename in Wave 0 |
| **Quick run command** | `docker compose exec -T frontend npx vitest run src/components/almanac src/features/{accounts,categories,income-sources,transactions,cheques,recurring,assets}` |
| **Full suite command** | `docker compose exec -T frontend npx vitest run` (`npm test`) |
| **Estimated runtime** | quick ~20–40s (almanac + 7 feature dirs) · full suite ~90–180s |

*(Frontend tests run via the Docker `frontend` container; `gsd-sdk` is not installed.)*

---

## Sampling Rate

- **After every task commit:** quick run (almanac + the touched feature dir) + the grep gates.
- **After every plan wave:** full suite + `tsc --noEmit`.
- **Before `/gsd-verify-work`:** full suite green + all gates pass + `vite build` exit 0.
- **Max feedback latency:** ~180 seconds.

---

## Per-Task Verification Map

Requirement is **UISC-03** for every row (single-requirement phase). Threat refs are each plan's ASVS-L1 `<threat_model>` (frontend re-skin — the load-bearing invariants are correctness/discipline gates, not new attack surface).

| Truth (must-be-true) | Wave | Test Type | Automated Command / Assertion | File Exists |
|----------------------|------|-----------|-------------------------------|-------------|
| `LedgerTable`/`LedgerRow` extension is backward-compatible (existing 9 assertions stay green) | 1 | unit | `vitest run src/components/almanac/LedgerTable.test.tsx` | ✅ extend |
| Front-page consumer (`LedgerBand`) stays green after the extension | 1 | unit | run LedgerBand / FrontPage tests | ✅ existing |
| figure-absent row renders no money cell (Categories/Income) | 0/1 | unit | new LedgerTable assertion: `figure` undefined → no `.figure` node | ❌ Wave 0 |
| action-slot + meta-cell render (Accounts/Categories/Income) | 0/1 | unit | new LedgerTable assertions for `actions`/`meta` | ❌ Wave 0 |
| `Stamp` used on Cheques ONLY | 0/all | grep gate | `! grep -rn "Stamp" src/features/{transactions,recurring,accounts,assets,categories,income-sources}/`; `grep -rn "Stamp" src/features/cheques/` finds it | ❌ Wave 0 gate |
| `DestructiveConfirmDialog` on Recurring/Assets/Categories; NOT on Accounts/Income sources | — | grep gate | `grep -rn "DestructiveConfirmDialog" src/features/{recurring,assets,categories}/` found; `! grep -rn "DestructiveConfirmDialog\|useDelete" src/features/{accounts,income-sources}/` | ❌ Wave 0 gate |
| Categories 409 in-use branch preserved | — | unit | `CategoriesPage.test.tsx`: 409 → `deleteInUseError` copy | ✅ extend |
| Income sources still has NO delete affordance | — | unit | `IncomeSourcesPage.test.tsx` asserts `queryByRole delete` absent | ✅ existing (keep green) |
| Recurring delete now hard-confirm (no Undo) | — | unit | `RecurringPage.test.tsx`: delete opens confirm → deletes, NO undo snackbar | ✅ extend |
| Gold-assay ONLY on `kind==="gold"` rows | — | unit | `AssetsPage.test.tsx`: gold row value emphasis `gold`, others neutral | ✅ extend |
| One count-up per screen; multi-currency NOT blended (Accounts/Transactions) | 0 | unit | hero test: multi-currency → static/scoped, single-currency → count-up; Assets blend-safe | ❌ Wave 0 |
| Money/non-money discipline (quantities/counts/% via plainDecimal, never formatMoney) | 0/all | grep gate | `! grep -rnE "formatMoney\(.*(quantity\|installment)" src/features/...`; quantities via `plainDecimal` | ❌ Wave 0 gate |
| Zero new npm dependency | all | gate | `git diff --exit-code frontend/package.json frontend/package-lock.json` | ✅ gate |
| RTL / Persian-digit parity on restyled figures | — | unit | fa-locale render: `<bdi>` + Persian numerals | ✅ extend per screen |
| `grey.100/200/400`/`Paper` → `panel`+`leaf` | 0/all | grep gate | `! grep -rnE "grey\.(100\|200\|400)\|bgcolor: \"grey" src/features/{...}/` after re-skin | ❌ Wave 0 gate |
| Reduced-motion → final state (count-up heroes + row stagger) | 0 | unit | `matchMedia(reduce)=true` asserts final figure/rows visible | ❌ Wave 0 |

*Legend: ✅ green · ❌ red · ⚠ flaky · ⬜ pending. Exact `{N}-{plan}-{task}` IDs assigned by the planner; this map is the truth→test contract.*

---

## Wave 0 Requirements

- [ ] Confirm `frontend/vitest.config.*` filename and that the 7 feature test dirs run under `npm test`.
- [ ] `LedgerTable.test.tsx` — new assertions for figure-absent, `actions` slot, `meta` cell (all additive; existing 9 stay green; LedgerBand stays green).
- [ ] Multi-currency count-up guard tests (Accounts + Transactions) — depend on the Open-Q1 decision (single-currency-only / scoped-subtotal / Assets-only).
- [ ] Reduced-motion assertions on the three count-up heroes + table row stagger (final state).
- [ ] i18n parity gate for the new `col.*` table headers + the three `hero.*` eyebrows (en/fa).
- [ ] Grep-gate script: Stamp-on-cheques-only; DCD on the 3 real-delete screens + none on Accounts/Income sources; no `formatMoney` on quantities/installment; no residual `grey.100/200/400`/`Paper`; `package.json`/lock unchanged.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Real-browser visual pass of all 7 re-skinned ledger screens in LTR + RTL | UISC-03 | Pixel/RTL-mirror/reduced-motion/Persian-tabular fidelity of dense tables cannot be asserted in jsdom | Open each of Transactions, Cheques, Recurring, Accounts, Assets, Categories, Income sources in LTR + RTL; verify almanac ledger tables (panel+leaf, gold total), cheque Stamp states, gold-assay on gold-kind asset rows only, one count-up hero on Accounts/Transactions/Assets (not blended across currencies), DestructiveConfirmDialog on deletes, reduced-motion → final state, Persian digits + RTL-correct tabular figures |

*Mirrors the human-UAT items opened by Phases 13–16.*

---

## Validation Sign-Off

- [x] All truths map to an `<automated>` verify or a Wave 0 dependency
- [x] Sampling continuity: quick run + gates after every task; no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING (❌) references
- [x] No watch-mode flags (`vitest run`, not `vitest`)
- [x] Feedback latency < 180s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-07-22 (derived from HIGH-confidence, source-grounded `17-RESEARCH.md`)
