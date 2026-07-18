---
phase: 09-live-market-pricing-gold-crypto-tse
plan: 07
subsystem: ui
tags: [react, mui, react-hook-form, i18n, react-query, assets, tse, ticker-resolve]

# Dependency graph
requires:
  - phase: 09-02
    provides: useResolveTicker hook + AssetKind (gold/crypto/tse) + display metadata + Phase-9 assets i18n keys
  - phase: 09-04
    provides: the LOCAL GET /api/assets/tse/resolve @action the resolve affordance calls (never TSETMC in the request path)
  - phase: 09-06
    provides: the AssetsPage live-priced rows + Edit button that opens this dialog for gold/crypto/tse
provides:
  - AddAssetDialog grouped-Select kind toggle (Live-priced / Manual, 7 kinds)
  - gold branch (curated instrument Select + unit adornment) + crypto branch (curated coin Select + symbol adornment)
  - بورس branch with an inline debounced ticker-resolve affordance (checking / valid+company / not-found) gating the primary action
  - the create/update payloads for gold/crypto/tse holdings (tse stores the resolved insCode in symbol, the Persian ticker in name)
affects: [09-08]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Grouped MUI Select (ListSubheader groups) as the kind selector when >4 kinds don't fit as xs toggles"
    - "Inline debounced resolve affordance: a ResolveState discriminated union driving an end-adornment + helperText, gating the primary action"
    - "Plain unsigned up-to-8dp quantity validity (plainAmountState) for natural-unit holdings — never a currency-pattern clamp"

key-files:
  created: []
  modified:
    - frontend/src/features/assets/AddAssetDialog.tsx
    - frontend/src/features/assets/AddAssetDialog.test.tsx
    - frontend/src/i18n/locales/en/assets.json
    - frontend/src/i18n/locales/fa/assets.json

key-decisions:
  - "Kind selector promoted from a 4-segment ToggleButtonGroup to a grouped Select (UI-SPEC §2a) — seven kinds don't fit as toggles in maxWidth=xs"
  - "The بورس primary action is gated on resolveState.valid AND a valid quantity — an unresolved/stale ticker can never create an insCode-less tse holding (T-09-resolve)"
  - "gold/crypto/tse quantities use a plain up-to-8dp string validity, not a currency pattern, so a crypto 8-dp amount is never clamped (T-09-precision)"
  - "Not-found is a neutral MUI field error/helperText, never a red banner (color=error absent, T-09-color)"

patterns-established:
  - "Pattern 1: grouped-Select kind toggle with ListSubheader group headers, disabled in edit mode"
  - "Pattern 2: inline debounced ticker-resolve affordance (checking/valid+company/not-found) that gates a primary action and stores the resolved machine id"

requirements-completed: []  # ASSET-01/03/04 stay Pending until the 09-08 live E2E (project precedent)

# Metrics
duration: 35min
completed: 2026-07-18
---

# Phase 9 Plan 07: AddAssetDialog gold/crypto/بورس branches + ticker-resolve Summary

**Extended the type-adaptive AddAssetDialog with a grouped-Select kind toggle and three new branches — a curated gold instrument picker, a curated crypto coin picker, and a بورس Persian-ticker field whose inline debounced resolve affordance (checking / valid+company-name / not-found) gates the primary action and stores the resolved TSETMC insCode.**

## Performance

- **Duration:** ~35 min
- **Started:** 2026-07-18T06:00:00Z
- **Completed:** 2026-07-18T06:35:00Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- Promoted the kind selector from the Phase-8 4-segment `ToggleButtonGroup` to a grouped MUI `Select` (Live-priced: Currency/Gold/Crypto/Stocks · Manual: Real estate/Vehicle/Other), still disabled in edit mode (UI-SPEC §2a); fixed `subtypeToChoice` to map gold/crypto/tse assets to their own kind (was mis-mapping to "other").
- Gold branch: a curated 5-instrument `Select` (`GOLD_OPTIONS` mirroring backend `instruments.py`) + a quantity field with the instrument's UNIT adornment (g/coin, not a currency code). Crypto branch: a curated 3-coin `Select` + quantity with the coin SYMBOL `<bdi>` adornment; an 8-dp amount is accepted (never clamped).
- بورس branch: a Persian-text ticker field (native RTL, NOT `dir="ltr"`) with an inline debounced (400ms) resolve affordance driving `useResolveTicker` against the LOCAL resolve endpoint — three inline states (CircularProgress + «در حال بررسی…» / neutral CheckCircleOutlined + company name / neutral field error + «نمادی با این عنوان یافت نشد.») — that GATES the primary until resolved-valid + quantity-valid; onSubmit posts the resolved insCode in `symbol` and the Persian ticker in `name`.
- Added the shared cost-basis/cost-currency block for all live-priced kinds and the i18n keys (`field.kind`, `kindGroup.livePriced`/`manual`, `unit.gram`/`coin`/`shares`) in both locales.

## Task Commits

1. **Task 1: grouped-Select kind toggle + gold + crypto branches** — `ae105cc` (feat)
2. **Task 2: بورس branch — inline ticker-resolve gating the primary** — `2ea45fd` (feat)

**Plan metadata:** this commit (docs: complete plan)

## Files Created/Modified
- `frontend/src/features/assets/AddAssetDialog.tsx` — grouped-Select kind toggle + gold/crypto/tse branches + the inline ticker-resolve affordance + create/update cases
- `frontend/src/features/assets/AddAssetDialog.test.tsx` — grouped-Select selection helper + gold/crypto/tse branch + three resolve-state tests
- `frontend/src/i18n/locales/en/assets.json` — `field.kind`, `kindGroup`, `unit` keys
- `frontend/src/i18n/locales/fa/assets.json` — same keys (FA)

## Decisions Made
- Grouped `Select` over a wrapping `ToggleButtonGroup` for the kind selector (UI-SPEC §2a recommendation; cleaner in `xs`).
- `plainAmountState` (up-to-8dp, string-only) for gold/crypto/tse quantities so natural-unit amounts are never clamped by a currency pattern.
- Edit-mode seeds `resolveState` valid from the existing tse asset (insCode + company name) so an edit doesn't re-fire a request-path resolve or block submit.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing UI affordance] Associated labels on the gold/coin branch Selects**
- **Found during:** Task 1 (branch tests)
- **Issue:** The Phase-8 branch `Select`s render as `role="combobox"` with no accessible name (the visible label is a detached `Typography`), so neither a screen reader nor a test can address them by name.
- **Fix:** Gave each branch `Select` a `labelId` pointing at its `Typography` (accessible name via `aria-labelledby`).
- **Files modified:** frontend/src/features/assets/AddAssetDialog.tsx
- **Verification:** `getByRole("combobox", { name: /gold type|coin/i })` resolves; tests green.
- **Committed in:** ae105cc (Task 1 commit)

**2. [Rule 3 - Test convention] Disabled-in-edit assertion for a Select**
- **Found during:** Task 1 (edit-mode test)
- **Issue:** The kind selector is now a `Select`, not a `ToggleButton` — a disabled MUI Select exposes `aria-disabled="true"` rather than the `disabled` property.
- **Fix:** Switched the assertion to `toHaveAttribute("aria-disabled", "true")` (the established codebase convention, matching AddTransactionDialog).
- **Files modified:** frontend/src/features/assets/AddAssetDialog.test.tsx
- **Verification:** Test green.
- **Committed in:** ae105cc (Task 1 commit)

---

**Total deviations:** 2 auto-fixed (1 missing UI affordance, 1 test convention)
**Impact on plan:** Both minimal and necessary for accessibility/testability. No scope creep; no product-behavior change beyond adding accessible names.

## Issues Encountered
None — both tasks executed as written after the two deviations above.

## Threat surface scan
No new security-relevant surface. The dialog calls only the existing LOCAL 09-04 resolve endpoint (no external HTTP in the request path); the resolve gate (T-09-resolve), native-RTL ticker (T-09-bidi), plain 8-dp quantity (T-09-precision), neutral not-found error (T-09-color), and verified icon export (T-09-icon) mitigations from the plan's threat register are all implemented and test-pinned.

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- The full add/edit surface for gold/crypto/بورس holdings is complete; 09-08 can now create a real tse holding (resolving a live ticker to an insCode) as part of the live pricing-queue exercise and flip ASSET-01/03/04 Complete.
- Full frontend suite 59 files / 470 tests green; `tsc --noEmit` clean.

---
*Phase: 09-live-market-pricing-gold-crypto-tse*
*Completed: 2026-07-18*

## Self-Check: PASSED

All created/modified files exist on disk; all three commits (ae105cc, 2ea45fd, 000fabc) are present in git history.
