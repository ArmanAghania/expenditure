---
phase: 09-live-market-pricing-gold-crypto-tse
reviewed: 2026-07-18T06:58:33Z
depth: standard
files_reviewed: 17
files_reviewed_list:
  - backend/api/urls.py
  - backend/apps/assets/adapters.py
  - backend/apps/assets/admin.py
  - backend/apps/assets/catalog.py
  - backend/apps/assets/instruments.py
  - backend/apps/assets/migrations/0002_gold_crypto_tse.py
  - backend/apps/assets/models.py
  - backend/apps/assets/serializers.py
  - backend/apps/assets/tasks.py
  - backend/apps/assets/viewsets.py
  - backend/config/settings/base.py
  - frontend/src/features/assets/AddAssetDialog.tsx
  - frontend/src/features/assets/AssetsPage.tsx
  - frontend/src/features/assets/plainDecimal.ts
  - frontend/src/i18n/locales/en/assets.json
  - frontend/src/i18n/locales/fa/assets.json
  - frontend/src/lib/api/useAssets.ts
findings:
  critical: 0
  warning: 5
  info: 3
  total: 8
status: resolved
resolution:
  resolved_at: 2026-07-18
  WR-01: fixed (1f73da9)
  WR-02: fixed (cb89916)
  WR-03: fixed (eaa33ce)
  WR-04: fixed (86a0f67)
  WR-05: fixed (7c754bd)
  IN-01: fixed (1f73da9)
  IN-02: fixed (1f73da9)
  IN-03: fixed (cb89916)
---

# Phase 9: Code Review Report

**Reviewed:** 2026-07-18T06:58:33Z
**Depth:** standard
**Files Reviewed:** 17
**Status:** issues_found

## Summary

Reviewed the Phase-9 live-market-pricing surface (gold/crypto/بورس) against the Phase-8
foundation. The heavily-weighted risk areas hold up:

- **D-12 Toman/Rial ×10 landmine — CORRECT in all four directions.** `FreeMarketFxAdapter`
  (`_TOMAN_TO_RIAL`) and `GoldAdapter` (`_GOLD_TOMAN_TO_RIAL`) both ×10 (bonbast quotes
  Toman); `CryptoAdapter` (Nobitex `-rls`) and `TseAdapter` (TSETMC) apply NO multiplier
  (already Rial). No adapter copied the wrong constant; each has its own module constant.
- **Per-source Celery isolation is structural** — four independent `@shared_task`s, separate
  slugs, per-symbol `record_failed_attempt`; one source's failure cannot stale another.
- **The plan-check fix landed:** `refresh_tse_rates` derives its insCode fetch set from the
  tse HOLDINGS (`Asset.objects.filter(kind="tse")`), not from unseeded `PriceSource` rows.
  Empty holdings → clean `"refreshed:0"` no-op.
- **D-11 request-path rule honored:** `resolve` @action is a pure local `TseInstrument`
  lookup — no httpx/requests in `viewsets.py`.
- **Fixed base URLs (no SSRF), `Decimal(str(x))` boundary parses, per-family sanity bands,
  context-managed httpx clients, and no upstream-body logging** are all present.
- **Market-hours staleness:** `ignore_age=True` is applied only to the tse triple;
  gold/crypto/currency stay age-based.
- **Wire display fields** (`display_name`/`unit`/`resolved_name`) are `str | None`
  everywhere — no bilingual dict can leak `[object Object]`.

No critical (blocker) defects were found. However, one guaranteed-to-occur localization
defect and four robustness/quality issues are described below.

## Warnings

### WR-01: Persian gold-coin and TSE-share quantity lines fall back to English (missing i18next plural keys)

**Status:** FIXED (1f73da9) — added `coins_one/_other`, `shares_one/_other` to fa/assets.json; i18n plural-parity test added.
**File:** `frontend/src/i18n/locales/fa/assets.json:47-59` (and `AssetsPage.tsx:265,269`)
**Issue:** `secondaryLine` renders gold-coin and share quantities with a `count`:
```ts
t("assets:row.coins",  { amount, count: isSingularQty(asset.quantity) ? 1 : 2 })
t("assets:row.shares", { amount, count: isSingularQty(asset.quantity) ? 1 : 2 })
```
i18next (v21+, no `compatibilityJSON: "v3"` in `i18n/index.ts`) resolves these through
`Intl.PluralRules`. For `fa`, count=1→`_one`, count≥2→`_other`, so it looks up
`row.coins_one` / `row.coins_other` / `row.shares_one` / `row.shares_other`. The **English**
file defines those suffixed keys, but the **Persian** file only defines the non-suffixed
`row.coins` / `row.shares` (which are now dead keys). Missing FA keys → `fallbackLng: "en"`
(index.ts:64) → Persian users see the English unit words ("3 coins" / "1 share") in an
otherwise-Persian row. This affects all four gold *coin* instruments and every TSE holding
in the app's primary locale — it is guaranteed, not an edge case. (Gold *grams* and crypto
`coinAmount` are unaffected — they carry no `count`.)
**Fix:** Replace the FA `coins`/`shares` keys with plural forms (text may be identical):
```json
"coins_one": "{{amount}} عدد",
"coins_other": "{{amount}} عدد",
"shares_one": "{{amount}} سهم",
"shares_other": "{{amount}} سهم",
```

### WR-02: `_tse_sync_queries` passes insCodes (not tickers) to the ticker-search endpoint

**Status:** FIXED (cb89916) — held insCodes resolve to tickers via the local `TseInstrument` index; unresolvable insCodes contribute no query; tests lock both.
**File:** `backend/apps/assets/tasks.py:121-136`
**Issue:** The docstring states the union adds "the distinct **tickers** of what users already
HOLD", but for a tse `Asset` the `symbol` column stores the **17-digit insCode**, not the
ticker (set in `AddAssetDialog.onSubmit`: `symbol: resolveState.insCode`). So `held` yields
insCodes, which are then fed to `adapter.search(q)` →
`GET /api/Instrument/GetInstrumentSearch/{insCode}` — a search-by-name/ticker endpoint that
does not match on insCode. The held-holdings union therefore does not achieve its stated
purpose (keeping held companies' names fresh), wastes one request per held instrument, and a
numeric-string search that happens to return unrelated instruments would `update_or_create`
them into the shared `TseInstrument` index (keyed on the *result's* insCode). Held
instruments stay resolvable only because their row was already created at original
resolve-time — not because of this union.
**Fix:** Resolve held tickers from the local index rather than searching by insCode, e.g.:
```python
held_tickers = TseInstrument.objects.filter(
    ins_code__in=Asset.objects.filter(kind="tse").exclude(symbol="")
        .values_list("symbol", flat=True)
).values_list("ticker_l18", flat=True)
```
and union `held_tickers` (not raw symbols) with `_TSE_SYNC_SEED`.

### WR-03: `TseAdapter._parse_rate` raises instead of falling back when `pDrCotVal` is null/missing

**Status:** FIXED (eaa33ce) — null/missing `pDrCotVal` falls back to `pClosing`; raises only when both are absent/invalid; null + missing + both-absent paths tested.
**File:** `backend/apps/assets/adapters.py:441-445`
**Issue:** The documented intent is "Prefer the last trade (`pDrCotVal`) when the board
traded; **else the close** (`pClosing`)". But `last = self._to_decimal(info.get("pDrCotVal"), ...)`
runs `_to_decimal` first, and `_to_decimal` raises `ValueError` on `None` (line 452). So the
`pClosing` fallback is reached only when `pDrCotVal` is a valid number ≤ 0; if the field is
absent or `null`, the whole fetch raises and every held tse symbol degrades to stale — even
though a perfectly good `pClosing` is present. This defeats the adapter's own fallback for
the exact no-trade shape it was written to handle.
**Fix:** Read both fields defensively before deciding, e.g.:
```python
last = info.get("pDrCotVal")
if last is not None and not isinstance(last, bool) and isinstance(last, (str, int)):
    d = self._to_decimal(last, "pDrCotVal")
    if d > 0:
        return self._band_check(d)
return self._band_check(self._to_decimal(info.get("pClosing"), "pClosing"))
```

### WR-04: `money_str` can raise `InvalidOperation` on extreme magnitudes, violating the ASSET-06 "never 500" guarantee

**Status:** FIXED (86a0f67) — quantize under a local `prec=40` context; a beyond-precision figure degrades to null instead of 500-ing the list; extreme-holding API test + direct `money_str` test added.
**File:** `backend/apps/assets/serializers.py:42-53`
**Issue:** `value.quantize(MONEY_QUANTUM)` runs under the default Decimal context
(`prec=28`). `quantity` is a `DecimalField(max_digits=30, decimal_places=8)` — up to 22
integer digits — with no server-side max-value validation. A crypto holding of, say,
`quantity="9999999999999999999999"` × a BTC rate (~6e10) yields `value_irr ≈ 6e32`;
`Decimal("6E32").quantize(Decimal("0.001"))` requires ~35 significant digits, exceeds the
28-digit context precision, and raises `InvalidOperation`. That propagates out of
`get_value_irr`/`get_value` and 500s the entire `/api/assets/` list response (one bad row
breaks every row) — directly contradicting the module docstring's "a read NEVER returns
null-because-crash or a 500 (ASSET-06 non-negotiable)". Reachable by any authenticated user
POSTing an absurd quantity directly to the API (the frontend caps input, the API does not).
**Fix:** Quantize under a local high-precision context (and/or cap-and-null on overflow):
```python
from decimal import localcontext
with localcontext() as ctx:
    ctx.prec = 40
    normalized = value.quantize(MONEY_QUANTUM).normalize()
```
Optionally add a `max_value`/`max_digits` guard on `quantity` in the serializer so absurd
magnitudes 400 at write time instead of degrading a read.

### WR-05: `TseAdapter.fetch` docstring contradicts the load-bearing tse fetch-set invariant

**Status:** FIXED (7c754bd) — docstring now describes the holdings-derived fetch set via `held_tse_ins_codes()`; documentation-only.
**File:** `backend/apps/assets/adapters.py:416-418`
**Issue:** The docstring says: "When `ins_codes` is None the caller (`refresh_tse_rates`)
passes the distinct owner-held **`PriceSource.symbol` values** under `slug="tse"`." That is
exactly the regression the plan-check blocker forbade — the actual (correct) task derives the
set from `Asset.objects.filter(kind="tse")`, never from `PriceSource` (nothing seeds a
`PriceSource(slug="tse")` row). The code is right; the comment describes the broken design and
will mislead a future maintainer into re-introducing the chicken-and-egg bug.
**Fix:** Update the docstring to state the set comes from the tse HOLDINGS
(`Asset.objects.filter(kind="tse")…values_list("symbol")`), matching `tasks.py:247-252`.

## Info

### IN-01: Dead / unreachable FA locale keys after WR-01 fix

**Status:** FIXED (1f73da9) — non-suffixed `row.coins`/`row.shares` removed as part of the WR-01 plural-key fix.
**File:** `frontend/src/i18n/locales/fa/assets.json:56,58`
**Issue:** The non-suffixed `row.coins` and `row.shares` keys are never resolved by any
`t(...)` call (all call sites pass `count`, forcing `_one`/`_other`). They are dead once
WR-01 is fixed.
**Fix:** Remove them when adding the `_one`/`_other` forms.

### IN-02: Unused validation string `validation.tickerRequired`

**Status:** FIXED (1f73da9) — confirmed unreferenced (grep) and removed from both en/fa assets.json.
**File:** `frontend/src/i18n/locales/en/assets.json:117` / `fa/assets.json:115`
**Issue:** `validation.tickerRequired` is defined in both locales but never referenced — the
ticker field surfaces state via `ticker.checking`/`resolved`/`notFound` instead. Harmless
but dead copy.
**Fix:** Remove, or wire it into the disabled-submit affordance if a required-hint is wanted.

### IN-03: `_tse_sync_queries` and `refresh_tse_rates` duplicate the held-symbol query

**Status:** FIXED (cb89916) — extracted `held_tse_ins_codes()` helper reused by both call sites (the natural home for the WR-02 fix).
**File:** `backend/apps/assets/tasks.py:126-131,247-252`
**Issue:** Both build `Asset.objects.filter(kind="tse").exclude(symbol="").values_list("symbol",
flat=True).distinct()` inline. Minor duplication; extracting a small helper (e.g.
`held_tse_ins_codes()`) would keep the two call sites from drifting (and is the natural home
for the WR-02 fix).
**Fix:** Factor the held-symbol query into one shared helper.

---

_Reviewed: 2026-07-18T06:58:33Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
