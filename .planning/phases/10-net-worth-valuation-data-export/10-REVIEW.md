---
phase: 10-net-worth-valuation-data-export
reviewed: 2026-07-18T00:00:00Z
depth: standard
files_reviewed: 23
files_reviewed_list:
  - backend/api/urls.py
  - backend/apps/assets/migrations/0003_asset_quantity_snapshot.py
  - backend/apps/assets/models.py
  - backend/apps/assets/serializers.py
  - backend/apps/assets/valuation.py
  - backend/apps/cheques/migrations/0002_cheque_resolved_on.py
  - backend/apps/cheques/models.py
  - backend/apps/cheques/serializers.py
  - backend/apps/cheques/services.py
  - backend/apps/cheques/viewsets.py
  - backend/apps/reporting/export.py
  - backend/apps/reporting/serializers.py
  - backend/apps/reporting/services.py
  - backend/apps/reporting/views.py
  - backend/config/settings/base.py
  - frontend/src/app/AppBar.tsx
  - frontend/src/app/Router.tsx
  - frontend/src/features/networth/CompositionBreakdown.tsx
  - frontend/src/features/networth/ExportButton.tsx
  - frontend/src/features/networth/HeroTotal.tsx
  - frontend/src/features/networth/NetWorthPage.tsx
  - frontend/src/features/networth/Trend.tsx
  - frontend/src/lib/api/useNetWorth.ts
findings:
  critical: 1
  warning: 4
  info: 5
  total: 10
status: issues_found
---

# Phase 10: Code Review Report

**Reviewed:** 2026-07-18
**Depth:** standard
**Files Reviewed:** 23
**Status:** issues_found

## Summary

Phase 10 ships the net-worth aggregator, the historical trend reconstruction, and
the CSV/ZIP export. I traced the highest-risk areas the phase brief called out:
owner-scoping/tenant isolation, snapshot-at-write-time historical correctness, the
net-worth formula, the extract-in-place valuation refactor, and the Decimal-string
money discipline.

**The top-risk items hold up well.** Owner-scoping is correct on every leg of both
`net_worth` and `reconstruct_trend` (accounts, transactions, assets, cheques,
recurring/occurrences all call `.for_user(user)`; the two snapshot sub-queries that
skip `.for_user` are safely scoped through an already-owned `asset` FK). The export
is auth-gated, owner-scoped, and uses hardcoded zip member names (no path
traversal). `rate_as_of` reads `fetched_at__date__lte` newest-first, and the
`_Walk` pointer reproduces that as-of read without a per-date query, so past points
are byte-stable across a later Celery refresh. Paying a cheque/installment is
net-worth-neutral (the liability legs drop as the account leg moves). The
`valuation.py` extraction is a faithful lift — the `as_of=None` paths delegate
byte-for-byte and the list path still reads the `valuations` prefetch.

**However**, the "degrade-to-null, never crash" contract that the whole backend is
built around is not honored on the frontend: the backend legitimately emits JSON
`null` for money when the display-currency FX pivot is unavailable, and the React
layer assumes non-null strings and hard-crashes. There are also two real historical
correctness gaps in the trend (legacy resolved cheques and future-dated
transactions) that make the trend disagree with the hero total.

## Critical Issues

### CR-01: Backend emits `null` money; frontend crashes on it (breaks the never-blank degrade contract)

**File:** `frontend/src/features/networth/HeroTotal.tsx:40,52`, `frontend/src/features/networth/NetWorthPage.tsx:20-22,48`, `frontend/src/features/networth/CompositionBreakdown.tsx:51-52,84-85`, `frontend/src/lib/api/useNetWorth.ts:24-28`
**Issue:** `services.net_worth` renders `total` and every breakdown `amount` through
`money_str(pivot_irr_to(..., default_currency, as_of))`. When the requesting user's
`default_currency` is non-IRR **and** the catalog has no `freemarket_fx` snapshot for
that currency, `pivot_irr_to` returns `None`, so `money_str` returns `None` →
JSON `null` for `total` and for all breakdown amounts. The wire types
(`useNetWorth.ts`) declare `total: string` and `amount: string` (non-null), and the
consumers call string methods directly:
- `NetWorthPage.isZeroAmount(amount)` does `amount.trim()` → `TypeError` on `null`, thrown inside `data.breakdown.some(...)` during render.
- `HeroTotal` does `total.trim().startsWith("-")` and `formatMoney(total, ...)`; `formatMoney` (money/formatMoney.ts:127) does `value.startsWith("-")` → `TypeError` on `null`.
- `CompositionBreakdown.isZeroAmount` / `renderRow` have the same `null` exposure.

The result is a full white-screen crash of the core net-worth screen for a non-IRR
user whenever the FX pivot has never been fetched (fresh deploy, or the FX source
down and never once successful) — exactly the stale/empty-catalog state the entire
`money_str`/ASSET-06 machinery exists to survive. The backend degrades correctly;
the frontend then defeats it.
**Fix:** Make the contract explicit and null-safe end to end:
```ts
// useNetWorth.ts
export type NetWorthBreakdownRow = { key: string; amount: string | null };
export type NetWorth = { /* ... */ total: string | null; /* ... */ };
```
```ts
// treat null as "no value": skip in isZeroAmount, and render an em-dash placeholder
function isZeroAmount(amount: string | null): boolean {
  return amount == null || /^[+-]?0*(\.0*)?$/.test(amount.trim());
}
// HeroTotal: const display = total == null ? "—" : formatMoney(total, ...);
```
Guard `formatMoney` against a `null`/empty input as well so no caller can crash it.

## Warnings

### WR-01: Trend plots missing/`null` points as a real `0`, showing a false crash-to-zero dip

**File:** `frontend/src/features/networth/Trend.tsx:69-72,83-84`
**Issue:** A trend point's `value` is `null` whenever the as-of pivot rate is missing
at that date (`money_str(total_default)` with `total_default = None`; services.py:503).
The chart converts with `Number(p.value)` — and `Number(null) === 0` (also
`Number("") === 0`). So a point with no available rate is plotted at exactly `0`
instead of rendered as a gap, drawing a dramatic false dip to zero on the line.
`tooltipFormatter` then calls `formatMoney(p.value, ...)` with `p.value === null`,
which throws (formatMoney.ts:127) when that point is hovered.
**Fix:** Map `null`/non-finite values to `null` (a gap), not `0`, and guard the tooltip:
```ts
const num = (v: string | null) => (v == null || v === "" ? null : Number(v));
const approxData = points.map((p, i) =>
  p.approximate || (hasApprox && i === boundaryIndex) ? num(p.value) : null);
const exactData = points.map((p) => (p.approximate ? null : num(p.value)));
// tooltip: if (p.value == null) return t("trend.noData");
```

### WR-02: Legacy resolved cheques (`resolved_on IS NULL`) counted as perpetually pending in the trend

**File:** `backend/apps/reporting/services.py:323-330`, `backend/apps/cheques/migrations/0002_cheque_resolved_on.py:20-27`
**Issue:** `reconstruct_trend` builds cheque interval events purely from
`resolved_on`: `+amount` at `created_at` and a reversing `-amount` **only if
`resolved_on is not None`**. It never consults `status`. The 0002 backfill recovers
`resolved_on` only for `status="cashed"` cheques with a linked transaction —
**bounced/cancelled cheques that were resolved before this migration (no linked
transaction) keep `resolved_on = NULL`**. Such a cheque is therefore added at its
creation date and **never reversed**, so it counts as a pending receivable/payable in
every reconstructed point up to and including *today*. Because `chq_start` excludes
NULL `resolved_on` (services.py:408-412), `exact_from` does not cover it, so today's
(marked-exact) trend point is wrong and permanently disagrees with the hero total
(which uses `status="pending"` and correctly excludes it). Same failure for a cashed
cheque whose linked transaction was later deleted (`SET_NULL` → excluded from
backfill).
**Fix:** Reverse an event for any non-pending cheque even when `resolved_on` is null,
using a best-effort fallback date so it does not linger as pending. E.g. include
`status` in the `.values(...)`, and for a terminal status with `resolved_on is None`
emit the reversal at `created_at.date()` (or backfill bounced/cancelled `resolved_on`
to `created_at.date()`/`updated_at.date()` in a follow-up migration), documenting it
as pre-boundary/approximate.

### WR-03: `net_worth(as_of=None)` includes future-dated transactions; the trend's today-point excludes them → hero ≠ trend last point

**File:** `backend/apps/reporting/services.py:143-145,455-459`
**Issue:** For the current total, `net_worth` applies a date filter to transactions
**only when `as_of is not None`** (services.py:144). So `net_worth(as_of=None)` sums
*all* transactions, including any dated after today. The trend's final point is
`today` and its cumulative walk only advances `txn_deltas` with `date <= D`
(services.py:456), so it excludes future-dated transactions. The module docstrings
assert "the trend's final point agrees with the current net-worth total" and "each
reconstructed point EQUALS `net_worth(user, as_of=D)`", but for D=today those are
`net_worth(as_of=today)` (filtered) vs `net_worth(as_of=None)` (unfiltered) — they
differ by any future-dated transaction, producing a visible hero-vs-trend mismatch.
**Fix:** Decide one semantics and apply it consistently. Most likely clamp the
current total to `date <= today` as well:
```python
txn = Transaction.objects.for_user(user)
today = timezone.now().astimezone(TEHRAN).date()
txn = txn.filter(date__lte=(as_of if as_of is not None else today))
```
(and mirror the same clamp on the cheque/installment legs if future-dated rows are
possible there).

### WR-04: CSV formula/injection in the export (unsanitized leading `= + - @`)

**File:** `backend/apps/reporting/export.py:91-99,110-118,128-137,144-156`
**Issue:** `_csv_bytes` writes user-controlled free-text fields (`account.name`,
`counterparty`, `note`, `cheque_number`, `bank_name`, `asset.name`, `symbol`)
verbatim via `csv.writer`. A value beginning with `=`, `+`, `-`, or `@` (e.g. an
account named `=HYPERLINK("http://evil","click")` or `=cmd|'/c calc'!A1`) is
interpreted as a formula when the exported CSV is opened in Excel/LibreOffice —
classic CSV/formula injection. Risk is reduced here because the exporter is the data
owner (attacker == victim), but the exported file is a shareable artifact and the BOM
is explicitly there to make Excel open it, so the payload path is realistic.
**Fix:** Prefix a leading `'` (or space) when a cell starts with a formula trigger:
```python
def _csv_safe(v):
    s = "" if v is None else str(v)
    return "'" + s if s[:1] in ("=", "+", "-", "@", "\t", "\r") else s
```
Apply to text cells (skip the raw-Decimal money columns, which must round-trip, or
handle the leading `-` on negatives explicitly).

## Info

### IN-01: Unused imports in reporting services

**File:** `backend/apps/reporting/services.py:43,45-55`
**Issue:** `quantity_as_of` (imported line 51) is never used — `reconstruct_trend`
builds its own quantity `_Walk` from `AssetQuantitySnapshot`. The bare module import
`valuation` on line 43 (`from apps.assets import catalog, valuation`) is also unused;
only `catalog` is referenced.
**Fix:** Drop `quantity_as_of` from the import list and reduce line 43 to
`from apps.assets import catalog`.

### IN-02: Trend/reporting sub-queries skip `.for_user` (safe via asset FK, but inconsistent with the every-leg mandate)

**File:** `backend/apps/reporting/services.py:358-361,373-377`
**Issue:** `AssetQuantitySnapshot.objects.filter(asset=asset)` and
`asset.valuations.order_by(...)` are scoped only through the already-owner-scoped
`asset`, not via `.for_user(user)`. Currently safe (the `asset` came from
`Asset.objects.for_user(user)`), but it is the one place in the aggregator that
relies on FK transitivity rather than the explicit `.for_user` discipline the module
docstring mandates — a future refactor that changes how `asset` is obtained could
silently open a leak.
**Fix:** Add `.for_user(user)` to both for defense-in-depth, or add a comment
explicitly noting the FK-scoping guarantee.

### IN-03: `resolved_on` set from UTC `date.today()` while the trend anchors "today" in Tehran

**File:** `backend/apps/cheques/viewsets.py:98,114`, `backend/apps/cheques/services.py:48`
**Issue:** `bounce`/`cancel` record `resolved_on = date.today()`, which under
`TIME_ZONE="UTC"` is the UTC calendar date, whereas `reconstruct_trend` anchors
`today` in `Asia/Tehran` (services.py:299). Near the UTC/Tehran day boundary a
resolution can be dated one day off from the trend's day axis, shifting a
reversal by a day at the edge.
**Fix:** Use a Tehran-anchored date consistently, e.g.
`timezone.now().astimezone(TEHRAN).date()` (or `timezone.localdate()` with the app's
zone) everywhere a resolution/quantity-snapshot date is stamped.

### IN-04: `all` range point count is unbounded by a single crafted far-past date

**File:** `backend/apps/reporting/services.py:418-443`
**Issue:** The `range` whitelist bounds the fixed windows, but `all` sets `start` to
the earliest owned data point. A single self-created transaction/cheque dated far in
the past (e.g. year 1000) makes the weekly axis tens of thousands of points, each
iterating all entities. It is self-inflicted (the user's own tenant/own request), so
low severity, but the reconstruction cost is not actually bounded for `all`.
**Fix:** Cap the `all` start to a sane floor (e.g. `today - relativedelta(years=N)`)
or cap the total axis length, returning the capped series.

### IN-05: Export download uses a hardcoded client filename that overrides the server's dated name

**File:** `frontend/src/lib/api/useNetWorth.ts:88-99`
**Issue:** `downloadExport` sets `a.download = "expenditure-export.zip"`. For an
object-URL (`URL.createObjectURL(blob)`) download, the `download` attribute wins and
the server's `Content-Disposition: filename="expenditure-export-<date>.zip"` (views.py:72)
is ignored — contrary to the code comment claiming "the server's Content-Disposition
takes precedence." Cosmetic (the saved file just loses its date stamp).
**Fix:** Either drop the `download` attribute to honor the header, or parse the
`Content-Disposition` filename from the response and use it; and correct the comment.

---

_Reviewed: 2026-07-18_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
