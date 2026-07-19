# Phase 14: Signature primitives - Research

**Researched:** 2026-07-19
**Domain:** Frontend design-system primitives — MUI theming/composition, `@mui/x-charts@9.10.0` styling, custom-SVG radial chart + radial-chart a11y
**Confidence:** HIGH (the two hard pieces — ink-line API + YearWheel geometry/a11y — are verified against installed-version docs and the ui-ux-pro-max chart guidance)

## Summary

Phase 14 builds ~9 reusable presentational almanac primitives ON TOP OF the shipped, verified Phase-13 foundation (theme tokens, 5 typography variants, `src/motion/` GSAP helpers, `/dev/almanac` gallery). Nothing about the foundation is re-derived — the primitives consume `createAppTheme` tokens + `settle`/`draw`/`stagger` (each with a call-time `prefersReducedMotion()` guard) and are demoed in the DEV-only gallery. **No real screen is re-skinned this phase** (Dashboard = Ph15+). **Zero new npm dependencies** — verified feasible for all three requirements.

The research budget went to the two genuinely-uncertain pieces. (1) **The ink-line chart treatment is fully expressible with the installed `@mui/x-charts@9.10.0` public API** — the "gold endpoint" is `showMark: 'end'` + `mark: { fillColor }` on the latest series, the hairline grid is `grid={{ horizontal: true }}` + `sx` targeting `chartsGridClasses.line`, minimal axes via `axisClasses.*` selectors, and series color via the existing `series[].color` prop. This is the same `sx`-class-selector idiom `Trend.tsx` already uses (`lineClasses.line`), so the reusable config composes cleanly. (2) **The `YearWheel` must be a custom SVG** — `usePolarGeometry` exists in v9 but returns `null` outside a `RadarChart` parent, and `RadarChart` cannot express the bidirectional outward-income/inward-spend petals, season quarters, or lit current-month. Pure inline trig + SVG is the correct, dependency-free path, and it keeps the mandatory radial a11y fallback fully under our control.

The remaining primitives (Masthead / StatFigure / LedgerTable / Stamp / Card / Button / Chip / Dialog) are MUI-theming-plus-composition over the shipped tokens — low uncertainty. The one finalized decision (D-14-01: outlined-manuscript default Button / `turq` contained primary / garnet destructive; gold-filled buttons BANNED) is already locked in the UI-SPEC.

**Primary recommendation:** Build the primitives in `frontend/src/components/almanac/` (per locked D-01), colocated `*.test.tsx` + a `/dev/almanac` demo each. Ship the ink-line treatment as a **reusable `almanacChartSx(theme)` + `inkLineSeries()` helper (+ optional `<InkLineChart>` wrapper) demoed in the gallery ONLY — do NOT edit `Trend.tsx`/`PredictedVsActualCard` this phase** (per locked D-02). Build `YearWheel` as custom SVG with an always-in-DOM sr-only `<table>` + `role="img"` + focusable spokes + a visible toggle (per locked D-03).

> **IMPORTANT DOC CONFLICT (planner must resolve — flagged in Open Questions Q1/Q2):** The locked `14-CONTEXT.md` decisions and the `14-UI-SPEC.md` disagree on two points. CONTEXT is the authority (runtime note: D-01..D-04 are LOCKED). This research follows CONTEXT.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01: New dedicated directory `frontend/src/components/almanac/`** (a peer of `theme/` and `motion/`), holding the ~9 primitives as **generic, data-agnostic PRESENTATIONAL components** with clean props — e.g. `<LedgerTable columns rows totalRow?/>`, `<StatFigure value label delta?/>`, `<Masthead title rule?/>`, `<Stamp status label/>`, `<YearWheel income[12] spend[12] currentMonth/>`, plus the almanac-styled `Card`/`Button`/`Chip`/`Dialog` (thin theme-driven wrappers or re-exports where MUI theming already covers them). Each primitive gets a colocated unit test (RTL + Persian-digit + reduced-motion where relevant, mirroring Phase-13's pattern) and a `/dev/almanac` demo.
- **D-02: Ship the ink-line restyle as a REUSABLE chart config/wrapper + `/dev/almanac` demo ONLY — do NOT touch the live chart-bearing screen components this phase.** Deliver the "ink-line" treatment (gold endpoint, hairline grid, almanac series colors) as a **shared x-charts theme/config + an `<InkLineChart>`-style wrapper or slot props** that `Trend.tsx`/`PredictedVsActualCard`/forecast **adopt in Phase 15+**. Reuse the existing chart **data paths** — no new chart dependency, no data-shape change.
- **D-03: The 12×{income, spend, net} `<table>` is ALWAYS rendered in the DOM** (visually-hidden via an sr-only technique when the wheel is shown); the **SVG carries `role="img"` + an `aria-label` summary**; a **visible wheel↔table toggle** lets any user switch to the tabular view; per-spoke values are surfaced via **keyboard-focusable spoke elements with `aria-label`** (income/spend/net for that Jalali month). Table figures use `formatMoney` (Decimal) + Persian digits + tabular-nums; mirrors correctly under RTL; season labels بهار/تابستان/پاییز/زمستان.
- **D-04: The `settle` count-up is OPT-IN per StatFigure instance** via a prop (e.g. `countUp`/`animate`, **default `false` → static render**). The `settle` helper's `prefersReducedMotion()` guard still forces final-state statically when reduced motion is requested, regardless of the prop. The animated value is a display-only numeric proxy; the true figure stays a `formatMoney` Decimal string.

### Claude's Discretion
- Exact prop names/signatures, the internal SVG geometry math for the YearWheel (angles, petal paths, season quadrants), the shared x-charts theme object shape, and the `/dev/almanac` gallery layout for the new primitive demos — within the locked UI-SPEC contract.
- Whether almanac `Card`/`Button`/`Chip`/`Dialog` are new thin wrappers vs documented usages of the already-themed MUI components (executor picks the lightest approach that delivers the UI-SPEC treatment; the Button variant rules from D-14-01 in the UI-SPEC are locked either way).

### Deferred Ideas (OUT OF SCOPE)
- Wiring the YearWheel / ink-line charts to live data + into real screens → Phase 15+.
- Real per-screen product copy → Phases 15–18.
- Restyling `Trend.tsx`/`PredictedVsActualCard`/forecast in place → deferred to the screens' re-skin phases (they adopt the shared ink-line config then).
- Light "ivory paper" theme variant → v1.1 stretch, out of scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **UICO-01** | Shared primitives restyled to almanac language — Masthead, StatFigure (serif headline + opt-in count-up), LedgerTable/LedgerRow, Stamp, Card/Button/Chip/Dialog set. | §Component Contracts (Masthead/StatFigure/LedgerTable/Stamp), §Card/Button/Chip/Dialog Theme Overrides, §Motion Mapping, §Standard Stack. All consume shipped tokens + motion helpers; Button = D-14-01. |
| **UICO-02** | Reusable `YearWheel` (radial Jalali income/spend, current-month lit) + accessible tabular/aria fallback, correct RTL/Persian-digit rendering. | §YearWheel: Custom-SVG geometry recipe, §YearWheel a11y pattern (D-03), §Radial-chart a11y (ui-ux-pro-max grade), §Pitfall 2/3/4 (SVG focus, radial `draw()`, RTL mirroring). `subtractDecimals` for net. |
| **UICO-03** | `@mui/x-charts` trend/forecast charts restyled to "ink-line" (gold endpoint, hairline grid), reusing existing data paths. | §Ink-line chart recipe (VERIFIED API), §Reusable ink-line helper shape (D-02: config+demo only). Compatible with existing `LineChart`/`BarChart` usage in `Trend.tsx`/`PredictedVsActualCard`. |
</phase_requirements>

## Project Constraints (from CLAUDE.md + REQUIREMENTS §Constraints)

- **Money:** every figure via `formatMoney(value, currency, locale)` on Decimal **strings** — never `Number()`/`parseFloat()` for display. `Number()` allowed ONLY for plot geometry. Points/streaks/percentages are NEVER money-formatted.
- **Dates:** Jalali↔Gregorian conversion only at the display boundary via `lib/date/apiDate.ts` + `dateAdapter.ts`; Persian digits via `toPersianDigits`.
- **RTL parity:** logical props only (`ms`/`me`, `paddingInline`, `borderInline*`, `theme.direction`) — never hardcoded `left`/`right`/`row-reverse`. Wrap inline numeral runs in `<bdi>`.
- **`prefers-reduced-motion` honored** on every animated surface (helpers already no-op to final state at call time).
- **Radial charts ship a tabular/aria fallback** (REQUIREMENTS §Constraints, line 9).
- **Zero new npm dependency** this phase (milestone constraint). If a new dep seems unavoidable → RAISE as a deviation, do not assume.
- Wire is snake_case (MEMORY): DRF returns snake_case, no camelize renderer — irrelevant this phase (presentational, no API), but FE lookup keys must match wire when Ph15 wires data.
- Verify each `@mui/icons-material` glyph's export name in-container before import (project idiom).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Almanac primitives (Masthead/StatFigure/LedgerTable/Stamp) | Browser / Client (presentational React) | — | Pure presentational components; data arrives via props from Ph15+ screens. No server/API involvement. |
| Card/Button/Chip/Dialog restyle | Browser (MUI `theme.components` overrides) | — | Theme-level styling in `createAppTheme`; renders client-side. |
| `YearWheel` SVG + geometry | Browser (custom SVG + inline trig) | — | Client-side render; input is `income[12]`/`spend[12]`/`currentMonth` props. No polar-chart server dependency. |
| YearWheel a11y table + toggle | Browser (DOM/ARIA) | — | Accessibility tree is client-rendered; sr-only table always in DOM. |
| Ink-line chart config | Browser (`@mui/x-charts` `sx`/props) | — | Styling layer over client-rendered SVG charts; reuses existing client data-fetch hooks (not touched this phase). |
| Motion (settle/draw/stagger) | Browser (GSAP, `useGSAP`) | — | Client-only animation; `prefersReducedMotion()` reads `matchMedia` at call time. |

**Everything in Phase 14 lives in the browser/client tier.** No backend, API, DB, or SSR involvement — the app is a Vite SPA. The plan-checker should reject any task that introduces server-side work.

## Standard Stack

### Core (all already installed — verified in `frontend/package.json`)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@mui/material` | 9.2.0 | Component library + `createAppTheme` `components` overrides | Inherited since Phase 2; re-platform off MUI is out of scope |
| `@mui/x-charts` | ^9.10.0 (registry latest = 9.10.0 [VERIFIED: npm view @mui/x-charts version]) | `LineChart` + `BarChart` ink-line restyle; MIT community tier | Only chart lib; reused, not upgraded |
| `gsap` | 3.15.0 | Animation runtime under `src/motion/` helpers | Shipped Phase 13 |
| `@gsap/react` | 2.1.2 | `useGSAP` scoped-context hook | Shipped Phase 13 |
| `@emotion/*` + `@mui/stylis-plugin-rtl` | 11.x / 9.1.1 | RTL mirroring (untouched — primitives mirror for free) | Shipped |
| React | ^19.0.0 | — | — |

### Supporting (already present in repo — reuse, do not re-implement)
| Module | Purpose | When to Use |
|--------|---------|-------------|
| `src/theme/index.ts` (`createAppTheme`) | Tokens + 5 variants + `components` overrides | Extend the `components` slot for Card/Button/Chip/Dialog |
| `src/theme/tokens.ts` | Raw hexes (`gold`/`turq`/`grow`/`garnet`/`leaf`/`ivory`/`faint`) | Never hardcode a hex — bind to `theme.palette.*` |
| `src/motion/` (`settle`/`draw`/`stagger`/`prefersReducedMotion`/`useGSAP`) | All primitive motion | StatFigure count-up, Masthead sweep, ledger stagger, YearWheel petals |
| `lib/money/formatMoney.ts` — `formatMoney(value, currency, locale)` | Every displayed figure | StatFigure/LedgerRow/YearWheel/chart tooltips. `CurrencyCode = IRR\|USD\|EUR\|XAU` |
| `lib/date/persianDigits.ts` — `toPersianDigits` / `toEnglishDigits` | Persian numerals | YearWheel labels, count-up display proxy |
| `lib/date/apiDate.ts` + `dateAdapter.ts` | Jalali month mapping / calendar config | YearWheel month + season derivation |
| `features/assets/decimalMath.ts` — `subtractDecimals(a,b)`, `absDecimal`, `isZeroDecimal` | Decimal arithmetic on strings | **YearWheel `net = income − spend` per month** (no `Number()` for display) [VERIFIED: grep decimalMath.ts:35] |
| `features/locale/LocaleProvider` — `useLocale()` | `locale`/`setLocale`, drives `theme.direction` | Every primitive + demo |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Custom-SVG YearWheel | `@mui/x-charts` `RadarChart` + `usePolarGeometry` | REJECTED: RadarChart is single-direction; can't do bidirectional petals/season quarters/lit-month. `usePolarGeometry` returns `null` outside a RadarChart parent (verified) — useless for standalone SVG. Custom SVG = zero dep + full a11y control. |
| Reusable ink-line helper + demo (D-02) | Editing `Trend.tsx`/`PredictedVsActualCard` in place (as `14-UI-SPEC.md` §Scope literally says) | REJECTED per locked D-02 — in-place edit is a screen re-skin (forbidden this phase) + forces re-testing those screens. See Q2. |
| New primitives dir `components/almanac/` (D-01) | `features/shared/almanac/` (as `14-UI-SPEC.md` says) | Follow D-01 (`components/almanac/`) — CONTEXT is the locked authority. See Q1. |

**Installation:** none — `npm install` adds nothing this phase. [VERIFIED: package.json already lists all deps]

**Version verification:** `@mui/x-charts` registry latest is `9.10.0`, satisfying the installed `^9.10.0` range [VERIFIED: `npm view @mui/x-charts version` → 9.10.0, 2026-07-19]. `node_modules` is not on the host (Docker-in-container build per MEMORY) so all API claims below are verified against the mui-x master docs via Context7/ctx7, cross-checked with the current mui.com styling docs.

## Architecture Patterns

### System Architecture Diagram

```
                    Phase-13 FOUNDATION (shipped, consumed — not modified)
   ┌──────────────────────────────────────────────────────────────────────┐
   │  createAppTheme(direction) ──► palette tokens (gold/turq/grow/garnet/  │
   │  ivory/muted/faint/leaf) + 5 type variants + shape + components base   │
   │  src/motion/  ──► settle | draw | stagger  (each: prefersReducedMotion │
   │                    guard @ CALL TIME → final-state snap)               │
   │  lib/money/formatMoney · lib/date/persianDigits · apiDate/dateAdapter  │
   └───────────────┬──────────────────────────────────────────────────────┘
                   │ consume (props in; tokens/helpers referenced)
                   ▼
   ┌──────────── NEW: frontend/src/components/almanac/ (D-01) ──────────────┐
   │                                                                        │
   │  UICO-01  Masthead · StatFigure · LedgerTable/LedgerRow · Stamp        │
   │           + Card/Button/Chip/Dialog  (theme.components overrides)      │
   │              props ─►  render tokens + variants + motion               │
   │                                                                        │
   │  UICO-02  YearWheel  ── income[12], spend[12], currentMonth ─►         │
   │              ┌── <svg role=img aria-label> 12 rotated <g> petals ──┐   │
   │              │      (outward gold / inward turq, seasons, lit)      │   │
   │              └── ALWAYS-in-DOM sr-only <table> 12×{inc,spend,net} ──┘   │
   │                     + visible wheel↔table toggle                       │
   │                                                                        │
   │  UICO-03  almanacChartSx(theme) + inkLineSeries() [+ <InkLineChart>]   │
   │              reusable config ONLY — NOT wired into live charts (D-02)  │
   └───────────────┬────────────────────────────────────────┬─────────────┘
                   │ each primitive: colocated *.test.tsx    │ demoed in
                   ▼ (RTL + Persian digit + reduced-motion)  ▼
        vitest / jsdom / RTL              frontend/src/dev/almanac/AlmanacGallery.tsx
        (Phase-13 test pattern)           (DEV-guarded, tree-shaken — EXTEND per primitive)

   Phase 15+ (NOT this phase): real screens compose these primitives + adopt
   almanacChartSx into Trend.tsx / PredictedVsActualCard with LIVE data.
```

### Recommended Project Structure
```
frontend/src/components/almanac/          # NEW (D-01) — the v1.1 design-system component home
├── Masthead.tsx            Masthead.test.tsx
├── StatFigure.tsx          StatFigure.test.tsx
├── LedgerTable.tsx         LedgerTable.test.tsx      # + LedgerRow (same file or sibling)
├── Stamp.tsx               Stamp.test.tsx
├── YearWheel.tsx           YearWheel.test.tsx        # custom SVG + sr-only table + toggle
├── charts/
│   ├── inkLine.ts          inkLine.test.ts           # almanacChartSx(theme) + inkLineSeries()
│   └── InkLineChart.tsx    InkLineChart.test.tsx     # optional thin wrapper (Claude's discretion)
├── AlmanacButton.tsx? / index.ts                     # Card/Button/Chip/Dialog: prefer theme.components
└── index.ts                                          # barrel export
frontend/src/theme/index.ts               # EXTEND components: MuiButton/MuiCard(MuiPaper)/MuiChip/MuiDialog
frontend/src/dev/almanac/AlmanacGallery.tsx           # EXTEND with a demo section per primitive
```

### Pattern 1: Ink-line chart — the gold-endpoint + hairline-grid recipe (UICO-03)
**What:** A reusable style config that gives `@mui/x-charts` `LineChart`/`BarChart` the almanac look: restrained ink stroke, `leaf` hairline grid, minimal axes, and a single `gold` marker at the latest point. **Composes via the SAME `sx`-class-selector idiom `Trend.tsx` already uses** (`lineClasses.line`), so when Ph15 screens adopt it the ink-line `sx` **merges with** the existing approx-dash `sx` rather than replacing it.

```typescript
// Source: mui-x docs (Context7 /mui/mui-x) — VERIFIED against 9.10.0 API
// components/almanac/charts/inkLine.ts
import { chartsGridClasses } from "@mui/x-charts/ChartsGrid";
import { axisClasses } from "@mui/x-charts/ChartsAxis";
import type { Theme } from "@mui/material/styles";

// Shared sx for BOTH LineChart and BarChart (grid + axis class names are common).
export const almanacChartSx = (theme: Theme) => ({
  // Hairline grid — replaces default Material grid weight. Enable with grid={{horizontal:true}}.
  [`& .${chartsGridClasses.line}`]: {
    stroke: theme.palette.leaf.main,          // rgba(227,192,106,.22)
    strokeWidth: 1,
  },
  // Minimal axes — thin faint spine, no heavy ticks.
  [`& .${axisClasses.line}`]: { stroke: theme.palette.leaf.main },
  [`& .${axisClasses.tick}`]: { stroke: theme.palette.text.disabled }, // faint
  [`& .${axisClasses.tickLabel}`]: {
    fontFamily: '"JetBrains Mono","Vazirmatn Variable",monospace', // microLabel treatment
    fontSize: 12,
    fill: theme.palette.text.secondary,
  },
});

// Line-series decorator: restrained ivory/muted ink stroke + the ONE gold endpoint dot.
// showMark:'end' renders a mark ONLY at the last non-null point of the series (verified API).
export const inkLineSeries = (theme: Theme) => ({
  color: theme.palette.text.primary,          // ivory ink stroke (NOT gold; gold is endpoint only)
  showMark: "end" as const,
  mark: { shape: "circle" as const, fillColor: theme.palette.gold.main, strokeColor: theme.palette.gold.main },
});
// Usage (in the gallery demo THIS phase; in Trend.tsx only in Ph15):
//   <LineChart grid={{ horizontal: true }} sx={almanacChartSx(theme)}
//     series={[{ id:"exact", data, ...inkLineSeries(theme) },
//              { id:"approx", data, color: theme.palette.text.secondary, showMark:false }]} />
// BarChart: predicted color = text.disabled (faint), actual = turq.main; same grid + almanacChartSx.
```

**When to use:** the `/dev/almanac` demo section for UICO-03 (this phase). Screens adopt it Ph15+.

### Pattern 2: Custom-SVG YearWheel geometry (UICO-02)
**What:** 12 month spokes on a circle; income petals grow **outward** (gold) and spend petals grow **inward** (turq) from a baseline ring; 4 season quadrants; current month lit. Pure inline trig, no chart lib.

```typescript
// Source: standard polar SVG math (training) [ASSUMED math, standard trig] — no library needed
const R0 = 90;                 // baseline ring radius (px)
const MAX_PETAL = 70;          // px a full-magnitude petal spans from the ring
// Normalize across BOTH series so outward/inward lengths are comparable:
const maxVal = Math.max(...income.map(Number), ...spend.map(Number)); // Number() = GEOMETRY ONLY
const petalLen = (v: string) => (maxVal === 0 ? 0 : (Number(v) / maxVal) * MAX_PETAL);

// Spoke i angle: start at top (فروردین), 30° apart. Flip sign under RTL so months read
// counter-clockwise (Q4 §Pitfall 4). angleDir = direction === "rtl" ? -1 : 1.
const angleFor = (i: number) => (-90 + angleDir * i * 30) * (Math.PI / 180);

// KEY INSIGHT for reduced-motion draw(): render each petal in a rotated <g> with the petal
// drawn along local +x (outward) / −x (inward), transform-origin at the ring point, THEN
// rotate the <g> to the spoke angle. In that local frame draw()'s scaleX-grow is the correct
// radial "grow from the ring" animation (see Pitfall 3). Reduced motion → petals static/full.
```
- Season quarters: 4 arcs of 90° (3 months each), dividers = `leaf` hairlines. Labels بهار (1–3)/تابستان (4–6)/پاییز (7–9)/زمستان (10–12) in `faint` `microLabel`.
- Current month: raised opacity/subtle glow on its two petals + spoke label — the only "hot" spoke.
- Month names: derive from `react-date-object` `persian_fa`/`gregorian_en` locale month arrays (already a dep, no new one) OR a small local `microLabel` constant — executor's discretion; document the `currentMonth` 0-based vs 1-based convention.
- `net = subtractDecimals(income[i], spend[i])` — Decimal string, never `Number()` for display.

### Anti-Patterns to Avoid
- **Editing `Trend.tsx`/`PredictedVsActualCard` this phase** — violates locked D-02 (screen re-skin). Ship config + gallery demo only.
- **Hardcoding a hex** — every color binds to `theme.palette.*` (tokens already exist; anti-cliché "no new hex").
- **Gold-filled buttons / gold on chart series fills** — gold is on its reserved-for list only (identity), never a fill. `primary` (turq) is the emphasized-button fill (D-14-01).
- **`display:none` on the sr-only table** — removes it from the accessibility tree. Use the clip/visually-hidden technique so screen readers always reach it (D-03).
- **`scaleX(-1)` on the whole YearWheel SVG for RTL** — mirrors digits/labels/text too. Mirror via angle-sign flip + mirrored label anchoring, keep text upright.
- **`Number()`/`parseFloat()` on a money figure for display** — plot/geometry only; display always through `formatMoney`/`subtractDecimals`.
- **Count-up on every figure** — `settle` is the hero figure only; D-04 makes StatFigure count-up opt-in (default OFF).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Chart gold endpoint marker | Custom overlay `<circle>` positioned by hand | `showMark: 'end'` + `mark: { fillColor }` | Native, tracks the last point automatically, no manual coordinate math [VERIFIED: mui-x docs] |
| Hairline chart grid | Absolutely-positioned divs behind the chart | `grid={{ horizontal: true }}` + `sx` on `chartsGridClasses.line` | Aligns to axis scale automatically |
| Decimal subtraction for net | `Number(a) - Number(b)` | `subtractDecimals(income, spend)` | Money precision; float subtraction breaks the Decimal contract [VERIFIED: decimalMath.ts:35] |
| Persian numerals | Manual digit map | `toPersianDigits` / `formatMoney(…, 'fa')` | Single source of truth, tested |
| RTL mirroring of layout | `row-reverse`/left-right swaps | Logical props + `theme.direction` (emotion/stylis-rtl auto-mirrors) | Whole almanac mirrors for free through untouched `emotionCache` |
| Reduced-motion gating | `matchMedia` checks in each component | The `settle`/`draw`/`stagger` guard (already call-time) | Uniform, tested; runtime toggle honored |
| Radial petal draw-in | New GSAP tween code | `draw()` on a rotated `<g>` (see Pattern 2) | Reuses shipped helper; keeps the reduced-motion guard (see Pitfall 3 for the one caveat) |

**Key insight:** In this domain the ecosystem (installed `@mui/x-charts` + the shipped foundation) already covers every "custom" temptation. The single genuinely-custom artifact is the YearWheel SVG geometry — and even that reuses `draw()`, `subtractDecimals`, `formatMoney`, and `toPersianDigits`.

## Common Pitfalls

### Pitfall 1: The ink-line `sx` clobbering the existing chart `sx` when Ph15 adopts it
**What goes wrong:** `Trend.tsx` already has an `sx` targeting `lineClasses.line[data-series-id="approx"]` (dashed approx segment) + `ChartsReferenceLine`s (y=0, exact_from boundary). A naive spread of `almanacChartSx` could drop these.
**Why it happens:** `sx` objects merge shallowly per selector key.
**How to avoid:** Design `almanacChartSx` as a plain object the screen spreads ALONGSIDE its existing selectors (`sx={{ ...almanacChartSx(theme), [\`& .\${lineClasses.line}[data-series-id="approx"]\`]: {...} }}`). Keep the approx dash + reference lines. THIS phase this is only demonstrated in the gallery, but document the merge contract so Ph15 doesn't regress the accuracy-honesty treatment.
**Warning signs:** approx segment renders solid; y=0 / exact_from lines vanish; colorblind distinction lost.

### Pitfall 2: SVG sub-element focus is browser-inconsistent
**What goes wrong:** `tabindex` on SVG `<g>`/`<path>` elements does not reliably receive keyboard focus historically (Safari especially) and focus rings aren't drawn by default.
**Why it happens:** SVG focus support lagged HTML.
**How to avoid:** Per D-03, make each spoke a real focusable element with explicit `tabIndex={0}` + `role="img"` + `aria-label`, AND add a visible `:focus-visible` outline manually. **Belt-and-suspenders:** the always-in-DOM sr-only `<table>` is the robust keyboard/screen-reader path; focusable spokes are the enhancement. This is exactly what D-03 mandates — don't rely on spoke focus alone.
**Warning signs:** Tab skips the wheel; no visible focus indicator; VoiceOver/NVDA can't reach per-month values (the table must catch this).

### Pitfall 3: `draw()` animates scaleX only — not a native radial "grow from the ring"
**What goes wrong:** The shipped `draw()` does `scaleX 0→1` from a `left/right center` origin (built for horizontal underlines). Applied to a radial petal it would grow horizontally in screen space, not along the spoke.
**Why it happens:** `draw()` was designed for the Masthead/section underline sweep.
**How to avoid:** Render each petal in a rotated `<g transform="rotate(θ)">` with the petal shape drawn along local +x/−x and `transformOrigin` at the ring point; then `draw()`'s scaleX IS a correct "grow along the spoke" in the petal's local frame (Pattern 2). If a uniform scale reads better, call `gsap` directly guarded by the exported `prefersReducedMotion()` — reusing the guard, not new motion policy. Either way: reduced-motion → petals render fully drawn, static (identical information). The UI-SPEC motion table explicitly maps YearWheel petals → `draw` (small stagger ~0.03s).
**Warning signs:** petals stretch sideways on mount; petals animate but ignore reduced-motion.

### Pitfall 4: RTL for a radial chart is not automatic
**What goes wrong:** Emotion/stylis-rtl mirrors CSS box layout, but an SVG `<circle>`/`<path>` coordinate system is NOT auto-mirrored — the month order could read clockwise in `fa` when it should read counter-clockwise.
**Why it happens:** SVG geometry is direction-neutral; only the surrounding labels/legend/table mirror via CSS.
**How to avoid:** Flip the spoke angle sign on `theme.direction === "rtl"` (Pattern 2, `angleDir`) so months progress in the reading direction; keep label text upright (don't `scaleX(-1)` the group). Verify فروردین→اسفند reads correctly in both locales. The tabular fallback mirrors via normal CSS logical props.
**Warning signs:** month sequence reversed vs the season labels; digits appear mirrored (means you scaleX-flipped the group).

### Pitfall 5: `showMark: 'end'` marking a null-tailed series / the wrong series
**What goes wrong:** `Trend.tsx` splits data into `exact` + `approx` series with `connectNulls:false`; `showMark:'end'` marks the last non-null point of whichever series it's on.
**Why it happens:** the gold endpoint must land on the latest EXACT point, not the approx tail.
**How to avoid:** Put `showMark:'end'` + gold `mark` on the `exact` series (its last point is the newest); keep `approx` `showMark:false`. Document this in the `inkLineSeries` helper/demo so Ph15 applies it to the right series. (Gallery demo can use a single clean series to show the endpoint clearly.)
**Warning signs:** gold dot on an approximate/older point, or no dot (marked an all-null tail).

### Pitfall 6: Persian digits + `tabular-nums` in the YearWheel table
**What goes wrong:** JetBrains Mono has no Persian glyphs; raw Persian digits fall back and can lose tabular alignment.
**Why it happens:** figure font stack must be `"JetBrains Mono","Vazirmatn Variable",monospace` with `tabular-nums` (already the `.figure`/`microLabel` treatment).
**How to avoid:** route every table figure through `formatMoney(…, locale)` and render on the `.figure` class / `microLabel` variant (Vazirmatn's tabular numerals catch the `fa` fallback). Wrap inline numerals in `<bdi>`.
**Warning signs:** misaligned columns in `fa`; Latin digits showing in a Persian view.

## Code Examples

### StatFigure opt-in count-up (D-04) — pattern
```typescript
// Source: shipped src/motion/settle.ts + AlmanacGallery.tsx:72-104 (verified in-repo)
// countUp defaults false → static formatMoney render. settle animates a DISPLAY proxy;
// the TRUE value stays the Decimal string. Reduced-motion → final state regardless of prop.
useGSAP(() => {
  if (!countUp) return;                 // opt-in only (D-04)
  settle(Number(value), (v) => {        // Number() = display proxy target ONLY
    if (ref.current) ref.current.textContent =
      locale === "fa" ? toPersianDigits(Math.round(v).toLocaleString("en-US"))
                      : Math.round(v).toLocaleString("en-US");
  });
}, { scope, dependencies: [countUp, value, locale] });
// Static fallback / true figure: formatMoney(value, currency, locale)
```

### Masthead gold rule sweep — pattern
```typescript
// Source: shipped src/motion/draw.ts + AlmanacGallery.tsx:97 (verified in-repo)
draw(".masthead-rule", { direction: theme.direction }); // origin follows direction, mirrors RTL
// reduced-motion → gsap.set(scaleX:1) final state
```

### Card/Button/Chip/Dialog theme overrides (UICO-01) — extend `createAppTheme` components
```typescript
// Source: existing theme/index.ts components pattern (MuiPaper/MuiDivider) — verified in-repo
// MuiButton — D-14-01: outlined manuscript default / turq contained primary / garnet destructive.
MuiButton: {
  defaultProps: { disableElevation: true },
  styleOverrides: {
    outlined: ({ theme }) => ({ borderColor: theme.palette.leaf.main, color: theme.palette.text.primary }),
    // contained + color="primary" already = turq fill / ink text (theme primary.main = turq).
    // NO gold-filled variant. Low radius inherited (shape.borderRadius: 3).
  },
},
// MuiChip: variant="outlined" leaf border, semantic grow/turq/garnet outline+text (no filled gold).
// MuiDialog: panel surface + leaf hairline (inherits MuiPaper), sectionHeading title, body1 content.
// Card = MUI Card (already MuiPaper-themed: flat panel + leaf hairline). Add hover-lift only where interactive.
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `@mui/x-charts` `markProps`/manual mark shapes | `series.mark: { shape, fillColor, strokeColor }` + `showMark: 'end'\|'start'\|fn` | v6→v7/8, stable in v9 | Gold endpoint is a one-liner; no custom mark component needed [VERIFIED: mui-x docs] |
| Radar-only polar charts | v9 adds `usePolarGeometry` hook (needs a polar-chart parent) | mui-x v9 | Confirms our custom-SVG decision: the hook can't run standalone |
| Phase-13 interim `primary.main = turq` (deferred button decision) | D-14-01 FINALIZES it: turq contained primary, outlined manuscript default, gold-filled BANNED | This phase | The one net-new design decision; recorded in UI-SPEC |

**Deprecated/outdated:** none relevant — the installed stack is current (x-charts 9.10.0 = registry latest).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The exact YearWheel petal geometry constants (`R0=90`, `MAX_PETAL=70`, `-90°` start, 30° step) are illustrative — final math is Claude's discretion per D-01 discretion clause | §YearWheel Pattern 2 | LOW — cosmetic; any consistent polar math satisfies the spec |
| A2 | `mark: { shape, fillColor, strokeColor }` object form (vs `markProps`) is the v9.10.0-preferred API | §Ink-line recipe | LOW — both appear in mui-x master docs; executor confirms against the in-container build. Fallback: a per-point `showMark: ({index}) => index===last` + a custom mark element |
| A3 | `chartsGridClasses` imports from `@mui/x-charts/ChartsGrid` and `axisClasses` from `@mui/x-charts/ChartsAxis` | §Ink-line recipe | LOW — verified via web docs; exact import path confirmable in-container. Both are also re-exported from the package root in v9 |
| A4 | `react-date-object` `persian_fa` locale exposes a month-name array reusable for spoke labels | §YearWheel Pattern 2 | LOW — alternative is a 12-item local `microLabel` constant (no new dep either way) |
| A5 | `currentMonth` convention (0-based vs 1-based) is unspecified — executor fixes + documents it | §YearWheel | LOW — internal; UI-SPEC explicitly delegates this to the executor |

## Open Questions

1. **Primitive directory: `components/almanac/` (CONTEXT D-01) vs `features/shared/almanac/` (14-UI-SPEC §Design System / Scope table).**
   - What we know: The two locked docs literally disagree on the path. The runtime note states D-01..D-04 are LOCKED; CONTEXT is the decision-of-record.
   - What's unclear: whether the UI-SPEC's `features/shared/almanac/` was a pre-decision draft.
   - Recommendation: **Follow CONTEXT D-01 → `frontend/src/components/almanac/`.** Note the discrepancy in the plan so the checker doesn't flag "wrong path" against the UI-SPEC. (Functionally identical; only the folder differs.)

2. **UICO-03 scope: reusable config + demo ONLY (CONTEXT D-02) vs "restyle in place" in `Trend.tsx`/`PredictedVsActualCard` (14-UI-SPEC §Scope table + Ink-line Contract table).**
   - What we know: CONTEXT D-02 forbids touching the live chart components this phase (they adopt the shared config in Ph15+). The UI-SPEC's Scope/Contract tables say "Restyle in place." Direct conflict.
   - What's unclear: same as Q1 — which doc is newer.
   - Recommendation: **Follow CONTEXT D-02 → build `almanacChartSx`/`inkLineSeries` (+ optional `<InkLineChart>`) + a gallery demo; do NOT edit `Trend.tsx`/`PredictedVsActualCard`.** This avoids re-skinning/re-testing live screens and matches the phase's "no real screen re-skin" boundary. Verify UICO-03's requirement text ("restyled … reusing existing data paths") is satisfied by the reusable config + demo — it is, since the requirement doesn't mandate in-place application this phase.

3. **YearWheel petal draw-in animation vs the `draw()` scaleX helper (Pitfall 3).**
   - What we know: `draw()` is scaleX-only; the UI-SPEC maps petals → `draw`.
   - Recommendation: use the rotated-`<g>` local-frame trick so `draw()` is correct (Pattern 2). If it reads wrong, call `gsap` directly guarded by the exported `prefersReducedMotion()`. Either is within spec; flag the chosen approach in the plan. Not a blocker.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `@mui/x-charts` | UICO-03 ink-line | ✓ (declared) | ^9.10.0 (registry 9.10.0) | — |
| `@mui/material` | UICO-01 overrides | ✓ | 9.2.0 | — |
| `gsap` + `@gsap/react` | motion | ✓ | 3.15.0 / 2.1.2 | — |
| `vitest` + RTL + jsdom | colocated tests | ✓ | 4.1.10 / 16.3.2 / 29.1.1 | — |
| `react-date-object` | Jalali month labels | ✓ | 2.1.9 | Local 12-item month constant |
| Node/npm on host | build/test | ✗ (Docker-in-container) | — | Run tests/build inside the container (MEMORY: execute on main tree, Docker) |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** host Node — use the container toolchain (project idiom; `node_modules` lives in the container, so verify API import paths there).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.10 + @testing-library/react 16.3.2 + jsdom 29.1.1 + @testing-library/jest-dom 6.9.1 |
| Config file | Vite/Vitest via `frontend` (`npm test` → `vitest run`); jsdom env |
| Quick run command | `docker compose exec <frontend-svc> npx vitest run src/components/almanac` (or `npm test -- src/components/almanac`) |
| Full suite command | `docker compose exec <frontend-svc> npm test` (FE 551/551 green as of Phase 13) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| UICO-01 | StatFigure renders static Decimal by default; count-up opt-in; reduced-motion → final state | unit | `npx vitest run src/components/almanac/StatFigure.test.tsx` | ❌ Wave 0 |
| UICO-01 | LedgerTable renders rows, gold total row, right-aligned tabular figures, RTL + Persian digits | unit | `npx vitest run src/components/almanac/LedgerTable.test.tsx` | ❌ Wave 0 |
| UICO-01 | Masthead renders title/eyebrow/rule; Stamp rotates via element (not container); tone→color | unit | `npx vitest run src/components/almanac/{Masthead,Stamp}.test.tsx` | ❌ Wave 0 |
| UICO-01 | Button outlined default / turq contained primary / garnet destructive; NO gold fill | unit | `npx vitest run src/components/almanac/*Button*.test.tsx` (or theme test) | ❌ Wave 0 |
| UICO-02 | YearWheel renders `role="img"` + aria summary; sr-only table ALWAYS in DOM (12×{inc,spend,net}); toggle switches; Persian digits + net via subtractDecimals; RTL month order | unit | `npx vitest run src/components/almanac/YearWheel.test.tsx` | ❌ Wave 0 |
| UICO-02 | Reduced-motion → petals final state; focusable spokes have aria-label | unit | (same file) | ❌ Wave 0 |
| UICO-03 | `almanacChartSx`/`inkLineSeries` produce leaf grid + gold-endpoint (`showMark:'end'`) + ivory stroke; valueFormatter unchanged | unit | `npx vitest run src/components/almanac/charts/inkLine.test.ts` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `npx vitest run src/components/almanac/<changed>` (< 30s)
- **Per wave merge:** `npm test -- src/components/almanac`
- **Phase gate:** full FE suite green (551+ new) before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `src/components/almanac/*.test.tsx` — one colocated test per primitive (Phase-13 pattern: RTL + Persian-digit + reduced-motion assertions)
- [ ] `src/components/almanac/YearWheel.test.tsx` — assert sr-only table present regardless of view, `role="img"`, aria summary, net = subtractDecimals, focusable spokes
- [ ] `src/components/almanac/charts/inkLine.test.ts` — assert the produced sx/series shape (grid stroke = leaf, mark fillColor = gold, showMark = 'end')
- [ ] No new framework install needed — vitest/RTL/jsdom present.

## Security Domain

> ASVS L1. This phase is **presentational frontend primitives**: no auth, no session, no user input handling, no crypto, no data persistence, no network. The honest security surface is small.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | No auth surface (gallery is DEV-only, intentionally not ProtectedRoute-wrapped, tree-shaken from prod) |
| V3 Session Management | no | — |
| V4 Access Control | no | — |
| V5 Input Validation | no | Primitives take typed props from trusted app code; no user-supplied input parsed this phase |
| V6 Cryptography | no | — |
| V14 Config / Supply Chain | **yes** | **Zero new dependency** constraint IS the relevant control — no new lockfile entries; UIQA re-verifies the lockfile is unchanged (14-UI-SPEC §Registry Safety). Any "unavoidable new dep" must be RAISED, not assumed. |

### Known Threat Patterns for {presentational MUI/SVG frontend}
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Supply-chain drift (new transitive/direct dep) | Tampering | Zero-new-dep gate; lockfile diff verified in UIQA |
| Untrusted SVG injection | Tampering/XSS | N/A — YearWheel SVG is fully code-generated from typed numeric props; never `dangerouslySetInnerHTML`, never user SVG strings |
| A11y regression hiding data (sr-only via `display:none`) | (a11y, not STRIDE) | Use clip/visually-hidden so the table stays in the a11y tree (D-03) |

**Real focus for this phase's "security":** accessibility (the radial a11y fallback is mandatory) + the supply-chain zero-new-dep gate. No classic web-app threat categories apply.

## Sources

### Primary (HIGH confidence)
- Context7 / ctx7 `/mui/mui-x` — LineChart marks (`showMark:'end'`, `mark:{shape,fillColor,strokeColor}`, `markProps`), `usePolarGeometry` (needs polar parent, returns null standalone), grid `grid` prop, styling via `sx` + class selectors [fetched 2026-07-19]
- In-repo verified code: `theme/index.ts`, `theme/tokens.ts`, `motion/{settle,draw,stagger,reducedMotion,index}.ts`, `features/networth/Trend.tsx`, `features/predictions/PredictedVsActualCard.tsx`, `dev/almanac/AlmanacGallery.tsx`, `lib/money/formatMoney.ts`, `lib/date/{apiDate,persianDigits}.ts`, `features/assets/decimalMath.ts:35` (`subtractDecimals`), `package.json`
- `npm view @mui/x-charts version` → 9.10.0 [2026-07-19]
- ui-ux-pro-max skill `data/charts.csv` + `references/quick-reference.md` §10 Charts & Data — radial/radar a11y grade B→C, "table alternative mandatory," dashed lines/markers not color alone, `prefers-reduced-motion`, ≥44pt chart touch targets

### Secondary (MEDIUM confidence)
- mui.com React Line chart / ChartsAxis docs — `chartsGridClasses.line`, `axisClasses.tick`/`.tickLabel`/`.line` sx selectors [WebSearch verified against official mui.com]

### Tertiary (LOW confidence)
- YearWheel petal geometry constants — illustrative standard polar trig (A1), not from a source

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all deps declared in package.json; x-charts version registry-verified
- Ink-line chart API (UICO-03): HIGH — recipe verified against installed-version mui-x docs; composes with the existing `sx`-class idiom already in `Trend.tsx`
- YearWheel geometry + a11y (UICO-02): HIGH on approach/a11y pattern (custom SVG confirmed correct; D-03 pattern verified against ui-ux-pro-max grade), MEDIUM on exact geometry constants (Claude's discretion)
- Primitives/overrides (UICO-01): HIGH — pure MUI theming over shipped tokens; Button locked by D-14-01
- Doc conflicts (Q1/Q2): resolved in favor of CONTEXT per runtime note; flagged for planner confirmation

**Research date:** 2026-07-19
**Valid until:** 2026-08-18 (stable stack; x-charts 9.x API steady)
