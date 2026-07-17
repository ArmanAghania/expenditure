---
phase: 08-asset-foundation-manual-valuation-currency-holdings
reviewed: 2026-07-17T00:00:00Z
depth: standard
files_reviewed: 24
files_reviewed_list:
  - backend/api/urls.py
  - backend/apps/assets/adapters.py
  - backend/apps/assets/admin.py
  - backend/apps/assets/apps.py
  - backend/apps/assets/catalog.py
  - backend/apps/assets/migrations/0001_initial.py
  - backend/apps/assets/models.py
  - backend/apps/assets/serializers.py
  - backend/apps/assets/tasks.py
  - backend/apps/assets/viewsets.py
  - backend/config/settings/base.py
  - docker-compose.yml
  - frontend/src/app/AppBar.tsx
  - frontend/src/app/Router.tsx
  - frontend/src/features/assets/AddAssetDialog.tsx
  - frontend/src/features/assets/AssetsPage.tsx
  - frontend/src/features/assets/decimalMath.ts
  - frontend/src/features/assets/DeleteAssetConfirm.tsx
  - frontend/src/features/assets/ManualAssetAccordion.tsx
  - frontend/src/features/assets/StalePriceBadge.tsx
  - frontend/src/features/assets/staleRelativeTime.ts
  - frontend/src/features/assets/UpdateValuationDialog.tsx
  - frontend/src/i18n/index.ts
  - frontend/src/lib/api/useAssets.ts
findings:
  critical: 1
  warning: 3
  info: 2
  total: 6
status: fixes_applied
resolution:
  fixed: [CR-01, WR-01, WR-02, WR-03, IN-01]
  skipped: [IN-02]
  fixed_at: 2026-07-17
---

# Phase 8: Code Review Report

**Reviewed:** 2026-07-17
**Depth:** standard
**Files Reviewed:** 24
**Status:** issues_found

## Summary

The phase's security-critical machinery is sound. The FX adapter has no SSRF surface
(fixed module-constant base URL), converts every upstream number through
`Decimal(str(x))` at the boundary with a sanity band, never logs the URL or body, and
`httpx`/`httpcore` loggers are pinned to WARNING in settings. The Celery task performs
the only external fetch, upserts idempotently on the `(source, symbol, fetched_at)`
natural key, degrades to stale via `record_failed_attempt` without blanking the
last-known price, and the `pricing` queue is now consumed by the worker `-Q` list.
Multi-tenant scoping holds: `Asset`/`ValuationSnapshot` are `OwnedModel`, the nested
`valuations` @action re-scopes via `get_object()` (404 not 403), owner is always set
server-side from `request.user`, and the price catalog is deliberately unscoped with no
owner data. Money stays `Decimal`/decimal-string end-to-end on both tiers.

The defects found are: one BLOCKER where the Add-Asset UI permits a currency create the
serializer rejects with an opaque 400; a staleness-attribution gap that under-reports
stale state for currency holdings when the user's display currency rate is stale; an
unclosed `httpx.Client`; and an admin override that never persists its own object row.

## Critical Issues

### CR-01: Currency asset create with a blank name is UI-permitted but rejected 400 by the serializer

**Status:** FIXED (commit 6ca2a11) — `AssetSerializer` is now authoritative: `name`
is relaxed to blank/omittable at the field level and a blank currency name defaults
to the symbol in `validate()` (manual assets still require a name). Locked by
`test_currency_create_without_name_defaults_to_symbol`,
`test_currency_create_blank_name_defaults_to_symbol`,
`test_undo_recreate_currency_holding_succeeds`,
`test_manual_create_without_name_rejected`.

**File:** `frontend/src/features/assets/AddAssetDialog.tsx:171-179, 184-196` and `backend/apps/assets/models.py:98` / `backend/apps/assets/serializers.py:63`
**Issue:** For the currency kind the dialog treats `name` as optional — the field renders
without `required` (line 269 `required={!isCurrency}`, comment line 258 "optional label
for currency"), and `requiredValid` (lines 173-177) gates the Save button on
`quantityState.valid` ONLY, never on `nameValid`. So the button is enabled with an empty
name and `onSubmit` sends `name: values.name.trim()` = `""` (line 186). The backend model
field is `name = models.CharField(max_length=200)` with no `blank=True`, so
`AssetSerializer` maps it to a required, non-blank field and returns HTTP 400 ("This
field may not be blank.") before `validate()` even runs. The user hits a dead end with a
generic `feedback.saveError` toast and no field-level indication — a valid,
UI-encouraged action is impossible to complete. (This is the logged inconsistency; it is
a real blocked happy-path, not cosmetic.) The Undo re-create path
(`AssetsPage.tsx:145-153`) would hit the same 400 for any name-less holding.
**Fix:** Make the frontend supply a non-blank name for currency, e.g. default it to the
symbol at submit time:
```ts
// AddAssetDialog.tsx, currency branch
const base = {
  name: values.name.trim() || values.symbol,   // never send "" for a currency hold
  symbol: values.symbol,
  quantity: values.quantity.trim(),
  cost_basis: trimmedCost ? trimmedCost : null,
  cost_currency: trimmedCost ? values.costCurrency : undefined,
};
```
Alternatively (or additionally) make the serializer authoritative: in
`AssetSerializer.validate`, when `kind == "currency"` and `name` is blank, default it to
`symbol` server-side so the contract cannot 400 on a field the UI calls optional. Pick
one owner for the rule; do not leave the UI and serializer disagreeing.

## Warnings

### WR-01: Staleness is under-reported for currency holdings when the display-currency rate is stale

**Status:** FIXED (commit a19a8a1) — a shared `_value_source_symbols()` helper now
drives BOTH `get_is_stale` and `get_last_successful_fetch_at` over every source the
shown value depends on (the asset's own symbol AND the non-IRR display-currency pivot
rate); `last_successful_fetch_at` reports the oldest input timestamp. Locked by
`test_currency_stale_when_display_currency_rate_stale`.

**File:** `backend/apps/assets/serializers.py:199-213` (and `215-228`)
**Issue:** `get_is_stale` for a currency asset returns only
`catalog_is_stale(symbol=obj.symbol)` — it never considers the display conversion. But
`get_value` display-converts through `_pivot_to_default`, which divides by the
`default_currency` symbol→IRR rate (lines 172-177). If the user's `default_currency` is a
non-IRR currency (e.g. USD) whose catalog source is stale while `obj.symbol` (e.g. EUR)
is fresh, the returned `value` depends on a stale USD rate yet `is_stale` is `False` and
no badge renders. The manual branch (lines 205-212) correctly checks BOTH
`snapshot.currency` and `default_currency`; the currency branch is inconsistent and
omits the `default_currency` axis. `get_last_successful_fetch_at` has the same
attribution gap — for a currency asset it always reports `obj.symbol`'s source
timestamp, never the display-currency source that the shown figure also depends on.
**Fix:** Mirror the manual branch — also flag stale when the non-IRR display currency's
source is stale:
```python
def get_is_stale(self, obj):
    default_currency = self._default_currency()
    if obj.kind == "currency":
        if catalog.catalog_is_stale(slug=FX_SLUG, symbol=obj.symbol):
            return True
        if default_currency != "IRR" and default_currency != obj.symbol:
            return catalog.catalog_is_stale(slug=FX_SLUG, symbol=default_currency)
        return False
    ...
```
Apply the same consideration when selecting the symbol in
`get_last_successful_fetch_at`.

### WR-02: `FreeMarketFxAdapter` never closes its `httpx.Client` — connection/socket leak per task run

**Status:** FIXED (commit dfdb2bf) — the client is now context-managed inside `fetch()`
(closed even on exception); only `timeout`/`transport` are stored on `self`, preserving
the test seam. Locked by `test_no_persistent_client_retained` and the rewritten
`test_base_url_is_constant`.

**File:** `backend/apps/assets/adapters.py:84-93, 95-114`
**Issue:** `__init__` constructs a persistent `httpx.Client` and stores it on `self._client`,
but the class has no `close()`, no `__del__`, and is never used as a context manager.
`fx_adapter()` builds a fresh adapter on every `refresh_fx_rates` invocation (hourly plus
each retry), and `fetch()` opens `GET /` + `POST /json` on that client and then drops the
instance without releasing the connection pool. Under the prefork worker this leaks
sockets/file descriptors over time. This is a resource-management defect (the same class
as a missing `with` for a file handle), not an algorithmic performance issue.
**Fix:** Give the adapter a `close()` and use it from the task, or (simpler) scope the
client to the single fetch:
```python
def fetch(self) -> list[RateResult]:
    with httpx.Client(base_url=_FREEMARKET_BASE_URL, timeout=self._timeout,
                      transport=self._transport) as client:
        token = self._fetch_token(client)
        reply = client.post("/json", data={"param": token})
        ...
```
Retain the `transport`/`timeout` test seam by storing them on `self` instead of a
pre-built client.

### WR-03: `FxRateSnapshotAdmin.save_model` never persists its own object → broken admin LogEntry / redirect

**Status:** FIXED (commit cfe2a1c) — `save_model` now binds the canonical bucketed
snapshot's pk (and `fetched_at`) back onto `obj`, so the admin LogEntry + post-save
redirect resolve to a real row. Locked by `test_admin.py`
(`test_save_model_persists_a_real_pk`, `test_save_model_defaults_fetched_at_when_missing`).

**File:** `backend/apps/assets/admin.py:48-56`
**Issue:** The override routes the manual rate through `catalog.upsert_rate(...)` (correct —
the canonical bucketed snapshot IS written and the health row bumped) but it never saves
`obj` itself, so `obj.pk` stays `None` after `save_model` returns. Django's admin add
flow then builds the success message, the `LogEntry` (`object_id=str(obj.pk)` = `"None"`),
and the post-save redirect from `obj.pk`; "Save and continue editing" / "Save and add
another" resolve to a change URL for pk `None` and 404. The override works for its
intended effect but corrupts the admin's own bookkeeping.
**Fix:** Persist the canonical row and bind it back to `obj` so the admin has a real pk:
```python
def save_model(self, request, obj, form, change):
    snapshot = catalog.upsert_rate(
        slug=obj.source.slug, symbol=obj.symbol, rate=obj.rate,
        fetched_at=obj.fetched_at or timezone.now(),
        source_timestamp=obj.source_timestamp, is_manual=True,
    )
    obj.pk = snapshot.pk          # give the admin a real object to log/redirect to
    obj.id = snapshot.pk
```
(Or restrict this admin to change-only / mark it non-add and expose the override through
a dedicated admin action.)

## Info

### IN-01: `valuations` @action does not restrict appends to manual assets

**Status:** FIXED (commit da225ac) — the action now rejects a POST with HTTP 400 when
`asset.kind != "manual"` before `serializer.save`. Locked by
`test_valuation_rejected_on_currency_asset`.

**File:** `backend/apps/assets/viewsets.py:31-50`
**Issue:** The action appends a `ValuationSnapshot` to whatever asset `get_object()` returns,
with no `kind == "manual"` guard. A client can POST a valuation onto its own currency
holding; those rows are never read (`_value_irr` for currency uses quantity×rate, not
`_latest_snapshot`), so they are harmless dead data — but they pollute the append-only
audit trail and could confuse Phase-10 aggregation.
**Fix:** Reject the append when `asset.kind != "manual"` with a 400/validation error before
`serializer.save`.

### IN-02: `FxRateSnapshot.symbol` is denormalized against its `source`

**Status:** SKIPPED (deliberate design choice) — `upsert_rate` is the sole writer and
sets `symbol` from the same argument used to resolve the source, so no divergence can
occur today; the denormalized column keeps `latest_rate`'s `(source__slug, symbol)`
filter index-friendly. Revisit only if a second writer is ever added (then add a
`clean()`/DB check that `symbol == source.symbol`).

**File:** `backend/apps/assets/models.py:65-77`
**Issue:** `PriceSource` is unique per `(slug, symbol)`, so a snapshot's `source` already
implies its `symbol`; storing `symbol` again on the snapshot allows a
`snapshot.symbol != source.symbol` inconsistency if any writer other than `upsert_rate`
is ever added. `latest_rate` filters on `source__slug` + `symbol`, so a mismatch would
silently drop rows.
**Fix:** Either drop `FxRateSnapshot.symbol` and derive it from `source`, or add a DB/clean
check that `symbol == source.symbol`. Low priority while `upsert_rate` is the sole writer.

---

_Reviewed: 2026-07-17_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
