# Phase 15: Dashboard / Net-worth front page - Context

**Gathered:** 2026-07-20
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 15 is the **FLAGSHIP** and the **FIRST real screen re-skin** of the v1.1 "Ledger Almanac" overhaul (UISC-01). It recomposes the real **Dashboard + Net-worth** screens into **one almanac editorial front page** by composing the shipped Phase-14 primitives, matching the approved mockup.

Front-page composition (per the approved `15-UI-SPEC.md`): **Masthead** → the **headline net-worth figure** (`StatFigure`, neutral ivory, the settle count-up = the ONLY one on the page) + a drop-cap **lede** + **movers** → the signature **YearWheel** (now wired to real data) → the **composition ledger** (`LedgerTable`, gold total row) + **gold-assay** treatment + the **ink-line trend** → a **Stamp** upcoming-due band → an editorial **pull-quote** (conditional). One orchestrated load sequence; `prefers-reduced-motion` honored; editorial asymmetric grid.

**This phase is FULL-STACK** (unlike the frontend-only Phases 13–14): it adds one thin **read-only** backend endpoint for the YearWheel feed (D-01). The v1.0 data layer / Decimal engine / RTL / Jalali / owner-scoping stay untouched otherwise — figures are re-typeset, never re-computed.

**In scope:** the Dashboard + Net-worth front page ONLY (merged). **Out of scope:** Goals/Spend-forecast/Achievements (Phase 16), the ledger screens (Phase 17), the app shell/nav/Settings/auth (Phase 18), any new product feature, the light "ivory paper" theme variant. Re-platforming off MUI is rejected. **Zero new npm dependency.**
</domain>

<locked_inputs>
## Locked Upstream (do NOT re-decide — read before planning)

- **`.planning/phases/15-dashboard-net-worth-front-page/15-UI-SPEC.md`** (APPROVED, 6/6 dimensions) — the front-page visual + interaction contract: element→primitive mapping, the real bilingual editorial copy (lede pos/neg/flat, movers, headings, pull-quote, empty/loading/error), the one orchestrated load sequence, gold reserved-for (headline is **ivory**, not gold), the graceful-degradation rules. **The primary implementation reference.**
- **`.planning/design/ALMANAC-DESIGN-SYSTEM.md`** (LOCKED) + the reference mockup (`https://claude.ai/code/artifact/d0bfee76-edba-4272-b14b-d6863a26932a`) — the editorial front-page composition, drop-cap lede, pull-quote, gold hairline rules, gold-assay, Stamp, anti-cliché checklist.
- **`.planning/phases/13-design-system-foundation/13-UI-SPEC.md`** + **`14-UI-SPEC.md`** + the shipped code — the theme tokens/variants, `src/motion/` helpers, and the `frontend/src/components/almanac/` primitive library this page COMPOSES (do NOT re-specify them).
- **`.planning/REQUIREMENTS.md`** — UISC-01 text + §Constraints (keep MUI; zero new deps; Decimal/formatMoney + Persian digits + full RTL parity; radial charts ship the tabular/aria fallback; `prefers-reduced-motion` honored; app stays shippable each phase) + §Out of scope.
</locked_inputs>

<decisions>
## Implementation Decisions

### YearWheel data feed (D-01) — the flagship's pivotal decision
- **D-01: Build a thin READ-ONLY backend endpoint** that returns `income[12]` + `spend[12]` for the current Jalali financial year (owner-scoped, converted to `default_currency` **server-side**). Compose it from existing owner-scoped querysets + the Phase-10 net-worth pivot conversion + the `apps/predictions` Jalali-period pattern (Asia/Tehran month boundaries). It is **additive and read-only** — NO write path, NO change to the v1.0 data/Decimal engine, NO new product feature. The YearWheel is wired to this real feed this phase.
- **D-01a: NEVER blend currencies client-side (banned — correctness defect for multi-currency users).** All conversion happens in the endpoint on Decimal values; the client only formats strings. If the endpoint can't convert (e.g. missing FX snapshot for a non-IRR user), it degrades money to `null` per the established `useNetWorth` pattern, and the wheel/table renders the neutral em-dash — never a blended number.
- **D-01b: Graceful degradation preserved** — if the feed is empty/unavailable, the YearWheel shows its accessible tabular fallback (the a11y table is always in the DOM regardless), so the page stays shippable. The headline/ledger/trend do NOT depend on this feed.

### Page structure (D-02)
- **D-02: One merged almanac front page at a single route.** Consolidate the current two screens (`features/dashboard/UpcomingDuePage.tsx` + `features/networth/NetWorthPage.tsx`) into ONE editorial front page: headline net-worth + lede + movers + YearWheel + composition ledger + gold-assay + ink-line trend + the upcoming-due **Stamp band** (from `useUpcoming`). Pick the canonical front-page route (the app's landing route); the retired route **redirects** to it so no link breaks.
- **D-02a: Final nav-item cleanup is coordinated with Phase 18 (shell).** Phase 15 must not leave a broken or duplicate nav: redirect the retired route and, if a now-redundant AppBar nav item remains, point it at the merged front page (or leave a clearly-flagged TODO for Phase 18 to remove the duplicate). Do NOT re-skin the AppBar/nav chrome here (that's Phase 18) — just keep navigation coherent.

### Pull-quote (D-03)
- **D-03: Render the editorial pull-quote ONLY when there is a genuine computed monthly insight** (e.g. the biggest mover, or a notable spend-forecast delta from `useSpendForecast`) — pulled from real data, serif-italic. If no meaningful insight exists this month, **omit it entirely** (honors the design doc's "used only where content is genuinely editorial, never as decoration"). Bilingual, ZWNJ-preserved, Persian-digit when it renders a figure.

### Movers + decimal-delta helper (D-04)
- **D-04: Movers = the period net-worth move + the top current composition contributors.** The period move is a **decimal-safe subtraction** off the net-worth trend series (never `Number()`/`parseFloat()` on IRR magnitudes); the contributors are the largest current `breakdown` rows (no per-asset history exists). Show ~**2–3** movers. Extract the decimal-delta into a **shared lib helper** — reuse/promote `subtractDecimals` (currently `features/assets/decimalMath.ts`) to `lib/money/` now that a 2nd+ consumer needs it (the YearWheel `net` was the first; movers is the next).

### Claude's Discretion
- Exact canonical front-page route path + the redirect mechanism; the precise YearWheel endpoint URL/serializer shape + query-key + caching (mirror `useNetWorthQuery`/`useSpendForecast` conventions); the exact mover count (2 vs 3) and their layout; the gold-assay visual treatment within the composition ledger (within the UI-SPEC's gold-reserved rules); the empty-state composition of the merged page.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Design contract & direction (authoritative)
- `.planning/phases/15-dashboard-net-worth-front-page/15-UI-SPEC.md` — APPROVED front-page contract (element→primitive map, copy, load sequence, degradation). **Primary reference.**
- `.planning/design/ALMANAC-DESIGN-SYSTEM.md` — LOCKED front-page composition + mockup.
- `.planning/phases/13-design-system-foundation/13-UI-SPEC.md` + `.planning/phases/14-signature-primitives/14-UI-SPEC.md` — the foundation + primitive APIs this page composes.
- `.planning/REQUIREMENTS.md` — UISC-01 + §Constraints + §Out of scope.

### Shipped building blocks to compose (verified present)
- `frontend/src/components/almanac/` — `Masthead`, `StatFigure` (opt-in count-up), `LedgerTable`/`LedgerRow`, `Stamp`, `YearWheel` (`<YearWheel income[12] spend[12] currentMonth/>` + a11y table), `charts/{almanacChartSx,inkLineSeries,InkLineChart}`; barrel `index.ts`.
- `frontend/src/theme/index.ts` (tokens/variants) + `frontend/src/motion/` (`settle`/`draw`/`stagger` + `prefersReducedMotion()`).

### Real screens + data (re-skin targets & sources)
- `frontend/src/features/networth/NetWorthPage.tsx` (+ `HeroTotal.tsx`, `CompositionBreakdown.tsx`, `Trend.tsx`, `ExportButton.tsx`) and `frontend/src/features/dashboard/UpcomingDuePage.tsx` — merged into the one front page (D-02).
- `frontend/src/lib/api/useNetWorth.ts` — `NetWorth { total: string|null, is_stale, last_successful_fetch_at, breakdown[], trend[] }` → headline + composition ledger + trend + movers + stale indicator (`StalePriceBadge` preserved).
- `frontend/src/lib/api/useUpcoming.ts` — `Upcoming { upcoming[], overdue[] }` (Decimal string amounts, Gregorian `due_date`) → the Stamp due band.
- `frontend/src/lib/api/useSpendForecast.ts` — per-category current-month predicted/actual/delta → pull-quote/insight candidates (NOT the YearWheel feed — that's the new endpoint).
- `frontend/src/features/assets/decimalMath.ts` (`subtractDecimals`) → promote to `lib/money/` for the shared decimal-delta helper (D-04).

### Backend (for the new read-only YearWheel endpoint, D-01)
- `backend/apps/predictions/` (`services.py`, `models.py`, `views.py`, `tasks.py`) — the Jalali-period aggregation + Asia/Tehran month-boundary pattern to mirror.
- `backend/apps/reporting/` + `backend/apps/accounting/` + `backend/apps/assets/` — owner-scoped querysets + the net-worth pivot/currency-conversion the endpoint composes.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **The entire `components/almanac/` library + theme + motion** — the front page is a composition of shipped primitives; no new primitive is built here.
- **`useNetWorth`/`useUpcoming`/`useSpendForecast` hooks** — feed the headline/ledger/trend, the Stamp band, and the insight candidates; the page maps each element to a real field (no invented data).
- **`apps/predictions` Jalali-period pattern + the Phase-10 net-worth pivot conversion** — the template for the new read-only YearWheel endpoint (D-01).
- **`subtractDecimals`** (`features/assets/decimalMath.ts`) — promote to `lib/money/` as the shared decimal-delta helper (D-04); the YearWheel `net` + the movers period-move both consume it.

### Established Patterns
- **Compose, don't rebuild** — Phase-15 wires shipped primitives + real hooks; the only new code is the front-page composition + the read-only endpoint + the promoted helper.
- **Decimal/`formatMoney` + Persian-digit + `<bdi>` + RTL parity + reduced-motion** on every figure (carried from all prior phases); money conversion server-side only; `null` → neutral em-dash; stale → `StalePriceBadge` (never blanked).
- **Read-only, additive backend** (mirrors `useNetWorthQuery`'s degrade-not-crash contract) — owner-scoped, no write path, no engine change.

### Integration Points
- New read-only YearWheel endpoint (`apps/reporting` or `apps/predictions`) ← consumed by a new `useYearWheel`-style hook ← the `YearWheel` on the front page.
- The merged front-page route ← redirects from the retired route; nav coherence maintained (final cleanup coordinated with Phase 18).
- Promoted `lib/money/` decimal-delta helper ← movers + YearWheel net.
- NO change to the AppBar/nav chrome, Settings, auth, or any other screen this phase.

</code_context>

<specifics>
## Specific Ideas
- **This is the flagship** — the one screen that must fully realize the almanac identity from the mockup; it's the proof the whole overhaul works end-to-end.
- **The headline net-worth figure is neutral IVORY, not gold** (a total is not "income") — gold stays reserved for income/gold-assay/total-row/masthead-rule/heading-underline/YearWheel-income-petals/trend-endpoint.
- **The YearWheel finally goes live** with real data — the endpoint is the enabling work; the a11y table keeps it shippable if the feed degrades.
- The recurring boundary: **one merged front page, this screen only** — every other screen is re-skinned in Phases 16–18; nav/shell chrome is Phase 18.
</specifics>

<deferred>
## Deferred Ideas
- **AppBar/nav re-skin + removing the now-redundant nav item** → Phase 18 (shell); Phase 15 only keeps navigation coherent (redirect + flag).
- **Re-skinning Goals / Spend-forecast / Achievements** → Phase 16; **ledger screens** → Phase 17.
- **Per-asset history / richer movers** (beyond period-move + top contributors) → future; no per-asset time series exists.
- **Light "ivory paper" theme variant** → v1.1 stretch, out of scope.
- **Any write path / new product feature on the front page** → out of scope; the new endpoint is strictly read-only.

None pulled into scope — discussion stayed within the front-page boundary (the new read-only endpoint is the enabling work for the locked YearWheel, not a new feature).
</deferred>

---

*Phase: 15-dashboard-net-worth-front-page*
*Context gathered: 2026-07-20*
