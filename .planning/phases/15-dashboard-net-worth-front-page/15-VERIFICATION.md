---
phase: 15-dashboard-net-worth-front-page
verified: 2026-07-20T12:45:00Z
status: human_needed
score: 20/20 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Real-browser visual pass of the merged almanac front page in EN and FA/RTL"
    expected: "Masthead + gold rules render; headline is NEUTRAL IVORY with the settle count-up (and only there); LIVE YearWheel draws petals with real data, mirrors correctly under RTL, and degrades to the a11y table on FX-null; composition ledger shows the gold total border-top + gold-assay on the gold row; ink-line trend has the single gold endpoint; Stamp due band renders; the conditional pull-quote appears only on a genuine insight; prefers-reduced-motion renders the identical final state with zero motion; every figure shows Persian digits in fa and correct RTL bdi wrapping"
    why_human: "jsdom cannot render SVG geometry, self-hosted fonts, or GSAP motion; the almanac visual identity (petals, drop-cap, gold hairlines, count-up, RTL mirroring) is only observable in a real browser. This is the EXPECTED flagship visual checkpoint, not a code defect — all automated must-haves verify green."
---

# Phase 15: Dashboard / Net-worth Front Page Verification Report

**Phase Goal:** Dashboard/Net-worth recomposed as the almanac front page (UISC-01) — masthead, headline figure + lede + movers, YearWheel, composition ledger + gold-assay, ink-line trend, Stamp due band, matching the mockup. Composes shipped Phase-13/14 primitives; adds a read-only YearWheel endpoint. v1.0 data/Decimal/RTL/Jalali untouched.
**Verified:** 2026-07-20T12:45:00Z
**Status:** human_needed (all automated must-haves green; one expected real-browser visual checkpoint pending)
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| #  | Truth | Status | Evidence |
| -- | ----- | ------ | -------- |
| 1  | GET /api/reporting/year-wheel/ returns income[12]/spend[12] + current_month + default_currency, owner-scoped, converted server-side (D-01) | ✓ VERIFIED | `services.year_wheel` (services.py:285) builds 12×2 owner-scoped windows via `_month_figure` → `pivot_irr_to(..., default_currency)`; `test_shape` passes |
| 2  | Income positive magnitude; spend positive magnitude; transfers excluded | ✓ VERIFIED | `_month_figure` negates expense (`magnitude = amount if kind=='income' else -amount`, services.py:276); kind filter excludes transfers; `test_sign_income_positive_spend_magnitude`, `test_transfer_excluded` pass |
| 3  | Non-IRR user with no FX snapshot degrades a month to JSON null (never "0"/blend) — D-01a | ✓ VERIFIED | Returns `money_str(pivot_irr_to(...))` → None on missing rate; grep confirms NO `_pivot_sum` in services.py; `test_null_degrade` asserts null not "0" |
| 4  | bob's transactions never appear in alice's feed; anonymous request 401/403 | ✓ VERIFIED | `.for_user(user)` on every leg (services.py:263); `YearWheelView` IsAuthenticated (views.py:60); `test_isolation`, `test_requires_auth` pass |
| 5  | No new model/migration | ✓ VERIFIED | `makemigrations --check --dry-run` → "No changes detected" (exit 0) |
| 6  | subtractDecimals promoted to lib/money/decimalMath.ts (D-04); old path gone | ✓ VERIFIED | `src/lib/money/decimalMath.ts` present with all exports; `src/features/assets/decimalMath.ts` deleted; grep for old path → NONE |
| 7  | All consumer import sites resolve to new path; moved suite passes | ✓ VERIFIED | 8 import sites on `lib/money/decimalMath`; `decimalMath.test.ts` 8 tests pass at new location |
| 8  | useYearWheelQuery mirrors useNetWorthQuery (keyed ['year-wheel'], throw-on-!ok, string\|null typed) | ✓ VERIFIED | useYearWheel.ts:34-37 `queryKey:["year-wheel"]`, `if(!res.ok) throw`; income/spend typed `(string\|null)[]` |
| 9  | movers util computes period delta with subtractDecimals (BigInt, never Number), null → em-dash on <2 pts/null boundary (D-04) | ✓ VERIFIED | movers.ts:35 `points.length<2 → null`; :38 null boundary → null; :40 `subtractDecimals`; no Number()/parseFloat; `movers.test.ts` 10 pass |
| 10 | insight util returns single genuine insight or null (→ pull-quote omitted, D-03) | ✓ VERIFIED | insight.ts `selectInsight` returns null when no yearWheel/genuine insight; `insight.test.ts` 5 pass |
| 11 | frontpage i18n namespace (en+fa, ZWNJ, key parity) registered | ✓ VERIFIED | i18n/index.ts registers `frontpage` in resources + ns array; en/fa key parity MATCH (13/13) |
| 12 | Headline = neutral ivory StatFigure (garnet + leading − only when total starts '-'), ONLY count-up, drop-cap lede, 2-3 movers | ✓ VERIFIED | Headline.tsx:87 `emphasis="neutral"`; :53 sign from string; :93 countUp gated on figure+motion; drop-cap `::first-letter`; movers block |
| 13 | Null total → em-dash; StalePriceBadge preserved beside figure | ✓ VERIFIED | Headline.tsx:89 `value={total ?? ""}` + formatMoney em-dash; :97-99 StalePriceBadge on isStale |
| 14 | YearWheelSection renders LIVE wheel when all convertible; a11y table on error/undefined/any null, never feeding null to frozen primitive (D-01a/b) | ✓ VERIFIED | YearWheelSection.tsx:44-48 `degraded` on error/undefined/any null; only narrows to string[] when !degraded (:56-70); fallback table never mounts YearWheel |
| 15 | components/almanac/YearWheel.tsx NOT modified by front-page plans (frozen) | ✓ VERIFIED | Only 15-02 touched it — an import-line change (`features/assets/decimalMath` → `lib/money/decimalMath`); geometry/behavior byte-identical |
| 16 | LedgerBand: signed breakdown in LedgerTable, gold border-top total row, gold-assay on gold row, ink-line trend with gold endpoint | ✓ VERIFIED | LedgerBand.tsx uses LedgerTable + InkLineChart; :97 `emphasis: r.key==='gold' ? 'gold' : 'neutral'`; gold total border-top; BigInt total sum |
| 17 | DueBand: Stamp callouts + compact due ledger + preserved mark-cashed/mark-paid (non-destructive) + Expected strip | ✓ VERIFIED | DueBand.tsx reuses `MarkCashedPaidDialog` verbatim (:15,60,84); Stamp callouts; Expected strip caption preserved |
| 18 | PullQuote renders single serif-italic insight only when non-null, nothing when null (D-03) | ✓ VERIFIED | PullQuote.tsx:35 `if(insight==null) return null`; serif-italic sx; `PullQuote.test.tsx` 3 pass |
| 19 | Merged front page at `/`; `/net-worth` → Navigate to / replace; AppBar item repointed/flagged for Phase 18 (not removed/re-skinned) | ✓ VERIFIED | Router.tsx:43-44 `/` → FrontPage; :68 `/net-worth` → `<Navigate to="/" replace/>`; AppBar.tsx:65 repointed to "/" with `TODO(Phase 18)` comment |
| 20 | Every figure Decimal/formatMoney + Persian digit + bdi; ZERO new npm dep; Trend.tsx/PredictedVsActualCard not edited by front-page plans; suites green + build exit 0 | ✓ VERIFIED | formatMoney/<bdi> throughout; package.json unchanged since Phase 13; Trend.tsx last touched Phase 10; frontpage FE tests 53 pass; build exit 0 |

**Score:** 20/20 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| `backend/apps/reporting/services.py` | year_wheel + _month_figure | ✓ VERIFIED | Read-only sibling of net_worth; null-degrade idiom, for_user legs |
| `backend/apps/reporting/views.py` | YearWheelView (IsAuthenticated) | ✓ VERIFIED | Delegates to services.year_wheel(request.user) |
| `backend/api/urls.py` | reporting/year-wheel/ before router.urls | ✓ VERIFIED | Literal path registered before `+ router.urls` |
| `backend/apps/reporting/tests/test_year_wheel.py` | shape/sign/transfer/bucket/null/isolation/auth | ✓ VERIFIED | 7 tests, all pass |
| `frontend/src/lib/money/decimalMath.ts` | promoted decimal helpers | ✓ VERIFIED | subtractDecimals/divideDecimals/percentString/isZeroDecimal/absDecimal |
| `frontend/src/lib/api/useYearWheel.ts` | useYearWheelQuery + type | ✓ VERIFIED | throw-on-!ok, keyed ['year-wheel'] |
| `frontend/src/features/frontpage/movers.ts` | decimal-safe selectors | ✓ VERIFIED | subtractDecimals, null guards |
| `frontend/src/features/frontpage/insight.ts` | selectInsight → \| null | ✓ VERIFIED | returns null when no genuine insight |
| `frontend/src/features/frontpage/Headline.tsx` | ivory StatFigure + lede + movers | ✓ VERIFIED | neutral emphasis, sole count-up |
| `frontend/src/features/frontpage/YearWheelSection.tsx` | live wheel + null-boundary degrade | ✓ VERIFIED | never feeds null to frozen primitive |
| `frontend/src/features/frontpage/LedgerBand.tsx` | gold total + gold-assay + ink-line | ✓ VERIFIED | LedgerTable + InkLineChart composition |
| `frontend/src/features/frontpage/DueBand.tsx` | Stamp + preserved mark actions | ✓ VERIFIED | MarkCashedPaidDialog reused verbatim |
| `frontend/src/features/frontpage/PullQuote.tsx` | conditional serif-italic | ✓ VERIFIED | returns null on null insight |
| `frontend/src/features/frontpage/FrontPage.tsx` | merged composition + load sequence | ✓ VERIFIED | Masthead + all sections + GSAP scope + reduced-motion guard |
| `frontend/src/app/Router.tsx` | `/` FrontPage; `/net-worth` redirect | ✓ VERIFIED | Navigate to / replace |
| `frontend/src/app/AppBar.tsx` | repointed/flagged nav item | ✓ VERIFIED | repointed to "/", TODO(Phase 18) |

### Key Link Verification

| From | To | Via | Status |
| ---- | -- | --- | ------ |
| api/urls.py | YearWheelView | `path('reporting/year-wheel/', ...)` before router.urls | ✓ WIRED |
| services.year_wheel | Transaction.objects.for_user | owner-scoped leg per month | ✓ WIRED |
| services._month_figure | money_str(pivot_irr_to(...)) | null-degrade idiom (not _pivot_sum) | ✓ WIRED |
| useYearWheel.ts | /api/reporting/year-wheel/ | apiFetch throw-on-!ok | ✓ WIRED |
| movers.ts | lib/money/decimalMath | subtractDecimals/percentString | ✓ WIRED |
| FrontPage.tsx | sections + hooks | composes Headline/YearWheelSection/LedgerBand/DueBand/PullQuote + useYearWheelQuery | ✓ WIRED |
| Router.tsx | FrontPage + /net-worth redirect | Route `/` → FrontPage; `/net-worth` → Navigate replace | ✓ WIRED |
| YearWheelSection.tsx | a11y fallback | any null/error → table, never null into YearWheel | ✓ WIRED |
| DueBand.tsx | MarkCashedPaidDialog | preserved non-destructive launchers | ✓ WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| -------- | ------------- | ------ | ------------------ | ------ |
| YearWheelSection | data.income/spend | useYearWheelQuery → /api/reporting/year-wheel/ → services.year_wheel (owner-scoped Transaction aggregation) | Yes (real DB aggregation, server-converted) | ✓ FLOWING |
| Headline | net.total + delta + contributors | useNetWorthQuery + periodDelta(trend) + selectContributors(breakdown) | Yes | ✓ FLOWING |
| LedgerBand | net.breakdown + trend.points | useNetWorthQuery / useNetWorthTrendQuery | Yes | ✓ FLOWING |
| DueBand | upcoming | useUpcomingQuery | Yes | ✓ FLOWING |
| PullQuote | insight | selectInsight(yearWheel, delta) — null-omit | Yes (or honest omit) | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| year-wheel endpoint owner-scope/sign/null/auth | `pytest apps/reporting/tests/test_year_wheel.py` | 7 passed | ✓ PASS |
| No spurious migration | `manage.py makemigrations --check --dry-run` | No changes detected | ✓ PASS |
| Frontpage FE suites | `npm test --run src/features/frontpage ...` | 10 files / 53 tests passed | ✓ PASS |
| i18n en/fa key parity | node key-diff | MATCH (13/13) | ✓ PASS |
| Production build | `npm run build` | built, exit 0 | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| ----------- | ----------- | ----------- | ------ | -------- |
| UISC-01 | 15-01..15-06 | Almanac front page recompose (masthead, headline, YearWheel, ledger+assay, trend, Stamp, pull-quote) + read-only YearWheel endpoint; v1.0 untouched | ✓ SATISFIED (automated); visual pass pending human | Truths 1-20; the editorial visual identity is the human_verification item |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| AppBar.tsx | 63 | `TODO(Phase 18)` | ℹ️ Info | Intentional, plan-sanctioned Phase-18 handoff flag (D-02a) — not a defect |
| PullQuote.tsx | 35 | `return null` | ℹ️ Info | Intentional D-03 omit-when-no-insight, not a stub |
| YearWheelSection / movers / insight | — | null returns | ℹ️ Info | Intentional degrade-to-em-dash idiom (D-01a/D-04/D-03), not stubs |

No blocker or warning anti-patterns. All null-returns are the sanctioned degrade idiom feeding em-dash / omit behavior, backed by data-fetching that populates the same paths.

### Decision Coverage (D-01..D-04)

| Decision | Honored | Evidence |
| -------- | ------- | -------- |
| D-01 read-only endpoint | ✓ | year_wheel() read-only, no write path, no model |
| D-01a null-degrade | ✓ | money_str/pivot_irr_to (not _pivot_sum); test_null_degrade |
| D-01b graceful degrade | ✓ | YearWheelSection a11y fallback, never null into frozen primitive |
| D-02 merged route | ✓ | `/` FrontPage; `/net-worth` redirect |
| D-02a nav coherence | ✓ | AppBar repointed + Phase-18 TODO, not re-skinned |
| D-03 conditional pull-quote | ✓ | PullQuote null-omit; insight selector honest |
| D-04 promoted decimal helper | ✓ | lib/money/decimalMath; movers consume it, no Number() |

### Human Verification Required

**1. Real-browser visual pass of the merged almanac front page (EN + FA/RTL)**

**Test:** Load `/` as an authenticated user in a real browser, in both English (LTR) and Persian (RTL).
**Expected:** Masthead + gold hairline rules render; headline is neutral IVORY with a settle count-up (the ONLY count-up on the page); the now-LIVE YearWheel draws petals with real data and mirrors correctly under RTL, degrading to the a11y table when a month FX-pivot is null; composition ledger shows the gold total border-top + gold-assay on the gold row; the ink-line trend has a single gold endpoint dot; the Stamp due band renders with preserved mark actions; the pull-quote appears only on a genuine insight; `prefers-reduced-motion` renders the identical final state with zero motion; every figure shows Persian digits in fa with correct bidi wrapping.
**Why human:** jsdom cannot render SVG geometry, self-hosted fonts, or GSAP motion. This is the expected flagship visual checkpoint — all automated must-haves verify green.

### Gaps Summary

No automated gaps. Backend: 7 year-wheel tests pass, migrations clean, owner-scoping + auth + null-degrade proven, no `_pivot_sum`. Frontend: decimalMath promoted (old path gone), all frontpage sections substantive and wired, Router redirect + AppBar coherence in place, i18n parity, zero new npm dependency, Trend.tsx/YearWheel geometry frozen, 53 frontpage tests pass, build exit 0. The single remaining item is the expected real-browser visual pass (SVG/fonts/motion/RTL) that jsdom cannot exercise — routed to human_verification, not a failure.

---

_Verified: 2026-07-20T12:45:00Z_
_Verifier: Claude (gsd-verifier)_
