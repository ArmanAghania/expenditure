---
phase: 14-signature-primitives
verified: 2026-07-20T21:15:00Z
status: human_needed
score: 24/24 must-haves verified
overrides_applied: 0
re_verification:
human_verification:
  - test: "Open /dev/almanac in a real browser (EN + FA/RTL), reduced-motion on and off"
    expected: "YearWheel renders radial geometry: 12 Persian-month spokes, income petals grow outward gold + spend petals inward turq, 4 season quadrants labeled بهار/تابستان/پاییز/زمستان, only the current Jalali month lit; RTL mirrors the wheel via angle-flip (labels/digits stay upright); reduced-motion snaps petals/rows/count-up to final state; LedgerTable + YearWheel figures render Persian digits with tabular right-alignment; the ink-line chart shows an ivory stroke with a single gold endpoint dot on a leaf hairline grid; wheel↔table toggle switches views"
    why_human: "jsdom cannot render/measure SVG geometry, fonts, GSAP motion, or chart pixels — perceptual/visual assertions only a human in a browser can confirm"
---

# Phase 14: Signature primitives Verification Report

**Phase Goal:** reusable almanac primitives — Masthead/StatFigure/LedgerTable/Stamp/Card-Button-Chip-Dialog set (UICO-01) + the `YearWheel` custom-SVG with a11y fallback (UICO-02) + the `@mui/x-charts` ink-line restyle (UICO-03). PRIMITIVES phase — reusable components + `/dev/almanac` demos, NO real screen re-skins.
**Verified:** 2026-07-20T21:15:00Z
**Status:** human_needed (all automated must-haves VERIFIED; 1 known real-browser visual pass pending)
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Ordinary Button = outlined/manuscript (leaf border, ivory text), NO gold fill | ✓ VERIFIED | `theme/index.ts` MuiButton `outlined` → `borderColor: leaf.main`, `color: text.primary`; contained/primary un-overridden = `primary.main = turq` fill; no gold variant defined (comment: "Gold-filled buttons are BANNED") |
| 2 | Emphasized Button = contained turq fill / ink text (primary) | ✓ VERIFIED | `primary: { main: turq, contrastText: ink }` (theme line 38); contained primary resolves to turq fill |
| 3 | Destructive confirm uses garnet confirm button inside a Dialog | ✓ VERIFIED | `DestructiveConfirmDialog.tsx` confirm Button `color="error" variant="contained"` inside `<Dialog><DialogActions>` |
| 4 | Card/Chip/Dialog on panel surface, leaf hairline, low radius, no heavy shadow | ✓ VERIFIED | MuiCard/MuiChip (outlined, leaf borderColor)/MuiDialogTitle overrides; MuiPaper border `1px solid leaf.main`, no shadow |
| 5 | StatFigure renders static formatMoney Decimal by default (countUp default false, D-04) | ✓ VERIFIED | `countUp = false` default; `useGSAP` early-returns `if (!countUp)`; renders `trueFigure = formatMoney(value,...)` |
| 6 | StatFigure count-up opt-in; reduced-motion forces final static figure | ✓ VERIFIED | count-up only runs when `countUp` true; `settle()` returns undefined under reduced-motion guard → `setExact()` lands final formatMoney string |
| 7 | Masthead = serif title + microLabel eyebrow/dateline + gold rule sweeping via draw() from logical start | ✓ VERIFIED | `Masthead.tsx` imports `draw`; `draw('.masthead-rule', { direction: theme.direction })`; microLabel eyebrow/dateline |
| 8 | Stamp = rotated (element not container) garnet-tinted microLabel callout keyed by tone | ✓ VERIFIED | `Stamp.tsx` rotation applied to Chip element; tone maps due/overdue/bounced → garnet |
| 9 | LedgerTable rows: right-aligned (logical-end) tabular figures + hairline (leaf) rules | ✓ VERIFIED | `LedgerTable.tsx` header `borderBottom 1px leaf`; LedgerRow `textAlign: end` + tabular-nums via formatMoney |
| 10 | Optional total row sits above a gold border-top (the one gold moment) | ✓ VERIFIED | totalRow `sx={{ borderTop: 1px solid gold.main }}` — border, not fill |
| 11 | microLabel headers; loading/empty/populated/total states distinct | ✓ VERIFIED | 4 code paths: `loading` → spinner, `rows.length===0` → empty heading/body, populated map, totalRow |
| 12 | Rows reveal via stagger(); reduced-motion → all rows visible | ✓ VERIFIED | `stagger('.ledger-row')` in useGSAP; guard renders final state |
| 13 | YearWheel = custom SVG with role=img + aria-label year summary | ✓ VERIFIED | `<svg role="img" aria-label={yearSummary}>`; fully code-generated |
| 14 | 12-row {income,spend,net} table ALWAYS in DOM (sr-only clip, never display:none) | ✓ VERIFIED | `CLIP_STYLE` (clipPath inset(50%)) applied only while wheel shows; table always rendered; grep found NO `display:none` |
| 15 | Visible wheel↔table toggle | ✓ VERIFIED | `<Button ... onClick={() => setView(wheel↔table)}>` |
| 16 | Income outward gold, spend inward turq, current month lit, 4 seasons labeled | ✓ VERIFIED | income polygon `fill=gold.main` outward, spend `fill=turq.main` inward; litIndex → gold; SEASONS_FA بهار/تابستان/پاییز/زمستان |
| 17 | net = subtractDecimals(income,spend) Decimal string; formatMoney + Persian digits; RTL angle-flip | ✓ VERIFIED | `subtractDecimals(income[i], spend[i])`; `fig()` via formatMoney + bdi; `spokeAngleDeg` flips sign under rtl (no scaleX group mirror) |
| 18 | Petals draw() on mount; reduced-motion → fully drawn; focusable spokes carry aria-label | ✓ VERIFIED | `draw('.yw-petal', {direction, stagger})`; spokes `tabIndex={0} aria-label={spokeAria(i)}` |
| 19 | SVG fully code-generated — never dangerouslySetInnerHTML | ✓ VERIFIED | grep found ZERO dangerouslySetInnerHTML in components/almanac/ |
| 20 | almanacChartSx produces leaf hairline grid + faint minimal axes (merge-safe sx) | ✓ VERIFIED | `chartsGridClasses.line` stroke=leaf; axisClasses line/tick/tickLabel styled; plain object |
| 21 | inkLineSeries = ivory ink stroke (NOT gold) + single gold endpoint via showMark:'end' | ✓ VERIFIED | `color: text.primary` (ivory), `showMark:'end'`, `mark.fillColor: gold.main` |
| 22 | Config reusable + demoed only — Trend.tsx / PredictedVsActualCard.tsx NOT edited (D-02) | ✓ VERIFIED | git log: Trend last touched Phase 10 (4af12d4/3e986a5), PredictedVsActual Phase 11 (5808894); zero phase-14 edits |
| 23 | Gallery demos every primitive incl. count-up + wheel↔table toggle + ink-line; barrel re-exports all; DEV-guarded/tree-shaken | ✓ VERIFIED | Gallery imports all 10 from barrel; `index.ts` exports all; Router `import.meta.env.DEV` + lazy; dist grep found NO gallery strings |
| 24 | No new npm dependency; full suite green + build exit 0 | ✓ VERIFIED | package.json/lock last changed Phase 13 (13-04); FE 606/606 pass; `npm run build` exit 0 |

**Score:** 24/24 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `frontend/src/theme/index.ts` | MuiButton/Card/Chip/Dialog overrides (D-14-01) | ✓ VERIFIED | outlined=leaf, no gold fill, primary=turq, MuiCard/Chip/DialogTitle present |
| `frontend/src/components/almanac/DestructiveConfirmDialog.tsx` | garnet destructive-confirm Dialog | ✓ VERIFIED | 69 lines, color="error" contained confirm |
| `frontend/src/components/almanac/StatFigure.tsx` | opt-in count-up headline figure | ✓ VERIFIED | 108 lines, countUp default false, formatMoney |
| `frontend/src/components/almanac/Masthead.tsx` | identity band + gold rule sweep | ✓ VERIFIED | draw('.masthead-rule') |
| `frontend/src/components/almanac/Stamp.tsx` | garnet rotated status callout | ✓ VERIFIED | tone→garnet, element rotation |
| `frontend/src/components/almanac/LedgerTable.tsx` | dense table + gold total + states | ✓ VERIFIED | 160 lines, 4 states, gold border-top |
| `frontend/src/components/almanac/LedgerRow.tsx` | right-aligned tabular row | ✓ VERIFIED | formatMoney, textAlign:end, bdi |
| `frontend/src/components/almanac/YearWheel.tsx` | custom SVG + a11y table (D-03) | ✓ VERIFIED | 329 lines, role=img, always-in-DOM table via clip |
| `frontend/src/components/almanac/charts/inkLine.ts` | almanacChartSx + inkLineSeries | ✓ VERIFIED | both exported, ivory stroke + gold endpoint |
| `frontend/src/components/almanac/charts/InkLineChart.tsx` | LineChart demo wrapper | ✓ VERIFIED | composes almanacChartSx + inkLineSeries |
| `frontend/src/components/almanac/index.ts` | barrel export of all primitives | ✓ VERIFIED | 10 named exports + types |
| `frontend/src/dev/almanac/AlmanacGallery.tsx` | demo per primitive | ✓ VERIFIED | imports all from barrel, demos incl. YearWheel toggle + InkLineChart |

### Key Link Verification

| From | To | Via | Status | Details |
|------|-----|-----|--------|---------|
| theme/index.ts | leaf.main / primary.main | MuiButton styleOverrides | ✓ WIRED | callback `({theme}) => ({borderColor: leaf.main})` |
| DestructiveConfirmDialog | Dialog + Button color=error | DialogActions confirm | ✓ WIRED | color="error" variant="contained" |
| StatFigure | settle + formatMoney | settle on display proxy | ✓ WIRED | `settle(Number(value), ...)`, true figure formatMoney |
| Masthead | draw | draw('.masthead-rule') | ✓ WIRED | present |
| LedgerTable | stagger | stagger('.ledger-row') | ✓ WIRED | present |
| LedgerTable | gold.main | total row borderTop | ✓ WIRED | `borderTop: 1px solid gold.main` |
| YearWheel | subtractDecimals | net per month | ✓ WIRED | `subtractDecimals(income[i], spend[i])` |
| YearWheel | sr-only table always in DOM | clip technique + role=img | ✓ WIRED | CLIP_STYLE, table unconditionally rendered |
| inkLine.ts | chartsGridClasses/axisClasses | sx class selectors | ✓ WIRED | both imported + used |
| inkLine.ts | gold.main | mark fillColor (endpoint) | ✓ WIRED | showMark:'end', fillColor: gold.main |
| AlmanacGallery | components/almanac barrel | import from ../../components/almanac | ✓ WIRED | single-surface barrel import |
| index.ts | each primitive module | re-export | ✓ WIRED | 10 `export ... from` |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Almanac primitive tests | `npm test -- src/components/almanac` | 52 passed (8 files) | ✓ PASS |
| Full FE suite | `npm test` | 606 passed (85 files) | ✓ PASS |
| Production build | `npm run build` | exit 0, built in 3.22s | ✓ PASS |
| Gallery tree-shaken from prod | grep dist/ for gallery strings | NONE found | ✓ PASS |
| D-02 screens untouched | git log Trend.tsx / PredictedVsActualCard.tsx | last edits Phase 10/11 | ✓ PASS |
| Zero new npm deps | git log package.json/lock | last change Phase 13 | ✓ PASS |
| No dangerouslySetInnerHTML | grep components/almanac | NONE found | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| UICO-01 | 14-01/02/03/06 | Masthead, StatFigure, LedgerTable/Row, Stamp, Card/Button/Chip/Dialog set | ✓ SATISFIED | All primitives + theme overrides + DestructiveConfirmDialog present, tested, demoed |
| UICO-02 | 14-04/06 | YearWheel radial Jalali + a11y tabular fallback | ✓ SATISFIED | Custom SVG, always-in-DOM table, toggle, subtractDecimals, RTL angle-flip |
| UICO-03 | 14-05/06 | @mui/x-charts ink-line restyle (config-only) | ✓ SATISFIED | almanacChartSx + inkLineSeries + InkLineChart; live screens untouched (D-02) |

### Decision Coverage (D-01..D-04)

| Decision | Status | Evidence |
|----------|--------|----------|
| D-01: primitives in `components/almanac/` (not features/shared) | ✓ HONORED | All 10 primitives + charts/ live under `frontend/src/components/almanac/` |
| D-02: ink-line config-only, no live-chart edits | ✓ HONORED | Trend.tsx/PredictedVsActualCard.tsx git-unchanged since Phases 10/11 |
| D-03: always-in-DOM a11y table via clip, role=img, toggle, focusable spokes | ✓ HONORED | CLIP_STYLE (not display:none), role=img, wheel↔table toggle, tabIndex spokes w/ aria-label |
| D-04: StatFigure count-up opt-in, default static | ✓ HONORED | `countUp = false` default; opt-in per instance; reduced-motion final state |

### Anti-Patterns Found

None. No TODO/FIXME/placeholder in phase files; no `dangerouslySetInnerHTML`; no `display:none` on the a11y table; no `scaleX(-1)` group mirror (RTL via angle-sign flip); no gold-filled buttons; no live-screen re-skins.

### Human Verification Required

#### 1. `/dev/almanac` real-browser visual pass (KNOWN, expected — not a failure)

**Test:** Open `/dev/almanac` in a real browser in EN and FA/RTL, with reduced-motion toggled both ways.
**Expected:** YearWheel radial geometry (12 spokes, income-outward gold / spend-inward turq petals, 4 season quadrants labeled بهار/تابستان/پاییز/زمستان, only the current Jalali month lit); RTL mirrors the wheel via angle-flip while labels/digits stay upright; reduced-motion snaps petals/rows/count-up to final state; LedgerTable + YearWheel figures show Persian-digit tabular right-alignment; the ink-line chart shows an ivory stroke with a single gold endpoint dot on a leaf hairline grid; the wheel↔table toggle switches views.
**Why human:** jsdom cannot render/measure SVG geometry, self-hosted fonts, GSAP motion, or chart pixels — these are perceptual assertions only a human in a browser can confirm.

### Gaps Summary

No automated gaps. All 24 must-haves across the 6 plans verify against the actual codebase: the 10 primitives exist, are substantive, are wired (barrel → gallery, motion helpers, theme tokens, subtractDecimals, x-charts classes), and data flows correctly (formatMoney Decimal strings, Persian digits, subtractDecimals net). The full FE suite is 606/606 green, the production build exits 0, the DEV gallery is tree-shaken from prod, zero npm dependencies were added, and the D-02 config-only boundary is git-confirmed (no live-screen re-skins). The single remaining item is the expected `/dev/almanac` real-browser visual pass, which is intrinsically a human check — hence status `human_needed` rather than `passed`.

---

_Verified: 2026-07-20T21:15:00Z_
_Verifier: Claude (gsd-verifier)_
