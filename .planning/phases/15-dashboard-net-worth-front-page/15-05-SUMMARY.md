---
phase: 15-dashboard-net-worth-front-page
plan: 05
subsystem: ui
tags: [react, mui, mui-x-charts, i18n, jalali, almanac, frontpage, decimal]

# Dependency graph
requires:
  - phase: 15-03
    provides: the shipped components/almanac primitives (LedgerTable/LedgerRow, Stamp, charts/InkLineChart + almanacChartSx/inkLineSeries) this composition consumes
  - phase: 14
    provides: the frozen almanac design-system primitives + theme tokens (gold/leaf/turq/grow/error) and the microLabel/sectionHeading typography variants
  - phase: 10
    provides: useNetWorthQuery breakdown + useNetWorthTrendQuery series (decimal-string wire, CR-01 null degrade)
  - phase: 06
    provides: useUpcomingQuery (overdue/upcoming/expected) + the shared MarkCashedPaidDialog non-destructive mark-cashed/mark-paid launchers
provides:
  - LedgerBand — the composition ledger (gold border-top total row + gold-assay gold row) + the ink-line trend (gold endpoint)
  - DueBand — dashboard obligations folded onto the front page as garnet Stamp callouts + a compact due ledger with the preserved non-destructive mark actions + the neutral Expected strip + the "all caught up" empty state
  - PullQuote — the conditional serif-italic monthly insight (rendered only when genuine, omitted when null; D-03)
affects: [15-06 front-page assembly (owns the hooks + orchestrated motion, passes these section props down)]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Presentational front-page section components: data arrives via typed props; the assembly (15-06) owns the hooks + motion timeline"
    - "Signed-decomposition ledger via the frozen LedgerTable: string-guarded zero omission, null → em-dash, exact BigInt total sum (no float coercion), gold reserved to the gold-assay row + the total border-top"
    - "Shipped-wrapper chart composition: the front page adopts charts/InkLineChart (ivory stroke + gold endpoint) while the live Trend.tsx stays untouched"

key-files:
  created:
    - frontend/src/features/frontpage/LedgerBand.tsx
    - frontend/src/features/frontpage/LedgerBand.test.tsx
    - frontend/src/features/frontpage/DueBand.tsx
    - frontend/src/features/frontpage/DueBand.test.tsx
    - frontend/src/features/frontpage/PullQuote.tsx
    - frontend/src/features/frontpage/PullQuote.test.tsx
  modified: []

key-decisions:
  - "LedgerBandProps carries no `total` field, so LedgerBand sums the signed breakdown itself via exact BigInt decimalMath (subtractDecimals-backed add) — a single null contribution (CR-01) degrades the total figure to the em-dash rather than fabricating a partial sum."
  - "The front-page trend uses the SHIPPED charts/InkLineChart wrapper (single ivory series + one gold endpoint) per the objective's directive; it does NOT replicate the live Trend.tsx dashed-approximate / y=0 / accuracy-boundary treatment, and Trend.tsx is left untouched."
  - "Negative liability figures render neutral ivory ink with the leading '−' from the string (sign is the message); the frozen LedgerRow primitive has no garnet figure mode and is not edited, keeping gold/garnet reserved discipline intact."

patterns-established:
  - "Reuse-verbatim mark launchers: DueBand replicates UpcomingDuePage's ChequeMarkLauncher/OccurrenceMarkLauncher (resolve from cache by id, mount the shared MarkCashedPaidDialog) so the non-destructive status-transition behavior is byte-identical on the front page."
  - "Jalali-at-the-boundary in a presentational component: calendar_pref from UserSettings with a locale-derived fallback → useCalendarConfig → apiToDateObject for axis labels + due dates."

requirements-completed: [UISC-01]

# Metrics
duration: ~40min
completed: 2026-07-20
---

# Phase 15 Plan 05: LedgerBand + DueBand + PullQuote Summary

**The three lower front-page bands: the composition LedgerTable (gold border-top total + gold-assay gold row) alongside the shipped ink-line trend, the dashboard obligations re-skinned as garnet Stamp callouts with the preserved non-destructive mark actions + neutral Expected strip, and the conditional serif-italic monthly PullQuote that omits entirely when there is no genuine insight (D-03).**

## Performance

- **Duration:** ~40 min
- **Started:** 2026-07-20
- **Completed:** 2026-07-20
- **Tasks:** 2
- **Files modified:** 6 created (3 components + 3 colocated tests)

## Accomplishments
- **LedgerBand** composes the frozen `LedgerTable`/`LedgerRow` for the signed net-worth breakdown (assets then liabilities, exact-zero rows omitted via a string guard, null amounts kept as the neutral em-dash), tints only the `breakdown.gold` row with the gold-assay emphasis, and renders the summed net-worth total (exact BigInt decimalMath) above the one gold `border-top` — the table's one gold moment. The trend renders via the shipped `charts/InkLineChart` (ivory stroke, leaf grid, single gold endpoint) driven by `trend.points`; `<2` points → `networth.trend.empty`, `trendIsError` → the shared error idiom.
- **DueBand** folds the dashboard upcoming/overdue/expected content onto the front page as garnet `Stamp` callouts (tone by status/kind: overdue/due/bounced) + a compact due ledger, preserving the shared `MarkCashedPaidDialog` mark-cashed/mark-paid launchers verbatim (non-destructive status transitions, no destructive-confirm path), the neutral per-currency Expected strip (never blended, never green), and the genuinely-positive "all caught up" empty state.
- **PullQuote** renders a single serif-italic quote ONLY when `insight` is non-null and renders nothing when null (D-03), mapping the 0-based Jalali month index → its localized month name and Persian-digit + `<bdi>`-wrapping the interpolated figure.
- Every figure is a `formatMoney` Decimal string with sign read from the string (never `Number()`/`parseFloat`); no new hex, no new type/spacing token, zero new npm dependency; `components/almanac/*` primitives and the live `Trend.tsx` are untouched.

## Task Commits

Each task was committed atomically:

1. **Task 1: LedgerBand — composition ledger (gold total + gold-assay) + ink-line trend** - `f454187` (feat)
2. **Task 2: DueBand (Stamps + preserved mark actions + Expected strip) + conditional PullQuote** - `799c6df` (feat)

**Plan metadata:** this commit (docs: complete plan)

## Files Created/Modified
- `frontend/src/features/frontpage/LedgerBand.tsx` - Composition LedgerTable (gold total border-top + gold-assay gold row) + the shipped InkLineChart trend; exact-decimal total sum; Jalali axis labels.
- `frontend/src/features/frontpage/LedgerBand.test.tsx` - Gold total row + gold-assay, negative liability sign, null → em-dash, `<2`/missing trend → empty copy, trend error idiom, reduced-motion final state.
- `frontend/src/features/frontpage/DueBand.tsx` - Garnet Stamp callouts + due ledger + preserved MarkCashedPaidDialog launchers + neutral Expected strip + "all caught up" empty.
- `frontend/src/features/frontpage/DueBand.test.tsx` - Garnet Stamp callout, preserved mark-cashed action, all-caught-up empty, neutral Expected figure, error idiom.
- `frontend/src/features/frontpage/PullQuote.tsx` - Conditional serif-italic insight; month-index → Jalali month name; Persian-digit + `<bdi>`.
- `frontend/src/features/frontpage/PullQuote.test.tsx` - Omitted-when-null, month-name mapping + italic, period-move insight.

## Decisions Made
See `key-decisions` frontmatter. In brief: LedgerBand sums the total itself (no `total` prop) via exact BigInt decimalMath and degrades to the em-dash on any null; the trend adopts the shipped InkLineChart wrapper rather than re-deriving the live Trend accuracy-boundary treatment; negative figures stay neutral ivory ink with the string-derived "−".

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Summed the net-worth total in LedgerBand (no `total` prop)**
- **Found during:** Task 1 (LedgerBand)
- **Issue:** `LedgerBandProps` (per the plan interfaces) carries `breakdown` but no `total`, yet the required gold total row needs a figure.
- **Fix:** LedgerBand folds the signed breakdown with a `subtractDecimals`-backed exact add (BigInt, no float coercion); any null contribution (CR-01) makes the sum indeterminate → the total figure degrades to the neutral em-dash.
- **Files modified:** frontend/src/features/frontpage/LedgerBand.tsx
- **Verification:** Test asserts the summed total (5,600,000) renders in the `.ledger-total-row`; the null-amount test confirms the em-dash degrade.
- **Committed in:** `f454187`

**2. [Design constraint - frozen primitive] Negative rows stay neutral ivory ink, not garnet**
- **Found during:** Task 1 (LedgerBand)
- **Issue:** The plan's task-1 prose mentions "garnet" negative rows, but the frozen `LedgerRow` primitive renders figures only as neutral ivory ink or gold (the gold-assay tone) — it has no garnet figure mode, and `components/almanac/*` must NOT be edited.
- **Fix:** Kept negative liability figures neutral ivory with the leading "−" that `formatMoney` renders from the string (sign is the message). This honors the frozen primitive and the gold/garnet-reserved discipline; the plan's `must_haves` truths do not require garnet for LedgerBand rows.
- **Files modified:** frontend/src/features/frontpage/LedgerBand.tsx (+ test asserts the "−" sign rather than a garnet color)
- **Verification:** Test asserts the negative liability figure contains "−"; tsc + suite green.
- **Committed in:** `f454187`

**3. [Design constraint - shipped wrapper] Front-page trend adopts InkLineChart, not the Trend.tsx accuracy-boundary treatment**
- **Found during:** Task 1 (LedgerBand)
- **Issue:** Task-1 prose references keeping the dashed-approximate/y=0/boundary handling, but the objective mandates the trend "via the shipped `charts/InkLineChart`", whose wrapper renders a single ivory series + one gold endpoint and does not support the approx split.
- **Fix:** Used the shipped `InkLineChart` wrapper (its `data` maps every point value; a null value is a plot GAP via unary `+`, never a false 0). The live `Trend.tsx` and its accuracy-boundary treatment remain untouched.
- **Files modified:** frontend/src/features/frontpage/LedgerBand.tsx
- **Verification:** Test asserts the SVG renders for `>=2` points and the empty copy for `<2`; tsc clean.
- **Committed in:** `f454187`

---

**Total deviations:** 3 (1 missing-critical auto-fix, 2 frozen-primitive / shipped-wrapper design constraints)
**Impact on plan:** All within the objective's hard constraints (no primitive edits, gold/garnet reserved, formatMoney strings). No scope creep.

## Issues Encountered
- **Pre-existing, out-of-scope FE test failure:** `src/lib/api/useNotifications.test.ts` (`useSendTestNotification surfaces a 429 with err.status`) fails with a null-response `.status` read. It is unrelated to this plan's `features/frontpage/*` files and is logged in `15-dashboard-net-worth-front-page/deferred-items.md`. The rest of the FE suite is green (646/647); the three new suites are fully green.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- 15-06 (front-page assembly) can now import and compose `<LedgerBand>`, `<DueBand>`, `<PullQuote>` alongside the 15-04 `<Headline>` / `<YearWheelSection>`, wiring `useNetWorthQuery`/`useNetWorthTrendQuery`/`useUpcomingQuery`/`selectInsight` and owning the orchestrated reveal timeline.
- No blockers.

---
*Phase: 15-dashboard-net-worth-front-page*
*Completed: 2026-07-20*

## Self-Check: PASSED
All 6 created component/test files exist on disk; both task commits (`f454187`, `799c6df`) are present in the git log.
