# Phase 16: Forward-looking screens - Pattern Map

**Mapped:** 2026-07-20
**Files analyzed:** 12 modified screen/component files + 8 shared primitives/helpers consumed (no new files strictly required; `almanacBarChartSx` is the one optional new file)
**Analogs found:** 12 / 12 (every file is a re-skin-in-place with a shipped Phase-14/15 analog)

> **Frontend-only re-skin.** Every screen file below ALREADY EXISTS and is edited in place. No new endpoint, no wire-type change, no new dependency. The "analog" for HOW to re-skin is the shipped **Phase-15 front page** (`features/frontpage/*`) plus the **Phase-14 primitives** (`components/almanac/*`). The planner copies the *composition patterns* (Masthead heading, `grey.100` → almanac Card, one orchestrated load sequence, reduced-motion guard) from the front page into each of the three screens.
>
> **LOAD-BEARING RULE (repeated per-file below):** money → `formatMoney(value, currency, locale)` on Decimal strings, `<bdi>`-wrapped, arithmetic via `decimalMath`. **Points, streaks, and % are NEVER money-formatted** — they render via `toPersianDigits(x)` (fa) / `String(x)` (en), `<bdi>`-wrapped. `Number()` is allowed ONLY for isolated plot/bar geometry (`percent.ts`, the `num()` idiom).

---

## File Classification

| Modified File | Role | Data Flow | Closest Shipped Analog | Match Quality |
|---------------|------|-----------|------------------------|---------------|
| `features/goals/GoalsPage.tsx` | page/container | request-response (CRUD host) | `features/frontpage/FrontPage.tsx` (shell + Masthead + state IIFE + one load seq) | role-match (both are Container + state-machine page shells) |
| `features/goals/GoalCard.tsx` | component (card) | transform/display | `features/frontpage/LedgerBand.tsx` rows + `LedgerRow` mini-bar + `Stamp` (paid) | role+flow match |
| `features/goals/AddEditGoalDialog.tsx` | component (dialog) | CRUD form | (skin-only; inherits almanac `Dialog` theme override — no bespoke analog) | theme-inherited |
| `features/goals/percent.ts` | utility | geometry-only coercion | (reused verbatim; the sanctioned `Number()` isolation) | reused as-is |
| `features/predictions/SpendForecastPage.tsx` | page/container | request-response (read-only) | `features/frontpage/FrontPage.tsx` shell + `SpendForecastPage` own states | role-match |
| `features/predictions/PredictedVsActualCard.tsx` | component (table + chart) | transform/display | `features/frontpage/LedgerBand.tsx` (`LedgerTable` grammar) + `charts/inkLine.ts` (`almanacChartSx`) | flow-match (D-01/D-02 — see note) |
| `features/achievements/AchievementsPage.tsx` | page/container | request-response (read-only) | `features/frontpage/FrontPage.tsx` shell + own 5-state machine | role-match |
| `features/achievements/StreakHero.tsx` | component (hero figure) | transform/display | `components/almanac/StatFigure.tsx` (visual language) + `motion/settle.ts` (D-03 count-up) | flow-match — **NOT the `StatFigure` component** (money-formats) |
| `features/achievements/PointsTally.tsx` | component (figure) | display | `StreakHero` own neutral integer treatment | reused pattern |
| `features/achievements/BadgeCard.tsx` | component (card) | display | shipped `BadgeCard` neutral treatment + `Stamp` motif (D-04 gold-seal is BESPOKE, not `Stamp`) | role-match |
| `features/achievements/BadgeGallery.tsx` | component (grid) | display | shipped grid + `LedgerTable` stagger pattern (`stagger(".ledger-row")`) | reused + stagger |
| `features/achievements/AchievementsWidget.tsx` | component (widget) | display | `StreakHero`/`PointsTally` money-free treatment | reused pattern |

**Shared primitives/helpers consumed (read-only, not modified):**
`components/almanac/{Masthead, StatFigure, LedgerTable, LedgerRow, Stamp}`, `motion/{settle, draw, stagger, reducedMotion, useGSAP}`, `lib/money/{formatMoney, decimalMath}`, `lib/date/persianDigits`, `features/goals/percent.ts`.

---

## Pattern Assignments

### Screen 1 — Goals

#### `features/goals/GoalsPage.tsx` (page, request-response)

**Analog:** `features/frontpage/FrontPage.tsx` (shell + Masthead + one load sequence) — the current `GoalsPage` keeps its entire data/state/delete-Undo logic; only the heading + surfaces change.

**Copy the shell from FrontPage (`FrontPage.tsx:65-74, 106-120, 161-170`):**
- Add `const scope = useRef<HTMLDivElement>(null)` + `const theme = useTheme()` + `const reducedMotion = prefersReducedMotion()`.
- Wrap the return in `<Container ref={scope} maxWidth="md" sx={{ py: 4 }}>` (keep `maxWidth="md"`; front page uses `lg`).
- Replace the current `<Typography variant="h4">{t("goals:heading")}</Typography>` + Add-button `Box` (`GoalsPage.tsx:141-153`) with the compact **almanac heading** — either the `Masthead` primitive (`Masthead.tsx:22`, props `title` + optional `action`) with the **Add-goal `Button` in the `action` slot**, or a `sectionHeading` + gold underline sweep. The Add button stays `variant="contained"` `turq` (`startIcon={<AddIcon/>}`, existing `openCreateDialog`).

**Masthead usage to replicate (`FrontPage.tsx:166-170`):**
```tsx
<Masthead
  title={t("goals:heading")}
  action={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>{t("goals:add")}</Button>}
/>
```

**One orchestrated load sequence (`FrontPage.tsx:106-111` + `Masthead.tsx:26-33`):** the Masthead self-runs its own gold-rule `draw`. `GoalCard`s stagger in and each progress bar draws — drive via a `useGSAP` on `scope` calling `draw`/`stagger` on card/bar classes (see `LedgerTable.tsx:67-72` for the `stagger(".ledger-row")` idiom to mirror). Reduced-motion is auto-handled by every helper's call-time guard.

**PRESERVE VERBATIM:** the four states IIFE (`GoalsPage.tsx:99-137`), the reversible-delete + Undo `Snackbar` (`GoalsPage.tsx:64-97, 165-178`), `AddEditGoalDialog` mount. **No `DestructiveConfirmDialog`** (delete is reversible — neutral trash, no confirm).

**Optional aggregate hero (D-03, planner discretion):** if a total-saved-vs-target footer is added, it is the screen's ONE count-up via `StatFigure countUp` (money) — see the `StatFigure` excerpt under Shared Patterns. If omitted, **Goals has no count-up.**

---

#### `features/goals/GoalCard.tsx` (component, transform/display)

**Analog:** `features/frontpage/LedgerBand.tsx` rows + `LedgerRow` mini-bar (`LedgerRow.tsx:96-108`) + `Stamp` paid tone (`Stamp.tsx:23`).

**The single required surface change** (`GoalCard.tsx:64`): replace `grey.100` with the almanac Card surface —
```tsx
// FROM: <Card sx={{ bgcolor: "grey.100", p: 3, mb: 1 }}>
// TO:   panel + leaf hairline (the front-page card grammar)
<Card sx={{ bgcolor: "background.paper", border: "1px solid", borderColor: "leaf.main", p: 3, mb: 1 }}>
```

**Progress bar → almanac treatment (`GoalCard.tsx:124-126`):** keep the `barValue`/`rawPct`/`isReached` geometry from `percent.ts` (`GoalCard.tsx:52-54`) UNCHANGED. Either restyle the existing `LinearProgress` (`turq` fill on a `leaf`/`faint` track) OR compose a `LedgerRow` mini-bar (`LedgerRow.tsx:5-11`, `tone:"turq"`, `fraction: barValue/100` — geometry only, clamped). The bar `draw`s on load; reduced-motion → final width.

**"Reached" chip → `Stamp` (`GoalCard.tsx:115-122` → `Stamp.tsx:23`):** replace the outlined `Chip` with `<Stamp label={t("goals:reached")} tone="paid" />` (paid → `grow`) when `isReached`.

**PRESERVE VERBATIM — the money/non-money split is already correct here:**
- `%` figure is a **plain ratio, NEUTRAL `ivory`** via `pctLabel` (`GoalCard.tsx:58`) — `toPersianDigits` in fa, `<bdi>`, **NOT `formatMoney`**, may exceed 100%. Keep as-is; only remap `variant="h6"` → `sectionHeading`/`headlineFigure`-scaled.
- current/target figures via `formatMoney` (`GoalCard.tsx:132-140`) + `StalePriceBadge` (`GoalCard.tsx:141-144`) — reused verbatim, total never blanked.
- 44×44 Edit/Delete `IconButton`s + aria-labels (`GoalCard.tsx:79-96`) — **neutral trash, NO garnet** (reversible delete). Preserved.
- Deadline/linked-count `muted` lines (`GoalCard.tsx:147-165`) — neutral, no urgency.

---

#### `features/goals/AddEditGoalDialog.tsx` (dialog, CRUD form)

**Analog:** none bespoke — inherits the almanac `Dialog` theme override automatically (`panel` + `leaf` hairline + serif `sectionHeading` title). **Skin only:** Cancel = `text` button; primary = `contained` `turq`. All RHF validation, `react-multi-date-picker`, digit normalization, and the disabled-until-valid primary are **untouched**.

---

### Screen 2 — Spend forecast

#### `features/predictions/SpendForecastPage.tsx` (page, read-only)

**Analog:** `features/frontpage/FrontPage.tsx` shell. The current page already has the correct Container + 4-state IIFE (`SpendForecastPage.tsx:37-79`) and the Jalali `monthLabel` (`SpendForecastPage.tsx:34-35`).

**Change:** remap `<Typography variant="h4">{t("predictions:nav")}</Typography>` + the period line (`SpendForecastPage.tsx:73-76`) to the **compact almanac heading** (`sectionHeading` "Spend forecast" + gold underline sweep) with the `microLabel` period eyebrow. Use `Masthead` with `title={t("predictions:nav")}` + `dateline={t("predictions:period", { month: monthLabel })}` (`Masthead.tsx:9,59-67` renders `dateline` as a `microLabel`). Wrap return in `<Container ref={scope}>`. **No CTA** (read-only). Preserve all 4 states.

---

#### `features/predictions/PredictedVsActualCard.tsx` (component, table + chart) — **D-01 + D-02**

**Analog:** `features/frontpage/LedgerBand.tsx` (LedgerTable grammar, gold total row) + `components/almanac/charts/inkLine.ts` (`almanacChartSx` sibling pattern).

**Surface change (`PredictedVsActualCard.tsx:100`):** `grey.100` → `background.paper` + `leaf` hairline (as GoalCard).

**D-01 — the predicted/actual/delta table.** CRITICAL: the shipped `LedgerTable`/`LedgerRow` render **label + ONE figure** per row (`LedgerRow.tsx:76-95`) — a 3-figure predicted/actual/delta grid is **NOT** its native row model. Two faithful paths (planner's choice, both no-new-dep):
1. **Screen-local almanac table (recommended, least churn):** compose a `Box`/CSS-grid table reusing `LedgerTable`'s *visual grammar* — copy directly:
   - Header row: `microLabel` columns, figure columns `textAlign:"end"` + `marginInlineStart:"auto"`, `borderBottom: 1px solid leaf.main` (`LedgerTable.tsx:106-130`).
   - Body rows: `borderBottom: 1px solid leaf.main`, `py:1`, label `body1` logical-start, figures `.figure` mono `fontVariantNumeric:"tabular-nums"` `textAlign:"end"` (`LedgerRow.tsx:63-95`).
   - Gold total row: `borderTop: 1px solid gold.main`, `fontWeight:600` (`LedgerTable.tsx:145-156`).
2. **Extend `LedgerTable`** to multi-figure columns (reusable for Phase 17) — larger.

**Delta is the ONLY colored cell** — reuse the existing `renderDelta` logic verbatim (`PredictedVsActualCard.tsx:65-84`): `isZeroDecimal(delta)` → `muted` on-track; `delta.startsWith("-")` → `grow` under; else `garnet` over; magnitude via `formatMoney(absDecimal(delta), ...)`. **Predicted + actual figures stay NEUTRAL `ivory`** (`PredictedVsActualCard.tsx:87-97`). No-prediction rows keep the neutral caption (`PredictedVsActualCard.tsx:165-184`).

**Gold total row (recommended, NEW copy `predictions:total`):** sum total predicted vs total actual via `decimalMath` — copy the exact `addDecimals`/`negate` BigInt-sum idiom from `LedgerBand.tsx:61-70, 102-109` (**never `Number()` on money**; a single null → em-dash).

**D-02 — KEEP the BarChart, almanac-restyled (deviation from UI-SPEC's table-only rec).** The shipped `charts/inkLine.ts` `almanacChartSx` (`inkLine.ts:31-45`) IS reusable for the BarChart's **grid + axis** (grid/axis class names are shared between LineChart and BarChart — see `inkLine.ts:29-30` comment). `inkLineSeries` (`inkLine.ts:50-58`) is LINE-only — do NOT apply it to bars.
- Copy `almanacChartSx(theme)` spread onto the existing `BarChart` (`PredictedVsActualCard.tsx:107-135`), enabling `grid={{ horizontal: true }}`.
- Restyle series to almanac tokens: predicted = `theme.palette.text.disabled`/`faint` (already `text.disabled` at line 125), actual = `theme.palette.turq.main` (currently `primary.main` at line 131). Semantic per D-02.
- **Optional new `almanacBarChartSx` helper** (executor discretion — reusable sibling to `inkLine.ts`, or screen-local sx). If created, place at `components/almanac/charts/` mirroring `inkLine.ts`'s `(theme: Theme) => ({...})` shape.
- `valueFormatter`/`moneyFormatter` UNCHANGED (`PredictedVsActualCard.tsx:59-60`) — `num()` coercion (`PredictedVsActualCard.tsx:51`) stays isolated to plot geometry.

---

### Screen 3 — Achievements

#### `features/achievements/AchievementsPage.tsx` (page, read-only)

**Analog:** `features/frontpage/FrontPage.tsx` shell. Current page has the correct Container + **5-state machine** (opt-out → loading → error → empty → populated, `AchievementsPage.tsx:39-100`).

**Change:** remap `<Typography variant="h4">{t("achievements:heading")}</Typography>` (`AchievementsPage.tsx:103-105`) to the compact almanac heading (`Masthead` / `sectionHeading` + gold underline). Wrap in `<Container ref={scope}>`, add the one orchestrated load sequence (heading sweep → streak settles → points static → badge seals stagger — see Motion table below). **PRESERVE the opt-out gate (D-05) FIRST** (`AchievementsPage.tsx:42-56`) and the populated order streak → points → gallery (`AchievementsPage.tsx:93-99`).

---

#### `features/achievements/StreakHero.tsx` (hero, transform/display) — **D-03 count-up**

**Analog:** `components/almanac/StatFigure.tsx` — adopt its **visual language ONLY**, NOT the component.
> **CRITICAL:** `StatFigure` runs `value` through `formatMoney` (`StatFigure.tsx:50`) — the streak is a **plain integer, not money**. Do NOT pass the streak through `StatFigure`. Keep the existing `num()` = `toPersianDigits`/ASCII pipeline (`StreakHero.tsx:30`).

**Surface (`StreakHero.tsx:37`):** `grey.100` → `background.paper` + `leaf` hairline.

**Adopt StatFigure's visual layout (`StatFigure.tsx:74-92`):** `microLabel` eyebrow + serif `headlineFigure`/`sectionHeading` count (remap the current `variant="h4"` at `StreakHero.tsx:46`) + the flame glyph. Count stays **NEUTRAL `ivory`** (`text.primary`).

**D-03 count-up (the screen's ONE count-up, optional) — copy the `settle` wiring from `StatFigure.tsx:52-71` but on a PLAIN INTEGER (no `formatMoney`):**
```tsx
// adapt StatFigure.tsx:52-71 — animate a numeric proxy, re-typeset via toPersianDigits, NOT formatMoney
useGSAP(() => {
  const setExact = () => { if (ref.current) ref.current.textContent = num(streak.current); };
  const tween = settle(streak.current, (v) => {
    if (ref.current) ref.current.textContent = num(Math.round(v));
  });
  if (tween) tween.eventCallback("onComplete", setExact); else setExact();
}, { scope, dependencies: [streak.current, locale] });
```
`settle` (`settle.ts:14-30`) self-guards reduced-motion → final state, no overshoot. If omitted, render static (existing behavior).

**PRESERVE VERBATIM (D-03 non-punitive):** paused flame → `muted`/`text.disabled` (never red/broken) (`StreakHero.tsx:41-43`); paused neutral line (`StreakHero.tsx:53-57`); longest/total foregrounded (`StreakHero.tsx:60-65`). All numerals `<bdi>`-wrapped, `toPersianDigits`, **never `formatMoney`**.

---

#### `features/achievements/PointsTally.tsx` (figure, display)

**Analog:** its own shipped neutral treatment — already correct. **Surface only** (`PointsTally.tsx:27`): `grey.100` → `background.paper` + `leaf`; remap `variant="h6"` → `sectionHeading`/`.figure`. **NEUTRAL `ivory` integer, `Stars` glyph `muted`, NO count-up, NO `formatMoney`, NO gold** (`PointsTally.tsx:24,29-33`) — points aren't income. Static (the forecast/points never count up).

---

#### `features/achievements/BadgeCard.tsx` (card, display) — **D-04 gold-seal (BESPOKE)**

**Analog:** the shipped `BadgeCard` neutral treatment (kept for locked) + the `Stamp` motif (`Stamp.tsx:23`) for *contrast* — **the gold-seal is BESPOKE on BadgeCard, NOT the `Stamp` primitive** (Stamp keeps its garnet/status identity for due/overdue/چک).

**Surface (`BadgeCard.tsx:79-86`):** earned/locked both move off `grey.100`/`background.paper` to the almanac Card (`panel` + `leaf`).

**Earned "gold seal" (D-04) — the ONE sanctioned gold addition:** a **gold `leaf`/`gold` hairline RING + the family glyph tinted `gold`** — **NEVER a gold fill**. Currently the earned glyph is `text.primary` (`BadgeCard.tsx:88-94`); tint it `gold.main` for earned, keep `CheckCircleOutlined` `grow` marker (`BadgeCard.tsx:104`). Optionally echo the `Stamp` rotation (`Stamp.tsx:41` `transform: rotate(-4deg)`) if it composes cleanly — else compose from Card + gold hairline + gold glyph.

**Locked seal — PRESERVE the v1.0 neutral treatment (D-08):** `leaf`/`faint` ring, `faint`/`text.disabled` glyph + opacity (`BadgeCard.tsx:91-93, 119`), `LockOutlined`, honest criterion hint (`BadgeCard.tsx:124-131`). **Never gold, never red, never shame.** Gold is OFF the locked badge.

**No money anywhere in this feature** (`BadgeCard.tsx:30`) — dates via `apiToDateObject` (`BadgeCard.tsx:140-149`), digits via `toPersianDigits` (`BadgeCard.tsx:76`).

---

#### `features/achievements/BadgeGallery.tsx` (grid, display)

**Analog:** its own responsive grid + earned-first stable sort (`BadgeGallery.tsx:19-36`) — PRESERVED. Add the **stagger-in** for seals — copy the `stagger(".ledger-row")` idiom from `LedgerTable.tsx:67-72` (tag each `BadgeCard` wrapper with a class, run `stagger` on it in a `useGSAP` on a scope ref). Reduced-motion → static (helper self-guards).

---

#### `features/achievements/AchievementsWidget.tsx` (widget, display)

**Analog:** `StreakHero`/`PointsTally` money-free treatment. **Surface only** (`AchievementsWidget.tsx:66`): `grey.100` → `background.paper` + `leaf`. Preserve the money-free streak/latest-badge lines (`AchievementsWidget.tsx:80-104`), first-run empty (`AchievementsWidget.tsx:72-76`), opt-in gating (at mount site). Compact Heading `h6` → almanac variant. **No `formatMoney`** (`AchievementsWidget.tsx:33,58`).

---

## Shared Patterns

### Surface migration — `grey.100` → almanac Card (applies to EVERY re-skinned card)
**Source pattern:** `LedgerBand`/front-page cards use `background.paper` (`panel`) + a `leaf` hairline. Apply to `GoalCard.tsx:64`, `PredictedVsActualCard.tsx:100`, `StreakHero.tsx:37`, `PointsTally.tsx:27`, `BadgeCard.tsx:82`, `AchievementsWidget.tsx:66`.
```tsx
sx={{ bgcolor: "background.paper", border: "1px solid", borderColor: "leaf.main", p: 3 }}
```

### Compact almanac heading (applies to all 3 page files)
**Source:** `Masthead.tsx:22-82` — `title` (serif `sectionHeading`) + optional `dateline`/`action`, self-runs a gold-rule `draw({ direction })` sweep from the logical start (`Masthead.tsx:26-33`). Reserve the FULL identity Masthead for the front page; secondary screens use the compact treatment.
```tsx
<Masthead title={t(...)} dateline={...} action={...} />
```

### One orchestrated load sequence + reduced-motion guard (all 3 screens)
**Source:** `FrontPage.tsx:74, 106-120` + `motion/*`.
- `const reducedMotion = prefersReducedMotion()` at render (`reducedMotion.ts:11`, call-time, mandatory hard guard).
- `useGSAP(() => { draw(".rule-class", { direction: theme.direction }); }, { scope, dependencies: [...] })` (`FrontPage.tsx:106-111`).
- Row/card reveal: `stagger(".row-class")` (`LedgerTable.tsx:67-72`).
- Every helper (`draw`/`stagger`/`settle`) self-guards reduced-motion → **final state, no animation** (`draw.ts:22-24`, `settle.ts:19-22`). **At most ONE count-up per screen.**

### Count-up (opt-in hero only — Goals aggregate money / Achievements streak integer)
**Source (money):** `StatFigure.tsx:36-71` — opt-in `countUp` prop; animates a numeric proxy, re-typesets each frame via `formatMoney`, lands exactly on the true figure, `onComplete` sets exact. Front-page usage `Headline.tsx:87-94` (`countUp={total != null && !reducedMotion}`).
**Source (non-money streak):** adapt the SAME `settle` wiring but re-typeset via `toPersianDigits`, NOT `formatMoney` (see StreakHero excerpt above).

### Money vs non-money (LOAD-BEARING — every figure)
- **Money** → `formatMoney(value, currency, locale)` (`formatMoney.ts:125-129`, `null`/`""` → em-dash placeholder), `<bdi>`-wrapped; arithmetic via `decimalMath` exports: `subtractDecimals`, `divideDecimals`, `absDecimal`, `isZeroDecimal`, `percentString` (`decimalMath.ts:35,48,71,88,93`). **NEVER `Number()`/`parseFloat()` on money.**
- **NOT money** (goal %, streak days, longest/total, points) → `toPersianDigits(x)` (fa) / `String(x)` (en) (`persianDigits.ts:3-5`), `<bdi>`-wrapped, **NEVER `formatMoney`**.
- **Geometry-only `Number()`** allowed for bar/plot widths ONLY: `percent.ts:7-11` (goal bar), `PredictedVsActualCard.tsx:51` (`num()`), `LedgerRow.tsx:61` (mini-bar clamp).

### Delta / semantic color (forecast + goal Stamp)
**Source:** `PredictedVsActualCard.tsx:65-84` (`renderDelta`: `grow` under / `garnet` over / `muted` on-track — delta is the ONLY colored cell) and `Stamp` tone map (`Stamp.tsx:27-32`: paid→`grow`). Reused verbatim.

---

## No Analog Found

None. Every file is a re-skin-in-place of a shipped v1.0 screen; the composition analog is the shipped Phase-15 front page and the Phase-14 primitive library. The single genuinely-optional NEW artifact is `almanacBarChartSx` (D-02) — its structural sibling/template is `components/almanac/charts/inkLine.ts` (`almanacChartSx`, `inkLine.ts:31-45`).

---

## Metadata

**Analog search scope:** `frontend/src/features/{goals,predictions,achievements,frontpage}`, `frontend/src/components/almanac/**`, `frontend/src/motion/**`, `frontend/src/lib/{money,date}`.
**Files scanned:** 20 (12 screen/component files + 8 shared primitives/helpers).
**Pattern extraction date:** 2026-07-20
