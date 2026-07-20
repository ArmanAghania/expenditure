---
phase: 16-forward-looking-screens
verified: 2026-07-21T22:00:00Z
status: human_needed
score: 10/10 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Real-browser visual pass of all 3 re-skinned screens (Goals, Spend forecast, Achievements) in LTR + RTL"
    expected: "Almanac surfaces (background.paper + leaf hairline, no grey.100); Goals turq draw-on-load bar + Reached Stamp + one aggregate money count-up hero; forecast predicted/actual neutral with delta-only color, gold border-top total row, KEPT almanac-restyled BarChart; Achievements gold-seal ring/glyph on EARNED badges only (no fill), neutral locked badges, one streak integer count-up; reduced-motion → final state; Persian digits + RTL-correct tabular figures"
    why_human: "Pixel / RTL-mirror / reduced-motion / Persian-tabular fidelity cannot be asserted in jsdom; mirrors the human-UAT items opened by Phases 13-15"
---

# Phase 16: Forward-looking Screens Verification Report

**Phase Goal:** Re-skin the three shipped forward-looking screens (Goals, Spend forecast, Achievements) into the almanac language (UISC-02) — frontend-only, composing shipped Phase-13/14/15 primitives, reusing v1.0 data hooks + i18n verbatim, zero new npm dependency, zero data-layer/endpoint/wire change.
**Verified:** 2026-07-21T22:00:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | UISC-02 delivered — all 3 screens on almanac surfaces (grey.100/Paper → background.paper + leaf) | ✓ VERIFIED | GoalCard.tsx:67 `background.paper` + `borderColor:"leaf.main"`, no `grey.100`; PredictedVsActualCard + SpendForecastPage on almanac surface; BadgeCard on almanac Card. `grep grey.100` finds nothing in the 3 dirs |
| 2 | D-01 forecast predicted/actual/delta table — delta the ONLY colored cell, gold border-top total via addDecimals (no Number() on money), no-prediction neutral, null→em-dash | ✓ VERIFIED | PredictedVsActualCard.tsx:8 imports `addDecimals`, line 135 sums with it; line 307 `borderTop: 1px solid gold.main`; delta-only color (lines 85-86); `noPrediction` neutral rows (270-294); null→em-dash (110,128); Number() used ONLY for bar-plot geometry (75, commented, not on table money) |
| 3 | D-02 BarChart KEPT + almanac-restyled (almanacBarChartSx, series off almanacBarSeries, inkLine NOT on bars) | ✓ VERIFIED | `grep -c BarChart` = 6 (≥1); line 168 `almanacBarChartSx(theme)`; series colors from `almanacBarSeries(theme).predicted/.actual` (183,191); `inkLineSeries` not imported |
| 4 | D-03 one count-up per screen — Goals one aggregate StatFigure MONEY hero; Achievements streak raw settle (not StatFigure, no formatMoney); forecast none | ✓ VERIFIED | `grep -c "<StatFigure" GoalsPage` = 1, countUp guarded (178); StreakHero.tsx:58 raw `settle(...)` on toPersianDigits proxy, no StatFigure/formatMoney; forecast has no count-up |
| 5 | D-04 gold-seal — earned BadgeCard gold ring + gold-tinted glyph, NO fill, NOT via Stamp; locked neutral (leaf/faint + LockOutlined); gold iff earned | ✓ VERIFIED | BadgeCard.tsx:91 `borderColor: earned ? gold.main : leaf.main`, glyph tint `color:"gold.main"` (114), no `bgcolor:gold`; Stamp not imported (comment-only refs); LockOutlined for locked (144) |
| 6 | Money/non-money discipline — no formatMoney under achievements; points/streak/% plain integers; goal money + forecast via decimalMath, no Number()/parseFloat on money | ✓ VERIFIED | `grep -rn formatMoney features/achievements/` → NONE; streak/points via toPersianDigits integers; goal % neutral (no formatMoney on pct); Number() only on chart geometry per comment |
| 7 | Zero new npm dependency | ✓ VERIFIED | `git diff --exit-code 7dcf52d -- frontend/package.json frontend/package-lock.json` → clean (exit 0, no changes) |
| 8 | No data-layer/endpoint/wire/AppBar/shell/Settings/auth/ledger changes | ✓ VERIFIED | `git diff --name-only 7dcf52d` for lib/api, backend, layout, settings, auth → NONE; all 28 changed files confined to goals/predictions/achievements/frontpage/almanac/i18n/decimalMath |
| 9 | Preserved behaviors — Goals reversible-delete + Undo (no DestructiveConfirmDialog); Achievements 5-state + opt-out precedence + non-punitive paused/locked; forecast read-only | ✓ VERIFIED | GoalsPage Snackbar+Undo re-create preserved, `grep DestructiveConfirmDialog goals/` → NONE; AchievementsPage.tsx:61 opt-out gate first (`gamification_enabled === false`); paused neutral; forecast no CTA/recompute |
| 10 | Only new i18n keys additive in predictions (series.delta, total; +executor series.category), en/fa parity | ✓ VERIFIED (with INFO) | predictions gained series.category + series.delta + total (3, not the 2 planned); goals gained totalSaved for the D-03 hero label. All additive, en/fa parity holds (parity test passes 3/3). See Anti-Patterns/INFO |

**Score:** 10/10 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `lib/money/decimalMath.ts` | addDecimals exported, no float | ✓ VERIFIED | `export function addDecimals` at :58, no Number()/parseFloat |
| `frontpage/LedgerBand.tsx` | imports addDecimals, no private copy | ✓ VERIFIED | import at :10, private def count = 0, used at :95 |
| `components/almanac/charts/almanacBar.ts` | almanacBarChartSx + series config | ✓ VERIFIED | exports almanacBarChartSx + almanacBarSeries |
| `components/almanac/index.ts` | barrel re-export | ✓ VERIFIED | :30 re-exports both |
| `i18n/en+fa/predictions.json` | series.delta + total | ✓ VERIFIED | present both locales, parity |
| `goals/GoalCard.tsx` | almanac surface + Stamp + turq bar + StalePriceBadge | ✓ VERIFIED | background.paper, Stamp (paid), turq.main bar, StalePriceBadge preserved, no Chip |
| `goals/GoalsPage.tsx` | Masthead + one aggregate StatFigure hero + addDecimals | ✓ VERIFIED | Masthead, 1 StatFigure, addDecimals sum |
| `goals/GoalsPage.test.tsx` | Undo + hero + reduced-motion | ✓ VERIFIED | tests pass |
| `predictions/PredictedVsActualCard.tsx` | ledger table + almanac BarChart | ✓ VERIFIED | almanacBarChartSx + addDecimals + BarChart |
| `predictions/SpendForecastPage.tsx` | Masthead + preserved state machine | ✓ VERIFIED | Masthead:76 |
| `achievements/StreakHero.tsx` | raw-settle count-up on plain integer | ✓ VERIFIED | settle, toPersianDigits, no StatFigure/formatMoney |
| `achievements/AchievementsPage.tsx` | Masthead + opt-out gate | ✓ VERIFIED | Masthead + gamification_enabled precedence |
| `achievements/BadgeCard.tsx` | gold ring/glyph, no fill, no Stamp | ✓ VERIFIED | gold.main ring+glyph conditional on earned |
| `achievements/BadgeGallery.tsx` | grid + earned-first sort + stagger | ✓ VERIFIED | stagger + explicit earned-first sort |

### Key Link Verification

| From | To | Via | Status |
|------|----|----|--------|
| LedgerBand.tsx | decimalMath.ts | import addDecimals | ✓ WIRED |
| almanac/index.ts | charts/almanacBar.ts | barrel re-export | ✓ WIRED |
| GoalsPage.tsx | decimalMath.ts | addDecimals aggregate sum | ✓ WIRED |
| GoalCard.tsx | components/almanac | Stamp import | ✓ WIRED |
| PredictedVsActualCard.tsx | charts/almanacBar.ts | almanacBarChartSx applied | ✓ WIRED |
| PredictedVsActualCard.tsx | decimalMath.ts | addDecimals gold total | ✓ WIRED |
| StreakHero.tsx | src/motion | settle on integer proxy | ✓ WIRED |
| AchievementsPage.tsx | opt-out | gamification_enabled gate first | ✓ WIRED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Phase-16 test slice (goals/predictions/achievements + decimalMath + parity + almanacBar) | `vitest run` in docker | 14 files / 73 tests passed | ✓ PASS |
| Type-check | `tsc --noEmit` in docker | no errors (exit 0) | ✓ PASS |
| Zero-dep guard | `git diff --exit-code 7dcf52d -- package.json package-lock.json` | clean | ✓ PASS |
| en/fa predictions parity | parity test | 3/3 pass | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| UISC-02 | 16-01..16-05 | Goals, Spend forecast, Achievements re-skinned in almanac language | ✓ SATISFIED (pending human visual) | All 3 screens on almanac surfaces with D-01..D-04 forks realized; code-level truths verified, tests green. Final pixel/RTL fidelity is the human_needed item |

### Anti-Patterns Found

| File | Pattern | Severity | Impact |
|------|---------|----------|--------|
| predictions.json | 3rd new key `series.category` beyond the 2 planned (series.delta, total) | ℹ️ Info | Benign additive column-header key for the D-01 ledger table; en/fa parity holds; not a scope/wire change |
| goals.json | new key `goals:totalSaved` (truth #10 said "only additive in predictions") | ℹ️ Info | Required label for the in-plan D-03 aggregate money hero; additive, en/fa parity holds; benign realization, not a gap |

No stubs, TODOs, placeholder returns, or unwired artifacts found. Number()/parseFloat appear only on non-money chart geometry (documented, allowed) and the money-free `percent.ts` path — never on money strings.

### Human Verification Required

**1. Real-browser visual pass of all 3 re-skinned screens (LTR + RTL)**

- **Test:** Open Goals, Spend forecast, and Achievements in both LTR and RTL.
- **Expected:** Almanac surfaces (background.paper + leaf hairline, no grey.100); Goals turq draw-on-load bar + "Reached" Stamp + single aggregate money count-up hero; forecast predicted/actual neutral with delta-only color, gold border-top total row, and the KEPT almanac-restyled BarChart alongside the table; Achievements gold-seal ring/glyph on EARNED badges only (no gold fill), neutral locked badges with LockOutlined, one streak-integer count-up; reduced-motion → final state on all; Persian digits + RTL-correct tabular figures.
- **Why human:** Pixel / RTL-mirror / reduced-motion / Persian-tabular fidelity cannot be asserted in jsdom. Mirrors the human-UAT items opened by Phases 13-15.

### Gaps Summary

No blocking gaps. Every load-bearing code truth (UISC-02 surfaces, D-01 delta-only table + decimal-exact gold total, D-02 kept restyled BarChart, D-03 one count-up per screen, D-04 gold-seal, money/non-money discipline, zero-dep, scope discipline, preserved behaviors, i18n parity) is VERIFIED against source with passing tests and a clean tsc. Two additive, parity-holding i18n keys (`predictions:series.category`, `goals:totalSaved`) exceed the literal "2 keys in predictions only" wording of the plan — both are benign realizations required by the in-plan ledger header and D-03 hero, not scope violations. The only outstanding item is the real-browser visual/RTL/reduced-motion pass, which jsdom cannot assert — hence status `human_needed`, consistent with Phases 13-15.

---

_Verified: 2026-07-21T22:00:00Z_
_Verifier: Claude (gsd-verifier)_
