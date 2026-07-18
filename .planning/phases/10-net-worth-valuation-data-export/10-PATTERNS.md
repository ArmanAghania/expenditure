# Phase 10: Net Worth, Valuation & Data Export - Pattern Map

**Mapped:** 2026-07-18
**Files analyzed:** 30 (new + modified) across a new `apps/reporting`, additive `apps/assets`/`apps/cheques` changes, and a new `frontend/src/features/networth`
**Analogs found:** 26 / 30 (4 net-new: `@mui/x-charts` LineChart, the export ZIP HTTP-response, the imperative Blob-download button, and the export module itself — all stdlib/first-of-kind)

> **How to read this:** ~80% of Phase 10 is *reuse via extraction*, not new construction (RESEARCH §Don't Hand-Roll). Every leg of the net-worth sum, every append-only log, the owner-scoped APIView, the cross-app aggregation, the Jalali boundary, and the frontend page/nav/hook idioms all have a **verified existing analog in this repo**. The genuinely new surfaces are the chart, the ZIP response, and the extracted `valuation.py` module. Planner: copy the cited excerpts directly into plan action sections.

---

## File Classification

### Backend — new `apps/reporting`

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `backend/apps/reporting/apps.py` | config | — | `backend/apps/assets/apps.py` | exact |
| `backend/apps/reporting/__init__.py` | config | — | `backend/apps/assets/__init__.py` | exact |
| `backend/apps/reporting/services.py` (`net_worth`, `reconstruct_trend`) | service | transform / aggregate | `backend/apps/recurring/upcoming.py` (cross-app owner-scoped aggregation) + `backend/apps/accounting/viewsets.py` (`values().annotate(Sum)`) | role-match (strong) |
| `backend/apps/reporting/export.py` (`build_export_zip`) | service | file-I/O / batch | `backend/apps/core/dates.py` (Jalali) + stdlib `csv`/`zipfile`; no repo download precedent | partial (stdlib) |
| `backend/apps/reporting/views.py` (`NetWorthView`, `TrendView`, `ExportView`) | view | request-response | `backend/apps/recurring/upcoming.py` `UpcomingView` (owner-scoped `APIView`) | exact |
| `backend/apps/reporting/serializers.py` (response shaping) | serializer | transform | `backend/apps/assets/serializers.py` `money_str` + `upcoming.py` `str(Decimal)` rows | role-match |
| `backend/apps/reporting/tests/*` | test | — | `backend/apps/*/tests/` (pytest+pytest-django) | role-match |

### Backend — additive changes to existing apps

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `backend/apps/assets/valuation.py` (NEW, extracted) | service/utility | transform | `backend/apps/assets/serializers.py` `_value_irr`/`_pivot_to_default`/`_rate_to_irr`/`_value_source_symbols` | **extract-in-place** (verbatim source) |
| `backend/apps/assets/serializers.py` (delegate to valuation.py + append qty log) | serializer | transform / event-log write | itself (method fields) + `AssetSerializer.create` atomic-append | exact |
| `backend/apps/assets/models.py` (+ `AssetQuantitySnapshot`) | model | event-driven (append-only) | `backend/apps/assets/models.py` `ValuationSnapshot` | exact |
| `backend/apps/assets/migrations/0003_*` (add table + backfill) | migration | batch | `backend/apps/notifications/migrations/0002_backfill_notification_preferences.py` | exact |
| `backend/apps/cheques/models.py` (+ `resolved_on` DateField) | model | event-driven | `backend/apps/cheques/models.py` `due_date` DateField + FSM transitions | exact |
| `backend/apps/cheques/services.py` (`cash_cheque` sets `resolved_on`) | service | CRUD | `backend/apps/cheques/services.py` `cash_cheque` (current) | exact |
| `backend/apps/cheques/viewsets.py` (bounce/cancel set `resolved_on`) | viewset | request-response | `backend/apps/cheques/viewsets.py` `bounce`/`cancel` @actions | exact |
| `backend/apps/cheques/migrations/0002_*` (add field + backfill from txn.date) | migration | batch | `backend/apps/notifications/migrations/0002_*` | exact |
| `backend/config/settings/base.py` (INSTALLED_APPS += `apps.reporting`) | config | — | `base.py` lines 42-51 existing app list | exact |
| `backend/api/urls.py` (register 3 literal paths) | route | — | `backend/api/urls.py` `path("upcoming/", UpcomingView.as_view(), ...)` | exact |

### Frontend — new `features/networth`

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `frontend/src/features/networth/NetWorthPage.tsx` | component (page) | request-response | `frontend/src/features/assets/AssetsPage.tsx` (Container + 4 states) | role-match (strong) |
| `frontend/src/features/networth/Trend.tsx` (`@mui/x-charts` LineChart) | component | streaming/viz | **none** — new chart dependency | no analog |
| `frontend/src/features/networth/CompositionBreakdown.tsx` | component | transform | `AssetsPage.tsx` signed-figure row rendering (`formatMoney` + sign color) | role-match |
| `frontend/src/features/networth/HeroTotal.tsx` | component | transform | `AssetsPage.tsx` value + `StalePriceBadge` cluster | role-match |
| `frontend/src/features/networth/ExportButton.tsx` (imperative Blob download) | component | file-I/O | `useAssets` mutation shape (fetch/error) but imperative, not `useQuery` | partial |
| `frontend/src/lib/api/useNetWorth.ts` (`useNetWorthQuery`, `useNetWorthTrendQuery`) | hook | request-response | `frontend/src/lib/api/useAssets.ts` `useAssetsQuery` + `useUserSettings.ts` | exact |
| `frontend/src/features/networth/StalePriceBadge` reuse | component | — | `frontend/src/features/assets/StalePriceBadge.tsx` (reused **verbatim**) | exact (import, no copy) |
| `frontend/src/i18n/locales/{en,fa}/networth.json` | config (i18n) | — | `frontend/src/i18n/locales/{en,fa}/assets.json` | exact |
| `frontend/src/app/Router.tsx` (+ `/net-worth` route) | route | — | `Router.tsx` `/assets` route | exact |
| `frontend/src/app/AppBar.tsx` (+ nav item after Dashboard) | component | — | `AppBar.tsx` `assets:nav` MenuItem (lines 59-62) | exact |
| `frontend/src/i18n/index.ts` (register `networth` ns) | config | — | `index.ts` `assets` namespace registration | exact |
| `frontend/package.json` (+ `@mui/x-charts@^9.10.0`) | config | — | **none** — new dependency | no analog |

---

## Pattern Assignments

### `backend/apps/reporting/apps.py` (config) + `__init__.py` + INSTALLED_APPS

**Analog:** `backend/apps/assets/apps.py` (verbatim), `backend/config/settings/base.py` lines 42-51.

`apps.py` — copy this shape, swap the name:
```python
from django.apps import AppConfig

class ReportingConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.reporting"
```

INSTALLED_APPS registration — append after `apps.assets` (base.py:50). The list is a plain literal; add one line:
```python
    "apps.assets",  # (existing, line 50)
    "apps.reporting",  # NEW — cross-cutting aggregation + export
```
Note: unlike `apps.notifications`/`apps.assets`, `apps.reporting` has **no Celery task routes** (export is synchronous, D-08), so no `CELERY_TASK_ROUTES` entry is needed.

---

### `backend/apps/reporting/views.py` (view, request-response)

**Analog:** `backend/apps/recurring/upcoming.py` `UpcomingView` — the exact owner-scoped, cross-app `APIView` precedent (not a `ModelViewSet`; it aggregates multiple apps' data).

**Imports + class shape** (upcoming.py lines 29-53):
```python
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

class UpcomingView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        ...
        return Response({...})
```
`NetWorthView`, `TrendView`, `ExportView` each follow this: `APIView` + `permission_classes = [IsAuthenticated]` + a `get(self, request)` that reads `request.user` and delegates to `services.py`/`export.py`. **Owner scoping is NOT automatic here** (an `APIView` has no `OwnedModelViewSet` base) — every read inside the delegated service must go through `.for_user(user)` explicitly (see Shared Patterns → Owner Scoping).

**`range` param validation (TrendView, V5/DoS):** whitelist `1m|3m|6m|1y|all`; an unknown value returns 400, never 500. Mirror the filter-boundary discipline in `accounting/filters.py` (an unparseable filter is a 400, never a silent unfiltered result).

**Route registration** (`backend/api/urls.py` — mirror the `upcoming/` literal-path precedent, line 89):
```python
urlpatterns = [
    ...
    path("upcoming/", UpcomingView.as_view(), name="upcoming"),
    # NEW (literal paths, before router.urls):
    path("reporting/net-worth/", NetWorthView.as_view(), name="net-worth"),
    path("reporting/net-worth/trend/", TrendView.as_view(), name="net-worth-trend"),
    path("reporting/export/", ExportView.as_view(), name="reporting-export"),
] + router.urls
```
Literal paths must precede `router.urls` per the file's stated ordering convention (urls.py lines 48-53, 77-89).

---

### `backend/apps/reporting/services.py` (service, aggregate/transform)

**Analog A — cross-app owner-scoped aggregation:** `backend/apps/recurring/upcoming.py` lines 50-109. Shows the house idiom for folding multiple apps' owned data into one payload: `Cheque.objects.for_user(user)`, `Occurrence.objects.for_user(user).select_related(...)`, per-currency structural dicts (never blended), `str(Decimal)` on the wire, and a Tehran-anchored `today` boundary.

**Per-currency structural grouping** (upcoming.py lines 67-79) — copy this "a blended cross-currency total cannot exist by construction" shape:
```python
expected = {}
for chq in pending_cheques:
    bucket = expected.setdefault(chq.currency, {"incoming": Decimal("0"), "outgoing": Decimal("0")})
    if chq.direction == "received":
        bucket["incoming"] += chq.amount
    else:
        bucket["outgoing"] += chq.amount
```

**Analog B — DB-side per-currency Sum annotation (accounts leg):** `backend/apps/accounting/viewsets.py` lines 62-73 + `summary` action lines 140-152. The canonical `opening_balance + Sum(transactions.amount)` with the **load-bearing explicit `.order_by()` after `.values().annotate()`** (Pitfall 6 — Django leaks `Meta.ordering` into `GROUP BY`):
```python
return (
    super().get_queryset()
    .annotate(txn_sum=Coalesce(Sum("transactions__amount"), Value(Decimal("0")),
              output_field=DecimalField(max_digits=20, decimal_places=3)))
    .order_by("name")
)
# summary action — the .order_by AFTER .values().annotate() is load-bearing:
spend = (qs.filter(kind="expense")
         .values("account__currency", "category_id", "category__name")
         .annotate(total=Sum("amount"))
         .order_by("account__currency", "total"))  # Pitfall 4/6
```
For a past-date account balance: filter `Transaction.objects.for_user(user).filter(date__lte=as_of)` and group `.values("account__currency").annotate(s=Sum("amount"))`, then add the per-currency `opening_balance` baseline once.

**Analog C — the valuation call:** `net_worth(user, as_of=None)` calls `apps.assets.valuation.value_irr(asset, as_of=as_of)` and `pivot_irr_to(total_irr, default_currency, as_of)` (the extracted module below) — one code path for current + historical (RESEARCH Pattern 1, lines 168-192).

**Installment leg (no new log — verified):** `Occurrence.objects.for_user(user)` with `transaction__date__lte=as_of` gives `paid_count`; `outstanding = amount × (installment_count − paid_count)` for `RecurringItem` where `kind='installment'` AND `installment_count` is non-null (RESEARCH §Installment Finding; `recurring/models.py` lines 39-59, 84-101). Exclude `kind='bill'` and open-ended items.

**default_currency pivot target:** `request.user.settings.default_currency` — see `AssetSerializer._default_currency` (serializers.py lines 164-170) for the null-safe read; `UserSettings.default_currency` default `"IRR"` (`users/models.py` line 66).

---

### `backend/apps/assets/valuation.py` (NEW — the central extraction)

**Analog:** `backend/apps/assets/serializers.py` — **extract verbatim**, do not rewrite. These are the exact functions to lift into pure, `as_of`-parameterized module functions (RESEARCH lines 412-433, §Don't Hand-Roll):

- `FX_SLUG`, `KIND_SLUG`, `PRICE_KINDS`, `MONEY_QUANTUM`, `money_str` (serializers.py lines 29-64) → move to `valuation.py`, re-import into the serializer.
- `_rate_to_irr` (lines 172-180) → `_rate(symbol, slug, as_of)`: when `as_of is None` call `catalog.latest_rate(slug=slug, symbol=symbol)`; when `as_of` is set, do the as-of read below.
- `_value_irr` (lines 188-208) → `value_irr(asset, as_of=None)`: price-kind = `quantity_as_of(asset, as_of) × _rate(...)`; manual = `valuation_as_of(asset, as_of).value × _rate(...)`.
- `_pivot_to_default` (lines 210-221) → `pivot_irr_to(value_irr, default_currency, as_of)`.
- `_value_source_symbols` (lines 223-245) → `value_source_triples(asset, default_currency)` for the aggregate staleness union.

**As-of rate read (the Pitfall-2 load-bearing rule — NEW, but grounded in `FxRateSnapshot`):**
```python
# Source: FxRateSnapshot is append-only, "any past date's rate is reconstructable"
#         [VERIFIED: backend/apps/assets/models.py lines 66-90]
def _rate(symbol, slug, as_of):
    if not symbol or symbol == "IRR":
        return Decimal(1)
    if as_of is None:
        return catalog.latest_rate(slug=slug, symbol=symbol)  # current path
    snap = (FxRateSnapshot.objects
            .filter(source__slug=slug, symbol=symbol, fetched_at__date__lte=as_of)
            .order_by("-fetched_at", "-id").first())          # NEVER today's rate for a past D
    return snap.rate if snap else None
```
This mirrors `catalog.latest_rate` (catalog.py lines 77-86) exactly, adding only the `fetched_at__date__lte=as_of` bound. **`AssetSerializer` then delegates its method fields to this module — no behavior change** (the serializer's `get_value_irr`/`get_value`/`get_is_stale` call `valuation.value_irr(obj)` with `as_of=None`).

**ASSET-06 degrade discipline (carry it into the module):** every `_value_irr`/`_rate` returns `None` (never raises) when a rate is missing; `money_str(None)` returns `None`. The aggregator degrades a missing priced leg to its **last-known** value (`catalog.latest_rate` returns the last snapshot even when stale) and flags `is_stale` — **never blanks the total** (D-09, Pitfall 5).

---

### `backend/apps/assets/models.py` — `AssetQuantitySnapshot` (model, append-only event log)

**Analog:** `backend/apps/assets/models.py` `ValuationSnapshot` (lines 144-159) — mirror it **exactly** (same `OwnedModel` base, same dated-snapshot shape, same `ordering`):
```python
class AssetQuantitySnapshot(OwnedModel):
    asset = models.ForeignKey(Asset, on_delete=models.CASCADE, related_name="quantity_snapshots")
    quantity = models.DecimalField(max_digits=30, decimal_places=8)  # absolute holding, matches Asset.quantity
    as_of_date = models.DateField(db_index=True)                     # Gregorian, never DateTimeField
    class Meta:
        ordering = ["-as_of_date", "-id"]
```
Compare against `ValuationSnapshot` (value 20/3, currency, `as_of_date` DateField `db_index=True`, `ordering = ["-as_of_date", "-id"]`) and `Asset.quantity` (30/8, `models.py` line 131). Read as-of D = latest snapshot `as_of_date__lte=D`; pre-log dates fall back to current `Asset.quantity` (approximate, D-05).

**Write path** (append on create + on any quantity edit): mirror `AssetSerializer.create`'s atomic first-snapshot append (serializers.py lines 384-395):
```python
with transaction.atomic():
    asset = super().create(validated_data)
    # append AssetQuantitySnapshot here for price-kinds (mirrors the ValuationSnapshot.create block)
```

---

### `backend/apps/cheques/models.py` + `services.py` + `viewsets.py` — `resolved_on` (D-04)

**Analog (field):** `Cheque.due_date` (`cheques/models.py` line 51) — a `DateField(db_index=True)`, Gregorian, "Jalali only at the UI boundary". Add:
```python
resolved_on = models.DateField(null=True, blank=True, db_index=True)  # set on pending→terminal transition
```

**Analog (cash wiring):** `cash_cheque` service (`cheques/services.py` lines 25-47). It already has the confirmed ledger `date` in hand — set `resolved_on` from the same value before `cheque.save()`:
```python
cheque.transaction = txn
cheque.resolved_on = date          # NEW — same confirmed ledger date (recoverable, exact)
cheque.cash()
cheque.save()
```

**Analog (bounce/cancel wiring):** `cheques/viewsets.py` `bounce` (lines 80-98) + `cancel` (lines 100-110). These transitions have no linked transaction — set `resolved_on = date.today()` (or an optional posted date) inside the same `atomic()` block before `cheque.save()`. Note `bounce` already runs inside `transaction.atomic()` for the NotificationEvent on_commit contract — set `resolved_on` there.

**Reconstruction read:** `pending_as_of(D)` = `created_at__date__lte=D AND (resolved_on__isnull=True OR resolved_on__gt=D)`.

---

### Migrations — additive field/table + RunPython backfill

**Analog:** `backend/apps/notifications/migrations/0002_backfill_notification_preferences.py` — the exact RunPython-with-historical-models backfill precedent (uses `apps.get_model`, `bulk_create`, and a `noop_reverse`).

**Cheque `resolved_on` backfill** (data migration after the AddField): for existing `cashed` cheques set `resolved_on = transaction.date` (recoverable — the cash service links it, D-04/§"Exact From" boundary); leave `bounced`/`cancelled` null (documented pre-boundary approximation, D-05). Follow the historical-models + `noop_reverse` shape:
```python
def backfill_resolved_on(apps, schema_editor):
    Cheque = apps.get_model("cheques", "Cheque")
    for c in Cheque.objects.filter(status="cashed", transaction__isnull=False).select_related("transaction"):
        c.resolved_on = c.transaction.date
        c.save(update_fields=["resolved_on"])
```

**AssetQuantitySnapshot backfill:** seed one snapshot per existing price-kind asset at `created_at.date()` with its current `quantity`. Next migration numbers: `assets/migrations/0003_*` (current tail `0002_gold_crypto_tse`), `cheques/migrations/0002_*` (current tail `0001_initial`).

---

### `backend/apps/reporting/export.py` (service, file-I/O) — NO close analog

**Analog (partial):** stdlib `csv`/`zipfile`/`io` (no repo download precedent — the only `content_type=` uses in the codebase are `documents/services.py` image/pdf conversions, not HTTP responses). Ground the Jalali column in `backend/apps/core/dates.py`:
```python
# gregorian_to_jalali_str(value: dt.date) -> "YYYY-MM-DD" Jalali  [VERIFIED core/dates.py lines 12-16]
from apps.core.dates import gregorian_to_jalali_str
```
**Requirements (RESEARCH §CSV/ZIP Export):** in-memory `io.BytesIO` + `zipfile.ZIP_DEFLATED`; per-CSV `.encode("utf-8-sig")` for the Excel-Persian BOM; every dated row writes BOTH `date.isoformat()` AND `gregorian_to_jalali_str(date)`; money as `str(Decimal)` (reuse `money_str` discipline — no separators/symbols); headers from a per-locale dict keyed on `user.settings.locale`; every entity read via `.for_user(user)`; **archive member names are hardcoded constants** (`accounts.csv`/`transactions.csv`/`cheques.csv`/`assets.csv`) — never user input (V12 path-traversal). `ExportView.get` returns `HttpResponse(build_export_zip(...), content_type="application/zip")` with `Content-Disposition: attachment` — this HTTP-download response is genuinely new (no precedent).

---

### `frontend/src/lib/api/useNetWorth.ts` (hook, request-response)

**Analog:** `frontend/src/lib/api/useAssets.ts` `useAssetsQuery` (lines 127-146) + `useUserSettings.ts` (whole file). Copy the `useQuery` idiom — typed return, `apiFetch`, throw on `!res.ok`:
```typescript
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

export function useNetWorthQuery() {
  return useQuery({
    queryKey: ["net-worth"],
    queryFn: async (): Promise<NetWorth> => {
      const res = await apiFetch("/api/reporting/net-worth/");
      if (!res.ok) throw new Error("Failed to load net worth");
      return res.json();
    },
  });
}
// useNetWorthTrendQuery(range) — queryKey ["net-worth","trend",range]; same shape.
```
**Wire types are decimal STRINGS, never `Number()`** — mirror the `Asset` type (`useAssets.ts` lines 30-61): `total: string`, `breakdown: {key: string; amount: string}[]`, trend `points: {date: string; value: string; approximate: boolean}[]`, `is_stale: boolean`, `last_successful_fetch_at: string | null`. **Export is imperative** (not a `useQuery`) — a button handler does `fetch → res.blob() → object-URL download` (mirror the mutation error-handling shape but trigger on click; `client.ts` `apiFetch` sends `credentials: "include"` + Bearer, lines 28-49).

---

### `frontend/src/features/networth/NetWorthPage.tsx` (component, page)

**Analog:** `frontend/src/features/assets/AssetsPage.tsx` (lines 1-70) — the feature-page skeleton: `Container maxWidth`, MUI stock imports, `useTranslation("networth")`, `useUserSettingsQuery()` for the `default_currency`/`calendar_pref` pivot, `useLocale()`, `formatMoney` + `toPersianDigits`, and the **four visually-distinct states** (Loading `CircularProgress` / Error `Alert severity="error"` / Empty centered-glyph / Populated). Section order per UI-SPEC §2: heading + Export → hero total → trend → breakdown.

**`StalePriceBadge` reuse (verbatim import, D-09):** `frontend/src/features/assets/StalePriceBadge.tsx` (props `{lastSuccessfulFetchAt: string | null; isStale: boolean}`, renders `null` when fresh, reads `assets:stale.*` copy). Feed it the endpoint's aggregate `is_stale` + `last_successful_fetch_at`. No new component, no copy (Note #3).

**`formatMoney`** (`frontend/src/lib/money/formatMoney.ts`): every default-currency figure — headline total, each trend value, each breakdown contribution — routes through it; it renders the `−` on negatives inside an internally-LTR `<bdi>` run. Positive breakdown rows get a display-layer leading `+`.

---

### `frontend/src/features/networth/Trend.tsx` (component, viz) — NO analog (new dependency)

**Analog:** **none** — `@mui/x-charts` is the first chart library in the repo (verified: no `recharts`/`chart.js`/`d3`; the only `Chart` token is the `CandlestickChart` *icon*). Follow the UI-SPEC §2b contract directly: `LineChart` in a fixed-height `Box`; x-axis chronological (set order explicitly so RTL mirrors the frame, not time order); y-axis `valueFormatter → formatMoney`; `ChartsReferenceLine` at y=0 and at `exact_from`; two-segment series (pre-boundary dashed + ~0.5 opacity via `strokeDasharray` in `sx`); every numeral through `valueFormatter → formatMoney/toPersianDigits` (never raw `toLocaleString`); dates via `apiToDateObject` (`frontend/src/lib/date/apiDate.ts`). Line stroke binds to `theme.palette.primary.main` — no new hex. **Executor MUST verify the exact `@mui/icons-material` export names before importing** (Phase-8 `-Outlined` lesson, UI-SPEC Note #8).

---

### `frontend/src/app/Router.tsx` + `AppBar.tsx` + `i18n/index.ts` (route + nav + i18n)

**Route** — mirror the `/assets` route (`Router.tsx` lines 45-48):
```tsx
<Route path="/net-worth" element={<ProtectedRoute><NetWorthPage /></ProtectedRoute>} />
```
**Nav item** — mirror the Assets `MenuItem` (`AppBar.tsx` lines 59-62), placed **immediately after Dashboard** (UI-SPEC §1) with `AccountBalanceWallet` glyph + `t("networth:nav")`:
```tsx
<MenuItem onClick={() => { setAnchorEl(null); navigate("/net-worth"); }}>
  <AccountBalanceWallet fontSize="small" sx={{ mr: 1 }} />
  {t("networth:nav")}
</MenuItem>
```
**i18n namespace** — mirror the `assets` registration (`i18n/index.ts` lines 16/28/47/61/65): import `en/networth.json` + `fa/networth.json`, add to both `resources` blocks, add `"networth"` to the `ns` array. Copy strings verbatim from UI-SPEC §Copywriting Contract (preserve ZWNJ). New JSON files mirror `locales/{en,fa}/assets.json`.

---

## Shared Patterns

### Owner Scoping (V4 / Pitfall 7 — the critical cross-cutting control)
**Source:** `backend/apps/core/models.py` `OwnedQuerySet.for_user` (lines 5-17); `backend/apps/core/viewsets.py` `OwnedModelViewSet` (lines 22-33).
**Apply to:** every user-owned read in `reporting/services.py`, `reporting/export.py`, and the aggregator. **Critical nuance:** the reporting views are `APIView`s (like `UpcomingView`), NOT `OwnedModelViewSet`s — so scoping is **not automatic**. Every leg must call `.for_user(user)` explicitly:
```python
Transaction.objects.for_user(user)   # accounts leg
Asset.objects.for_user(user)         # asset legs
Cheque.objects.for_user(user)        # cheque legs
Occurrence.objects.for_user(user)    # installment leg
```
The **only** unscoped reads are the shared catalog (`PriceSource`/`FxRateSnapshot`/`TseInstrument`) — deliberately unscoped, holds no user data (`assets/models.py` lines 24-30). A two-user isolation test is required per endpoint (RESEARCH Validation §test_isolation).

### Decimal-only money (Pitfall 1)
**Source:** `backend/apps/assets/serializers.py` `money_str` (lines 42-64) — the reference stringifier (quantize under a high-precision local context, degrade to `None` on overflow, never scientific notation). `backend/apps/recurring/upcoming.py` `str(Decimal)` row shaping.
**Apply to:** every summed/converted figure in `services.py`, every money cell in `export.py`, every wire field. Never `float`; strings on the wire.

### DB-side per-currency aggregation with explicit `.order_by()` (Pitfall 6)
**Source:** `backend/apps/accounting/viewsets.py` lines 62-73, 140-152. Django strips `Meta.ordering` from `.values().annotate()` querysets and leaks it into `GROUP BY`, corrupting per-currency sums.
**Apply to:** every `.values().annotate(Sum)` in the aggregator — always append an explicit `.order_by(...)`.

### Append-only dated snapshot + as-of read (D-02/D-03, Pitfall 2)
**Source:** `backend/apps/assets/models.py` `FxRateSnapshot` (lines 66-90, "any past date's rate is reconstructable") + `ValuationSnapshot` (lines 144-159); `backend/apps/assets/catalog.py` `latest_rate` (lines 77-86).
**Apply to:** the new `AssetQuantitySnapshot`, the `Cheque.resolved_on` read, and every historical rate lookup (`fetched_at__date__lte=D`, newest first — never today's rate for a past point).

### Jalali boundary (Pitfall 4/7)
**Source:** `backend/apps/core/dates.py` `gregorian_to_jalali_str` (lines 12-16). PostgreSQL columns are always Gregorian; `jdatetime` exists ONLY at this boundary.
**Apply to:** the export's Jalali date column only. Never store/compute with a `jdatetime` object.

### FSM transition wiring (D-04 cheque)
**Source:** `backend/apps/cheques/models.py` `@transition` methods (lines 81-122) + `services.py cash_cheque` atomic block (lines 25-47) + `viewsets.py` bounce/cancel actions (lines 80-110). A `@transition` mutates in-memory only; the caller `.save()`s — set `resolved_on` right before each `.save()`.

---

## No Analog Found

Files with no close match in the codebase (planner uses RESEARCH.md / UI-SPEC patterns instead):

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `backend/apps/reporting/export.py` (HTTP ZIP response) | service | file-I/O | No `HttpResponse`/`StreamingHttpResponse`/file-download precedent anywhere in the repo — pure stdlib (`csv`/`zipfile`/`io`); the Jalali column + `.for_user` reads DO have analogs |
| `frontend/src/features/networth/Trend.tsx` | component | viz | `@mui/x-charts` is the first chart library in the codebase (no `recharts`/`chart.js`/`d3`) — follow UI-SPEC §2b directly |
| `frontend/src/features/networth/ExportButton.tsx` (imperative Blob download) | component | file-I/O | No imperative `fetch → blob → object-URL download` precedent — all existing data flows are `useQuery`/`useMutation` |
| `frontend/package.json` (+ `@mui/x-charts`) | config | — | New dependency; no chart-lib precedent |

---

## Metadata

**Analog search scope:** `backend/apps/{reporting(new),assets,cheques,recurring,accounting,core,documents,users,notifications}`, `backend/api/urls.py`, `backend/config/settings/base.py`, `frontend/src/{app,features,lib,i18n}`.
**Files scanned:** ~30 read in full or targeted; ~10 grep-located.
**Pattern extraction date:** 2026-07-18
**Key grounding:** All backend excerpts VERIFIED from real files this session (assets serializers/models/catalog, accounting viewsets/serializers/filters, cheques models/services/viewsets, recurring models/services/upcoming, core models/viewsets/dates, notifications backfill migration); frontend from AssetsPage, StalePriceBadge, useAssets, useUserSettings, formatMoney, Router, AppBar, i18n/index.
