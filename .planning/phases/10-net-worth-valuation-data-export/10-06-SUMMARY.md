---
phase: 10-net-worth-valuation-data-export
plan: 06
subsystem: ui
tags: [react, react-query, i18n, mui-x-charts, typescript, decimal-strings, blob-download]

# Dependency graph
requires:
  - phase: 08-assets-manual-currency
    provides: useAssets/useCheques query-hook idiom + apiFetch (Bearer+credentials) + decimal-string wire convention
  - phase: 09-live-market-pricing
    provides: StalePriceBadge concept + per-kind is_stale/last_successful_fetch_at surfacing (reused at the aggregate)
provides:
  - "@mui/x-charts@^9.10.0 installed as the phase's single new frontend dependency (the LineChart lib for 10-08)"
  - "useNetWorth.ts — useNetWorthQuery()/useNetWorthTrendQuery(range) typed query hooks (decimal-string money/values) + downloadExport() imperative Blob-download helper"
  - "networth i18n namespace (en+fa) with every UI-SPEC copy key, ZWNJ-preserved Persian, en/fa key parity"
affects: [10-07, 10-08]

# Tech tracking
tech-stack:
  added: ["@mui/x-charts@^9.10.0"]
  patterns:
    - "Imperative Blob-download helper (fetch -> res.blob() -> object-URL link click -> revoke), NOT a useQuery, for one-off synchronous ZIP downloads"
    - "Decimal-string-typed query-hook surface: total/breakdown.amount/trend.value all `string`, never Number()/parseFloat"

key-files:
  created:
    - frontend/src/lib/api/useNetWorth.ts
    - frontend/src/lib/api/useNetWorth.test.ts
    - frontend/src/i18n/locales/en/networth.json
    - frontend/src/i18n/locales/fa/networth.json
  modified:
    - frontend/package.json
    - frontend/package-lock.json
    - frontend/src/i18n/index.ts

key-decisions:
  - "Export is an imperative async helper (downloadExport), not a cached useQuery — a click triggers a one-off ZIP fetch; it throws on !res.ok so the button can snackbar an error"
  - "downloadExport test mocks the Response as { ok, blob() } rather than constructing new Response(blob) — undici/jsdom Response(blob) tries to .stream() the Blob (unsupported in jsdom)"
  - "networth.json carries a `pageHeading` key (UI-SPEC 'Page heading' row) alongside `nav`; both locales keep identical key sets (parity-checked)"

patterns-established:
  - "Reporting hooks live in useNetWorth.ts mirroring useAssets.ts: throw-on-!ok queryFn, apiFetch, string-only money"
  - "networth namespace registered exactly like assets (import en/fa + both resources blocks + ns array)"

requirements-completed: [NETW-01, NETW-02, EXPORT-01]

# Metrics
duration: ~20min
completed: 2026-07-18
---

# Phase 10 Plan 06: Net-Worth Frontend Foundation Summary

**The mockable wire contract for the net-worth screen: `@mui/x-charts` installed as the sole charting dep, decimal-string-typed `useNetWorthQuery`/`useNetWorthTrendQuery` hooks + an imperative `downloadExport` Blob helper, and the en/fa `networth` i18n namespace.**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-07-18T09:55Z
- **Completed:** 2026-07-18T10:03Z
- **Tasks:** 2
- **Files modified:** 7 (4 created, 3 modified)

## Accomplishments
- Installed `@mui/x-charts@^9.10.0` in the running frontend container (package.json + lockfile updated, importable, tsc resolves) as the phase's ONE new dependency — no second charting library.
- Created `useNetWorth.ts`: `useNetWorthQuery()` (keyed `["net-worth"]`), `useNetWorthTrendQuery(range)` (keyed `["net-worth","trend",range]`), and `downloadExport()` — money/value fields typed as decimal `string` throughout, zero `Number()`/`parseFloat`.
- Added the `networth` i18n namespace (en+fa) covering every UI-SPEC copy key (nav, total.*, stale.aggregateCaption, trend.*, breakdown.*, export.*, loading, empty.*) with ZWNJ-preserved Persian and en/fa key parity; registered in `i18n/index.ts`.
- Full frontend suite green (60 files / 477 tests, +7 from the phase-9 baseline of 470), `tsc --noEmit` clean.

## Task Commits

Each task was committed atomically:

1. **Task 1: install @mui/x-charts + networth i18n namespace (en+fa) + register** — `aad5926` (feat)
2. **Task 2: useNetWorth.ts hooks + imperative export-download helper + tests** — `7f2c858` (feat)

**Plan metadata:** _this docs commit_

## Files Created/Modified
- `frontend/src/lib/api/useNetWorth.ts` — net-worth + trend query hooks + imperative export Blob-download helper, decimal-string typed
- `frontend/src/lib/api/useNetWorth.test.ts` — 6 Vitest hook tests (aggregate fetch + string preservation, non-ok throw, trend range querystring/key + approximate flag, distinct-range keying, blob download triggers object-URL + click + revoke, non-ok export throws)
- `frontend/src/i18n/locales/en/networth.json` — networth namespace (en)
- `frontend/src/i18n/locales/fa/networth.json` — networth namespace (fa), ZWNJ preserved
- `frontend/package.json` / `frontend/package-lock.json` — `@mui/x-charts@^9.10.0` dependency + lockfile
- `frontend/src/i18n/index.ts` — import + register the networth namespace (resources en/fa + ns array)

## Decisions Made
- **Export as an imperative helper, not a query.** `downloadExport()` is a plain async function (fetch → `res.blob()` → object-URL → synthetic link click → revoke). A one-off ZIP download has no cache semantics; it throws on `!res.ok` so the 10-07 Export button can render the error snackbar.
- **Kept `pageHeading` in both locale files.** The UI-SPEC lists both a "Nav" and a "Page heading" row (same string) — both keys are present and parity-checked so 10-07 can key either.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Test Response mock stubbed instead of `new Response(blob)`**
- **Found during:** Task 2 (downloadExport test)
- **Issue:** Constructing `new Response(blob, ...)` under jsdom/undici throws `TypeError: object.stream is not a function` when the helper calls `res.blob()`.
- **Fix:** Mocked the response as `{ ok: true, blob: () => Promise.resolve(blob) } as unknown as Response` — exercises the same `downloadExport` code path (blob → object-URL → click → revoke) without the unsupported stream.
- **Files modified:** frontend/src/lib/api/useNetWorth.test.ts
- **Verification:** All 6 tests pass; `tsc` clean.
- **Committed in:** `7f2c858` (Task 2 commit)

**2. [Rule 1 - Grep hygiene] Reworded a doc comment so the string-only gate counts only real code**
- **Found during:** Task 2 (acceptance grep `parseFloat|Number\(` == 0)
- **Issue:** A `useNetWorth.ts` comment literally contained "Number()/parseFloat", tripping the precision gate (grep returned 1).
- **Fix:** Reworded to "coerced to a JS numeric type / float parsing" — no functional change; the module still does zero numeric coercion.
- **Files modified:** frontend/src/lib/api/useNetWorth.ts
- **Verification:** `grep -Ec 'parseFloat|Number\(' == 0`.
- **Committed in:** `7f2c858` (Task 2 commit)

**3. [Rule 3 - Test typing] Typed the createObjectURL mock arg**
- **Found during:** Task 2 (tsc)
- **Issue:** `vi.fn(() => "blob:mock-url")` gave a zero-length tuple type, so `mock.calls[0][0]` failed TS2493.
- **Fix:** `vi.fn((_blob: Blob) => "blob:mock-url")`.
- **Files modified:** frontend/src/lib/api/useNetWorth.test.ts
- **Verification:** `tsc --noEmit` clean.
- **Committed in:** `7f2c858` (Task 2 commit)

---

**Total deviations:** 3 auto-fixed (2 test-harness bugs, 1 grep hygiene). All within the two-file scope; no product-code behavior change (the grep-hygiene reword is comment-only). No scope creep.

## Issues Encountered
None beyond the auto-fixed test-harness items above.

## Threat Surface
No new surface beyond the plan's `<threat_model>`. T-10-precision-fe mitigated (typed `string` fields; `parseFloat|Number(` grep == 0). T-10-authfetch mitigated (both hooks + export go through `apiFetch` — Bearer + credentials). T-10-supplychain accepted (@mui/x-charts is same-vendor MIT, standard lockfile install).

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- 10-07 (NetWorthPage) and 10-08 (trend LineChart) have a stable, mockable typed hook surface + copy keys and can proceed without re-deriving the wire contract.
- The hooks are backend-independent (mockable); 10-03/10-04/10-05 implement the `/api/reporting/net-worth/`, `/trend/`, and `/export/` endpoints the hooks target.

## Self-Check: PASSED

All created files exist on disk (useNetWorth.ts, useNetWorth.test.ts, en/fa networth.json, 10-06-SUMMARY.md) and both task commits (aad5926, 7f2c858) are present in git history.

---
*Phase: 10-net-worth-valuation-data-export*
*Completed: 2026-07-18*
