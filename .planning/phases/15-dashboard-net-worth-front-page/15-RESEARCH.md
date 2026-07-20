# Phase 15: Dashboard / Net-worth front page - Research

**Researched:** 2026-07-20
**Domain:** Full-stack — one thin READ-ONLY Django/DRF aggregation endpoint (YearWheel feed) + React (react-router v7 / MUI / TanStack Query) front-page recomposition of shipped almanac primitives
**Confidence:** HIGH (both load-bearing unknowns resolved against real code; every pattern to reuse exists and was read)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**YearWheel data feed (D-01) — the flagship's pivotal decision**
- **D-01: Build a thin READ-ONLY backend endpoint** that returns `income[12]` + `spend[12]` for the current Jalali financial year (owner-scoped, converted to `default_currency` **server-side**). Compose it from existing owner-scoped querysets + the Phase-10 net-worth pivot conversion + the `apps/predictions` Jalali-period pattern (Asia/Tehran month boundaries). It is **additive and read-only** — NO write path, NO change to the v1.0 data/Decimal engine, NO new product feature. The YearWheel is wired to this real feed this phase.
- **D-01a: NEVER blend currencies client-side (banned — correctness defect for multi-currency users).** All conversion happens in the endpoint on Decimal values; the client only formats strings. If the endpoint can't convert (e.g. missing FX snapshot for a non-IRR user), it degrades money to `null` per the established `useNetWorth` pattern, and the wheel/table renders the neutral em-dash — never a blended number.
- **D-01b: Graceful degradation preserved** — if the feed is empty/unavailable, the YearWheel shows its accessible tabular fallback (the a11y table is always in the DOM regardless), so the page stays shippable. The headline/ledger/trend do NOT depend on this feed.

**Page structure (D-02)**
- **D-02: One merged almanac front page at a single route.** Consolidate the current two screens (`features/dashboard/UpcomingDuePage.tsx` + `features/networth/NetWorthPage.tsx`) into ONE editorial front page: headline net-worth + lede + movers + YearWheel + composition ledger + gold-assay + ink-line trend + the upcoming-due **Stamp band** (from `useUpcoming`). Pick the canonical front-page route (the app's landing route); the retired route **redirects** to it so no link breaks.
- **D-02a: Final nav-item cleanup is coordinated with Phase 18 (shell).** Phase 15 must not leave a broken or duplicate nav: redirect the retired route and, if a now-redundant AppBar nav item remains, point it at the merged front page (or leave a clearly-flagged TODO for Phase 18 to remove the duplicate). Do NOT re-skin the AppBar/nav chrome here (that's Phase 18) — just keep navigation coherent.

**Pull-quote (D-03)**
- **D-03: Render the editorial pull-quote ONLY when there is a genuine computed monthly insight** (e.g. the biggest mover, or a notable spend-forecast delta from `useSpendForecast`) — pulled from real data, serif-italic. If no meaningful insight exists this month, **omit it entirely**. Bilingual, ZWNJ-preserved, Persian-digit when it renders a figure.

**Movers + decimal-delta helper (D-04)**
- **D-04: Movers = the period net-worth move + the top current composition contributors.** The period move is a **decimal-safe subtraction** off the net-worth trend series (never `Number()`/`parseFloat()` on IRR magnitudes); the contributors are the largest current `breakdown` rows (no per-asset history exists). Show ~**2–3** movers. Extract the decimal-delta into a **shared lib helper** — reuse/promote `subtractDecimals` (currently `features/assets/decimalMath.ts`) to `lib/money/` now that a 2nd+ consumer needs it (the YearWheel `net` was the first; movers is the next).

### Claude's Discretion
- Exact canonical front-page route path + the redirect mechanism; the precise YearWheel endpoint URL/serializer shape + query-key + caching (mirror `useNetWorthQuery`/`useSpendForecast` conventions); the exact mover count (2 vs 3) and their layout; the gold-assay visual treatment within the composition ledger (within the UI-SPEC's gold-reserved rules); the empty-state composition of the merged page.

### Deferred Ideas (OUT OF SCOPE)
- **AppBar/nav re-skin + removing the now-redundant nav item** → Phase 18 (shell); Phase 15 only keeps navigation coherent (redirect + flag).
- **Re-skinning Goals / Spend-forecast / Achievements** → Phase 16; **ledger screens** → Phase 17.
- **Per-asset history / richer movers** (beyond period-move + top contributors) → future; no per-asset time series exists.
- **Light "ivory paper" theme variant** → v1.1 stretch, out of scope.
- **Any write path / new product feature on the front page** → out of scope; the new endpoint is strictly read-only.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| UISC-01 | Dashboard / Net-worth recomposed as the almanac front page (masthead, headline figure + lede + movers, YearWheel, composition ledger + gold-assay), matching the approved mockup. | Composition recipe (§Architecture Patterns: Front-page composition); the READ-ONLY `GET /api/reporting/year-wheel/` endpoint recipe wiring the YearWheel (§Endpoint recipe + §Code Examples); route consolidation + redirect (§Route/nav); `subtractDecimals` → `lib/money/` promotion for movers (§Code Examples); all figures re-typeset via existing `formatMoney`/Decimal-string pipeline (§Pitfalls, §Security). |
</phase_requirements>

## Summary

Phase 15 is the flagship: it recomposes the shipped Phase-14 almanac primitives (`Masthead`, `StatFigure`, `YearWheel`, `LedgerTable`, `Stamp`, `InkLineChart`) plus the existing data hooks (`useNetWorthQuery`, `useUpcomingQuery`, `useSpendForecastQuery`) into a single editorial front page, and adds **one** thin read-only backend endpoint to feed the YearWheel with real 12-month income/spend data. The UI contract is fully locked in `15-UI-SPEC.md` (approved, 6/6); the primitives, theme, motion helpers, and money/RTL/Jalali pipeline are all shipped and frozen. This research therefore focuses on the two load-bearing unknowns the planner asked about — the endpoint (D-01) and the route/composition wiring (D-02) — and confirms every reused pattern against the actual source.

**The endpoint is a near-mechanical composition of existing code.** `apps/predictions/services.py` already contains every Jalali-month helper needed (`TEHRAN`, `_today`, `_jalali_ym`, `_jalali_month_start`, `_shift_jalali_months`, Asia/Tehran month boundaries) and the exact per-currency→IRR→default-currency conversion idiom. `apps/assets/valuation.py` provides `currency_to_irr` / `pivot_irr_to` / `money_str`. `apps/reporting/services.net_worth` is the canonical template for the degrade-to-`null` conversion discipline. `Transaction.kind` cleanly distinguishes `income` (stored **positive**) from `expense` (stored **negative**), with `transfer` excluded by the kind filter. **No new model, no migration** — verified: this is pure read aggregation over existing `Transaction` rows, a read-only sibling of `net_worth()`/`predicted_vs_actual()`. The single most important correctness nuance: to satisfy D-01a's "degrade to `null`, never blend/zero," the endpoint must mirror `net_worth`'s inline pattern (`money_str(pivot_irr_to(total_irr, default_currency, None))` → `None` when the pivot rate is missing) and **not** reuse `predictions._pivot_sum` verbatim (which degrades a missing pivot to `Decimal("0")`, showing a false 0 instead of an em-dash).

**The frontend is composition, not construction.** The route consolidation is a small react-router v7 change (`/` becomes the merged front page; `/net-worth` → `<Navigate to="/" replace />`); the AppBar already has a "Dashboard" (`/`) and a "Net worth" (`/net-worth`) menu item, so redirecting keeps both links working — point/flag the redundant one for Phase 18. A new `useYearWheelQuery` hook mirrors `useNetWorthQuery` exactly. The `subtractDecimals` promotion to `lib/money/` is trivial — the module's own header already says "if a second feature needs it, promote it to lib/", `lib/money/` already exists (`formatMoney` lives there), and there are exactly three consumer import sites to update.

**Primary recommendation:** Ship the D-01 read-only endpoint as `GET /api/reporting/year-wheel/` (an `IsAuthenticated` `APIView` delegating to `reporting.services.year_wheel(user)`), built by looping the 12 Jalali months of the current Jalali year, summing `Transaction` income/expense legs per `account__currency`, and converting each month with the `net_worth`-style IRR→default pivot that degrades to `null`. Make `/` the merged front page, redirect `/net-worth`, add `useYearWheelQuery`, and promote `decimalMath.ts` → `lib/money/decimalMath.ts`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| 12-month income/spend aggregation + currency conversion (YearWheel feed) | API / Backend (Django/DRF) | Database (Postgres `Transaction`) | D-01a bans client-side currency blending; all Decimal arithmetic + FX pivot happen server-side, returning wire-ready strings. Owner-scoping + Jalali boundaries + FX are backend concerns. |
| Net-worth total, breakdown, trend, upcoming/due (existing feeds) | API / Backend | Database | Unchanged v1.0 reads; the front page consumes them via existing hooks. |
| Front-page composition, editorial grid, orchestrated load sequence | Browser / Client (React) | — | Pure presentation: compose shipped primitives, wire the one GSAP sequence, honor `prefers-reduced-motion`. No data computation beyond the decimal-safe period delta. |
| Route consolidation + redirect + nav coherence | Browser / Client (react-router v7) | — | Client-side routing; `/` = front page, `/net-worth` redirects. AppBar chrome untouched (Phase 18). |
| Period net delta + movers (decimal-safe subtraction) | Browser / Client | — | The ONLY client-side money arithmetic on the page; must use the promoted `subtractDecimals` (BigInt), never `Number()`. Ratio/percent is not money-formatted. |
| Money/date formatting (formatMoney, Persian digits, Jalali) | Browser / Client | — | Display-boundary only; re-typeset, never re-computed. |

## Standard Stack

**Zero new dependencies (hard constraint). Everything below is already installed and vetted (Registry Safety table, `15-UI-SPEC.md`).**

### Core (all inherited — verified present in the repo)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Django + DRF | (existing) | The read-only `APIView` endpoint | `SpendForecastView`/`NetWorthView` are the exact templates to mirror `[VERIFIED: backend/apps/{predictions,reporting}/views.py]` |
| `jdatetime` | (existing) | Jalali↔Gregorian month boundaries | Already used across `predictions`/`core.dates` `[VERIFIED: apps/predictions/services.py]` |
| `react-router` | v7 (`from "react-router"`) | Route consolidation + redirect | Already the routing lib `[VERIFIED: frontend/src/app/Router.tsx]` |
| `@tanstack/react-query` | (existing) | `useYearWheelQuery` hook | Mirrors `useNetWorthQuery` `[VERIFIED: lib/api/useNetWorth.ts]` |
| `@mui/material` | 9.2.0 | Layout / states | Inherited `[CITED: 15-UI-SPEC.md]` |
| `@mui/x-charts` | ^9.10.0 | Ink-line trend | Inherited (Phase 10) |
| `gsap` + `@gsap/react` | 3.15.0 / 2.1.2 | The one orchestrated load sequence | Inherited via `src/motion/` `[VERIFIED: frontend/src/motion/index.ts]` |

### Supporting (existing helpers this phase composes)
| Helper | Location | Purpose |
|--------|----------|---------|
| `currency_to_irr`, `pivot_irr_to`, `money_str` | `apps/assets/valuation.py` | Per-leg IRR conversion + default-currency pivot + degrade-to-`null` stringification `[VERIFIED]` |
| Jalali helpers (`_jalali_ym`, `_jalali_month_start`, `_shift_jalali_months`, `TEHRAN`, `_today`) | `apps/predictions/services.py` | Asia/Tehran month-boundary bucketing `[VERIFIED]` |
| `Transaction.objects.for_user(user)` | `apps/core/models.OwnedQuerySet` | Owner-scoped read (never automatic in an `APIView`) `[VERIFIED]` |
| `subtractDecimals` / `divideDecimals` / `percentString` | `features/assets/decimalMath.ts` → promote to `lib/money/` | Decimal-safe movers delta + % `[VERIFIED]` |
| `formatMoney`, `CurrencyCode` | `lib/money/formatMoney.ts` | Display formatting `[VERIFIED]` |
| almanac primitives barrel | `components/almanac/index.ts` | `StatFigure`, `Masthead`, `Stamp`, `LedgerTable`, `LedgerRow`, `YearWheel`, `InkLineChart`, `almanacChartSx`, `inkLineSeries` `[VERIFIED]` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| D-01 read-only endpoint | 12× client-side `/api/transactions/summary/` calls | REJECTED by CONTEXT + UI-SPEC: `summary` is per-currency/un-converted → forces client-side FX blending (D-01a correctness defect for multi-currency users); 12 requests + re-implemented Jalali boundary math on the client. Only viable IRR-only. |
| D-01 endpoint | Degrade the wheel to "coming soon" (Option 3b) | The locked fallback if the endpoint were descoped — but D-01 LOCKS the endpoint, so this is only the runtime-degradation path (empty/unconvertible feed → a11y table), not a plan alternative. |
| Reuse `predictions._pivot_sum` | Inline `net_worth`-style pivot | `_pivot_sum` degrades a missing default-currency pivot to `Decimal("0")` (false 0); D-01a requires `null`/em-dash. Use the `money_str(pivot_irr_to(...))` idiom instead. |

**Installation:** none — `npm install` adds nothing; no new Python package.

## Architecture Patterns

### System Architecture Diagram

```
                         MERGED ALMANAC FRONT PAGE  (route "/")
                                     │
      ┌──────────────┬──────────────┼───────────────┬──────────────────┐
      ▼              ▼              ▼                ▼                  ▼
 useNetWorthQuery  useNetWorth-   useYearWheel   useUpcoming        useSpendForecast
 (total,breakdown, TrendQuery     Query (NEW)    Query              Query
  is_stale)        (points)       │              (overdue/upcoming) (per-cat delta)
      │              │            │                │                  │
      │              │   GET /api/reporting/year-wheel/  (NEW, READ-ONLY, IsAuthenticated)
      │              │            │                │                  │
      │              │            ▼                │                  │
      │              │   reporting.services.year_wheel(user)          │
      │              │            │  for each Jalali month m in 1..12: │
      │              │            │   income leg (kind="income", +)    │
      │              │            │   spend  leg (kind="expense", −)    │
      │              │            │   per account__currency Sum        │
      │              │            │   → currency_to_irr(...,as_of=None) │
      │              │            │   → pivot_irr_to(default,None)      │
      │              │            │   → money_str  (None ⇒ null)        │
      │              │            ▼                                     │
      │              │   { income:str|null[12], spend:str|null[12],     │
      │              │     current_month:int, default_currency, is_stale}│
      ▼              ▼            ▼                ▼                  ▼
  Headline        Trend        YearWheel        Stamp band         Pull-quote
  StatFigure    InkLineChart  (petals draw +   (due/overdue)      (conditional,
  (ivory, the     (gold        a11y table                          genuine insight)
  ONLY count-up)  endpoint)    always in DOM)
      │
      ▼
  Lede + Movers  ── period net delta = subtractDecimals(last, first) of trend series
                    (lib/money/, BigInt — NEVER Number() on IRR magnitudes)

  Orchestrated load sequence (src/motion): settle headline → draw wheel petals →
  draw underline/hairline sweep → stagger ledger rows.  prefers-reduced-motion ⇒ final state.
```

### Recommended Structure (files touched)
```
backend/
├── apps/reporting/services.py     # ADD year_wheel(user)  (read-only sibling of net_worth)
├── apps/reporting/views.py        # ADD YearWheelView(APIView)  (mirror NetWorthView)
├── apps/reporting/tests/          # ADD test_year_wheel.py + isolation assertions
└── api/urls.py                    # ADD path("reporting/year-wheel/", ...) BEFORE router.urls

frontend/src/
├── lib/money/decimalMath.ts       # MOVE from features/assets/decimalMath.ts (+ its .test.ts)
├── lib/api/useYearWheel.ts        # NEW hook (mirror useNetWorth.ts)
├── features/networth/ (or new features/frontpage/)  # merged front-page composition
├── app/Router.tsx                 # "/" → front page; "/net-worth" → <Navigate to="/" replace/>
└── app/AppBar.tsx                 # (optional) repoint/flag the redundant "Net worth" item (Phase 18)
```

### Pattern 1: Read-only cross-app aggregation `APIView` (mirror, do not invent)
**What:** A delegating `APIView` (NOT an `OwnedModelViewSet`) with `permission_classes = [IsAuthenticated]`, whose `get` returns `Response(service(request.user))`. Owner-scoping is enforced **inside** the service via `.for_user(user)` on every leg (scoping is NOT automatic in an `APIView`).
**When:** Every reporting/predictions read (`NetWorthView`, `TrendView`, `SpendForecastView`, `UpcomingView`) uses exactly this shape.
**Example:** see §Code Examples "YearWheelView".

### Pattern 2: Per-currency Sum → IRR → default-currency pivot, degrade-to-`null`
**What:** Group a `Transaction` queryset by `account__currency`, `Sum("amount")`, `.order_by("account__currency")` (explicit — Pitfall 1), convert each leg to IRR (`currency_to_irr`, `as_of=None`), sum, then pivot once to `default_currency` with `pivot_irr_to` and stringify with `money_str`. A missing per-leg FX rate degrades that leg to a 0 contribution; a missing default-currency pivot rate makes the whole figure `None` → JSON `null` (D-01a em-dash). Income is stored **positive** (no negate); expense is stored **negative** → negate to a positive magnitude.
**When:** Every month's income and spend figure.

### Pattern 3: Route consolidation with a redirect (react-router v7)
**What:** `/` renders the merged front page; the retired `/net-worth` route uses `element={<Navigate to="/" replace />}` (import `Navigate` from `"react-router"`). `replace` avoids a back-button trap. Both existing AppBar menu items ("Dashboard"→`/`, "Net worth"→`/net-worth`) keep working; the redundant one is flagged for Phase 18.

### Pattern 4: TanStack Query hook (mirror `useNetWorthQuery`)
**What:** `useQuery({ queryKey: ["year-wheel"], queryFn: … apiFetch(...) throw-on-!ok })`, money stays `string | null` end-to-end. On `isError`/`undefined`, the composition renders the YearWheel's a11y tabular fallback (D-01b) — the wheel never crashes.

### Anti-Patterns to Avoid
- **Client-side currency blending** (summing per-currency month figures on the client) — D-01a correctness defect. Server converts; client formats.
- **`Number()`/`parseFloat()` on IRR magnitudes** — precision loss. Use `subtractDecimals` (BigInt) for the movers/lede delta; `formatMoney` for display.
- **Reusing `predictions._pivot_sum` verbatim for the endpoint** — it returns `Decimal("0")` on a missing pivot (false 0), violating D-01a. Use the `net_worth` `money_str(pivot_irr_to(...))` idiom (→ `null`).
- **Feeding `null` figures into `YearWheel`** — `YearWheelProps.income/spend` is typed `string[]` and the primitive calls `subtractDecimals(income[i], spend[i])` internally; a `null` would break it. The composition layer must detect any `null` and render the tabular fallback / neutralize before passing (Phase-14 primitive is frozen — do NOT edit it). See Open Question 1.
- **Missing `.order_by()` after `.values().annotate(Sum)`** — `Transaction.Meta.ordering = ["-date","-id"]` leaks into the GROUP BY and splits per-currency sums (Pitfall 1, called out throughout the codebase).
- **Making the headline figure gold** — it is `ivory` (neutral); gold is reserved (income/gold-assay/total-row/masthead-rule/heading-underline/wheel-income-petals/trend-endpoint).
- **Re-skinning the AppBar/nav chrome** — Phase 18. Keep the shell change minimal (redirect + optional repoint/flag).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Jalali month → Gregorian window | New date math | `_jalali_month_start` / `_shift_jalali_months` / `_jalali_ym` (`apps/predictions/services.py`) | Jalali months drift 29–31 Gregorian days; the tested helpers already handle Asia/Tehran anchoring `[VERIFIED]` |
| Currency → IRR → default conversion | New FX code | `currency_to_irr` + `pivot_irr_to` + `money_str` (`apps/assets/valuation.py`) | ONE FX code path; degrade-to-null discipline built in `[VERIFIED]` |
| Owner-scoped read | `.filter(owner=…)` by hand | `Transaction.objects.for_user(user)` | Returns `.none()` for unauth; the sanctioned scoping path `[VERIFIED: apps/core/models.py]` |
| Decimal-string subtraction (movers/lede delta) | `Number(a) - Number(b)` | `subtractDecimals` (BigInt) from `lib/money/` (promoted) | Exact BigInt math; IRR magnitudes overflow float precision `[VERIFIED: decimalMath.ts]` |
| Percent of the period delta | money-format the % | `divideDecimals`/`percentString` → plain string; render as a ratio | "Percentages/counts are NEVER money-formatted" (UI-SPEC) |
| YearWheel geometry / a11y table / RTL petals | New SVG | shipped `YearWheel` primitive | Frozen Phase-14 primitive; only its data feed is new |
| Money formatting / Persian digits / Jalali dates | New formatter | `formatMoney` / `toPersianDigits` / `apiToDateObject` | Re-typeset, never re-computed |

**Key insight:** The endpoint is ~40 lines of glue over four existing, tested helpers. Almost every "new" line reuses a named function that already ships. The risk is not writing new logic — it is choosing the *wrong existing helper* (`_pivot_sum` vs the `net_worth` idiom) for the D-01a degrade contract.

## Runtime State Inventory

> Included because D-02 retires a route and consolidates two screens (a mild refactor). This is code/route-level only — no datastore/service/OS state is renamed.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | **None** — the endpoint is pure read aggregation over existing `Transaction` rows; no new model, no migration, no stored key renamed. Verified: no schema change needed. | None |
| Live service config | **None** — no external service holds a route/string for these screens. | None |
| OS-registered state | **None** — no scheduled task / process references `/net-worth` or the dashboard route. | None |
| Secrets/env vars | **None** — no env var references the route or endpoint name. | None |
| Build artifacts / routing | The retired `/net-worth` route + the two source screens' composition. Bookmarks/deep-links to `/net-worth` exist only client-side. | Add a `<Navigate to="/" replace />` redirect so existing links/bookmarks resolve; repoint or flag the redundant AppBar "Net worth" menu item (Phase 18). No server-side route retired (the API paths `/api/reporting/net-worth/`, `/api/upcoming/` stay). |

**Canonical question — after all files update, what still points at the old route?** Only the AppBar "Net worth" menu item (`navigate("/net-worth")`) and any user bookmarks; both are handled by the redirect (they still land on the merged front page). The API endpoints are unchanged.

## Common Pitfalls

### Pitfall 1: Using the ZERO-degrading pivot instead of the NULL-degrading one
**What goes wrong:** A non-IRR user with no `freemarket_fx` snapshot sees a month figure of `0` (a false, plausible number) instead of an em-dash.
**Why it happens:** `predictions._pivot_sum` returns `Decimal("0")` when the default-currency pivot rate is missing; it's the nearest-looking helper, so it's tempting to reuse.
**How to avoid:** Mirror `reporting.services.net_worth`: sum legs to IRR, then `money_str(pivot_irr_to(total_irr, default_currency, None))` — `money_str(None)` → `None` → JSON `null` → em-dash (D-01a). Test a non-IRR user with no FX snapshot asserts `null`, not `"0"`.
**Warning signs:** A test with a EUR/USD default currency and no `FxRateSnapshot` returns `"0"` figures.

### Pitfall 2: Sign convention — income positive, expense negative
**What goes wrong:** Spend petals render negative / income double-counted.
**Why it happens:** `Transaction.amount` is signed: income `> 0`, expense `< 0` (per `Transaction` docstring). `predictions` negates expense sums (`-leg["total"]`) to a positive magnitude; income needs **no** negate.
**How to avoid:** Income leg: use the Sum as-is (positive). Spend leg: negate to a positive magnitude (as `predictions.current_month_actual` does). The YearWheel expects positive magnitudes for both `income[i]` and `spend[i]`. Exclude `transfer` automatically (filter `kind="income"`/`kind="expense"`; transfers have `kind="transfer"`).
**Warning signs:** Any `spend[i]` string starts with `-`.

### Pitfall 3: `.order_by()` after `.annotate(Sum)`
**What goes wrong:** `Transaction.Meta.ordering = ["-date","-id"]` silently joins into the GROUP BY, splitting one per-currency sum into many rows.
**How to avoid:** Every `.values("account__currency").annotate(...)` ends with `.order_by("account__currency")` — the codebase does this everywhere with an explicit comment.
**Warning signs:** Duplicate currency rows in the aggregation; a multi-transaction month whose figure is only the last transaction.

### Pitfall 4: Feeding `null` into the frozen `YearWheel` primitive
**What goes wrong:** `YearWheel` calls `subtractDecimals(income[i], spend[i])` internally; a `null` throws.
**How to avoid:** In the composition wrapper, if any of `income`/`spend` is `null` (unconvertible), render the a11y tabular fallback / degrade the whole wheel (D-01b) rather than passing nulls. Do NOT edit the Phase-14 primitive. (Open Question 1.)

### Pitfall 5: Client-side arithmetic on IRR magnitudes
**What goes wrong:** The movers/lede period delta loses precision via `Number()`.
**How to avoid:** `subtractDecimals(last.value, first.value)` (BigInt) from `lib/money/`; guard `<2` points or a `null` boundary → neutral em-dash, omit the lede delta clause. Percent is a ratio via `divideDecimals`/`percentString`, never money-formatted.

### Pitfall 6: Choosing the wrong "financial year" definition
**What goes wrong:** Off-by-one month; wheel lit spoke wrong.
**How to avoid:** Define the financial year as the **current Jalali year** (months 1..12 = Farvardin..Esfand); `current_month` = the current Jalali month **1-based** (matches `YearWheelProps.currentMonth`, which is 1-based). This is a Discretion point — confirm with the planner (Open Question 3), but 1-based current Jalali year is the natural, YearWheel-aligned default.

## Code Examples

### Endpoint service (add to `apps/reporting/services.py`)
```python
# Source: composition of apps/predictions/services.py (Jalali helpers) +
#         apps/reporting/services.net_worth (null-degrading pivot) +
#         apps/assets/valuation.py (currency_to_irr/pivot_irr_to/money_str).
# READ-ONLY. No model, no migration. Owner-scoped via .for_user (not automatic in an APIView).
import jdatetime
from decimal import Decimal
from django.db.models import Sum
from django.utils import timezone
from apps.accounting.models import Transaction
from apps.assets.valuation import currency_to_irr, pivot_irr_to, money_str
from apps.predictions.services import (
    TEHRAN, _jalali_ym, _jalali_month_start, _shift_jalali_months,
)

def _month_figure(user, kind, start, end, default_currency):
    """Σ(amount) per account__currency in [start, end) for `kind`, → IRR → default,
    degrading to None (never 0, never blend) when the pivot rate is missing (D-01a)."""
    legs = (
        Transaction.objects.for_user(user)
        .filter(kind=kind, date__gte=start, date__lt=end)
        .values("account__currency")
        .annotate(total=Sum("amount"))
        .order_by("account__currency")            # explicit — Pitfall 3
    )
    total_irr = Decimal("0")
    for leg in legs:
        amount = leg["total"]
        if amount is None:
            continue
        magnitude = amount if kind == "income" else -amount   # income +, expense − → +
        leg_irr = currency_to_irr(magnitude, leg["account__currency"], None)  # as_of=None
        if leg_irr is None:
            continue                              # missing leg rate → 0 contribution (never blend)
        total_irr += leg_irr
    return money_str(pivot_irr_to(total_irr, default_currency, None))  # None ⇒ null (em-dash)

def year_wheel(user):
    """READ-ONLY income[12]/spend[12] for the current Jalali year, in default_currency.
    Sibling of net_worth() — no write path, no engine change."""
    default_currency = getattr(getattr(user, "settings", None), "default_currency", "IRR")
    today = timezone.now().astimezone(TEHRAN).date()
    j_year, j_month = _jalali_ym(today)
    income, spend = [], []
    for m in range(1, 13):
        start = _jalali_month_start(j_year, m)
        ny, nm = _shift_jalali_months(j_year, m, 1)
        end = _jalali_month_start(ny, nm)         # exclusive next-month day 1
        income.append(_month_figure(user, "income", start, end, default_currency))
        spend.append(_month_figure(user, "expense", start, end, default_currency))
    return {
        "income": income,                          # [str|null] * 12
        "spend": spend,                            # [str|null] * 12
        "current_month": j_month,                  # 1-based Jalali month (YearWheel convention)
        "default_currency": default_currency,
        # is_stale: optional — mirror net_worth's catalog.catalog_is_stale on the
        # default-currency FX axis if surfaced (Discretion). Omit if not needed.
    }
```

### Endpoint view (add to `apps/reporting/views.py`)
```python
# Source: mirror of apps/reporting/views.NetWorthView (verbatim shape).
class YearWheelView(APIView):
    """GET /api/reporting/year-wheel/ — READ-ONLY income[12]/spend[12] for the
    current Jalali year in default_currency (owner-scoped inside services.year_wheel)."""
    permission_classes = [IsAuthenticated]
    def get(self, request):
        return Response(services.year_wheel(request.user))
```

### URL (add to `backend/api/urls.py`, BEFORE `+ router.urls`)
```python
# Source: adjacent to the existing reporting literal paths.
path("reporting/year-wheel/", YearWheelView.as_view(), name="year-wheel"),
```

### Frontend hook (new `frontend/src/lib/api/useYearWheel.ts`)
```typescript
// Source: mirror of lib/api/useNetWorth.ts. Money stays string|null end-to-end.
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

export type YearWheelData = {
  income: (string | null)[];   // 12, index 0 = Farvardin
  spend: (string | null)[];    // 12, same indexing
  current_month: number;       // 1-based Jalali month
  default_currency: string;
  is_stale?: boolean;
};

export function useYearWheelQuery() {
  return useQuery({
    queryKey: ["year-wheel"],
    queryFn: async (): Promise<YearWheelData> => {
      const res = await apiFetch("/api/reporting/year-wheel/");
      if (!res.ok) throw new Error("Failed to load the year wheel");
      return res.json();
    },
  });
}
```

### Route redirect (`frontend/src/app/Router.tsx`)
```tsx
// Source: react-router v7 (already imported "from \"react-router\"").
import { Navigate } from "react-router";
// "/" now renders the merged front page:
<Route path="/" element={<ProtectedRoute><FrontPage /></ProtectedRoute>} />
// retired route redirects (replace avoids a back-button loop):
<Route path="/net-worth" element={<Navigate to="/" replace />} />
```

### Movers period delta (composition, decimal-safe)
```typescript
// Source: promoted lib/money/decimalMath.ts (subtractDecimals is BigInt-exact).
import { subtractDecimals, percentString } from "../../lib/money/decimalMath";
// points from useNetWorthTrendQuery(range); guard <2 points or null boundary → em-dash.
const first = points[0]?.value, last = points[points.length - 1]?.value;
const delta = first != null && last != null && points.length >= 2
  ? subtractDecimals(last, first)            // NEVER Number() on IRR magnitudes
  : null;                                     // → neutral "—", lede omits the delta clause
// percent is a ratio, rendered as a plain string — NEVER formatMoney().
```

### `decimalMath.ts` promotion (D-04)
```
git mv frontend/src/features/assets/decimalMath.ts      frontend/src/lib/money/decimalMath.ts
git mv frontend/src/features/assets/decimalMath.test.ts frontend/src/lib/money/decimalMath.test.ts
```
Then update the THREE consumer import sites (verified):
- `frontend/src/features/assets/AssetsPage.tsx` (`from "./decimalMath"` → `from "../../lib/money/decimalMath"`)
- `frontend/src/features/predictions/PredictedVsActualCard.tsx` (`from "../assets/decimalMath"` → `from "../../lib/money/decimalMath"`)
- `frontend/src/components/almanac/YearWheel.tsx` + `YearWheel.test.tsx` (`from "../../features/assets/decimalMath"` → `from "../../lib/money/decimalMath"`)

(The module header already says "if a second feature needs it, promote it to lib/"; `lib/money/` exists — `formatMoney` lives there. Update the header's assets-local note.)

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Two screens (`/` UpcomingDue + `/net-worth`) | One merged almanac front page at `/`; `/net-worth` redirects | This phase | Nav coherence via redirect; no broken links |
| `decimalMath.ts` assets-local | Promoted to `lib/money/` (2nd+ consumer) | This phase (D-04) | Shared decimal-safe delta; 3 import sites updated |
| YearWheel gallery-only (fake props) | Wired to real `GET /api/reporting/year-wheel/` | This phase (D-01) | First live signature feature; a11y table keeps it shippable |

**Deprecated/outdated:** none — this is additive + a re-skin.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | "Financial year" = the current Jalali year (months 1..12), `current_month` = current Jalali month (1-based). | Pitfall 6 / Endpoint | If the product intends a rolling trailing-12-months or a non-Jalali fiscal year, the wheel's months shift. LOW risk — YearWheel labels are the 12 Jalali months + seasons, strongly implying the Jalali civil year. Confirm (Open Q3). |
| A2 | Month conversion uses the CURRENT FX rate (`as_of=None`), matching `predictions._pivot_sum`, not each month's historical as-of rate. | Endpoint recipe | A flows-in-default-currency chart at current rates is the simplest, predictions-consistent choice; historical as-of rates would make past months "move" on FX refresh. LOW risk; flag as a decision (Open Q4). |
| A3 | `is_stale` on the year-wheel payload is optional (Discretion); the wheel's degradation already covers the unconvertible case. | Endpoint recipe | If the planner wants a stale badge on the wheel band, add the `catalog.catalog_is_stale` check as `net_worth` does. LOW. |
| A4 | The redundant AppBar "Net worth" menu item is repointed/flagged, not removed (removal is Phase 18). | Route/nav | Removing it now would encroach on Phase 18 shell scope. LOW — matches D-02a. |

## Open Questions

1. **YearWheel `null` handling at the primitive boundary.**
   - What we know: `YearWheelProps.income/spend` is typed `string[]` (non-null) and the primitive internally calls `subtractDecimals(income[i], spend[i])`. The endpoint can return `null` (unconvertible, D-01a).
   - What's unclear: whether the composition passes a neutralized array or renders the a11y table when any figure is `null`.
   - Recommendation: In the front-page wrapper, if `isError`/`undefined` **or** any `income`/`spend` entry is `null`, render the YearWheel's a11y tabular fallback (D-01b) and do NOT feed nulls into the frozen primitive. Keep Phase-14's `YearWheel` API unchanged. Planner confirms.

2. **Canonical route.**
   - What we know: `/` currently → `UpcomingDuePage`; `/net-worth` → `NetWorthPage`. AppBar has "Dashboard"→`/` and "Net worth"→`/net-worth`.
   - Recommendation: `/` = merged front page (the app's landing route); `/net-worth` → `<Navigate to="/" replace />`. Both menu items keep working; flag the redundant one for Phase 18. (Discretion — this is the natural landing route.)

3. **Financial-year definition + `current_month` base** (A1). Recommendation: current Jalali year, 1-based month.

4. **Per-month FX rate: current vs historical as-of** (A2). Recommendation: current (`as_of=None`), matching `predictions`.

5. **Pull-quote source (D-03).** Recommendation: derive one genuine insight from the year-wheel data (e.g. heaviest spend month) once the endpoint ships, else the period net-move framing from the trend; omit entirely if none is honest.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Django + DRF + Postgres (via Docker Compose) | The read-only endpoint | ✓ (existing stack) | project-pinned | — |
| `jdatetime` | Jalali boundaries | ✓ (imported in `predictions`/`core`) | existing | — |
| pytest (`pytest-django`, `DJANGO_SETTINGS_MODULE=config.settings.dev`) | Backend tests | ✓ | `pyproject.toml` configured | — |
| Node + Vitest (`vitest run`) | Frontend tests | ✓ | vitest 4.1.10 | — |
| `react-router` v7, `@tanstack/react-query`, MUI 9.2.0, gsap 3.15.0 | Front-page composition | ✓ | installed | — |

**Missing dependencies with no fallback:** None.
**Missing dependencies with fallback:** None. (Zero new deps this phase — a new dependency would be a deviation to raise, per `15-UI-SPEC.md` Registry Safety.)

## Validation Architecture

> nyquist_validation = true → included.

### Test Framework
| Property | Value |
|----------|-------|
| Framework (backend) | pytest + pytest-django (`DJANGO_SETTINGS_MODULE=config.settings.dev`, `testpaths=["apps"]`, `python_files=["test_*.py"]`) |
| Framework (frontend) | Vitest 4.1.10 + @testing-library/react 16.3.2 |
| Config file | `backend/pyproject.toml` `[tool.pytest.ini_options]`; `frontend/package.json` `"test": "vitest run"` |
| Quick run (backend) | `pytest apps/reporting/tests/test_year_wheel.py -x` (inside the backend container) |
| Quick run (frontend) | `vitest run src/lib/money/decimalMath.test.ts src/lib/api` |
| Full suite | `pytest` (backend) · `vitest run` (frontend) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| UISC-01 | Endpoint returns income[12]/spend[12], current_month, default_currency; income positive, spend positive magnitude; transfers excluded | unit | `pytest apps/reporting/tests/test_year_wheel.py -x` | ❌ Wave 0 |
| UISC-01 | Owner-scoping: bob's transactions never appear in alice's year-wheel (mirror `predictions/tests/test_isolation.py`) | integration | `pytest apps/reporting/tests/test_year_wheel.py -k isolation -x` | ❌ Wave 0 |
| UISC-01 | Non-IRR user with no FX snapshot degrades a month to `null` (NOT `"0"`) — D-01a | unit | `pytest apps/reporting/tests/test_year_wheel.py -k null_degrade -x` | ❌ Wave 0 |
| UISC-01 | `GET /api/reporting/year-wheel/` requires auth (401/403) | integration | `pytest apps/reporting/tests/test_year_wheel.py -k requires_auth -x` | ❌ Wave 0 |
| UISC-01 | Jalali month bucketing: a transaction lands in the correct month spoke (boundary test) | unit | `pytest apps/reporting/tests/test_year_wheel.py -k bucket -x` | ❌ Wave 0 |
| UISC-01 | `useYearWheelQuery` degrades (a11y table) on error/null; wheel never crashes | component | `vitest run src/features/**/FrontPage*.test.tsx` | ❌ Wave 0 |
| UISC-01 | Movers period delta uses `subtractDecimals` (no `Number()`); guards <2 points/null | unit | `vitest run src/lib/money/decimalMath.test.ts` (+ movers util test) | ⚠ partial (decimalMath tested; movers util new) |
| UISC-01 | `decimalMath` promotion: all 3 consumer imports resolve; existing tests pass at the new path | regression | `vitest run` | ✅ (existing `decimalMath.test.ts` moves with it) |
| UISC-01 | `/net-worth` redirects to `/`; `/` renders the merged front page | component | `vitest run src/app/Router.test.tsx` | ❌ Wave 0 (if Router has no test) |
| UISC-01 | `prefers-reduced-motion` → final-state (same net worth/wheel/ledger, zero motion) | component | `vitest run` (mock `prefersReducedMotion`) | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** the relevant quick run (backend `pytest apps/reporting/tests/test_year_wheel.py -x`; frontend `vitest run <touched>`).
- **Per wave merge:** `pytest` + `vitest run` (both full suites green).
- **Phase gate:** full backend + frontend suites green before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `backend/apps/reporting/tests/test_year_wheel.py` — endpoint shape, sign convention, transfer exclusion, Jalali bucketing, D-01a null-degrade, owner-isolation, auth. Reuse `predictions/tests/_builders.py` patterns (`expense_account`, `expense_category`, `variable_expense`, `jmonth_date`) + add an income builder (`kind="income"`, `income_source`, positive amount).
- [ ] Frontend front-page composition test(s) — degrade path, reduced-motion final-state, route redirect.
- [ ] Movers util test (period delta guards) — decimal-safe, `<2` points / `null` boundary → em-dash.
- [ ] Framework install: none — both toolchains present.

## Security Domain

> security_enforcement enabled, ASVS L1. **This phase adds a REAL owner-scoped API endpoint** — access control (IDOR/BOLA) and the server-side money-conversion rule are the substantive angles.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | `permission_classes = [IsAuthenticated]` on `YearWheelView` — an unauthenticated read is 401/403 (mirror `SpendForecastView`). Tested. |
| V3 Session Management | no (delegated) | Existing DRF auth (Bearer via `apiFetch`); unchanged. |
| V4 Access Control (BOLA/IDOR) | **yes — primary** | Owner-scoping is NOT automatic in an `APIView`: `services.year_wheel` MUST call `Transaction.objects.for_user(request.user)` on **every** leg. No object-id/`year`/currency comes from an untrusted query param — the user is `request.user`, the year is derived server-side from the Asia/Tehran clock (no `?year=` trust). A cross-tenant leak here is a security bug. Tested with a two-user isolation test (mirror `predictions/tests/test_isolation.py`). |
| V5 Input Validation | yes | The endpoint takes **no** query params (year/period/currency all derived server-side) — no injection/param-tampering surface (matches `SpendForecastView`'s "no untrusted param" rule). If a `?year=` param is ever added, it must be validated against a whitelist (as `TrendView` does with `range`) — but the recommendation is NO param. |
| V6 Cryptography | no | No crypto introduced. |
| V9 Data Protection | yes | Money is Decimal server-side; the wire carries strings; the client never blends currencies (D-01a). No PII beyond the user's own owned financial figures. |

### Known Threat Patterns for Django/DRF read endpoint + React front page
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cross-tenant read (another user's income/spend) — BOLA/IDOR | Information Disclosure / Elevation | `.for_user(request.user)` on every leg inside the service; two-user isolation test; `IsAuthenticated`. |
| Currency blending → wrong figure (correctness/integrity) | Tampering | Server-side conversion only (D-01a); client formats strings; missing FX → `null`/em-dash, never a blended/false-0 number. |
| Query-param tampering (`?year=`, `?currency=`) | Tampering | No untrusted params — year/currency derived server-side; whitelist if ever added (TrendView precedent). |
| Unbounded/expensive query (DoS) | Denial of Service | Bounded: exactly 12 months × 2 aggregate GROUP BY queries per request (fixed, owner-scoped, date-windowed). No user-controlled range. |
| Unauthenticated read | Information Disclosure | `IsAuthenticated`; tested (401/403). |
| Precision loss on IRR magnitudes (client) | Tampering (data integrity) | `subtractDecimals` BigInt; `formatMoney` on strings; no `Number()`. |

## Sources

### Primary (HIGH confidence — read this session)
- `backend/apps/predictions/services.py` — Jalali helpers, `_pivot_sum` (and its ZERO-degrade caveat), per-currency Sum + `.order_by()` idiom, `_today`/`TEHRAN`, sign convention.
- `backend/apps/reporting/services.py` — `net_worth` (null-degrading `money_str(pivot_irr_to(...))`), `reconstruct_trend`, owner-scoping mandate.
- `backend/apps/assets/valuation.py` — `currency_to_irr`, `pivot_irr_to`, `money_str` (degrade-to-null), `rate_as_of`.
- `backend/apps/reporting/views.py`, `backend/apps/predictions/views.py` — the delegating `APIView` template.
- `backend/api/urls.py` — literal-path-before-router.urls routing convention.
- `backend/apps/accounting/models.py` — `Transaction.kind` (income +/expense −/transfer), `Meta.ordering`, `IncomeSource`, `Category.category_type`.
- `backend/apps/core/{models,permissions,viewsets}.py`, `core/dates.py` — `OwnedQuerySet.for_user`, `IsOwner`, Gregorian-storage rule.
- `backend/apps/predictions/tests/{test_isolation,test_current_view}.py`, `pyproject.toml` — the owner-isolation + endpoint test patterns; pytest config.
- `frontend/src/app/Router.tsx`, `app/AppBar.tsx` — routes + the two nav menu items (`/`, `/net-worth`).
- `frontend/src/lib/api/{useNetWorth,useSpendForecast,useUpcoming}.ts` — hook conventions, wire types, degrade contract.
- `frontend/src/features/assets/decimalMath.ts` (+ consumers grep), `lib/money/formatMoney.ts` — the promotion target + the 3 import sites.
- `frontend/src/components/almanac/{index.ts,YearWheel.tsx}`, `src/motion/index.ts` — primitive barrel, `YearWheelProps` (1-based `currentMonth`, `string[]` income/spend, internal `subtractDecimals`), motion helpers.
- `.planning/phases/15-dashboard-net-worth-front-page/{15-CONTEXT.md,15-UI-SPEC.md}`, `.planning/REQUIREMENTS.md` (UISC-01), `.planning/config.json`.

### Secondary (MEDIUM)
- `CLAUDE.md` (project) — money = Decimal never float; dates Gregorian-only, Jalali at boundary; owner-scoped shared-schema; conversion snapshotted server-side.

### Tertiary (LOW)
- None — no external web sources needed; every claim is grounded in the repo.

## Project Constraints (from CLAUDE.md)
- Money: `DecimalField`/Decimal strings everywhere, **never float**. The endpoint stays Decimal-only; the client never `Number()`s money.
- Exchange rates snapshotted at write time / read via the existing FX code path; **never a live join** — the endpoint reuses `currency_to_irr`/`pivot_irr_to` (current-rate read), never blends currencies client-side.
- Dates: stored Gregorian only; Jalali conversion only at the boundary (`jdatetime` backend). The endpoint stores nothing; it buckets by Jalali month via the existing helpers and returns Gregorian-agnostic month arrays.
- Multi-tenancy: shared-schema row-level via `owner` FK + `.for_user` scoped queryset — enforced inside the service (not automatic in an `APIView`).
- No `gsd-sdk` CLI available → docs committed with plain `git`.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — every library/helper verified present and read.
- Architecture (endpoint + route + hook + promotion): HIGH — mechanical composition of read, tested code; the one nuance (null- vs zero-degrade) is called out explicitly.
- Pitfalls: HIGH — grounded in the codebase's own documented traps (sign convention, `.order_by()`, degrade discipline) and the frozen-primitive boundary.
- Open Questions: all are Discretion/confirmation items, none block planning.

**Research date:** 2026-07-20
**Valid until:** 2026-08-19 (stable — internal codebase; no fast-moving external dependency)
