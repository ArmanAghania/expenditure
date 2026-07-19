# Phase 14: Signature primitives - Pattern Map

**Mapped:** 2026-07-19
**Files analyzed:** ~20 net-new files (9 primitives + charts + colocated tests + gallery extension) under `frontend/src/components/almanac/` (D-01 — dir does not exist yet)
**Analogs found:** 20 / 20 (all idiom/structure analogs — this is greenfield code; no same-file precedent, but every pattern has a strong in-repo source)

> **Nature of this map:** Phase 14 creates a NET-NEW `frontend/src/components/almanac/` directory. There are no existing files to modify-in-place except `dev/almanac/AlmanacGallery.tsx` (EXTEND). The analogs below are **idiom/structure sources to copy from**, not the same file. Every primitive is presentational (props in → tokens/motion/formatMoney out), so the dominant analogs are: the shipped theme (`theme/index.ts`), the motion helpers (`motion/*`), the gallery (`AlmanacGallery.tsx`), and the two existing charts (`Trend.tsx` / `PredictedVsActualCard.tsx`).

> **Two locked doc-conflict resolutions carried from RESEARCH (CONTEXT wins):**
> 1. Directory = `frontend/src/components/almanac/` (D-01), NOT `features/shared/almanac/` (UI-SPEC draft).
> 2. UICO-03 = reusable `almanacChartSx`/`inkLineSeries` config + gallery demo ONLY (D-02). **Do NOT edit `Trend.tsx` / `PredictedVsActualCard.tsx` this phase** — they are read here purely as the composition target the config must merge with.

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `components/almanac/StatFigure.tsx` (+`.test.tsx`) | component (presentational) | transform (value→display) | `dev/almanac/AlmanacGallery.tsx` settle block (L72-104, 229-240) + `motion/settle.ts` | idiom-exact |
| `components/almanac/LedgerTable.tsx` / `LedgerRow.tsx` (+tests) | component | transform (rows→table) | `TransactionsPage.tsx` `renderRow` (L223-336) + gallery stagger demo (L242-261) | idiom (role-match) |
| `components/almanac/Masthead.tsx` (+`.test.tsx`) | component | request-response (static props) | gallery underline-sweep (L187-194, 97) + `motion/draw.ts` | idiom |
| `components/almanac/Stamp.tsx` (+`.test.tsx`) | component | request-response (static props) | `StalePriceBadge.tsx` (L53-64) — outlined semantic Chip idiom | idiom (role-match) |
| Card/Button/Chip/Dialog treatment (in `theme/index.ts` `components` + optional thin wrappers) | config (theme override) | — | `theme/index.ts` `components` block (L86-124) | idiom-exact |
| `components/almanac/YearWheel.tsx` (+`.test.tsx`) | component (custom SVG) | transform (2×12 series→radial + table) | **GREENFIELD geometry**; structural analogs: `motion/draw.ts`, `decimalMath.ts` `subtractDecimals` (L35), `dateAdapter.ts` (L14-22), gallery a11y-toggle pattern | greenfield + idiom |
| `components/almanac/charts/inkLine.ts` (+`.test.ts`) | utility (chart config) | transform (theme→sx/series) | `Trend.tsx` (L98-150) + `PredictedVsActualCard.tsx` (L107-135) | idiom-exact |
| `components/almanac/charts/InkLineChart.tsx` (optional wrapper) | component | request-response | `Trend.tsx` chart JSX (L95-162) | idiom |
| `dev/almanac/AlmanacGallery.tsx` | dev/demo (EXTEND) | — | the file itself (L45-269) | same-file |
| `components/almanac/*.test.tsx` | test | — | `StalePriceBadge.test.tsx` (harness L13-37) + `settle.test.ts` (reduced-motion stub L9-22) | idiom-exact |

---

## Shared Patterns

These cut across every primitive — copy them once, apply everywhere.

### Consume theme tokens via `useTheme()` — never a raw hex
**Source:** `dev/almanac/AlmanacGallery.tsx:46,54-66`
```typescript
const theme = useTheme();
// tokens read straight off the live theme (proves app-wide resolution):
// theme.palette.gold.main / .gold.dark / .turq.main / .grow.main / .error.main (garnet)
// theme.palette.leaf.main (hairline) / .text.primary (ivory) / .text.secondary (muted) / .text.disabled (faint)
```
Custom typography variants are already typed (`augmentation.d.ts:38-47`) — use `<Typography variant="microLabel" | "sectionHeading" | "headlineFigure">` directly. Palette tokens `gold`/`turq`/`grow`/`leaf` are typed the same way (`augmentation.d.ts:20-34`). **Apply to:** every primitive.

### Locale + direction come from `useLocale()`; figures through `formatMoney`
**Source:** `dev/almanac/AlmanacGallery.tsx:15-17,47,211-212` and `TransactionsPage.tsx:37-38,71`
```typescript
import { useLocale } from "../../features/locale/LocaleProvider"; // path adjusts to ../ depth from components/almanac/
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { toPersianDigits } from "../../lib/date/persianDigits";
const { locale } = useLocale();                 // "en" | "fa"; drives theme.direction
formatMoney(value /* Decimal STRING */, currency, locale); // Persian digits in fa, tabular
```
`formatMoney(value: string, currency: CurrencyCode, locale)` — `CurrencyCode = "IRR"|"USD"|"EUR"|"XAU"`. Never `Number()`/`parseFloat()` a money value for display (`formatMoney.ts:3`). **Apply to:** StatFigure, LedgerRow, YearWheel table, chart tooltips.

### RTL / numeral rules — logical props, `<bdi>`-wrapped numerals
**Source:** `TransactionsPage.tsx:289,298-302` and `PredictedVsActualCard.tsx:81,89-95`
```typescript
sx={{ textAlign: "end" }}                 // logical end — never "right"
<bdi>{formatMoney(row.amount, currency, locale)}</bdi>   // isolate the numeral run
```
Theme `components` overrides already avoid physical props and are asserted against `/"(left|right)"/` + `/row-reverse/` (`theme.test.ts:63-70`). **Apply to:** all primitives + the theme override block.

### Motion helpers with call-time reduced-motion guard
**Source:** `dev/almanac/AlmanacGallery.tsx:14,72-104` + `motion/{settle,draw,stagger}.ts`
```typescript
import { useGSAP, settle, draw, stagger } from "../../motion";
const scope = useRef<HTMLDivElement>(null);
useGSAP(() => {
  settle(target, render);                 // count-up — HERO figure only, opt-in (D-04)
  draw(".rule", { direction: theme.direction }); // sweep origin follows direction, mirrors RTL
  stagger(".row");                         // ordered fade+rise
}, { scope, dependencies: [/* deps */] });
```
Every helper no-ops to FINAL STATE when `prefersReducedMotion()` is true at call time (`settle.ts:19-22`, `draw.ts:22-25`, `stagger.ts:17-20`). **Apply to:** StatFigure (settle), Masthead (draw), LedgerTable (stagger), YearWheel (draw).

### Colocated test harness (RTL + i18n + locale)
**Source:** `StalePriceBadge.test.tsx:28-37` (component harness) + `settle.test.ts:9-22` (reduced-motion stub)
```typescript
// component render harness — providers required for useLocale/useTranslation:
render(
  <I18nextProvider i18n={i18n}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LocaleProvider>{ui}</LocaleProvider>
    </QueryClientProvider>
  </I18nextProvider>,
);
// reduced-motion FINAL-STATE assertions — stub matchMedia per test (setup.ts always returns matches:false):
vi.stubGlobal("matchMedia", (q: string) => ({ matches: true, media: q, /* …event stubs… */ }));
afterEach(() => vi.unstubAllGlobals());
```
There is **no shared `renderWithProviders`** — each test file builds its own harness (verified: no `test-utils` in repo). MUI icons expose `data-testid="<Name>Icon"` for querying (`StalePriceBadge.test.tsx:60`). **Apply to:** every `*.test.tsx`.

---

## Pattern Assignments

### `components/almanac/StatFigure.tsx` (component, transform) — UICO-01

**Analog:** `dev/almanac/AlmanacGallery.tsx` settle demo + `motion/settle.ts`

**Opt-in count-up core (D-04)** — copy the gallery's settle wiring, gate it behind a `countUp` prop (default `false`):
```typescript
// Source: AlmanacGallery.tsx:89-96 (verified in-repo). countUp defaults false → static formatMoney.
useGSAP(() => {
  if (!countUp) return;                    // opt-in only (D-04)
  settle(Number(value), (v) => {           // Number() = DISPLAY PROXY target ONLY
    if (ref.current) ref.current.textContent =
      locale === "fa" ? toPersianDigits(Math.round(v).toLocaleString("en-US"))
                      : Math.round(v).toLocaleString("en-US");
  });
}, { scope, dependencies: [countUp, value, locale] });
```
**Static/true figure** (always the source of truth, `AlmanacGallery.tsx:233-239`): `<Typography variant="headlineFigure" className="figure"><bdi>{formatMoney(value, currency, locale)}</bdi></Typography>`. Reduced-motion → `settle` renders final state regardless of `countUp` (`settle.ts:19-22`).
**Types/label:** figure = `headlineFigure`; label = `microLabel`; delta caption = `body2` + `grow`/`garnet` color (UI-SPEC §Typography L91-93). Props (indicative): `label`, `value: string`, `currency: CurrencyCode`, `delta?`, `countUp?: boolean`, `emphasis?: "gold"|"neutral"`.

---

### `components/almanac/LedgerTable.tsx` / `LedgerRow.tsx` (component, transform) — UICO-01

**Analog:** `TransactionsPage.tsx` `renderRow` (L223-336) — the current app **does NOT use MUI `<Table>`**; rows are `Paper`/`Box` flex rows in a `List`. LedgerTable is a denser, more tabular sibling but should follow the same figure/`<bdi>`/`textAlign:"end"` idiom.

**Right-aligned tabular figure row** (copy the signed-figure treatment, `TransactionsPage.tsx:287-303`):
```typescript
<Typography variant="body1" sx={{ textAlign: "end", color: /* neutral text.primary; grow/garnet only on delta */ }}>
  <bdi>{formatMoney(row.amount, currency, locale)}</bdi>
</Typography>
```
**Row rules + stagger** — hairline `leaf` row borders + `stagger()` reveal (`AlmanacGallery.tsx:99,242-261`; `stagger.ts`). Give each row a shared className and call `stagger(".ledger-row")` in the table's `useGSAP`.
**Gold total row** — the "one gold moment": a row with `borderTop: 1px solid theme.palette.gold.main`, `.figure` weight 600 (UI-SPEC §Typography L97, §Color reserved-for L128-130). Gold NEVER on a button/other fill.
**Column headers** = `microLabel`, right-aligned for figure columns. **States** (loading/empty/populated/total) mirror the four-state list idiom (`TransactionsPage.tsx:338-398`): CircularProgress with `aria-label`, distinct empty copy (UI-SPEC Copywriting L251-254). **Optional mini-bar** = proportional `turq`/`gold` `Box` behind/beside a figure. Props: `columns`, `rows`, `totalRow?`, `showMiniBars?`.

---

### `components/almanac/Masthead.tsx` (component, request-response) — UICO-01

**Analog:** `AlmanacGallery.tsx:187-194` (underline sweep) + `motion/draw.ts`

**Gold rule sweep** (copy directly):
```typescript
// Source: AlmanacGallery.tsx:97,190-193 + draw.ts. Rule is a Box; draw() scaleX-sweeps from logical start.
<Typography variant="sectionHeading">{title}</Typography>   // or headlineFigure for flagship masthead
<Box className="masthead-rule" sx={{ height: 3, width: 220, backgroundColor: theme.palette.gold.main, mt: 0.5 }} />
// in useGSAP: draw(".masthead-rule", { direction: theme.direction });  // origin mirrors under RTL
```
Eyebrow/dateline = `microLabel` (UI-SPEC L89-90). No drop-shadow — differentiated by hairline + value step (`theme/index.ts:97-108`). Props: `title`, `eyebrow?`, `dateline?`, `action?` (slot for an ordinary Button).

---

### `components/almanac/Stamp.tsx` (component, request-response) — UICO-01

**Analog:** `StalePriceBadge.tsx:53-64` — the closest existing "semantic outlined badge, color is the message" idiom.
```typescript
// Source: StalePriceBadge.tsx:55-63 — outlined, size small, semantic color via sx, aria-label carries meaning.
<Chip variant="outlined" size="small" label={label} aria-label={label}
      sx={{ color: "error.main" /* garnet for due/overdue/bounced */, transform: "rotate(-4deg)" }} />
```
**Key differences from the analog:** garnet (`theme.palette.error.main`) tint/hairline, `microLabel` label (mono, tracked, uppercase), rotate the **element** not the container (RTL flow safe, UI-SPEC L161), min 44×44px if interactive. `tone` maps to color/label — `due|overdue|bounced|paid|neutral`. Copy = UI-SPEC L256-259 (DUE/سررسید, OVERDUE/معوق, BOUNCED/برگشتی, PAID/پرداخت‌شده). Props: `label`, `tone?`, `rotate?`.

---

### Card / Button / Chip / Dialog treatment (config — extend `theme/index.ts` `components`) — UICO-01

**Analog:** `theme/index.ts:86-124` — the existing `components` overrides block (`MuiPaper`/`MuiDivider`/`MuiCssBaseline`). Extend it in place (executor's discretion: theme overrides preferred over new wrapper files, per CONTEXT D-01 discretion + RESEARCH L318-333).

**Extend the existing pattern** (each override uses the `({ theme }) => ({...})` callback form already in `MuiPaper`):
```typescript
// Source: theme/index.ts:100-113 override idiom. Add siblings inside components:{}.
MuiButton: {              // D-14-01 (LOCKED): outlined manuscript default / turq contained primary / garnet destructive.
  defaultProps: { disableElevation: true },
  styleOverrides: {
    outlined: ({ theme }) => ({ borderColor: theme.palette.leaf.main, color: theme.palette.text.primary }),
    // contained + color="primary" already = turq fill / ink text (primary.main = turq, index.ts:38). NO gold fill.
  },
},
// MuiChip: variant="outlined" leaf border, semantic grow/turq/garnet outline+text (mirror StalePriceBadge idiom).
// MuiDialog: inherits MuiPaper panel+leaf hairline; sectionHeading title, body1 content.
// Card = MUI Card (already MuiPaper-themed). Add hover-lift (CSS 150–300ms) only where interactive.
```
**Reusable destructive-Dialog pattern** — **Analog:** `features/shared/DeleteAttachmentConfirm.tsx:59-79` (the canonical garnet-confirm dialog):
```typescript
// Source: DeleteAttachmentConfirm.tsx:65-78 — Cancel (plain) + confirm color="error" variant="contained", busy-gated.
<DialogActions>
  <Button onClick={onClose} disabled={busy}>{cancelLabel}</Button>
  <Button color="error" variant="contained" onClick={handleConfirm} disabled={busy}>{confirmLabel}</Button>
</DialogActions>
```
Copy = UI-SPEC L266 (Delete {item}? / حذف {item}؟, "This can't be undone." confirm garnet + Cancel escape). Gallery demo may show it with placeholder copy — no data mutated (UI-SPEC L268).
**Button override tested** via theme-object assertions (`theme.test.ts:23-33` idiom) — assert `outlined` border = leaf, `primary.main` ≠ gold.

---

### `components/almanac/YearWheel.tsx` (component, custom SVG) — UICO-02

**GREENFIELD geometry** — no in-repo SVG-chart analog. Build custom SVG per RESEARCH Pattern 2 (L207-231). Structural analogs for the non-geometry parts:

**Net per month = `subtractDecimals` (never `Number()` for display).** **Analog:** `features/assets/decimalMath.ts:35` + its consumer `PredictedVsActualCard.tsx:7,74`:
```typescript
// Source: decimalMath.ts:35 (BigInt-exact). Import from features/assets/decimalMath.
import { subtractDecimals, absDecimal, isZeroDecimal } from "../../features/assets/decimalMath";
const net = subtractDecimals(income[i], spend[i]);   // Decimal string; formatMoney(net, currency, locale) for display
```
> Note: `decimalMath.ts` header says "assets-local; if a second feature needs it, promote it to lib/." YearWheel is that second consumer — planner should decide whether to promote it to `lib/money/` or import cross-feature. Flag as a small refactor decision (RESEARCH treats it as an import, L94).

**Petal draw with reduced-motion guard** — **Analog:** `motion/draw.ts` (scaleX-only). Per RESEARCH Pitfall 3 (L269-273), render each petal in a rotated `<g>` so `draw()`'s scaleX becomes a correct radial grow; reduced-motion → petals render fully drawn (`draw.ts:22-25`).
**Month/season derivation** — **Analog:** `lib/date/dateAdapter.ts:14-22` (persian calendar/locale) — reuse `react-date-object` `persian_fa` month names OR a local `microLabel` constant (RESEARCH A4). Season labels بهار/تابستان/پاییز/زمستان in `faint` `microLabel`.
**Always-in-DOM sr-only table (D-03)** — 12×{income,spend,net} `<table>`, visually-hidden via clip (NEVER `display:none` — RESEARCH L236). SVG carries `role="img"` + `aria-label` summary; focusable spokes with `tabIndex={0}` + `aria-label` (RESEARCH Pitfall 2 L263-267). Visible wheel↔table toggle — copy the gallery's `Switch`/state toggle idiom (`AlmanacGallery.tsx:50,116-132`). RTL = flip spoke angle sign, keep text upright (RESEARCH Pitfall 4). Copy = UI-SPEC L260-264. Props: `income: string[12]`, `spend: string[12]`, `currentMonth: number` (document 0- vs 1-based, RESEARCH A5).

---

### `components/almanac/charts/inkLine.ts` (utility, transform) — UICO-03

**Analog:** `Trend.tsx:98-150` + `PredictedVsActualCard.tsx:107-135` — the EXACT current x-charts usage the config must compose with (**read-only this phase, D-02**). The config exports plain objects the screens spread ALONGSIDE their existing `sx`/series in Phase 15+.

**Merge-safe design** (RESEARCH Pitfall 1 L257-261 — the existing `Trend.tsx:129-136` `sx` targets `lineClasses.line[data-series-id="approx"]` + `ChartsReferenceLine`s must survive):
```typescript
// Source: RESEARCH Pattern 1 (L164-203), VERIFIED against @mui/x-charts@9.10.0. Same sx-class-selector
// idiom Trend.tsx:129-136 already uses (lineClasses.line), so almanacChartSx MERGES, not replaces.
import { chartsGridClasses } from "@mui/x-charts/ChartsGrid";
import { axisClasses } from "@mui/x-charts/ChartsAxis";
import type { Theme } from "@mui/material/styles";

export const almanacChartSx = (theme: Theme) => ({
  [`& .${chartsGridClasses.line}`]: { stroke: theme.palette.leaf.main, strokeWidth: 1 }, // hairline grid
  [`& .${axisClasses.line}`]: { stroke: theme.palette.leaf.main },
  [`& .${axisClasses.tick}`]: { stroke: theme.palette.text.disabled },
  [`& .${axisClasses.tickLabel}`]: { fontFamily: '"JetBrains Mono","Vazirmatn Variable",monospace', fontSize: 12, fill: theme.palette.text.secondary },
});
export const inkLineSeries = (theme: Theme) => ({
  color: theme.palette.text.primary,                 // ivory ink stroke — NOT gold
  showMark: "end" as const,                          // gold endpoint at latest point ONLY (put on the EXACT series — Pitfall 5)
  mark: { shape: "circle" as const, fillColor: theme.palette.gold.main, strokeColor: theme.palette.gold.main },
});
```
**Must compose with (do NOT edit):** `Trend.tsx` currently sets `series[].color: theme.palette.primary.main` + `connectNulls:false` + `showMark:false` (L115-127) and the approx-dash `sx` (L132-135); `PredictedVsActualCard` sets predicted=`text.disabled`, actual=`primary.main` (L125,131). The ink-line series should target: predicted→`text.disabled`(faint), actual→`turq.main` (RESEARCH L202). `valueFormatter → formatMoney` numeral path is UNCHANGED (`Trend.tsx:107`, `PredictedVsActualCard.tsx:59-60`). `Number()` only for plot geometry via the existing `num()` gap-vs-zero discipline (`Trend.tsx:71-76`). **Verify import paths in-container** (RESEARCH A3 — `chartsGridClasses`/`axisClasses` also re-exported from package root in v9).

**Optional `InkLineChart.tsx` wrapper** (Claude's discretion) — **Analog:** the whole `Trend.tsx` chart JSX (L95-162); a thin `<LineChart grid={{horizontal:true}} sx={almanacChartSx(theme)} …>` composing `inkLineSeries`.

---

### `dev/almanac/AlmanacGallery.tsx` (dev/demo — EXTEND)

**Analog:** the file itself (L45-269). Add one demo section per new primitive following the existing section rhythm (`<Typography variant="sectionHeading" gutterBottom>` + a `<Paper>` block, e.g. L225-261). Reuse the existing controls: reduced-motion `Switch` (L116-125), Replay (L126-128), locale/RTL toggle (L129-131), and the `useGSAP` matchMedia-override reduced-motion demo trick (L72-104). Add the **YearWheel wheel↔table toggle** using the same `useState` + `Switch` idiom (L50, L116-125). Keep it DEV-guarded (already lazy + `import.meta.env.DEV` gated in Router — L24-26). Do not add production copy/auth.

---

## No Analog Found

No file is fully without a pattern source. The single genuinely-greenfield artifact:

| File | Role | Data Flow | Reason | Fallback |
|------|------|-----------|--------|----------|
| `components/almanac/YearWheel.tsx` (SVG geometry only) | component | transform | No existing SVG/radial-chart component in the repo; all charts are `@mui/x-charts`. Geometry is custom inline trig. | RESEARCH Pattern 2 (L207-231) supplies the recipe; motion/decimal/date/a11y sub-parts all have in-repo analogs (listed above). |

---

## Metadata

**Analog search scope:** `frontend/src/{theme,motion,dev/almanac,lib/money,lib/date,components}` + `frontend/src/features/{networth,predictions,assets,transactions,shared}`
**Files scanned:** ~25 (read in full: `theme/index.ts`, `theme/augmentation.d.ts`, `theme/theme.test.ts`, `motion/{settle,draw,stagger,index,reducedMotion}.ts`, `motion/settle.test.ts`, `dev/almanac/AlmanacGallery.tsx`, `features/networth/Trend.tsx`, `features/predictions/PredictedVsActualCard.tsx`, `features/shared/DeleteAttachmentConfirm.tsx`, `features/assets/decimalMath.ts`, `features/assets/StalePriceBadge.tsx`, `features/assets/StalePriceBadge.test.tsx`, `features/transactions/TransactionsPage.tsx`, `lib/date/{persianDigits,dateAdapter}.ts`, `lib/date/apiDate.ts` head, `lib/money/formatMoney.ts` head)
**Key idioms confirmed:** no MUI `<Table>` in repo (rows are flex `Paper`/`List`); no shared `renderWithProviders` (per-file harness); `subtractDecimals` is assets-local (promotion decision for YearWheel); theme overrides use `({ theme }) => ({...})` callback form; MUI icons queried via `data-testid="<Name>Icon"`.
**Pattern extraction date:** 2026-07-19
