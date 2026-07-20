---
phase: 16
slug: forward-looking-screens
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-20
---

# Phase 16 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Frontend-only re-skin of Goals / Spend-forecast / Achievements (UISC-02). Derived from `16-RESEARCH.md` §Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.10 + @testing-library/react + @testing-library/jest-dom [VERIFIED: package.json] |
| **Config file** | `frontend/vitest.config.*` (present; existing feature tests run) — confirm exact filename in Wave 0 |
| **Quick run command** | `cd frontend && npx vitest run src/features/goals src/features/predictions src/features/achievements` |
| **Full suite command** | `cd frontend && npm test` (`vitest run`) |
| **Estimated runtime** | quick ~10–20s (three feature dirs) · full suite ~60–90s |

---

## Sampling Rate

- **After every task commit:** Run the quick command (three feature dirs) + the grep/parity gates.
- **After every plan wave:** Run the full suite (`npm test`) + `tsc --noEmit`.
- **Before `/gsd-verify-work`:** Full suite green + all gates pass + `npm run build` exit 0.
- **Max feedback latency:** ~90 seconds.

---

## Per-Task Verification Map

Requirement is **UISC-02** for every row (single-requirement phase). Threat refs are the ASVS-L1 items in each plan's `<threat_model>` (frontend re-skin — no new attack surface; the load-bearing "threats" are correctness/discipline gates).

| Truth (must-be-true) | Wave | Test Type | Automated Command / Assertion | File Exists |
|----------------------|------|-----------|-------------------------------|-------------|
| Points/streak NEVER money-formatted | 0/all | grep gate | `! grep -rn "formatMoney" frontend/src/features/achievements/` finds none | ✅ gate |
| Zero new npm dependency | all | gate | `git diff --exit-code frontend/package.json frontend/package-lock.json` | ✅ gate |
| Only 2 new i18n keys (`predictions:series.delta`, `predictions:total`), en/fa parity | 0 | gate + unit | assert both keys present in en+fa `predictions.json`; no other key churn | ❌ Wave 0 |
| Reduced-motion → final state (streak count, goal bar, stagger) | 0 | unit | `matchMedia(reduce)=true` → final text/width asserted on StreakHero + GoalCard | ❌ Wave 0 |
| Delta is the ONLY colored forecast cell | — | unit | `PredictedVsActualCard.test.tsx`: predicted/actual neutral `ivory`, delta grow/garnet/muted | ✅ extend |
| Forecast total row is decimal-exact (no float); `null` → em-dash | 0 | unit | total-row test with large IRR strings via `addDecimals`; `null` contribution → em-dash | ❌ Wave 0 |
| Gold-seal only on earned badges; locked neutral | — | unit | `BadgeCard.test.tsx`: gold ring/glyph iff `earned`, neutral (`leaf`/`faint` + Lock) otherwise | ✅ extend |
| Streak hero uses `settle` NOT `StatFigure` (no money-format on the count) | — | unit | streak count renders `toPersianDigits` integer, no `formatMoney`; count-up final value correct | ✅ extend/new |
| Goal reversible-delete + Undo preserved | — | unit | GoalsPage: delete → Undo re-creates goal from captured target/deadline/links | ✅ extend (new page test) |
| Opt-out precedence preserved | — | unit | `AchievementsPage.test.tsx`: `gamification_enabled===false` hides gallery even with data | ✅ extend |
| Paused streak neutral (never red/broken) · locked badge neutral (never shame) | — | unit | flame `muted`/`text.disabled` on pause; locked seal neutral tokens | ✅ extend |
| RTL / Persian-digit parity on every restyled figure | — | unit | fa-locale render: `<bdi>` wrap + Persian numerals on money + non-money figures | ✅ extend |
| `almanacBarChartSx` keeps the forecast BarChart (D-02) — not dropped | — | unit | `PredictedVsActualCard` still renders a `BarChart`; almanac grid/axis sx applied | ✅ extend |

*Status legend: ✅ green · ❌ red · ⚠️ flaky · ⬜ pending. Exact `{N}-{plan}-{task}` IDs are assigned by the planner; this map is the truth→test contract.*

---

## Wave 0 Requirements

- [ ] Confirm `frontend/vitest.config.*` filename and that the three feature test dirs run under `npm test`.
- [ ] `GoalsPage.test.tsx` — no page-level test today; add reversible-delete/Undo + (if adopted) aggregate-hero + reduced-motion coverage.
- [ ] Reduced-motion assertions on `StreakHero` + `GoalCard` bar draw (assert final state under `matchMedia(reduce)=true`).
- [ ] Forecast total-row decimal-exactness + `null`→em-dash test (depends on the `addDecimals` promotion decision — see RESEARCH §Money discipline).
- [ ] i18n parity gate for `predictions:series.delta` + `predictions:total` (en+fa present, no other churn).
- [ ] Grep-gate assertions: no `formatMoney` under `features/achievements/`; `package.json`/`package-lock.json` unchanged.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Real-browser visual pass of all 3 re-skinned screens | UISC-02 | Pixel/RTL-mirror/reduced-motion/Persian-tabular fidelity cannot be asserted in jsdom | Open Goals, Spend forecast, Achievements in LTR + RTL; verify almanac surfaces, gold-seal on earned badges only, forecast delta-only color + kept BarChart, one count-up per screen, reduced-motion → final state, Persian digits |

*This mirrors the human-UAT items opened by Phases 13–15; the automated map above covers everything jsdom can assert.*

---

## Validation Sign-Off

- [x] All truths map to an `<automated>` verify or a Wave 0 dependency
- [x] Sampling continuity: quick run + gates after every task; no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING (❌) references
- [x] No watch-mode flags (`vitest run`, not `vitest`)
- [x] Feedback latency < 90s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-07-20 (derived from HIGH-confidence, source-grounded `16-RESEARCH.md`)
