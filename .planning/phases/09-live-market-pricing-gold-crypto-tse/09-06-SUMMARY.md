---
phase: 09-live-market-pricing-gold-crypto-tse
plan: 06
subsystem: frontend
tags: [assets, ui, mui, gold, crypto, tse, i18n, rtl, persian-digits, decimal]

# Dependency graph
requires:
  - phase: 09-02
    provides: "useAssets AssetKind (currency|gold|crypto|tse|manual) + Asset.display_name/unit/resolved_name (string|null) + assets i18n keys (kind.*/filter.*/row.*/instrument.*/coin.*)"
  - phase: 09-04
    provides: "serializer supplies value/value_irr/is_stale/gain + per-kind display_name/unit/resolved_name (str|None): gold/crypto display_name=name_en fallback + unit=gram/coin/coin-symbol, tse display_name/resolved_name=server company name + unit=share"
provides:
  - "AssetsPage renders gold/crypto/tse holdings as currency-STYLE live-priced Paper rows (neutral kind badge + verified glyph, value via formatMoney, reused StalePriceBadge, cost-gated gain/loss, reversible Undo delete) — NOT the manual accordion"
  - "Three neutral outlined kind badges: gold (Toll, «طلا»), crypto (CurrencyBitcoin, «رمزارز»), tse (CandlestickChart, «بورس»)"
  - "plainDecimal.ts: string-only digit-localized decimal + unit formatter for the quantity line (crypto 8dp never truncated, NOT formatMoney)"
  - "Kind filter gains gold/crypto/tse segments (All · Currency · Gold · Crypto · Stocks · Manual), wrapping on narrow viewports"
affects: [09-08]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Generic renderRow branch (Phase-8 seam): gold/crypto/tse append to the currency-style row with no re-layout — only the primary label and the quantity line differ by kind"
    - "Client-side i18n label for gold/crypto (instrument.*/coin.* keyed off the catalog symbol) vs server-supplied company name for tse (display_name/resolved_name) — display_name is always a plain string, never an {en,fa} dict"
    - "plainDecimal: the ONE net-new numeral rule — natural-unit QUANTITIES render as a plain digit-localized decimal + unit token, never through formatMoney (which would round/truncate a crypto 8dp amount); only the default_currency VALUE uses formatMoney"
    - "MUI glyph export names verified in the running container before import (the -Outlined lesson)"

key-files:
  created:
    - frontend/src/features/assets/plainDecimal.ts
    - frontend/src/features/assets/plainDecimal.test.ts
  modified:
    - frontend/src/features/assets/AssetsPage.tsx
    - frontend/src/features/assets/AssetsPage.test.tsx

key-decisions:
  - "gold/crypto primary labels localize CLIENT-SIDE via GOLD_LABEL_KEYS/CRYPTO_LABEL_KEYS mapping the catalog symbol (gold18k/coin_emami/…, BTC/ETH/USDT) to the 09-02 instrument.*/coin.* i18n keys, falling back to display_name||symbol on an unknown symbol; tse uses display_name||resolved_name||name||symbol (the server Persian company name)"
  - "plainDecimal is string-only: trims trailing zeros (and a bare trailing dot), swaps the locale decimal separator (U+066B in fa), and digit-localizes via toPersianDigits — NEVER Number()/parseFloat (crypto 8dp preserved)"
  - "The crypto quantity ('{{amount}} {{symbol}}' via row.coinAmount) is rendered inside a single <bdi> so the Latin ticker never reorders the digit run in an RTL row (T-09-bidi)"
  - "row.coins / row.shares plural selection uses a STRING regex (isSingularQty) — no Number coercion in the money/quantity path"
  - "The kind badge label collides by design with the same-named filter segment (both 'Gold'/'Stocks'); tests assert getAllByText length 2 rather than a single match"

patterns-established:
  - "A new live-priced kind is now a ~5-line append: a KIND_LABEL_KEYS entry (or a server name), a kindBadge case + verified glyph, a filter segment, and (if a non-money unit) a secondaryLine branch — no re-layout"

requirements-completed: []

# Metrics
duration: ~20min
completed: 2026-07-18
---

# Phase 9 Plan 06: AssetsPage Gold/Crypto/TSE Rows Summary

**gold/crypto/tse holdings now render in the ONE unified AssetsPage list as currency-STYLE live-priced rows — neutral verified badges (Toll/CurrencyBitcoin/CandlestickChart), value via formatMoney + reused StalePriceBadge + cost-gated gain/loss + reversible Undo delete — with the phase's one net-new numeral rule (a plain digit-localized decimal + unit for the quantity, crypto 8dp never truncated) and three wrapping filter segments; the row label localizes gold/crypto client-side via the instrument.*/coin.* i18n keys and uses the server company name for tse.**

## Performance

- **Duration:** ~20 min
- **Tasks:** 2/2 complete
- **Tests:** full frontend suite 59 files / 464 tests passed (was 58/453 at 09-02 baseline for this surface); `tsc --noEmit` clean

## What Shipped

### Task 1 — kind badges + filter segments + currency-style renderRow branch (commit c9b5526)

- Verified the three MUI glyph export names live in the running container (`Toll.js`, `CurrencyBitcoin.js`, `CandlestickChart.js` all present) BEFORE importing them (the -Outlined lesson / UI-SPEC Note #7) — `CandlestickChart` used, no `ShowChart` fallback needed.
- `kindBadge`: three new neutral outlined chips — gold (`Toll`, «طلا»), crypto (`CurrencyBitcoin`, «رمزارز»), tse (`CandlestickChart`, «بورس»).
- `primaryLabel`: gold/crypto localize CLIENT-SIDE via `GOLD_LABEL_KEYS`/`CRYPTO_LABEL_KEYS` (catalog symbol → `instrument.*`/`coin.*` i18n key), falling back to `display_name || symbol`; tse uses `display_name || resolved_name || name || symbol` (the server Persian company name). `display_name` is always rendered as a plain string — never an `{en,fa}` object.
- `renderRow`: the existing `kind==="manual"` accordion branch is untouched; gold/crypto/tse fall through to the SAME currency-style Paper row (value + reused `StalePriceBadge` + gain/loss + Edit/Delete cluster reused verbatim).
- `KIND_FILTERS` → `["all","currency","gold","crypto","tse","manual"]`; the `ToggleButtonGroup` gains `sx={{ flexWrap: "wrap" }}` so six segments wrap on narrow viewports.

### Task 2 — plainDecimal formatter + secondaryLine quantity line (commit 0f30898)

- `plainDecimal.ts`: `plainDecimal(raw: string | null, locale: string)` — trims trailing zeros (and a bare trailing dot), swaps the locale decimal separator (U+066B in fa), digit-localizes via `toPersianDigits` in fa; STRING-ONLY (no `Number()`/`parseFloat`), so a crypto 8-dp amount keeps every significant digit. Returns `""` for null.
- `secondaryLine` (now returns `ReactNode`): for gold/crypto/tse it builds the quantity fragment from `plainDecimal(asset.quantity, locale)` + the kind's unit token — gold `unit==="gram"`→`row.grams`, gold `unit==="coin"`→`row.coins` (string-plural), crypto→`row.coinAmount` (`{amount, symbol}`, whole run `<bdi>`-isolated), tse→`row.shares` (string-plural). The currency branch stays on `formatMoney` (unchanged); the value figure (`valueText`) stays `formatMoney` — the quantity line NEVER uses formatMoney.

## Must-Have Truths — Verified

- gold/crypto/tse render as currency-STYLE Paper rows (not the accordion), each with a distinct neutral kind badge + verified glyph + label — ✓ (tests + greps: glyphs 7, kind.* keys 3)
- The one net-new numeral rule: quantity is a plain digit-localized decimal + unit token, NOT formatMoney, crypto 8dp preserved — ✓ (`plainDecimal.test.ts`: `0.12345678` preserved, `0.50000000`→`0.5`; AssetsPage test: `0.5 BTC` rendered while value uses formatMoney; string-only gate `parseFloat|Number(`=0)
- Row label: gold/crypto client-side i18n (`instrument.*`/`coin.*`), tse server company name, never an `{en,fa}` object — ✓ (tests assert the localized label renders and a DISTINCT server fallback does NOT)
- Kind filter gains gold/crypto/tse segments, wrapping — ✓ (test narrows the query to each new kind)
- No net-worth aggregation / total / chart / per-source health surface introduced — ✓ (boundary respected)

## Deviations from Plan

**1. [Rule 1 - grep hygiene] Reworded a `plainDecimal.ts` comment**
- **Found during:** Task 2 acceptance-grep check
- **Issue:** The `grep -Ec 'parseFloat|Number\(' plainDecimal.ts == 0` string-only gate counted the literal word "parseFloat" in a doc comment ("never coerces to a JS Number/parseFloat"), returning 1.
- **Fix:** Reworded the comment to "never coerces the value to a JS float" so the gate counts only real code. Zero behavior change (same grep-from-prose hygiene class as Phases 3/6/7/08-*/09-04).
- **Files modified:** frontend/src/features/assets/plainDecimal.ts
- **Commit:** 0f30898

**2. [Rule 3 - test robustness] Badge/filter label collision**
- **Found during:** Task 1 test authoring
- **Issue:** The kind badge and the same-named filter segment both render the identical word ("Gold"/"Stocks"), so `getByText(/^Gold$/)` matched two elements and threw.
- **Fix:** Asserted `getAllByText(...).toHaveLength(2)` (filter segment + row badge) — proving the badge was added. Test-only; no product change.
- **Files modified:** frontend/src/features/assets/AssetsPage.test.tsx
- **Commit:** c9b5526

**Note on a flaky full-suite run:** one full-suite invocation reported a single unrelated failure (463/464) that did not reproduce on two subsequent runs (464/464, then 464/464); all assets tests pass deterministically. The flake is pre-existing and unrelated to this plan's assets-only changes.

## Requirements

ASSET-01/03/04 stay Pending — project precedent flips the phase-level ASSET requirements Complete only after the 09-08 live E2E. No requirement checkboxes flipped by this plan.

## Self-Check: PASSED

- FOUND: frontend/src/features/assets/plainDecimal.ts
- FOUND: frontend/src/features/assets/plainDecimal.test.ts
- FOUND (modified): frontend/src/features/assets/AssetsPage.tsx
- FOUND (modified): frontend/src/features/assets/AssetsPage.test.tsx
- FOUND: commit c9b5526 (Task 1)
- FOUND: commit 0f30898 (Task 2)
