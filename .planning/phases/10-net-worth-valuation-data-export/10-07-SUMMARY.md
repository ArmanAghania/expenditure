---
phase: 10-net-worth-valuation-data-export
plan: 07
subsystem: ui
tags: [react, mui, typescript, decimal-strings, i18n, rtl, blob-download, react-query, routing]

# Dependency graph
requires:
  - phase: 10-net-worth-valuation-data-export
    plan: 06
    provides: "useNetWorthQuery() decimal-string hook + imperative downloadExport() Blob helper + networth i18n namespace (en+fa)"
  - phase: 10-net-worth-valuation-data-export
    plan: 08
    provides: "Trend.tsx self-contained LineChart card (no props) composed into the page"
  - phase: 08-assets-manual-currency
    provides: "AssetsPage four-state page skeleton + StalePriceBadge (reused verbatim) + formatMoney + AppBar/Router nav pattern"
provides:
  - "NetWorthPage — the /net-worth screen: Container + four distinct states (loading/error/empty/populated) composing HeroTotal -> Trend -> CompositionBreakdown with the ExportButton in the heading"
  - "HeroTotal — headline total via formatMoney (neutral >=0 / Attention + minus <0, never blanked) + reused StalePriceBadge at the aggregate"
  - "CompositionBreakdown — signed Assets/Liabilities decomposition (existing Positive/Attention tokens + display +/- signs), zero rows omitted"
  - "ExportButton — synchronous ZIP export button (downloadExport) with in-flight disabled + CircularProgress + Preparing... + success/error Snackbar"
  - "/net-worth ProtectedRoute + a Net worth nav item immediately after Dashboard (AccountBalanceWallet glyph)"
affects: [10-05]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Aggregate-level reuse of the Phase-9 StalePriceBadge verbatim (source-agnostic props fed the endpoint's aggregate is_stale + last_successful_fetch_at) -- the total is never blanked when stale"
    - "Signed-decomposition coloring: the existing Positive/Attention token pair carries the +/- direction on each breakdown row (string-sign decided, never Number()); display-layer leading + for positives, formatMoney's own - for negatives"
    - "Imperative synchronous-download button state machine: disabled + CircularProgress + Preparing... in flight, try/catch -> success/error Snackbar (no async job UI)"

key-files:
  created:
    - frontend/src/features/networth/HeroTotal.tsx
    - frontend/src/features/networth/CompositionBreakdown.tsx
    - frontend/src/features/networth/ExportButton.tsx
    - frontend/src/features/networth/NetWorthPage.tsx
    - frontend/src/features/networth/NetWorthPage.test.tsx
    - frontend/src/features/networth/ExportButton.test.tsx
  modified:
    - frontend/src/app/Router.tsx
    - frontend/src/app/AppBar.tsx
    - frontend/src/app/AppBar.test.tsx

key-decisions:
  - "Empty state = nothing to aggregate (breakdown absent or every component exactly zero, decided from the STRING); a real 0 total WITH some nonzero component renders the hero card with a neutral 0, never the empty state (UI-SPEC §2)"
  - "HeroTotal + total sign are decided from the decimal STRING (starts-with -), never Number() -- a large IRR figure must not round-trip a float (T-10-precision-fe)"
  - "The Net worth nav item sits immediately after Dashboard (the core-payoff overview at the top of the financial screens, UI-SPEC §1); the AppBar nav-order contract test was updated to encode the new order"

patterns-established:
  - "Feature pages mirror AssetsPage: Container maxWidth + useTranslation/useUserSettingsQuery/useLocale + four visually-distinct states + heading row with an end-cluster action"
  - "Money display discipline held on a new screen: every default-currency figure via formatMoney on the API's signed decimal strings, <bdi>-wrapped; zero new hex (reuse text.primary/error.main/success.main/grey.100 tokens)"

requirements-completed: []

# Metrics
duration: ~30min
completed: 2026-07-18
---

# Phase 10 Plan 07: Net Worth Screen Summary

**The `/net-worth` core-payoff screen: an honest hero total (neutral >=0 / Attention + minus <0, never blanked, aggregate StalePriceBadge), the composed 10-08 Trend chart, a signed +Assets/-Liabilities composition breakdown, and a synchronous export button (loading + snackbar) -- routed and nav-linked immediately after Dashboard, all on inherited tokens with zero new hex.**

## Performance

- **Duration:** ~30 min
- **Started:** 2026-07-18T10:45Z
- **Completed:** 2026-07-18T11:05Z
- **Tasks:** 2
- **Files modified:** 9 (6 created, 3 modified)

## Accomplishments
- **HeroTotal (NETW-01):** the headline total via `formatMoney` in `default_currency`, NEUTRAL `text.primary` when the string is not negative and Attention `error.main` with its leading `-` when it is -- never blanked, never clamped, never colored green; the reused `StalePriceBadge` (verbatim import from `features/assets`) sits beside it fed the aggregate `is_stale` + `last_successful_fetch_at`, with the optional aggregate caption when stale. Display-role figure, `<bdi>`-wrapped for RTL.
- **CompositionBreakdown (D-09):** two signed groups -- Assets (accounts/currency/gold/crypto/tse/manual/chequesReceivable) and Liabilities (chequesPayable/installmentDebt) -- each row a verified glyph + `breakdown.*` label + a signed `formatMoney` figure (display-layer `+` + `success.main` on positives, `formatMoney`'s own `-` + `error.main` on negatives, sign decided from the string). Exact-zero rows omitted; an empty group shows its `none*` line. Optional reconciling total supported (prop-gated).
- **ExportButton (EXPORT-01 / D-08):** an outlined-accent `Button` with `startIcon={<FileDownloadOutlined/>}` that calls the imperative `downloadExport()` (10-06); while in flight it is `disabled` with a `CircularProgress size={16}` and the `Preparing…` label; a success `Snackbar` on resolve and an error `Snackbar` on reject (a failed export never fails silently) -- one synchronous ZIP download, no async/progress UI.
- **NetWorthPage:** `Container maxWidth="md"` mirroring AssetsPage with the four visually-distinct states (loading `CircularProgress` aria-labelled `loading` / error `Alert severity="error"` `common:genericError` / empty centered `AccountBalanceWallet` + `empty.*` / populated); populated composes the heading row (Display title + `<ExportButton/>` at the logical end) -> `<HeroTotal/>` -> `<Trend/>` -> `<CompositionBreakdown/>`. A real `0` total with data is not empty.
- **Route + nav:** `/net-worth` `ProtectedRoute` (mirrors `/assets`) + a Net worth `MenuItem` immediately after Dashboard with the verified `AccountBalanceWallet` glyph + `t("networth:nav")`.
- **Verification:** the two component tests (7 tests) + the full frontend suite **63 files / 487 tests** pass (was 61/480 at 10-08 close; +2 files, +7 tests), `tsc --noEmit` clean.

## Task Commits

Each task was committed atomically:

1. **Task 1: HeroTotal + CompositionBreakdown + ExportButton components** — `bd9eadc` (feat)
2. **Task 2: NetWorthPage (4 states) + /net-worth route + AppBar nav + tests** — `c9c03a7` (feat)

**Plan metadata:** _this docs commit_

## Files Created/Modified
- `frontend/src/features/networth/HeroTotal.tsx` — headline total (neutral >=0 / Attention <0, never blanked) + reused aggregate StalePriceBadge + optional caption
- `frontend/src/features/networth/CompositionBreakdown.tsx` — signed Assets/Liabilities decomposition, verified glyph map, zero rows omitted, none* group lines
- `frontend/src/features/networth/ExportButton.tsx` — synchronous ZIP export button (downloadExport) + in-flight state + success/error Snackbar
- `frontend/src/features/networth/NetWorthPage.tsx` — the /net-worth screen: four states + hero/trend/breakdown composition + heading Export
- `frontend/src/features/networth/NetWorthPage.test.tsx` — 4 tests (loading/error/empty states, populated with a NEGATIVE total in the Attention path + Export button + breakdown row)
- `frontend/src/features/networth/ExportButton.test.tsx` — 3 tests (in-flight disabled Preparing…, success Snackbar, error Snackbar)
- `frontend/src/app/Router.tsx` — + `/net-worth` ProtectedRoute
- `frontend/src/app/AppBar.tsx` — + Net worth MenuItem after Dashboard (AccountBalanceWallet)
- `frontend/src/app/AppBar.test.tsx` — nav-order contract test updated to include Net worth after Dashboard

## Decisions Made
- **Empty state is decided from the breakdown strings, not the total.** `empty` = the breakdown is absent or every component is exactly zero (regex string test, never `Number()`); a real `0` total with a nonzero component renders the hero card (UI-SPEC §2). This keeps the never-blanked discipline: a stale/negative/zero total is a fact to show, not a reason to hide the screen.
- **Sign and staleness color come from inherited tokens + the string.** No new hex anywhere: `text.primary`/`error.main`/`success.main`/`grey.100` only. The `+`/`-` direction is the message (D-09), carried by the existing Positive/Attention pair exactly as the Phase-8 gain/loss delta was.
- **The nav-order contract test is a first-class artifact.** Adding the Net worth item after Dashboard changes the UI-SPEC §1 menu order, so `AppBar.test.tsx`'s order assertion was updated in the same task -- the test encodes the contract, not an incidental snapshot.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Updated the AppBar nav-order contract test for the new Net worth item**
- **Found during:** Task 2 (running the full suite after adding the nav item)
- **Issue:** `src/app/AppBar.test.tsx`'s "UI-SPEC §1 contract order" assertion listed the menu items and did not include the new Net worth item, so the full suite went red (1 failed) once the required nav MenuItem was added immediately after Dashboard.
- **Fix:** Added `"Net worth"` to the expected order array (right after `"Dashboard"`) with a comment citing 10-UI-SPEC §1. This is a direct consequence of the plan's own required nav change, not scope creep -- the test now encodes the correct new contract.
- **Files modified:** frontend/src/app/AppBar.test.tsx
- **Verification:** `AppBar.test.tsx` 6/6 pass; full frontend suite 63 files / 487 tests green.
- **Committed in:** `c9c03a7` (Task 2 commit)

**2. [Rule 3 - Blocking] Reworded four `Number()` comment mentions to satisfy the precision grep gate**
- **Found during:** Task 1 (acceptance grep `parseFloat|Number\(` == 0 on HeroTotal.tsx + CompositionBreakdown.tsx)
- **Issue:** Explanatory comments literally contained "Number()" (documenting the discipline of NOT using it), tripping the precision gate (grep returned 4). Same grep-hygiene lesson as 10-06/10-08.
- **Fix:** Reworded to "numeric coercion" -- no functional change; the components do zero numeric coercion (sign checks are pure string `.startsWith("-")` / regex).
- **Files modified:** frontend/src/features/networth/HeroTotal.tsx, frontend/src/features/networth/CompositionBreakdown.tsx
- **Verification:** `grep -Ec 'parseFloat|Number\(' == 0`; `tsc --noEmit` clean.
- **Committed in:** `bd9eadc` (Task 1 commit)

**3. [Rule 3 - Blocking] Moved Stack `alignItems` into `sx`**
- **Found during:** Task 1 (`tsc --noEmit` on HeroTotal.tsx)
- **Issue:** `<Stack alignItems="center">` as a direct prop tripped this MUI version's Stack overload (TS2769 -- it resolved to the `component`-required overload). The installed Trend.tsx uses `sx` for Stack layout props for the same reason.
- **Fix:** `<Stack spacing={1} sx={{ alignItems: "center", textAlign: "center" }}>`.
- **Files modified:** frontend/src/features/networth/HeroTotal.tsx
- **Verification:** `tsc --noEmit` clean.
- **Committed in:** `bd9eadc` (Task 1 commit)

---

**Total deviations:** 3 auto-fixed (1 contract-test update, 2 blocking harness/typing). All within the plan's file set; no product-behavior change beyond the intended screen. No scope creep.

## Issues Encountered
None beyond the auto-fixed items above.

## Threat Surface
No new surface beyond the plan's `<threat_model>`. T-10-blank-fe mitigated (the total is always rendered via `formatMoney`; stale -> `StalePriceBadge` beside it; negative -> Attention + `-`, never clamped). T-10-precision-fe mitigated (string sign checks; `formatMoney` consumes strings; `parseFloat|Number(` grep == 0 on the money-handling components). T-10-newhex mitigated (Positive/Attention tokens + `StalePriceBadge` reused verbatim; `#RRGGBB` grep == 0 on HeroTotal + CompositionBreakdown). T-10-exporterr mitigated (`try/catch` -> error Snackbar; in-flight `disabled` prevents double-submit).

## Requirements
**NETW-01 / EXPORT-01 stay Pending at the phase level** per project precedent -- the phase-level requirements flip Complete only once the full slice ships. The net-worth UI now composes against the real aggregate + trend endpoints, but the EXPORT-01 backend (`ExportView` + the CSV/ZIP builder, plan 10-05) is not yet shipped, so the export button currently targets an endpoint that lands in Wave 4. The plan's own `requirements` frontmatter is left empty here (mirroring 10-08) to avoid a premature phase-level flip.

## Known Stubs
None. Every component is wired to the real 10-06 hooks / 10-08 chart; no hardcoded/empty data sources. The optional reconciling-total line and period-change caption (UI-SPEC "non-blocking" extras) were intentionally not rendered -- they are optional per the spec, not stubs.

## Next Phase Readiness
- The `/net-worth` screen is live and nav-linked; it renders against the real `net_worth` (10-03) + `reconstruct_trend` (10-04) endpoints. The Export button is fully wired to `downloadExport` and will function the moment `ExportView` (10-05) returns the ZIP.
- Wave 4 (10-05: synchronous ZIP-of-CSVs `ExportView` + two-user isolation suite) is the remaining plan; it needs no UI change -- this screen already drives the export.

## Self-Check: PASSED

All six created files exist on disk (HeroTotal.tsx, CompositionBreakdown.tsx, ExportButton.tsx, NetWorthPage.tsx, NetWorthPage.test.tsx, ExportButton.test.tsx) and both task commits (bd9eadc, c9c03a7) are present in git history.
