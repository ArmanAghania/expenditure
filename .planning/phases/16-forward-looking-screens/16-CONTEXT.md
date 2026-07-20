# Phase 16: Forward-looking screens - Context

**Gathered:** 2026-07-20
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 16 re-skins THREE existing forward-looking screens into the almanac language (UISC-02) — **frontend-only**, composing the shipped Phase-13/14/15 primitives + the Phase-15 front-page patterns. Reuses the v1.0 data/logic (`useGoals`/`useSpendForecast`/`useAchievements`) — **NO new endpoint, NO data-layer change** (contrast with the flagship Phase 15).

- **Goals** (`GoalsPage` + `GoalCard` + `AddEditGoalDialog`): the "bullet/quest ledger."
- **Spend forecast** (`SpendForecastPage` + `PredictedVsActualCard`): the "predicted-vs-actual almanac table" (+ an almanac-styled chart — see D-02).
- **Achievements** (`AchievementsPage` + `BadgeCard`/`BadgeGallery`/`PointsTally`/`StreakHero`/`AchievementsWidget`): "gold-seal badges."

**In scope:** these 3 screens only. **Out of scope:** ledger screens (Phase 17), shell/nav/Settings/auth (Phase 18), the Dashboard front page (done, Phase 15). Do NOT re-skin the AppBar. Money/non-money discipline holds: money via `formatMoney`; **points, streaks, and % are NEVER money-formatted**. Persian digits + RTL parity + reduced-motion + a11y + opt-out/non-punitive behaviors preserved. Zero new npm dependency.
</domain>

<locked_inputs>
## Locked Upstream (read before planning)
- **`.planning/phases/16-forward-looking-screens/16-UI-SPEC.md`** (APPROVED, 6/6) — the per-screen element→primitive map, the copy (mostly REUSED from the existing `goals`/`predictions`/`achievements` i18n; only genuinely-new keys added), the gold-seal reserved-for addition. **Primary reference.**
- **`.planning/design/ALMANAC-DESIGN-SYSTEM.md`** — "bullet/quest ledger / predicted-vs-actual table / gold-seal badges" naming + anti-cliché.
- **`13`/`14`/`15-UI-SPEC.md`** + shipped code — the theme, `src/motion/`, the `components/almanac/` primitive library, and the Phase-15 front-page composition patterns (Masthead + editorial sections + one load sequence + reduced-motion) this re-skin composes.
- **`.planning/REQUIREMENTS.md`** — UISC-02 + §Constraints + §Out of scope.
</locked_inputs>

<decisions>
## Implementation Decisions

### Spend-forecast table (D-01)
- **D-01: Reuse the shipped `LedgerTable` primitive** for the predicted-vs-actual table — predicted / actual / delta per expense category + a gold total row, via the generic columns/rows API. The **delta is the only colored cell** (over-budget = garnet, under-budget = grow); the predicted/actual figures stay neutral. Right-aligned tabular figures via `formatMoney` + Persian digits + `<bdi>`; RTL-correct.

### Spend-forecast chart — KEEP, almanac-styled (D-02)
- **D-02: KEEP an almanac-styled chart on the forecast** (the predicted-vs-actual `@mui/x-charts` `BarChart`), restyled to almanac tokens — shown ALONGSIDE the LedgerTable (D-01). **This is a deliberate deviation from the approved 16-UI-SPEC's "drop the BarChart, table-only" recommendation — explicitly chosen here.** Consequences the planner must handle:
  - The chart stays a **BarChart** (per-category predicted-vs-actual bars). The Phase-14 **ink-line config is line-oriented and does NOT apply** — a distinct **almanac BarChart treatment** is needed: series in almanac tokens (`turq`/`gold`/`garnet` as semantically appropriate), `leaf` hairline grid, minimal axes, mono `tabular-nums` tick labels. Consider a reusable `almanacBarChartSx` alongside the existing `charts/inkLine.ts` (executor's discretion vs screen-local sx).
  - **Phase 16 therefore does NOT net-remove the `@mui/x-charts` BarChart usage** (contra the UI-SPEC's assumption). Still ZERO new dependency (`@mui/x-charts` already installed).
  - Both must honor Decimal/`formatMoney` (valueFormatter unchanged), Persian digits, RTL, reduced-motion.

### Count-up — per-screen hero only (D-03)
- **D-03: Each screen gets exactly ONE `settle` count-up (the hero), rest static**, via `StatFigure`'s opt-in `countUp` prop:
  - **Goals:** an aggregate `StatFigure` header (e.g. total progress / total saved toward goals) is the screen's ONE hero with count-up ON; individual `GoalCard` figures stay static.
  - **Achievements:** the **streak-hero** is its ONE hero with count-up ON — but the streak is a **plain integer** (the count-up animates a numeric proxy; **never `formatMoney`**; points tally stays static).
  - **Spend forecast:** a table screen — **NO count-up.**
  - Reduced-motion → final-state on all (the shipped guard).

### Achievements gold-seal (D-04)
- **D-04: The earned "gold-seal" is a BESPOKE treatment on `BadgeCard`** — a **gold ring + gold-tinted glyph, NEVER a fill** — keeping the shipped `Stamp` primitive's **garnet/status identity clean** (Stamp stays for due/overdue/چک callouts; NOT reused for badges). Locked/unearned badges stay neutral (the v1.0 neutral "not yet earned" treatment). Gold is kept OFF goal %/bar, streak count, and points tally.

### Claude's Discretion
- LedgerTable column config for the forecast; whether `almanacBarChartSx` is a reusable helper vs screen-local; the exact Goals aggregate figure (total saved vs total progress %); GoalCard progress treatment (reuse `percent.ts` + almanac bar); the gold-seal ring/glyph exact geometry — within the UI-SPEC contract + the money/non-money rule.
</decisions>

<canonical_refs>
## Canonical References
- `.planning/phases/16-forward-looking-screens/16-UI-SPEC.md` — the approved re-skin contract (PRIMARY).
- `.planning/design/ALMANAC-DESIGN-SYSTEM.md` + `13`/`14`/`15-UI-SPEC.md` — direction + shipped foundation/primitives/patterns.
- `.planning/REQUIREMENTS.md` — UISC-02.
- Real screens: `frontend/src/features/goals/*`, `frontend/src/features/predictions/*`, `frontend/src/features/achievements/*`; hooks `frontend/src/lib/api/{useGoals,useSpendForecast,useAchievements}.ts`.
- Shipped primitives: `frontend/src/components/almanac/*` (StatFigure/LedgerTable/Stamp/Card/Button/Dialog) + `charts/inkLine.ts` (the pattern for a sibling `almanacBarChartSx`). Motion: `frontend/src/motion/*`. Money/date: `frontend/src/lib/money/formatMoney.ts`, `frontend/src/lib/date/persianDigits.ts`, `frontend/src/features/goals/percent.ts`.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **`components/almanac/` library + the Phase-15 front-page patterns** — Goals/Achievements get a Masthead + editorial section rhythm + a per-screen hero count-up (D-03), mirroring the front page.
- **`LedgerTable`** — directly reused for the forecast predicted-vs-actual table (D-01).
- **v1.0 hooks + logic** (`useGoals`/`useSpendForecast`/`useAchievements`, `percent.ts`) — reused verbatim; no recompute, no new endpoint.
- **`charts/inkLine.ts`** — the structural pattern for a sibling `almanacBarChartSx` (D-02), NOT the line config itself.

### Established Patterns
- Compose-don't-rebuild; frontend-only; Decimal/`formatMoney` + Persian + RTL + reduced-motion; **points/streaks/% never money-formatted**; reversible-delete Undo (goals), opt-out + non-punitive tone (achievements) preserved verbatim.

### Integration Points
- The 3 screens' components re-skinned in place (goals/, predictions/, achievements/); no shell/nav/AppBar change; no backend change. `StatFigure countUp` opt-in used for the per-screen hero only.
</code_context>

<specifics>
## Specific Ideas
- The forecast shows BOTH the predicted-vs-actual `LedgerTable` AND an almanac-styled `BarChart` (D-02) — the user wants the chart kept, restyled, not dropped.
- Each screen has exactly one editorial hero figure that count-ups (Goals aggregate, Achievements streak); the forecast is a pure analytical table+chart, no count-up.
- The gold-seal is the Achievements payoff — gold ring/glyph on earned badges only; Stamp stays garnet/status.
- Recurring boundary: these 3 screens only; ledger screens (Ph17) + shell/auth (Ph18) next.
</specifics>

<deferred>
## Deferred Ideas
- Dropping the forecast BarChart entirely (the UI-SPEC's original table-only recommendation) → NOT chosen; the chart is kept + restyled (D-02).
- Ledger screens (Transactions/Cheques/Recurring/Accounts/Assets/Categories/Income) → Phase 17.
- Shell/nav/Settings/auth re-skin → Phase 18.
- Any new product feature / new endpoint / data-layer change → out of scope (frontend-only re-skin).
- Light "ivory paper" theme variant → v1.1 stretch, out of scope.

None pulled into scope — discussion stayed within the 3-screen re-skin boundary.
</deferred>

---

*Phase: 16-forward-looking-screens*
*Context gathered: 2026-07-20*
