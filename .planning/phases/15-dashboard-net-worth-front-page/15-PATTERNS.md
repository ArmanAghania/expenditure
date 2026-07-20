# Phase 15: Dashboard / Net-worth front page - Pattern Map

**Mapped:** 2026-07-20
**Files analyzed:** 11 (4 backend, 7 frontend) new/modified
**Analogs found:** 11 / 11 (every file has a concrete in-repo analog — this phase is composition, not greenfield)

> Full-stack flagship. RESEARCH.md already named most analogs; this map **verifies + line-references** them and flags the one boundary trap (feeding `null` into the frozen `YearWheel`).

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `backend/apps/reporting/services.py` → ADD `year_wheel()` + `_month_figure()` | service | batch aggregation (read) | `apps/reporting/services.net_worth` (null-degrade pivot) + `apps/predictions/services` (Jalali helpers + per-currency Sum) | exact (composition of two siblings) |
| `backend/apps/reporting/views.py` → ADD `YearWheelView` | controller (APIView) | request-response (read) | `apps/reporting/views.NetWorthView` (lines 20-28) | exact |
| `backend/api/urls.py` → ADD `reporting/year-wheel/` | route/config | request-response | `api/urls.py` reporting literal paths (lines 96-105) | exact |
| `backend/apps/reporting/tests/test_year_wheel.py` (NEW) | test | request-response + aggregation | `predictions/tests/{test_isolation,test_current_view}.py` + `reporting/tests/test_isolation.py` + `_builders.py` | exact (needs a NEW income builder — already exists as `income_txn`) |
| `frontend/src/lib/api/useYearWheel.ts` (NEW) | hook | request-response | `lib/api/useNetWorth.ts` (`useNetWorthQuery`, lines 67-76) | exact |
| `frontend/src/features/<frontpage>/` merged front page (NEW) | component | composition (multi-hook) | `features/networth/NetWorthPage.tsx` + `features/dashboard/UpcomingDuePage.tsx` + `dev/almanac/AlmanacGallery.tsx` (primitive composition) | role-match (new composition of shipped parts) |
| `frontend/src/app/Router.tsx` → merge route + redirect | route/config | request-response | `app/Router.tsx` route table (lines 36-103) | exact (needs `Navigate` import — not yet imported) |
| `frontend/src/lib/money/decimalMath.ts` (MOVE from `features/assets/`) | utility | transform | `lib/money/formatMoney.ts` (sibling module) | exact (git mv, 3 import sites) |
| `frontend/src/lib/money/decimalMath.test.ts` (MOVE) | test | transform | `features/assets/decimalMath.test.ts` (moves with it) | exact |
| movers period-delta util (NEW, small) | utility | transform | `decimalMath.subtractDecimals` + `NetWorthPage.isZeroAmount` string-guard idiom | role-match |
| pull-quote / computed-insight util (NEW, small) | utility | transform | `useSpendForecast` delta rows + `year_wheel` income/spend arrays | greenfield-flagged (see §No Analog) |

---

## Pattern Assignments

### `backend/apps/reporting/services.py` → ADD `year_wheel(user)` (service, read aggregation)

**Primary analog:** `net_worth()` same file (lines 107-236) — the **null-degrading** pivot template.
**Secondary analog:** `apps/predictions/services.py` — Jalali helpers (lines 50-79) + the per-currency Sum + negate idiom (lines 117-148, 203-231).

**Import the Jalali helpers + FX helpers** (compose, do not re-derive):
```python
# apps/predictions/services.py lines 50, 63-79 — REUSE verbatim (import, don't copy):
TEHRAN = ZoneInfo("Asia/Tehran")                     # line 50
def _jalali_ym(greg): ...                            # lines 63-66
def _jalali_month_start(j_year, j_month): ...        # lines 69-72
def _shift_jalali_months(j_year, j_month, delta): ...# lines 75-78
# apps/assets/valuation.py — the ONE FX code path:
#   currency_to_irr(amount, currency, as_of=None) -> Decimal|None  (lines 84-92; None on missing rate)
#   pivot_irr_to(value_irr, default_currency, as_of=None)          (line 159)
#   money_str(value) -> str|None  (lines 36-58; None passes through to JSON null)
```

**CRITICAL — the null-degrade idiom (D-01a), taken from `net_worth`, NOT from `predictions._pivot_sum`:**
```python
# net_worth() line 232 — the template to mirror for EACH month figure:
"total": money_str(pivot_irr_to(total_irr, default_currency, as_of)),
#   money_str(None) -> None -> JSON null -> em-dash.  CORRECT for D-01a.
#
# ANTI-PATTERN — predictions/services.py _pivot_sum lines 81-96 returns Decimal("0")
# on a missing pivot (line 96: `return pivoted if pivoted is not None else ZERO`).
# That is a FALSE 0, banned by D-01a. Do NOT reuse _pivot_sum for the endpoint.
```

**Per-currency Sum + sign convention** (income positive as-is; expense negated — from `predictions`):
```python
# predictions/services.py lines 125-135 / 214-231 — the exact idiom:
legs = (
    Transaction.objects.for_user(user)          # owner-scope EVERY leg (NOT automatic in APIView)
    .filter(kind=kind, date__gte=start, date__lt=end)
    .values("account__currency")
    .annotate(total=Sum("amount"))
    .order_by("account__currency")              # explicit — Pitfall 3 (Meta.ordering leak)
)
# Sign: income stored POSITIVE -> use as-is; expense stored NEGATIVE -> negate to magnitude:
#   magnitude = amount if kind == "income" else -amount   (mirrors line 131 `-leg["total"]`)
# Transfers auto-excluded by kind="income"/kind="expense" (kind="transfer" never matches).
```

**Default-currency resolution** (identical in both siblings):
```python
# net_worth() lines 113-115 == predictions._default_currency lines 197-200:
default_currency = getattr(getattr(user, "settings", None), "default_currency", "IRR")
```

**Financial-year loop** (RESEARCH §Code Examples — current Jalali year, `current_month` 1-based to match `YearWheelProps.currentMonth`):
```python
today = timezone.now().astimezone(TEHRAN).date()   # net_worth() line 122 anchor
j_year, j_month = _jalali_ym(today)
for m in range(1, 13):
    start = _jalali_month_start(j_year, m)
    ny, nm = _shift_jalali_months(j_year, m, 1)
    end = _jalali_month_start(ny, nm)              # exclusive next-month day 1 (== period_actual lines 252-255)
# return {"income":[str|null]*12, "spend":[str|null]*12, "current_month": j_month, "default_currency": ...}
```

---

### `backend/apps/reporting/views.py` → ADD `YearWheelView` (controller, request-response)

**Analog:** `NetWorthView` (lines 20-28) — verbatim shape. (`SpendForecastView` lines 16-27 is identical.)

**Auth + delegate pattern** (lines 20-28):
```python
class NetWorthView(APIView):
    permission_classes = [IsAuthenticated]          # V2/V4 — the only access control
    def get(self, request):
        return Response(services.net_worth(request.user))   # owner-scope enforced INSIDE the service
```
`YearWheelView` is this with `services.year_wheel`. **No query params** (year/currency derived server-side — matches `SpendForecastView`, contrast `TrendView` lines 31-50 which whitelists `range`). Imports (`APIView`, `IsAuthenticated`, `Response`, `from . import services`) already present at views.py lines 11-16.

---

### `backend/api/urls.py` → ADD `reporting/year-wheel/` (route/config)

**Analog:** the reporting literal paths (lines 96-113), all placed **BEFORE `+ router.urls`** (line 123).
```python
# adjacent to lines 97-105 (net-worth / net-worth/trend):
path("reporting/year-wheel/", YearWheelView.as_view(), name="year-wheel"),
```
Add `YearWheelView` to the existing import at line 31 (`from apps.reporting.views import ExportView, NetWorthView, TrendView`).

---

### `backend/apps/reporting/tests/test_year_wheel.py` (NEW) (test)

**Analogs:**
- `predictions/tests/test_isolation.py` (lines 69-99) — the **two-user owner-scoping** test (`force_authenticate(alice)`, assert bob's figures absent).
- `predictions/tests/test_current_view.py` (lines 30-83) — `test_delta_sign` (assert exact string figures), `test_no_snapshot` (empty/200), `test_requires_auth` (lines 79-83, `401/403`).
- `reporting/tests/test_isolation.py` (lines 1-40) — same-app isolation idiom + the `NET_WORTH_URL = "/api/reporting/..."` literal-URL convention.
- `predictions/tests/_builders.py` — fixtures. **The needed income builder ALREADY EXISTS:** `income_txn(owner, account, category, amount, when, source=None)` (lines 60-69, `kind="income"`, positive amount, `income_source`); plus `expense_account` (34-37), `expense_category` (40-42), `income_category` (44-45), `variable_expense` (48-57), `jmonth_date` (20-27, Jalali-month placement), `jperiod` (30-31).

**Shared fixtures:** `backend/conftest.py` provides `alice` (line 45), `bob` (line 52), `api_client` (line 40); a `default_currency="USD"` settings fixture exists (lines 96-99) — reuse for the **null-degrade** test (non-IRR user + no `FxRateSnapshot` → month figure must be `null`, NOT `"0"`).

**Auth test** (test_current_view.py lines 79-83):
```python
def test_requires_auth():
    resp = APIClient().get(reverse("year-wheel"))
    assert resp.status_code in (401, 403)
```

**Owner-scoping test** (test_isolation.py lines 69-99): build alice+bob income/expense in the same Jalali month with distinct amounts; `force_authenticate(alice)`; assert bob's magnitudes never appear in alice's `income`/`spend` arrays.

**Coverage to add (per RESEARCH §Validation):** shape (income[12]/spend[12]/current_month), sign (income positive, `spend[i]` never starts with `-`), transfer exclusion, Jalali month bucketing (boundary txn lands in correct spoke), D-01a null-degrade.

---

### `frontend/src/lib/api/useYearWheel.ts` (NEW) (hook, request-response)

**Analog:** `useNetWorth.ts` `useNetWorthQuery` (lines 67-76) — copy the throw-on-!ok idiom + string|null typing discipline (the file header lines 4-8, 14-22 is the contract to mirror: money stays `string | null` end-to-end, never `Number()`).
```typescript
export function useNetWorthQuery() {              // lines 67-76 — the template
  return useQuery({
    queryKey: ["net-worth"],
    queryFn: async (): Promise<NetWorth> => {
      const res = await apiFetch("/api/reporting/net-worth/");
      if (!res.ok) throw new Error("Failed to load net worth");
      return res.json();
    },
  });
}
```
`useYearWheelQuery`: `queryKey: ["year-wheel"]`, `apiFetch("/api/reporting/year-wheel/")`. Type `YearWheelData = { income: (string|null)[]; spend: (string|null)[]; current_month: number; default_currency: string; is_stale?: boolean }` (RESEARCH §Code Examples). Note `income`/`spend` are `(string|null)[]` here — WIDER than the frozen `YearWheelProps.income: string[]` (see §Shared Patterns → YearWheel null-boundary).

---

### merged front page `frontend/src/features/<frontpage>/*` (NEW) (component, composition)

**Analogs (three, each authoritative for a slice):**
1. `features/networth/NetWorthPage.tsx` (lines 27-96) — the **states machine** (loading/error/empty/populated, lines 34-77), the `isZeroAmount` string-guard (lines 23-25), the `useNetWorthQuery` + `useUserSettingsQuery` + `defaultCurrency` wiring (lines 28-32), the `Container maxWidth` + heading + `ExportButton` shell (lines 79-95).
2. `features/dashboard/UpcomingDuePage.tsx` (lines 110-445) — the **Stamp/due-band** source: `useUpcomingQuery` (line 125), `overdue`/`upcoming`/`expected` handling (lines 272-386), the `MarkCashedPaidDialog` launchers (lines 63-108, 402-417) preserved as-is, the neutral Expected strip (lines 278-329), `formatMoney` + `apiToDateObject` + `useCalendarConfig` (lines 24-27, 136-146).
3. `dev/almanac/AlmanacGallery.tsx` — the **primitive-composition + motion-sequence** reference: barrel import (lines 22-33 `import { StatFigure, Masthead, Stamp, LedgerTable, YearWheel, InkLineChart } from "../../components/almanac"`), the `useGSAP/settle/draw/stagger` wiring (line 14), the 12-month Decimal-string YearWheel feed (line 70).

**Barrel + motion import block** (AlmanacGallery lines 14-33 — the exact surface to compose from):
```typescript
import { gsap, useGSAP, settle, draw, stagger } from "../../motion";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { StatFigure, Masthead, Stamp, type StampTone, LedgerTable, YearWheel, InkLineChart }
  from "../../components/almanac";
```

**The one orchestrated load sequence** (UI-SPEC §Load Sequence; YearWheel.tsx lines 147-152 shows the `useGSAP(() => draw(...), { scope, dependencies })` shape): headline `settle` → wheel `draw` petals → underline/hairline `draw` sweep → ledger `stagger`. `prefersReducedMotion()` guard is call-time inside the helpers (already handled by `src/motion/`).

**Data mapping** (UI-SPEC §Data Mapping is authoritative): headline ← `useNetWorthQuery().total` (ivory, the ONLY count-up); ledger ← `.breakdown[]`; trend ← `useNetWorthTrendQuery(range)`; wheel ← `useYearWheelQuery()`; stamps ← `useUpcomingQuery()`; pull-quote ← `useSpendForecastQuery()`/year-wheel insight (conditional).

---

### `frontend/src/app/Router.tsx` → merge route + redirect (route/config)

**Analog:** the existing route table (lines 36-103). `/` currently → `UpcomingDuePage` (lines 39-42); `/net-worth` → `NetWorthPage` (lines 63-66).

**Change:** `/` renders the new merged front page; `/net-worth` redirects.
```tsx
import { Routes, Route, Navigate } from "react-router";   // ADD Navigate (line 2 currently: Routes, Route only)
<Route path="/" element={<ProtectedRoute><FrontPage /></ProtectedRoute>} />
<Route path="/net-worth" element={<Navigate to="/" replace />} />   // replace avoids back-button trap
```
There is **no existing redirect in the repo** — `Navigate` is the react-router v7 primitive (import `from "react-router"`, matching line 2). `AppBar.tsx` keeps both menu items working via the redirect (Dashboard→`/` line 57, "Net worth"→`/net-worth` line 62); repoint/flag the redundant "Net worth" item for Phase 18 (D-02a) — do NOT re-skin the AppBar.

---

### `frontend/src/lib/money/decimalMath.ts` (+ `.test.ts`) — MOVE from `features/assets/` (utility)

**Analog:** `lib/money/formatMoney.ts` (the sibling that already lives in `lib/money/`; its test `lib/money/formatMoney.test.ts` exists — model the moved test's location/style on it).

**The module already self-authorizes the move** (decimalMath.ts lines 8-9): *"This module is deliberately assets-local; if a second feature needs it, promote it to lib/."* YearWheel is that 2nd consumer (YearWheel.tsx lines 6-11 note the deferred promotion).

**Exports to preserve** (all stay identical): `subtractDecimals` (line 35), `divideDecimals` (48), `percentString` (71), `isZeroDecimal` (88), `absDecimal` (93).

**The THREE consumer import sites to update** (verified via grep):
```
frontend/src/features/assets/AssetsPage.tsx:59        from "./decimalMath"          -> "../../lib/money/decimalMath"
frontend/src/features/predictions/PredictedVsActualCard.tsx:7  from "../assets/decimalMath" -> "../../lib/money/decimalMath"
frontend/src/components/almanac/YearWheel.tsx:11      from "../../features/assets/decimalMath" -> "../../lib/money/decimalMath"
  (and YearWheel.test.tsx:8 — same rewrite)
```
Use `git mv` for both `decimalMath.ts` and `decimalMath.test.ts` (test currently at `features/assets/decimalMath.test.ts`, imports `from "./decimalMath"` line 8 → stays relative, moves with it). Update the module header note (lines 8-9) to drop the "assets-local" framing.

---

## Shared Patterns

### Owner-scoping (BOLA/IDOR — primary security control)
**Source:** `apps/core` `OwnedQuerySet.for_user` via `Transaction.objects.for_user(user)`.
**Apply to:** EVERY leg inside `year_wheel`/`_month_figure` — scoping is **NOT automatic** in an `APIView` (services.py lines 17-20 mandate; net_worth calls `.for_user` on every leg, e.g. lines 133, 141, 158). A cross-tenant leak is a security bug; the two-user isolation test is the structural guard.

### Null-degrade money discipline (D-01a)
**Source:** `apps/assets/valuation.money_str` (lines 36-58, `None` passes through) + `currency_to_irr` (lines 84-92, `None` on missing rate) + `net_worth` line 232.
**Apply to:** every month figure in the endpoint AND every consumer of `string | null` on the client (`useNetWorth.ts` header lines 14-22 is the wire contract; `NetWorthPage.isZeroAmount` lines 23-25 is the client-side string-guard idiom — `null` is real-but-unconvertible, NOT zero, NOT empty).

### `.order_by()` after `.annotate(Sum)` (Pitfall 3)
**Source:** every `.values(...).annotate(Sum(...))` in `net_worth` (lines 136, 145, 176) and `predictions` (lines 128, 176, 224) ends with an explicit `.order_by(...)`.
**Apply to:** both `_month_figure` aggregations. Omitting it lets `Transaction.Meta.ordering=["-date","-id"]` leak into GROUP BY and split per-currency sums.

### Decimal-safe client arithmetic (never `Number()` on IRR)
**Source:** `lib/money/decimalMath.subtractDecimals` (BigInt-exact, lines 35-42).
**Apply to:** the movers/lede period delta (`subtractDecimals(last, first)` of the trend series) and the YearWheel `net` (already internal to the primitive, YearWheel.tsx line 314). Percent is a ratio via `divideDecimals`/`percentString` — NEVER `formatMoney`'d.

### ⚠ YearWheel `null`-boundary (frozen-primitive trap — flag for planner)
**Source of the constraint:** `YearWheelProps` (YearWheel.tsx lines 31-45) types `income`/`spend` as **`string[]` (non-null)** and the primitive calls `subtractDecimals(income[i], spend[i])` internally (line 314) + `Number(v)` for geometry (lines 132-133). The endpoint/hook returns `(string | null)[]`.
**Apply to:** the front-page composition wrapper — if `isError`/`undefined` **OR any** `income`/`spend` entry is `null`, render the YearWheel's **a11y tabular fallback** (D-01b — the `<table>` is always in the DOM, lines 294-326) and do **NOT** feed nulls into the frozen primitive. The Phase-14 `YearWheel` is frozen; do NOT edit it.

### Motion sequence + reduced-motion
**Source:** `src/motion/` (`settle`/`draw`/`stagger` + call-time `prefersReducedMotion()`); usage shape at YearWheel.tsx lines 147-152 and AlmanacGallery line 14.
**Apply to:** the one front-page load sequence; reduced-motion → identical final state, zero animation (hard contract, UI-SPEC §Load Sequence).

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| pull-quote / computed-insight util (small) | utility | transform | No existing "editorial insight from data" helper exists. Compose from `useSpendForecast` delta rows (mirroring `predicted_vs_actual` shape) or the year-wheel heaviest-spend month; render serif-italic, omit when no genuine insight (D-03). Nearest idioms: the `NetWorthPage` string-guards + `decimalMath` — but the selection logic is new. Greenfield within the composition. |
| movers period-delta util (small) | utility | transform | **Partial** — the arithmetic (`subtractDecimals`) and the string-guard idiom (`NetWorthPage.isZeroAmount`) both exist; only the "guard `<2` points / `null` boundary → em-dash, pick top breakdown contributors" glue is new. Extract into the promoted `lib/money/` neighborhood. |

Neither is a full greenfield module — both are thin glue over the promoted `decimalMath` + existing hooks.

## Metadata

**Analog search scope:** `backend/apps/{reporting,predictions,assets,accounting,core}`, `backend/api/urls.py`, `backend/conftest.py`, `frontend/src/{lib/api,lib/money,features/{networth,dashboard,assets,predictions},components/almanac,app,dev/almanac}`.
**Files scanned:** ~20 read in full/targeted; all analogs named in RESEARCH.md verified present with line numbers.
**Pattern extraction date:** 2026-07-20
