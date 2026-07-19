# Phase 14: Signature primitives - Context

**Gathered:** 2026-07-19
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 14 delivers the **reusable almanac signature primitives** — the second phase of the v1.1 "Ledger Almanac" overhaul, built ON TOP OF the shipped Phase-13 foundation. Three requirements:

1. **UICO-01** — restyle/build the shared primitives to the almanac language: **Masthead**, **StatFigure** (serif headline figure + `settle` count-up), **LedgerTable/LedgerRow** (right-aligned tabular figures, hairline rows, gold `border-top` total row, optional inline mini-bars), **Stamp** (garnet, rotated — چک/status callout), and the **Card / Button / Chip / Dialog** set (the ordinary-Button/`primary` treatment is finalized here).
2. **UICO-02** — a reusable **`YearWheel`** component: radial Jalali financial year (12 Persian-month spokes, income petals grow outward = gold, spending petals inward = turquoise, 4 seasons quartered + labeled, current Jalali month lit) as a **custom SVG**, with a **mandatory accessible tabular/aria fallback**. Signature: `<YearWheel income[12] spend[12] currentMonth />`.
3. **UICO-03** — restyle the `@mui/x-charts` trend/forecast charts to the almanac **"ink-line"** treatment (gold endpoint, hairline grid), reusing the existing chart data paths.

Delivered as **reusable components + their `/dev/almanac` gallery demos** — this phase ships **NO real screen re-skins** (Dashboard = Phase 15; other screens = Phases 16–18). The primitives consume the Phase-13 theme tokens + motion helpers; **zero new npm dependencies**.

**Out of scope:** any real-screen re-skin (Phases 15–18), new product features, the light "ivory paper" theme variant (v1.1 stretch). Re-platforming off MUI is rejected. Wiring the YearWheel/charts to live data is the consuming screens' job (Phase 15+), not this phase.
</domain>

<locked_inputs>
## Locked Upstream (do NOT re-decide — read before planning)

- **`.planning/phases/14-signature-primitives/14-UI-SPEC.md`** (APPROVED, 6/6 dimensions) — the concrete visual + interaction contract for every primitive: token→component mapping, the 5 inherited type variants per primitive, the gold reserved-for list, the **finalized ordinary-Button decision** (outlined-manuscript default / `turq` contained primary / garnet destructive — **gold-filled buttons BANNED**), the YearWheel-as-custom-SVG + mandatory a11y-table requirement, the ink-line chart treatment, and the ~14 bilingual (en/fa, ZWNJ-preserved, Persian-digit) copy elements. **The primary implementation reference.**
- **`.planning/phases/13-design-system-foundation/13-UI-SPEC.md`** + shipped Phase-13 code — the foundation these primitives consume (do NOT re-specify it): `createAppTheme` tokens (`palette.gold/turq/grow/leaf`, dark bg, `error.main=garnet`, interim `primary=turq`, 5 typography variants, hairline `leaf` overrides), `src/motion/` helpers (`settle`/`draw`/`stagger` + the call-time `prefersReducedMotion()` guard), and the DEV-guarded `/dev/almanac` gallery.
- **`.planning/design/ALMANAC-DESIGN-SYSTEM.md`** (LOCKED) — the layout devices (Masthead, ledger tables, Stamp, drop-cap, pull-quote), the YearWheel spec, the ink-line chart motion, the anti-cliché checklist. Invent nothing beyond it.
- **`.planning/REQUIREMENTS.md`** — UICO-01/02/03 text + §Constraints (keep MUI; zero new deps; Decimal/`formatMoney` + Persian digits + RTL parity; radial charts ship a tabular/aria fallback; `prefers-reduced-motion` honored) + §Out of scope.

The discussion below only resolves the *implementation* decisions those documents left open.
</locked_inputs>

<decisions>
## Implementation Decisions

### Primitive home + API (D-01)
- **D-01: New dedicated directory `frontend/src/components/almanac/`** (a peer of `theme/` and `motion/`), holding the ~9 primitives as **generic, data-agnostic PRESENTATIONAL components** with clean props — e.g. `<LedgerTable columns rows totalRow?/>`, `<StatFigure value label delta?/>`, `<Masthead title rule?/>`, `<Stamp status label/>`, `<YearWheel income[12] spend[12] currentMonth/>`, plus the almanac-styled `Card`/`Button`/`Chip`/`Dialog` (thin theme-driven wrappers or re-exports where MUI theming already covers them). Rationale: these are the cross-cutting **design-system layer**, distinct from `features/shared/` (which holds feature-coupled dialogs like `MarkCashedPaidDialog`, `DeleteAttachmentConfirm`); a dedicated home + generic props means Phases 15–18 just **compose** them without rework. Each primitive gets a colocated unit test (RTL + Persian-digit + reduced-motion where relevant, mirroring Phase-13's pattern) and a `/dev/almanac` demo.

### UICO-03 chart scope (D-02)
- **D-02: Ship the ink-line restyle as a REUSABLE chart config/wrapper + `/dev/almanac` demo ONLY — do NOT touch the live chart-bearing screen components this phase.** The `@mui/x-charts` charts currently live inside real screens (`frontend/src/features/networth/Trend.tsx`, `frontend/src/features/predictions/PredictedVsActualCard.tsx`, and the spend-forecast chart). Deliver the "ink-line" treatment (gold endpoint, hairline grid, almanac series colors) as a **shared x-charts theme/config + an `<InkLineChart>`-style wrapper or slot props** that those screens **adopt in Phase 15+**. Editing `Trend.tsx`/`PredictedVsActualCard`/forecast in place now would be a screen re-skin, which this phase forbids (and would require re-testing those screens). Reuse the existing chart **data paths** — no new chart dependency, no data-shape change.

### YearWheel a11y + interaction (D-03)
- **D-03: The 12×{income, spend, net} `<table>` is ALWAYS rendered in the DOM** (visually-hidden via an sr-only technique when the wheel is shown) so screen readers always reach the real per-month figures; the **SVG carries `role="img"` + an `aria-label` summary**; a **visible wheel↔table toggle** lets any user switch to the tabular view. Per-spoke values are surfaced via **keyboard-focusable spoke elements with `aria-label`** (income/spend/net for that Jalali month). This is the strongest form of the mandatory radial-chart a11y fallback (per the `ui-ux-pro-max` radial-chart guidance — radial charts grade C for a11y without a real table). Table figures use `formatMoney` (Decimal) + Persian digits + tabular-nums; the whole component mirrors correctly under RTL; season labels بهار/تابستان/پاییز/زمستان.

### StatFigure count-up API (D-04)
- **D-04: The `settle` count-up is OPT-IN per StatFigure instance** via a prop (e.g. `countUp`/`animate`, **default `false` → static render**). Only a screen's single designated hero figure sets it `true`, structurally enforcing the locked "**count-up is the hero figure only, once per screen**" rule and preventing count-up-on-everything when screens adopt StatFigure. The `settle` helper's `prefersReducedMotion()` guard still forces final-state statically when reduced motion is requested, regardless of the prop. The animated value is a display-only numeric proxy; the true figure stays a `formatMoney` Decimal string, correct in its final state.

### Claude's Discretion
- Exact prop names/signatures, the internal SVG geometry math for the YearWheel (angles, petal paths, season quadrants), the shared x-charts theme object shape, and the `/dev/almanac` gallery layout for the new primitive demos — within the locked UI-SPEC contract.
- Whether almanac `Card`/`Button`/`Chip`/`Dialog` are new thin wrappers vs documented usages of the already-themed MUI components (executor picks the lightest approach that delivers the UI-SPEC treatment; the Button variant rules from D-14-01 in the UI-SPEC are locked either way).
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Design contract & direction (authoritative for this phase)
- `.planning/phases/14-signature-primitives/14-UI-SPEC.md` — APPROVED primitives contract (per-primitive token/type mapping, Button decision, YearWheel + a11y table, ink-line charts, copy). **Primary implementation reference.**
- `.planning/design/ALMANAC-DESIGN-SYSTEM.md` — LOCKED direction (layout devices, YearWheel spec, ink-line motion, anti-cliché checklist).
- `.planning/phases/13-design-system-foundation/13-UI-SPEC.md` — the foundation contract the primitives consume.
- `.planning/REQUIREMENTS.md` — UICO-01/02/03 + §Constraints + §Out of scope.

### Shipped Phase-13 foundation to consume (verified present)
- `frontend/src/theme/index.ts` (`createAppTheme` — tokens/variants/overrides), `frontend/src/theme/tokens.ts`, `frontend/src/theme/augmentation.d.ts` — the theme the primitives style against.
- `frontend/src/motion/` (`settle.ts`, `draw.ts`, `stagger.ts`, `reducedMotion.ts`, `index.ts`) — StatFigure count-up, YearWheel petal draw, ledger-row stagger, underline/hairline sweeps use these.
- `frontend/src/dev/almanac/AlmanacGallery.tsx` (269 lines, DEV-guarded, tree-shaken) — EXTEND to demo each new primitive incl. the YearWheel a11y toggle.

### Existing code the primitives relate to (verified present)
- `@mui/x-charts` current usage — `frontend/src/features/networth/Trend.tsx`, `frontend/src/features/predictions/PredictedVsActualCard.tsx` (+ the spend-forecast chart): the ink-line config targets, adopted by these in Phase 15+ (NOT edited this phase).
- `frontend/src/features/shared/` — existing feature-coupled shared components (dialogs); the almanac primitives live in a NEW `components/almanac/` dir, not here.
- `frontend/src/lib/date/` (`dateAdapter.ts`, `apiDate.ts`) — Jalali date helpers the YearWheel uses for month/season mapping.
- `frontend/src/lib/money/formatMoney.ts` + `frontend/src/lib/date/persianDigits.ts` — every primitive figure renders through these (Decimal, Persian digits).

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **Phase-13 theme + motion + gallery** — the primitives are built entirely on `createAppTheme` tokens + `src/motion/` helpers + the `/dev/almanac` gallery; nothing about the foundation is re-specified.
- **`@mui/x-charts`** already installed + used in `Trend.tsx`/`PredictedVsActualCard` — reuse its data paths for the ink-line config (no new chart dep).
- **`lib/date/` Jalali helpers** + **`formatMoney`/`persianDigits`** — the YearWheel + LedgerTable + StatFigure figures reuse these; no numeral/date logic is re-implemented.
- **`features/shared/` dialog patterns** (`DeleteAttachmentConfirm`, `MarkCashedPaidDialog`) — reference for the reusable destructive-Dialog pattern the UI-SPEC defines.

### Established Patterns
- **Consume-don't-redefine the foundation** — theme tokens + motion helpers are inherited; primitives style against them.
- **Presentational + generic** (D-01) — primitives take data via props; screens (Ph15+) own data fetching/wiring. Matches the app's container/presentational split.
- **Decimal/`formatMoney` + Persian-digit + RTL parity + reduced-motion** on every figure/surface (carried from all prior phases).
- **Colocated unit test + gallery demo per component** (Phase-13 pattern) — each primitive verified in jsdom (RTL/digits/reduced-motion) + shown in `/dev/almanac`.

### Integration Points
- New `frontend/src/components/almanac/` dir ← consumed by Phases 15–18 screens.
- `AlmanacGallery.tsx` ← extended with a demo section per primitive (incl. the YearWheel wheel↔table toggle + reduced-motion).
- Shared ink-line x-charts config ← adopted by `Trend.tsx`/`PredictedVsActualCard`/forecast in Phase 15+ (not this phase).
- No backend/API changes — purely presentational frontend components.

</code_context>

<specifics>
## Specific Ideas
- The **`YearWheel` is the signature motif** — analytical, not decorative: real per-spoke on-hover/focus values, the current Jalali month as the only "lit" spoke, and a genuine tabular fallback that IS the accessible source of truth.
- **The gold total row on `LedgerTable` is "the one gold moment"** in a ledger — gold stays identity-only (never a button fill, per the locked Button decision).
- **`components/almanac/` is the v1.1 design-system component home** — a standing library the whole milestone (and future features) reuses, mirroring how `/dev/almanac` is the standing specimen sheet.
- The recurring boundary: **reusable primitives + demos ONLY this phase; no real screen changes** — the charts' live components and every screen are re-skinned starting Phase 15.
</specifics>

<deferred>
## Deferred Ideas
- **Wiring the YearWheel / ink-line charts to live data + into real screens** → Phase 15+ (Dashboard front page first). This phase ships presentational components + demos only.
- **Real per-screen product copy** → Phases 15–18 as screens are re-skinned; this phase defines only the reusable primitives' copy + the destructive-Dialog pattern.
- **Restyling `Trend.tsx`/`PredictedVsActualCard`/forecast in place** → deferred to the screens' re-skin phases (they adopt the shared ink-line config then).
- **Light "ivory paper" theme variant** → v1.1 stretch, out of scope.

None pulled into scope — discussion stayed within the primitives boundary.
</deferred>

---

*Phase: 14-signature-primitives*
*Context gathered: 2026-07-19*
