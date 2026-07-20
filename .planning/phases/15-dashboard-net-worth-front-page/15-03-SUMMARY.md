---
phase: 15-dashboard-net-worth-front-page
plan: 03
subsystem: ui
tags: [react, tanstack-query, i18n, decimal, bigint, typescript, vitest]

# Dependency graph
requires:
  - phase: 15-01
    provides: "GET /api/reporting/year-wheel/ wire contract (income/spend (string|null)[12], current_month, default_currency, is_stale?)"
  - phase: 15-02
    provides: "subtractDecimals promoted to lib/money/decimalMath.ts (BigInt-exact)"
provides:
  - "useYearWheelQuery hook + YearWheelData type (mirrors useNetWorthQuery)"
  - "movers selectors: periodDelta(points) + selectContributors(breakdown) (decimal-safe, D-04)"
  - "insight selector: selectInsight(...) → { key, values } | null (D-03)"
  - "frontpage i18n namespace (en + fa, ZWNJ preserved) — lede/movers/section-headings/pull-quote/masthead/empty/loading copy"
affects: [15-04, 15-05, 15-06]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pure decimal-safe selectors colocated with vitest tests under features/frontpage/"
    - "Honest-degrade: <2 points / null boundary → null (em-dash); no fabricated 0 or invented insight"
    - "New i18n namespace registered exactly like networth/dashboard (import ×2 + resources ×2 + ns array)"

key-files:
  created:
    - frontend/src/lib/api/useYearWheel.ts
    - frontend/src/features/frontpage/movers.ts
    - frontend/src/features/frontpage/movers.test.ts
    - frontend/src/features/frontpage/insight.ts
    - frontend/src/features/frontpage/insight.test.ts
    - frontend/src/i18n/locales/en/frontpage.json
    - frontend/src/i18n/locales/fa/frontpage.json
  modified:
    - frontend/src/i18n/index.ts
    - frontend/src/i18n/i18n.test.ts

key-decisions:
  - "insight month value is the 0-based Jalali month INDEX (a number); the composition layer maps it to a localized month name — keeps the selector pure"
  - "period-move fallback needed a copy key not in the plan's list; added frontpage:pullQuote.periodMove (genuine computed framing, not decoration)"
  - "percent is a magnitude ratio via percentString (direction carries the sign); never money-formatted"

patterns-established:
  - "Decimal-exact magnitude comparison via subtractDecimals(abs,abs) + isZeroDecimal sign check — no Number() on money"
  - "Insight selector returns i18n {key, values} rather than a rendered string — pure + locale-agnostic"

requirements-completed: [UISC-01]

# Metrics
duration: 15min
completed: 2026-07-20
---

# Phase 15 Plan 03: Front-page data + logic layer Summary

**`useYearWheelQuery` hook (string|null wire) + BigInt-exact movers/insight selectors (period delta, top contributors, heaviest-spend/period-move insight) + the bilingual ZWNJ-preserved `frontpage` i18n namespace.**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-07-20T11:40:00Z
- **Completed:** 2026-07-20T11:48:00Z
- **Tasks:** 2 (Task 2 TDD → 2 commits)
- **Files modified:** 9 (7 created, 2 modified)

## Accomplishments
- `useYearWheelQuery` mirrors `useNetWorthQuery` exactly — keyed `["year-wheel"]`, throw-on-!ok, `income`/`spend` typed `(string|null)[]`, snake_case wire (`current_month`/`default_currency`) consumed as-is, zero float coercion.
- Decimal-safe **movers** selectors (D-04): `periodDelta` returns `null` on `<2` points or a null boundary (→ em-dash / omitted lede clause); `selectContributors` ranks by magnitude via BigInt compare, skipping null/zero rows.
- **insight** selector (D-03): heaviest-spend month → period-move fallback → `null` when no honest insight (→ pull-quote omitted); never invents data.
- New `frontpage` i18n namespace (en + fa, ZWNJ preserved, en/fa key parity) registered like `networth`/`dashboard`.

## Task Commits

1. **Task 1: useYearWheelQuery hook + frontpage i18n namespace** — `6240ba9` (feat)
2. **Task 2 (RED): failing movers + insight tests** — `8d07b75` (test)
3. **Task 2 (GREEN): movers + insight selectors** — `ad1751a` (feat)

_Note: Task 2 was TDD (test → feat)._

## Files Created/Modified
- `frontend/src/lib/api/useYearWheel.ts` — `useYearWheelQuery` + `YearWheelData` type
- `frontend/src/features/frontpage/movers.ts` — `periodDelta` + `selectContributors` (decimal-safe)
- `frontend/src/features/frontpage/movers.test.ts` — 10 tests (guards, up/down/flat, magnitude sort)
- `frontend/src/features/frontpage/insight.ts` — `selectInsight` (heaviest-spend / period-move / null)
- `frontend/src/features/frontpage/insight.test.ts` — 5 tests (heaviest, fallback, null cases)
- `frontend/src/i18n/locales/en/frontpage.json` + `fa/frontpage.json` — editorial copy, ZWNJ preserved
- `frontend/src/i18n/index.ts` — namespace registration (import ×2 + resources ×2 + ns array)
- `frontend/src/i18n/i18n.test.ts` — frontpage resolution (both locales) + en/fa key-parity test

## Decisions Made
- **insight `month` = 0-based Jalali index (number)**, not a rendered name — keeps the selector pure; the later composition maps index → localized month label.
- **Added `frontpage:pullQuote.periodMove`** (a copy key beyond the plan's listed set) to back the insight's period-move fallback branch — a genuine computed framing, still bilingual + ZWNJ-parity.
- **percent = magnitude ratio** (`percentString(|delta|, |first|)`); the `direction` field carries the sign, so the percent is never negative-money-formatted.

## Deviations from Plan

**1. [Rule 2 - Missing Critical] Added `pullQuote.periodMove` copy key**
- **Found during:** Task 2 (insight selector)
- **Issue:** The plan's `<behavior>` requires a period-move fallback insight, but the plan's authored-copy list only named `pullQuote.heaviestSpend` — the fallback branch had no i18n key to return, which would have surfaced a raw key string.
- **Fix:** Added `pullQuote.periodMove` to both `en`/`fa` `frontpage.json` (bilingual, ZWNJ/key-parity preserved) and returned it from the fallback branch. It frames a real computed delta, not decoration (honors D-03).
- **Files modified:** frontend/src/i18n/locales/en/frontpage.json, frontend/src/i18n/locales/fa/frontpage.json, frontend/src/features/frontpage/insight.ts
- **Verification:** i18n parity test + insight fallback test both green.
- **Committed in:** 6240ba9 (copy) + ad1751a (branch)

**2. [Rule 2 - Missing Critical] Added front-page-only masthead/loading/empty copy**
- **Found during:** Task 1 (namespace authoring)
- **Issue:** The must-haves require the namespace to carry empty/loading copy; the masthead identity title («سالنامهٔ دفترکل») and a page-level loading/empty are genuinely front-page-only (not owned by networth/dashboard/common).
- **Fix:** Added `masthead.title`, `loading`, and `empty.{heading,body}` to the namespace (bilingual, ZWNJ-preserved). Did NOT duplicate any networth/dashboard/common key.
- **Files modified:** frontend/src/i18n/locales/en/frontpage.json, frontend/src/i18n/locales/fa/frontpage.json
- **Verification:** i18n resolution + parity tests green.
- **Committed in:** 6240ba9

---

**Total deviations:** 2 auto-fixed (both Rule 2 — missing critical functionality)
**Impact on plan:** Both were required to satisfy the plan's own behavior/must-haves. No scope creep; zero new npm dependency; no STATE.md/ROADMAP.md edits.

## Issues Encountered
- Two acceptance greps initially matched documentation comments in `useYearWheel.ts` (`Number()`/`parseFloat` in a "never do this" note, and a second `reporting/year-wheel/` in a header comment). Reworded the comments so the code-intent greps (`==0` float coercion, `==1` endpoint reference) pass exactly. No behavior change.

## Verification
- `docker compose exec -T frontend npx tsc --noEmit` → clean (exit 0)
- Plan suite `npm test -- src/features/frontpage src/i18n src/lib/api` → 140 passed
- Full FE suite `npm test` → **623 passed / 87 files**
- en/fa `frontpage.json` key parity confirmed; ZWNJ (U+200C) present in Persian compound words
- Zero new npm dependency

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- Stable, tested interfaces ready for the section components (15-04/05) and assembly (15-06): the hook, the two selectors, and the `frontpage` namespace.
- Consumers must null-guard each `YearWheelData` month before feeding the frozen `YearWheel` primitive (its props are `string[]`, wider `(string|null)[]` on the wire).
- The insight `month` index must be mapped to a localized Jalali month name at the composition layer.

## Self-Check: PASSED

All 8 created files present on disk; all 3 task commits (`6240ba9`, `8d07b75`, `ad1751a`) present in git history.

---
*Phase: 15-dashboard-net-worth-front-page*
*Completed: 2026-07-20*
