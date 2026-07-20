# Phase 16: Forward-looking screens — Research

**Researched:** 2026-07-20
**Domain:** Frontend re-skin (React 19 + MUI 9 almanac design system) — composing shipped Phase-13/14/15 primitives onto three v1.0 screens
**Confidence:** HIGH (codebase-grounded; every primitive/hook/screen read directly from source)

## Summary

Phase 16 re-skins THREE already-shipped v1.0 screens — Goals, Spend forecast, Achievements — into the almanac visual language (UISC-02). It is **frontend-only**: no endpoint, no wire-type change, no data-layer touch, **zero new npm dependency**. The v1.0 data/logic hooks (`useGoalsQuery`/`useSpendForecastQuery`/`useAchievementsQuery`) and derived logic (`percent.ts`, `renderDelta`, badge family/criterion maps) are reused verbatim. The work is pure composition + re-typesetting: swap `grey.100`/`Paper` surfaces for the almanac Card (`panel` + `leaf` hairline), remap MUI `h4`/`h6` usages onto the frozen five-variant type ramp, wire ONE reduced-motion-guarded load sequence per screen, and add the two bespoke almanac treatments the design doc names (the D-01 predicted-vs-actual ledger table + the D-04 gold-seal on earned badges).

The shipped primitive library (`frontend/src/components/almanac/`) and motion layer (`frontend/src/motion/`) are mature and directly composable. The single most important structural fact for the planner: **`StatFigure` routes its `value` through `formatMoney`** — so it is correct ONLY for the Goals money aggregate hero (D-03), and MUST NOT wrap the Achievements streak (a plain integer). The streak count-up must call `settle()` directly against a `toPersianDigits`-rendered proxy, mirroring `StatFigure`'s internal pattern minus `formatMoney`. Second-most-important: there is **no `addDecimals`/`sumDecimals` in `lib/money/decimalMath.ts`** — the only decimal-exact addition helper is screen-local in `LedgerBand.tsx`; the D-01 gold total row and any Goals money aggregate need one and must either promote that helper or re-derive it via `subtractDecimals(a, negate(b))`.

**Primary recommendation:** Compose in place. Reuse `LedgerRow`/`LedgerTable` visual grammar (screen-local 3-figure table for the forecast, since `LedgerTable`'s native row model is label+single-figure). Keep the forecast `BarChart` per D-02 with a sibling `almanacBarChartSx` (do NOT reuse the line-oriented `inkLine.ts`). Use `settle` for exactly one hero per screen (Goals money aggregate via `StatFigure`, Achievements streak via raw `settle`, forecast none). Add only two new i18n keys: `predictions:series.delta` and `predictions:total`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Goals CRUD + progress read | API (unchanged) | — | `useGoalsQuery` already owns paginated fetch + derived `progress` payload; re-skin never re-computes |
| Spend forecast read | API (unchanged) | — | `useSpendForecastQuery` returns locked `PredictionSnapshot`-derived rows; no recompute, no CTA |
| Achievements read | API (unchanged) | — | `useAchievementsQuery` owner-scoped read; streak/points are server-computed plain ints |
| Re-skin / composition | Browser (React components) | — | Pure presentational recomposition of shipped primitives; the ONLY tier this phase edits |
| Count-up / draw / stagger motion | Browser (GSAP via `src/motion`) | — | Client-only; reduced-motion guard read at call-time |
| Money formatting | Browser (`formatMoney`) | — | Decimal strings from wire re-typeset at display boundary; never `Number()` on money |
| Jalali/Persian-digit display | Browser (`apiToDateObject`/`toPersianDigits`) | — | Conversion only at the display boundary; wire stays Gregorian ISO |

**Every capability that touches data lives in a tier this phase does NOT edit.** The planner should treat any task that proposes a hook change, endpoint, or wire-type edit as out-of-scope drift.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01 (Forecast table):** Reuse the shipped `LedgerTable` **visual grammar** for the predicted-vs-actual table — predicted / actual / delta per expense category + a gold total row. The **delta is the only colored cell** (over-budget = `garnet`, under-budget = `grow`); predicted/actual figures stay neutral `ivory`. Right-aligned tabular figures via `formatMoney` + Persian digits + `<bdi>`; RTL-correct.
- **D-02 (Forecast chart — KEEP, almanac-styled):** KEEP the predicted-vs-actual `@mui/x-charts` `BarChart`, restyled to almanac tokens, shown ALONGSIDE the LedgerTable (D-01). **This is a deliberate deviation from the approved UI-SPEC's "drop the BarChart, table-only" recommendation.** The Phase-14 ink-line config is line-oriented and does NOT apply — a distinct **almanac BarChart treatment** is needed (series in `turq`/`gold`/`garnet` as semantically appropriate, `leaf` hairline grid, minimal axes, mono `tabular-nums` tick labels). Consider a reusable `almanacBarChartSx` alongside `charts/inkLine.ts` (executor's discretion vs screen-local sx). Phase 16 does NOT net-remove the BarChart. Still ZERO new dependency.
- **D-03 (Count-up — per-screen hero only):** Each screen gets exactly ONE `settle` count-up (the hero), rest static, via `StatFigure`'s opt-in `countUp` prop where appropriate:
  - **Goals:** an aggregate `StatFigure` header (total saved / total progress toward goals) is the ONE hero with count-up ON; individual `GoalCard` figures stay static.
  - **Achievements:** the streak-hero is its ONE hero with count-up ON — but the streak is a **plain integer** (count-up animates a numeric proxy; **never `formatMoney`**; points tally stays static).
  - **Spend forecast:** a table screen — **NO count-up.**
  - Reduced-motion → final-state on all (the shipped guard).
- **D-04 (Achievements gold-seal):** The earned "gold-seal" is a BESPOKE treatment on `BadgeCard` — a **gold ring + gold-tinted glyph, NEVER a fill** — keeping the shipped `Stamp` primitive's **garnet/status identity clean** (Stamp stays for due/overdue/چک; NOT reused for badges). Locked/unearned badges stay neutral (v1.0 treatment). Gold stays OFF goal %/bar, streak count, and points tally.

### Claude's Discretion
- LedgerTable column config for the forecast (screen-local 3-figure table vs extending `LedgerTable`).
- Whether `almanacBarChartSx` is a reusable helper vs screen-local sx.
- The exact Goals aggregate figure (total saved vs total progress %).
- GoalCard progress treatment (reuse `percent.ts` + almanac bar via restyled `LinearProgress` OR a `LedgerRow` mini-bar).
- The gold-seal ring/glyph exact geometry.
- All within the UI-SPEC contract + the money/non-money rule.

### Deferred Ideas (OUT OF SCOPE)
- Dropping the forecast BarChart entirely (the UI-SPEC's original table-only rec) → NOT chosen; the chart is kept + restyled (D-02).
- Ledger screens (Transactions/Cheques/Recurring/Accounts/Assets/Categories/Income) → Phase 17.
- Shell/nav/Settings/auth re-skin (incl. the AppBar) → Phase 18.
- Any new product feature / new endpoint / data-layer change → out of scope (frontend-only re-skin).
- Light "ivory paper" theme variant → v1.1 stretch, out of scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| UISC-02 | Goals, Spend forecast, and Achievements re-skinned in the almanac language (bullet/quest ledger, predicted-vs-actual almanac table, gold-seal badges) | The three shipped screens (§Target Screens), the composable primitive APIs (§Standard Stack / §Primitive APIs), the Phase-15 FrontPage composition pattern (§Pattern 1), and the money/non-money + motion + RTL disciplines (§Common Pitfalls) fully enable the re-skin. Only two new i18n keys required. |
</phase_requirements>

---

## Standard Stack

**Every item below is already installed — this phase adds ZERO dependencies.** [VERIFIED: `frontend/package.json`]

### Core (composed, not installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@mui/material` | `9.2.0` | Component + theme system (almanac-themed) | Inherited Phase 13; re-platform off MUI is out of scope [VERIFIED: package.json:22] |
| `@mui/icons-material` | `9.2.0` | Glyphs (no emoji-as-icons) | Verify each glyph export name in-container before import (project idiom) [VERIFIED: package.json:21] |
| `@mui/x-charts` | `^9.10.0` | The forecast `BarChart` (D-02 keeps it, restyled) | Inherited Phase 10; MIT/community; no Pro feature [VERIFIED: package.json:24] |
| `gsap` | `3.15.0` | Motion engine behind `src/motion` helpers | Inherited Phase 13 [VERIFIED: package.json:26] |
| `@gsap/react` | `2.1.2` | `useGSAP` scoped hook | Inherited Phase 13 [VERIFIED: package.json:19] |
| `@tanstack/react-query` | `5.101.2` | The three data hooks | Inherited; unchanged [VERIFIED: package.json:25] |
| `react-i18next` | `17.0.9` | `goals`/`predictions`/`achievements` namespaces | Unchanged; +2 new keys [VERIFIED: package.json:33] |
| `react-multi-date-picker` | `4.5.2` | AddEditGoalDialog date field (skin only) | Unchanged [VERIFIED: package.json:34] |

### Supporting — the shipped almanac primitive library
Barrel: `frontend/src/components/almanac/index.ts` [VERIFIED: read]. Import surface for downstream screens:

| Export | Purpose in this phase | When to Use |
|--------|----------------------|-------------|
| `Masthead` | Compact editorial heading + gold rule sweep | Goals & Achievements page headings (front-page rhythm) |
| `StatFigure` | Serif headline money figure + opt-in count-up | Goals money aggregate hero ONLY (routes value through `formatMoney`) |
| `LedgerTable` / `LedgerRow` | Dense figure-column grammar + gold total row + stagger + mini-bars | Forecast table (grammar reuse; see §Pitfall 1) |
| `Stamp` (+ `StampTone`) | Garnet/status/paid callout, rotated | Goals "REACHED" (`tone="paid"` → grow). **NOT** for badges (D-04) |
| `DestructiveConfirmDialog` | Hard-delete confirm | **NOT used** — goal delete is reversible (Undo Snackbar) |
| `almanacChartSx`, `inkLineSeries`, `InkLineChart` | Ink-LINE chart config | **NOT applicable to the forecast BarChart** (line-oriented; see D-02) |

### Motion layer
`frontend/src/motion/index.ts` [VERIFIED: read] exports: `gsap`, `useGSAP`, `prefersReducedMotion`, `settle`, `draw` (+`DrawOptions`), `stagger` (+`StaggerOptions`).

### Money / date helpers
| Helper | Path | Signature / note |
|--------|------|------------------|
| `formatMoney` | `lib/money/formatMoney.ts` | `formatMoney(value: string \| null, currency: CurrencyCode, locale)` → Decimal string; `null`/`""` → em-dash; `CurrencyCode = "IRR"\|"USD"\|"EUR"\|"XAU"` [VERIFIED: read] |
| `decimalMath` | `lib/money/decimalMath.ts` | Exports: `subtractDecimals`, `divideDecimals`, `percentString`, `isZeroDecimal`, `absDecimal`. **NO `addDecimals`/`sumDecimals`** [VERIFIED: read] |
| `toPersianDigits` / `toEnglishDigits` | `lib/date/persianDigits.ts` | `toPersianDigits(input: string\|number): string` — regex swap of ASCII→Persian numerals [VERIFIED: read] |
| `rawPercent` | `features/goals/percent.ts` | `rawPercent(progressPct: string\|null\|undefined): number` — geometry-only `Number()` coercion (bar width / ≥100% check), isolated from money [VERIFIED: read] |
| `apiToDateObject` + `useCalendarConfig` | `lib/date/apiDate.ts` / `lib/date/dateAdapter.ts` | Jalali-at-boundary; wire stays Gregorian ISO [VERIFIED: read in usage] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Screen-local forecast table (3-figure) | Extend `LedgerTable` to multi-figure columns | Reusable for Phase 17 ledger screens, but larger churn + a primitive API change now; screen-local is least-churn (UI-SPEC recommends screen-local) |
| Reusable `almanacBarChartSx` helper | Screen-local `sx` in `PredictedVsActualCard` | Reusable helper mirrors `almanacChartSx` and benefits future bar charts; screen-local is faster. Executor discretion (D-02) |
| Promote `addDecimals` to `decimalMath.ts` | Re-derive `subtractDecimals(a, negate(b))` inline | Promotion removes duplication (`LedgerBand.tsx` already has a private copy) and benefits Phase 17; inline is zero-surface-area |

**No installation step — `npm install` runs nothing new.**

---

## Architecture Patterns

### System Architecture Diagram

```
                         (unchanged v1.0 data tier — NOT edited this phase)
  DRF API ── /api/goals/ ──────────► useGoalsQuery ──────────┐
            /api/predictions/current/ ► useSpendForecastQuery ┤   Decimal STRINGS +
            /api/gamification/achievements/ ► useAchievementsQuery ┘  plain-int fields
                                                              │
                                                              ▼
   ┌──────────────────────  RE-SKIN LAYER (the only tier this phase edits) ─────────────────┐
   │                                                                                          │
   │  GoalsPage ───► Masthead(compact) + [optional StatFigure money aggregate: countUp hero] │
   │      └► GoalCard  ── almanac Card(panel+leaf) ── rawPercent→turq bar(draw) ── Stamp(paid)│
   │                     ── formatMoney figures ── StalePriceBadge ── Undo Snackbar (kept)    │
   │                                                                                          │
   │  SpendForecastPage ─► Masthead(compact) + microLabel period eyebrow                      │
   │      └► PredictedVsActualCard                                                            │
   │            ├─ almanac 3-figure ledger table (LedgerRow grammar): predicted│actual│delta │
   │            │     delta = ONLY colored cell (grow/garnet/muted) · gold border-top total   │
   │            └─ almanac-restyled BarChart (D-02): almanacBarChartSx, valueFormatter kept   │
   │                                                                                          │
   │  AchievementsPage ─► Masthead(compact) ─► [5-state machine unchanged]                    │
   │      └► StreakHero  ── settle() on toPersianDigits proxy (ONE count-up; NOT StatFigure)  │
   │      └► PointsTally ── static neutral ivory integer (never gold, never money)            │
   │      └► BadgeGallery ─► BadgeCard  earned = gold ring + gold glyph (NO fill) · locked neutral│
   │                                                                                          │
   │  Shared: src/motion (settle/draw/stagger + prefersReducedMotion call-time guard)         │
   │          formatMoney / decimalMath (money) · toPersianDigits (non-money) · Jalali boundary│
   └──────────────────────────────────────────────────────────────────────────────────────┘
```

Data flows one way: hook → re-skinned component → `formatMoney`/`toPersianDigits` at the display boundary. Motion is a decorative overlay guarded by `prefersReducedMotion()`; every figure is correct in its static final state regardless of animation.

### Recommended Project Structure (files edited in place — no new dirs)
```
frontend/src/features/
├── goals/          GoalsPage.tsx · GoalCard.tsx · AddEditGoalDialog.tsx   (re-skin in place)
├── predictions/    SpendForecastPage.tsx · PredictedVsActualCard.tsx      (re-skin + table + bar)
└── achievements/   AchievementsPage.tsx · StreakHero.tsx · PointsTally.tsx
                    BadgeCard.tsx · BadgeGallery.tsx · AchievementsWidget.tsx · AchievementsToggle.tsx
frontend/src/components/almanac/charts/  (optional new: almanacBarChart.ts sibling to inkLine.ts — D-02)
frontend/src/lib/money/decimalMath.ts    (optional: promote addDecimals here for totals)
frontend/src/i18n/locales/{en,fa}/predictions.json  (+2 keys: series.delta, total)
```

### Pattern 1: Phase-15 FrontPage composition (the rhythm Goals & Achievements mirror)
**What:** One `Container` → `Masthead` → `Stack spacing` of editorial sections separated by `leaf` band-rules → ONE `useGSAP` load sequence with a call-time reduced-motion guard.
**When to use:** Goals & Achievements page shells (the forecast is a denser analytical table+chart, lighter rhythm).
**Example (verified from `FrontPage.tsx`):**
```tsx
// Source: frontend/src/features/frontpage/FrontPage.tsx (read 2026-07-20)
const reducedMotion = prefersReducedMotion();          // call-time guard, read at render
const scope = useRef<HTMLDivElement>(null);
useGSAP(() => {
  draw(".frontpage-rule", { direction: theme.direction }); // sweep gold rules from logical start
}, { scope, dependencies: [theme.direction, /* readiness flags */] });
// ...
<Container ref={scope} maxWidth="lg" sx={{ py: 4 }}>
  <Stack spacing={5}>
    <Masthead title={t(...)} dateline={dateline} action={<ExportButton />} />
    {bandRule}
    {/* state-aware region (loading spinner / error Alert / empty / populated) */}
  </Stack>
</Container>
```

### Pattern 2: The count-up hero — TWO distinct wirings (D-03)
**What:** `settle(to, render, from?)` animates a display-only numeric proxy; reduced-motion renders final immediately and returns `undefined`.
**Goals money aggregate (use `StatFigure`):** `StatFigure` already internalizes the settle+formatMoney+reduced-motion loop. Pass `countUp`. Mirror FrontPage/Headline's double-guard idiom:
```tsx
// Source: frontend/src/features/frontpage/Headline.tsx:93 (verified)
<StatFigure label={...} value={totalSavedDecimalString} currency={defaultCurrency}
            countUp={total != null && !reducedMotion} emphasis="neutral" />
```
**Achievements streak (do NOT use `StatFigure` — money-formats its value):** call `settle` directly against a `toPersianDigits`-rendered proxy, mirroring StatFigure's internal pattern minus `formatMoney`:
```tsx
// Pattern derived from StatFigure.tsx:52-71 + settle.ts (verified)
useGSAP(() => {
  const setExact = () => { if (ref.current) ref.current.textContent =
    locale === "fa" ? toPersianDigits(streak.current) : String(streak.current); };
  const tween = settle(streak.current, (v) => {
    if (ref.current) ref.current.textContent =
      locale === "fa" ? toPersianDigits(Math.round(v)) : String(Math.round(v));
  });
  if (tween) tween.eventCallback("onComplete", setExact); else setExact();
}, { scope, dependencies: [streak.current, locale] });
```

### Pattern 3: The forecast 3-figure ledger table (D-01)
**What:** `LedgerTable`/`LedgerRow`'s native row model is **label + single figure** (verified: `LedgerEntry = { label, figure, currency, emphasis?, miniBar? }`). A predicted│actual│delta grid is NOT native. Compose a screen-local table from the SAME tokens (`microLabel` headers, `.figure` mono cells, `leaf` hairline rules via `borderBottom: 1px solid leaf.main`, gold `border-top` total row) — reuse `LedgerTable`'s visual grammar and its stagger class (`.ledger-row`). Delta is the only colored cell; reuse the existing `renderDelta` logic (`absDecimal`/`isZeroDecimal` + `predictions:delta.*`).

### Anti-Patterns to Avoid
- **Passing the streak (or points) through `StatFigure`** — it runs `value` through `formatMoney`. Non-money figures NEVER touch `formatMoney`.
- **Reusing `inkLine.ts`/`almanacChartSx` for the forecast BarChart** — `inkLineSeries` is a LINE decorator (`showMark:"end"`, ivory stroke). Note: `almanacChartSx` (grid+axis) IS chart-type-agnostic and MAY be reused for the bar's grid/axes; `inkLineSeries` is not. A distinct bar series/color treatment is still needed.
- **Re-coloring the forecast bars to alarm-red** — over/under meaning lives ONLY in the delta text.
- **`Number()`/`parseFloat()` on money** — only allowed for isolated plot/bar geometry (`rawPercent`, the chart's `num()`), never a displayed figure or a total.
- **Reaching into primitive module files** — import from the barrel `components/almanac`.
- **Adding a `DestructiveConfirmDialog` to goal delete** — delete is reversible (Undo Snackbar); no confirm.
- **Using `Stamp` for badges** — D-04 keeps Stamp garnet/status-only.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Count-up animation | A `setInterval` counter | `settle()` | Handles reduced-motion final-state + exact landing + no-overshoot ease |
| Reduced-motion detection | Module-load `matchMedia` snapshot | `prefersReducedMotion()` (call-time) | Must be read at call time so OS/toggle changes are honored (Pitfall) |
| Decimal money math (delta, totals) | `Number(a)+Number(b)` | `decimalMath` (`subtractDecimals`; add via `subtractDecimals(a, negate(b))`) | BigInt-exact; float loses precision on large IRR |
| Persian numerals | Ad-hoc `.replace` | `toPersianDigits` | Single source; ZWNJ/locale correctness |
| Money display | `toLocaleString` | `formatMoney` | Per-currency precision, `<bdi>`, em-dash on null |
| Jalali conversion | Manual date math | `apiToDateObject` + `useCalendarConfig` | Jalali-at-boundary rule; wire stays Gregorian |
| Ledger row grammar / gold total | New table CSS from scratch | `LedgerRow`/`LedgerTable` grammar (+ stagger class) | Shipped, tested, RTL-correct |
| Stale-price surfacing | New badge | `StalePriceBadge` (reused verbatim in GoalCard) | Already fed `is_stale` + `last_successful_fetch_at` |

**Key insight:** Almost nothing needs building. The two genuinely-new authored pieces are (1) the almanac bar-chart series/color treatment (D-02) and (2) the gold-seal ring/glyph geometry on `BadgeCard` (D-04). Everything else is composition + token swaps.

---

## Primitive & Hook APIs (exact signatures — the planner's grep-verifiable contract)

### `StatFigure` — `frontend/src/components/almanac/StatFigure.tsx` [VERIFIED]
```ts
type StatFigureProps = {
  label: string;                              // microLabel eyebrow
  value: string;                              // Decimal STRING — RUN THROUGH formatMoney internally
  currency: CurrencyCode;
  delta?: { value: string; direction: "up" | "down" };  // grow up / garnet down
  countUp?: boolean;                          // D-03 opt-in; default false = static
  emphasis?: "gold" | "neutral";             // gold ONLY for income/gold-asset
};
```
- Count-up internals: `useGSAP` → `settle(Number(value), render)`; each frame re-typeset via `formatMoney`; `onComplete` lands exactly on `formatMoney(value)`; reduced-motion → final immediately. **Suitable for Goals money aggregate ONLY.**

### `LedgerTable` / `LedgerRow` — `LedgerTable.tsx` / `LedgerRow.tsx` [VERIFIED]
```ts
type LedgerEntry  = { label: string; figure: string; currency: CurrencyCode;
                      emphasis?: "gold"|"neutral"; miniBar?: LedgerMiniBar };
type LedgerColumn = { label: string; align?: "start"|"end" };   // "end" = figure column
type LedgerMiniBar = { fraction: number; tone: "turq"|"gold" }; // fraction 0..1 GEOMETRY only, clamped
type LedgerTableProps = { columns; rows; totalRow?; showMiniBars?; dense?;
                          loading?; loadingLabel?; emptyHeading?; emptyBody? };
```
- Total row: `totalRow` renders a `LedgerRow` with `bold` above `borderTop: 1px solid gold.main` (the ONE gold moment). Native model = **one figure per row** → forecast needs a screen-local 3-figure grid reusing this grammar.
- Stagger: table wraps rows in a `useGSAP` scope and calls `stagger(".ledger-row")`; every row carries class `ledger-row`.
- Mini-bar: opt-in via `showMiniBars`; width = `fraction*100%`; tone `turq`/`gold`; `Number()` only on the bar width.

### `Stamp` — `Stamp.tsx` [VERIFIED]
```ts
type StampTone = "due"|"overdue"|"bounced"|"paid"|"neutral";
type StampProps = { label: string; tone?: StampTone; rotate?: number /* default -4 */ };
```
- Colors: due/overdue/bounced → `error.main` (garnet); `paid` → `grow.main`; `neutral` → `text.secondary`. **Goals "REACHED" = `tone="paid"`.** D-04 keeps Stamp OFF badges.

### `Masthead` — `Masthead.tsx` [VERIFIED]
```ts
type MastheadProps = { title: string; eyebrow?: string; dateline?: string; action?: ReactNode };
```
- Self-runs `draw(".masthead-rule", { direction: theme.direction })`; gold rule sweeps from logical start, reduced-motion → fully drawn. Note the rule is a fixed `width: 220` gold band (not a full-width `leaf` hairline) — a compact identity underline.

### Motion helpers [VERIFIED]
- `settle(to: number, render: (v:number)=>void, from=0): Tween | undefined` — 1.4s `power2.out`, no overshoot; reduced-motion → `render(to)` + `undefined`.
- `draw(targets, { direction?, duration=0.6, stagger=0.03 })` — scaleX 0→1 from logical-start origin; reduced-motion → `gsap.set(scaleX:1)`.
- `stagger(targets, { duration=0.4, stagger=0.03 })` — fade+rise (opacity 0→1, y 8→0); reduced-motion → `gsap.set(opacity:1, y:0)`.
- `prefersReducedMotion(): boolean` — call-time `matchMedia`, SSR-safe.

### Data hooks (unchanged wire — the re-skin re-typesets, never re-computes)
- `useGoalsQuery(): Goal[]` — `Goal = { id; name; target:string; currency:string; deadline:"YYYY-MM-DD"; accounts:number[]; assets:number[]; progress }`; `GoalProgress = { current:string|null; target:string; progress_pct:string /* plain ratio, may exceed 100 */; is_stale:boolean; last_successful_fetch_at:string|null }`. Mutations: `useCreateGoal`/`useUpdateGoal`/`useDeleteGoal` (used by the reversible-delete Undo). [VERIFIED]
- `useSpendForecastQuery(): SpendForecastRow[]` — `{ category:number; category_name:string; predicted:string|null; actual:string|null; delta:string|null }`; `predicted==null` → no-prediction neutral row; empty array → empty state. [VERIFIED]
- `useAchievementsQuery(): Achievements` — `{ streak:{ current:number; longest:number; total:number; paused:boolean }; points:number /* plain int, never money */; badges: AchievementBadge[] }`; `AchievementBadge = { slug; family; tier?; points?; earned:boolean; earned_at:string|null }`. [VERIFIED]

---

## Target Screens As Shipped (v1.0) — preserved behaviors that MUST survive

### Goals (`features/goals/`) [VERIFIED]
- `GoalsPage.tsx`: `Container maxWidth="md"` → `h4` heading + `contained` "Add goal" (space-between) → `content` IIFE state machine (loading `CircularProgress` aria-labelled / error `Alert common:genericError` / empty `TrackChanges` + `goals:empty.*` / populated `GoalCard` list) → `AddEditGoalDialog` + **reversible-delete `Snackbar`**.
- **Reversible delete (PRESERVE VERBATIM):** immediate `deleteGoal.mutateAsync` → info Snackbar with `cheques:undo` action → `handleUndoDelete` re-creates via `createGoal.mutateAsync` from captured `{name,target,currency,deadline,accounts,assets}`. **Neutral trash, NO confirm dialog.**
- `GoalCard.tsx`: surface `bgcolor: "grey.100"` → almanac Card (`panel`+`leaf`). Primary line (name `noWrap` + 44×44 Edit/Delete IconButtons, **neutral trash**). Progress line: honest `pctLabel` (`h6` neutral, may exceed 100%, `<bdi>`) + outlined "Reached" Chip at `rawPct>=100` → replace with `Stamp tone="paid"`; `LinearProgress variant="determinate" value={barValue=min(rawPct,100)}`. Figures line: `formatMoney(current)/formatMoney(target)` + `StalePriceBadge`. Deadline (`CalendarMonth`, neutral, no urgency) + linked-count (`LinkIcon`).
- `percent.ts`: `rawPercent` isolates the ONLY `Number()` coercion (bar geometry). Keep GoalCard's money pipeline `Number()`-free.

### Spend forecast (`features/predictions/`) [VERIFIED]
- `SpendForecastPage.tsx`: `Container maxWidth="md"` → `h4` `predictions:nav` + `body2` period eyebrow (`predictions:period`, Jalali month via `apiToDateObject`) → state machine (loading / error / empty `Insights`+`predictions:empty.*` / populated `PredictedVsActualCard`).
- `PredictedVsActualCard.tsx`: `Card bgcolor:"grey.100"` → almanac Card. Currently: horizontal `@mui/x-charts` `BarChart` (predicted = `text.disabled`, actual = `primary.main`, `valueFormatter=moneyFormatter`, `num()` geometry-only, `null`→gap) + a `Stack` of category rows with `figuresLine` (neutral predicted/actual) + `renderDelta` (delta-only color: `success.main` under / `error.main` over / `text.secondary` on-track) + no-prediction rows (`predictions:noPrediction`). **D-01 adds the ledger table; D-02 keeps + restyles the BarChart. Preserve:** `renderDelta` logic, `moneyFormatter`, no-prediction handling, delta-only color.

### Achievements (`features/achievements/`) [VERIFIED]
- `AchievementsPage.tsx`: `Container maxWidth="md"` → `h4 achievements:heading` → **5-state machine (PRESERVE ORDER):** (1) **opt-out wins** (`settings.gamification_enabled === false` → neutral notice + `/settings` link, NEVER gallery even with data) → (2) loading → (3) error → (4) first-run empty (`streak.total===0 && !hasEarnedBadge`) → (5) populated `StreakHero`→`PointsTally`→`BadgeGallery`.
- `StreakHero.tsx`: `Paper bgcolor:"grey.100"` → almanac Card. **Plain-integer streak via `toPersianDigits`/ASCII, NEVER money.** Flame `success.main` active / `text.disabled` **paused (never red, never broken)**; `h4` neutral count; paused neutral copy (`streak.paused`); longest/total foregrounded. **D-03: the count MAY `settle` (the ONE screen count-up) — via raw `settle`, not `StatFigure`.**
- `PointsTally.tsx`: neutral `ivory` integer via `toPersianDigits`, `Stars` glyph, `points.caption`. **Never money, never gold, static (no count-up).**
- `BadgeCard.tsx`: earned = `background.paper` + full-opacity family glyph + `CheckCircleOutlined success.main` + optional `earned_at`; locked = `grey.100` + `text.disabled` glyph (opacity 0.5) + `LockOutlined` + criterion hint (`criterionKey` map + `criteria.*`). **D-04: earned → gold ring (`leaf`/`gold` hairline) + gold-tinted glyph, NO fill; locked stays neutral (never gold/red/shame).** `FAMILY_GLYPH` map + `criterionKey` preserved verbatim.
- `BadgeGallery.tsx`: responsive grid (2/3/4 cols) + explicit **earned-first stable sort**; stagger seals in.
- `AchievementsWidget.tsx`: dashboard-landing compact card (`grey.100`→almanac); same money-free streak/points treatment; first-run empty + opt-in gating preserved. `AchievementsToggle.tsx`: inherits theme automatically (no bespoke change; Settings screen is Phase 18).

---

## Money / Non-Money Discipline (LOAD-BEARING — CLAUDE.md + milestone constraint)

| Value | Path | Rule |
|-------|------|------|
| Goal current/target, forecast predicted/actual/delta, any aggregate total | `formatMoney` on Decimal strings; arithmetic via `decimalMath` | **NEVER `Number()`/`parseFloat()` on money** |
| Goal progress %, streak days, longest/total, points | `toPersianDigits` (fa) / ASCII (en), `<bdi>` | **NEVER `formatMoney`, NEVER gold** |
| Bar/plot geometry ONLY | `rawPercent`, chart `num()`, `LedgerMiniBar.fraction` | `Number()` permitted, isolated from display |

**Concrete gap the planner must resolve:** for the D-01 gold **total row** and any Goals money **aggregate**, decimal-exact addition is required but `lib/money/decimalMath.ts` exports **no `addDecimals`/`sumDecimals`**. The only implementation is private in `frontend/src/features/frontpage/LedgerBand.tsx:68` (`addDecimals(a,b) = subtractDecimals(a, negate(b))`, with a `null`→indeterminate→em-dash guard). Options: promote it to `decimalMath.ts` (recommended — reused by Phase 17) or re-derive screen-local. [VERIFIED]

---

## Common Pitfalls

### Pitfall 1: `LedgerTable`'s row model is single-figure
**What goes wrong:** Assuming `LedgerTable` natively renders predicted│actual│delta.
**Why:** `LedgerEntry` is `{ label, figure, currency, ... }` — one figure per row.
**Avoid:** Compose a screen-local 3-figure grid reusing the visual grammar (microLabel headers, `.figure` mono cells, `leaf` hairline rules, gold `border-top` total, `.ledger-row` stagger class). Do NOT force multi-figure data through the single-figure primitive.

### Pitfall 2: `StatFigure` money-formats everything
**What goes wrong:** Streak/points rendered as "IRR 12" or "$5".
**Why:** `StatFigure.value` → `formatMoney`.
**Avoid:** Streak count-up uses raw `settle` + `toPersianDigits`; points is a static `toPersianDigits` integer. `StatFigure` is for the Goals money aggregate ONLY.

### Pitfall 3: Reduced-motion read at module load
**What goes wrong:** OS/toggle change not honored.
**Avoid:** Read `prefersReducedMotion()` at call time (render / inside `useGSAP`). All shipped helpers already self-guard; if double-guarding a `countUp` prop, read at render like FrontPage.

### Pitfall 4: The ink-line config on a bar chart
**What goes wrong:** `inkLineSeries` (LINE decorator, `showMark:"end"`) applied to a BarChart yields nothing/breaks.
**Avoid:** Author a distinct bar treatment. `almanacChartSx` (grid+axis, chart-type-agnostic) MAY be reused; the series colors/marks must be bar-specific.

### Pitfall 5: Float on money totals
**What goes wrong:** Large IRR total loses precision via `Number()`.
**Avoid:** decimal-exact `addDecimals` (promote or re-derive); a single `null` contribution → em-dash, never a false 0.

### Pitfall 6: Breaking a preserved behavior during "just a re-skin"
**What goes wrong:** Dropping the goal Undo, the opt-out precedence, the no-prediction row, or the paused-streak-neutral tone while swapping surfaces.
**Avoid:** Treat the state machines and the reversible-delete/opt-out/paused/locked branches as frozen logic; edit only presentation (surface tokens, typography variant, glyph tint).

### Pitfall 7: RTL/Persian-digit regressions
**What goes wrong:** Hardcoded `left`/`right`, un-`<bdi>`-wrapped numerals reorder in RTL.
**Avoid:** Logical props (`ms`/`me`, `textAlign:"end"`, `theme.direction`); every numeral run `<bdi>`-wrapped; figure columns logical-end aligned.

---

## Runtime State Inventory

> This is an in-place frontend re-skin, not a rename/migration. No stored data, service config, OS-registered state, secrets, or build artifacts reference anything being renamed — there are no renames. Categories verified below.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None — no DB keys, collection names, or IDs change (no data-layer touch) | None |
| Live service config | None — no external service config; frontend-only | None |
| OS-registered state | None — no tasks/daemons | None |
| Secrets/env vars | None — no new endpoint, no auth surface, no env var | None |
| Build artifacts | None new — zero new npm dependency; `vitest` config unchanged | None |

**i18n additions (not runtime state, but net-new persisted content):** `predictions:series.delta` ("Delta" / «اختلاف») and `predictions:total` ("Total" / «جمع») added to `frontend/src/i18n/locales/{en,fa}/predictions.json`. Confirmed absent today: the en file has `series.{predicted,actual}` and a top-level `delta.{over,under,onTrack}` but **no `series.delta` and no `total`**. [VERIFIED: read of `en/predictions.json`]

---

## Validation Architecture

> `workflow.nyquist_validation: true` [VERIFIED: `.planning/config.json`]

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.10 + @testing-library/react + @testing-library/jest-dom [VERIFIED: package.json] |
| Config file | `frontend/vitest.config.*` (present; existing feature tests run) |
| Quick run command | `cd frontend && npx vitest run src/features/goals src/features/predictions src/features/achievements` |
| Full suite command | `cd frontend && npm test` (`vitest run`) |

### Phase Requirements → Test Map
| Req | Behavior (must-be-true) | Test type | Automated command | Exists? |
|-----|-------------------------|-----------|-------------------|---------|
| UISC-02 | Points/streak NEVER money-formatted | grep gate + unit | `! grep -rn "formatMoney" frontend/src/features/achievements/` (must find none) | ✅ gate |
| UISC-02 | Zero new npm dependency | gate | `git diff --exit-code frontend/package.json frontend/package-lock.json` | ✅ gate |
| UISC-02 | Reduced-motion → final state (streak count, bars, stagger) | unit | streak/GoalCard test with `matchMedia(reduce)=true` asserts final text/width | ❌ Wave 0 (new assertions) |
| UISC-02 | Delta is the only colored forecast cell | unit | `PredictedVsActualCard.test.tsx` asserts predicted/actual neutral, delta grow/garnet/muted | ✅ extend existing |
| UISC-02 | Gold-seal only on earned badges; locked neutral | unit | `BadgeCard.test.tsx` asserts gold ring/glyph iff `earned`, neutral otherwise | ✅ extend existing |
| UISC-02 | Goal reversible-delete + Undo preserved | unit | extend goals test: delete → Undo re-creates | ✅ extend (GoalsPage has no test today) |
| UISC-02 | Opt-out precedence preserved | unit | `AchievementsPage.test.tsx` opt-out hides gallery even with data | ✅ extend existing |
| UISC-02 | Forecast total row is decimal-exact (no float) | unit | total-row test with large IRR strings; `null` contribution → em-dash | ❌ Wave 0 |
| UISC-02 | RTL/Persian-digit parity | unit | fa-locale render asserts `<bdi>` + Persian numerals on figures | ✅ extend existing |
| UISC-02 | Only 2 new i18n keys, en/fa parity | gate | assert `series.delta`/`total` present in both locales, no other key churn | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** quick run (the three feature dirs) + the grep gates.
- **Per wave merge:** full `npm test`.
- **Phase gate:** full suite green + all gates pass before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `GoalsPage.test.tsx` — no page-level test today; add reversible-delete/Undo + aggregate-hero + reduced-motion coverage.
- [ ] Reduced-motion assertions on `StreakHero` + `GoalCard` bar draw (final state).
- [ ] Forecast total-row decimal-exactness + `null`→em-dash test (depends on the `addDecimals` decision).
- [ ] i18n parity gate for `predictions:series.delta` + `predictions:total`.
- [ ] Grep gate script: no `formatMoney` under `features/achievements/`; `package.json` unchanged.

---

## State of the Art

| Old (v1.0 screen) | New (almanac re-skin) | Impact |
|-------------------|-----------------------|--------|
| `grey.100` / `Paper` surfaces | almanac Card `panel` + `leaf` hairline | Every card surface swaps token |
| `h4`/`h6` ad-hoc MUI variants | `sectionHeading` / `headlineFigure` / `microLabel` (frozen ramp) | Intentional variant remap, no new size |
| Forecast: BarChart + stacked category rows | BarChart (almanac-restyled) + predicted-vs-actual ledger table | D-01 table added; D-02 keeps bar |
| Reached = outlined Chip | `Stamp tone="paid"` (grow) | Uses shipped primitive |
| Earned badge = plain white card + check | Gold ring + gold-tinted glyph (no fill) | The named "gold-seal" payoff (D-04) |
| Streak = static `h4` integer | Optional `settle` count-up (raw, non-money) | The one Achievements count-up (D-03) |

**Not deprecated — inherited verbatim:** the palette (`theme/tokens.ts`), five type variants, 8-pt spacing, motion helpers, primitive APIs, all three data hooks, RTL/Jalali/Decimal engine.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `vitest.config` exists and the listed feature test files run under `npm test` today | Validation Architecture | LOW — test files verified present; config path assumed standard. Planner should confirm config filename in Wave 0. |
| A2 | The `ui-ux-pro-max` skill is not installed at `.claude/skills/` (dir empty/absent in this checkout) | Project skills | LOW — `ls .claude/skills/` returned nothing [VERIFIED empty]. If present elsewhere, its patterns still apply; nothing here contradicts standard MUI/a11y practice. |
| A3 | `almanacChartSx` (grid+axis sx) is safely reusable on the BarChart (it styles only chart-generic grid/axis class names) | Pitfall 4 / D-02 | LOW — the config comment states it is "Shared sx for BOTH LineChart and BarChart". [CITED: inkLine.ts:29-30] Verified in source. |

**All primitive/hook/screen/token facts in this document are `[VERIFIED]` against source read on 2026-07-20.** The above are the only non-verified inferences.

---

## Open Questions (all are planner decisions, none block the contract — mirror UI-SPEC §Open Questions)

1. **Forecast table implementation:** screen-local 3-figure table (recommended, least churn) vs extend `LedgerTable` to multi-figure columns (reusable for Phase 17). Recommendation: **screen-local** now; revisit `LedgerTable` extension in Phase 17.
2. **`almanacBarChartSx` reusable helper vs screen-local sx** (D-02). Recommendation: reusable sibling to `inkLine.ts` (mirrors the established pattern) if a second bar chart is foreseeable; else screen-local.
3. **Goals aggregate + count-up:** add the total-saved-vs-target aggregate footer (→ one `StatFigure` money count-up on Goals) vs ship Goals with no count-up. Recommendation: **add it** — it gives Goals its D-03 hero and exercises the aggregate-sum path. Requires the `addDecimals` decision (§Money discipline).
4. **Streak count-up:** settle the streak (the one Achievements count-up, raw `settle`) vs static. Recommendation: **settle** — a count-up of a count is consistent and money-free.
5. **`addDecimals` location:** promote `LedgerBand`'s private helper to `lib/money/decimalMath.ts` (recommended, reused Phase 17) vs re-derive screen-local. Recommendation: **promote.**

---

## Environment Availability

> Frontend-only; all dependencies already installed. No external services, runtimes, or CLI tools beyond the existing Vite/Vitest toolchain.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `@mui/material` | all screens | ✓ | 9.2.0 | — |
| `@mui/x-charts` | forecast BarChart (D-02) | ✓ | ^9.10.0 | — |
| `gsap` / `@gsap/react` | motion helpers | ✓ | 3.15.0 / 2.1.2 | — |
| `vitest` | validation | ✓ | 4.1.10 | — |

**No missing dependencies.** No `npm install` step this phase.

---

## Security Domain

> No new attack surface: frontend-only re-skin, no endpoint, no auth change, no new input field (AddEditGoalDialog validation/RHF untouched — skin only). Applicable ASVS categories:

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V5 Input Validation | no-change | Goal dialog RHF validation + digit normalization (`toEnglishDigits`) preserved verbatim; no new inputs |
| V6 Cryptography | no | Not touched |
| V2/V3/V4 Auth/Session/Access | no-change | `apiFetch` bearer + owner-scoped backend unchanged |

**Threat note:** the only mutation surface is the pre-existing goal delete/undo (reversible, owner-scoped). No XSS-new-sink introduced — all copy flows through i18n; numerals via `toPersianDigits`; figures via `formatMoney`. No `dangerouslySetInnerHTML`.

---

## Sources

### Primary (HIGH confidence — read directly this session, 2026-07-20)
- `frontend/src/components/almanac/{StatFigure,LedgerTable,LedgerRow,Stamp,Masthead,index}.tsx` + `charts/inkLine.ts`
- `frontend/src/motion/{index,settle,draw,stagger,reducedMotion}.ts`
- `frontend/src/lib/api/{useGoals,useSpendForecast,useAchievements}.ts`
- `frontend/src/features/goals/{GoalsPage,GoalCard,percent}.tsx/.ts`
- `frontend/src/features/predictions/{SpendForecastPage,PredictedVsActualCard}.tsx`
- `frontend/src/features/achievements/{AchievementsPage,StreakHero,PointsTally,BadgeCard,BadgeGallery,AchievementsWidget}.tsx`
- `frontend/src/features/frontpage/FrontPage.tsx` + `LedgerBand.tsx` (composition pattern + `addDecimals` gap)
- `frontend/src/lib/money/{formatMoney,decimalMath}.ts`, `frontend/src/lib/date/persianDigits.ts`
- `frontend/src/theme/tokens.ts` + `theme/index.ts` (tokens + type variants)
- `frontend/src/i18n/locales/en/predictions.json`
- `frontend/package.json`, `.planning/config.json`
- `.planning/phases/16-forward-looking-screens/{16-CONTEXT,16-UI-SPEC}.md`, `.planning/REQUIREMENTS.md`

### Secondary / Tertiary
- None — this is a codebase-grounded re-skin; no external/web sources needed.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — versions verified in `package.json`; nothing new added.
- Primitive/hook APIs: HIGH — every signature read from source.
- Preserved behaviors: HIGH — state machines read line-by-line.
- Two authored pieces (bar treatment, gold-seal geometry): MEDIUM — the contract is clear; exact geometry is executor discretion within tokens.
- `addDecimals` gap: HIGH — verified absent from `decimalMath.ts`, present only in `LedgerBand.tsx`.

**Research date:** 2026-07-20
**Valid until:** stable (internal codebase; re-verify only if Phase 13–15 primitives change before Phase 16 executes)
