---
phase: 10-net-worth-valuation-data-export
verified: 2026-07-18T12:00:00Z
status: human_needed
score: 3/3 success criteria verified in code + suite; 8/8 plan must-have sets verified
re_verification: No — initial verification
requirements:
  NETW-01: satisfied
  NETW-02: satisfied
  EXPORT-01: satisfied
code_review_fixes:
  CR-01: confirmed_present  # wire types string|null; formatMoney em-dash guard; HeroTotal/isZeroAmount/renderRow null-safe
  WR-01: confirmed_present  # num() maps null->gap (not 0); tooltip noData guard
  WR-02: confirmed_present  # terminal cheque w/ null resolved_on reversed via status check (services.py:347)
  WR-03: confirmed_present  # Tehran cutoff clamp date__lte on txn + installment paid legs (services.py:133,152,210)
  WR-04: confirmed_present  # _csv_safe prefixes ' on =+-@/tab/CR free-text cells (export.py:91)
  IN-01: confirmed_present
  IN-02: confirmed_present
  IN-03: confirmed_present  # _tehran_today() in bounce/cancel
  IN-04: confirmed_present  # all-range floored to today-10y
  IN-05: confirmed_present  # Content-Disposition filename parse
suites:
  backend_phase10: 65 passed
  backend_full: 551 passed
  frontend_networth: 21 passed
human_verification:
  - test: "Open /net-worth in a browser as a real user with reconstructable trend data across a range with a mix of pre-/post-exact_from points; switch ranges (1m/3m/6m/1y/all)."
    expected: "Trend LineChart renders; pre-boundary segment is visually dashed + faded, exact segment solid; a vertical boundary line + 'Exact from {date}' caption; y=0 reference line makes a negative dip legible (not clamped); RTL locale mirrors the frame not the time order. Null-valued points render as a gap (no false crash-to-zero dip)."
    why_human: "Chart visual appearance (dashed/opacity/RTL mirroring/negative legibility) is inherently visual; jsdom unit tests assert data props but cannot confirm the rendered picture. Phase 10 shipped with NO dedicated live-browser E2E plan."
  - test: "Click Export on /net-worth and open the downloaded ZIP in Excel/LibreOffice (ideally Persian locale)."
    expected: "Browser downloads expenditure-export-<date>.zip; it contains accounts/transactions/cheques/assets CSVs; Persian text renders correctly (BOM); an account/asset named e.g. =HYPERLINK(...) opens as literal text (leading ' from _csv_safe), NOT an evaluated formula; negative money values round-trip."
    why_human: "Real browser Blob download + spreadsheet-app formula-evaluation behavior is an external-application integration that cannot be exercised from the automated suite; the injection guard is unit-tested at the byte level only."
  - test: "As a non-IRR default-currency user on a fresh deploy where the freemarket_fx catalog has never fetched that currency, open /net-worth."
    expected: "Page renders with a neutral em-dash placeholder for the total and any unconvertible breakdown row (never a white-screen crash); StalePriceBadge signals the degraded state. (This is the CR-01 never-crash contract — unit-locked, worth one live confirmation.)"
    why_human: "The empty-catalog degrade path is environment/data-state dependent; confirming the live screen never blanks/crashes for a real non-IRR account complements the unit test."
---

# Phase 10: Net Worth, Valuation & Data Export — Verification Report

**Phase Goal:** Users get the unified, trustworthy net-worth picture (total in default currency + historical trend) and can export their data to CSV.
**Verified:** 2026-07-18
**Status:** human_needed (automated verification fully passed; 3 visual/browser UAT items flagged because Phase 10 shipped with no dedicated live-browser E2E)
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| SC1 | View total net worth across accounts + assets, converted to default currency | VERIFIED (code+suite) | `net_worth(user, as_of)` (services.py:118) sums accounts (opening+Σtxn per ccy w/ explicit order_by), price+manual assets via `valuation.value_irr`, pending recv−issued cheques, outstanding installment debt; every leg `.for_user` (19 occurrences), each pivoted IRR→default via `pivot_irr_to`; total never blanked (money_str degrade→null, frontend em-dash). `NetWorthView` @ `reporting/net-worth/`. HeroTotal neutral≥0 / error.main<0. 65 phase tests + 551 full backend green. |
| SC2 | View historical net-worth trend over time | VERIFIED (code+suite) | `reconstruct_trend(user, range)` (services.py:296) replays append-only logs w/ rate-as-of-date via `_Walk` pointer (no per-date query, byte-stable); range whitelist {1m,3m,6m,1y,all}, unknown→400 (views.py:44-49); `exact_from` boundary + `approximate` flag per point; Trend.tsx LineChart w/ dashed pre-boundary segment, y=0 + boundary ChartsReferenceLine, null→gap. |
| SC3 | Export accounts/transactions/cheques/assets to CSV | VERIFIED (code+suite) | `build_export_zip` (export.py:194) → BytesIO ZIP_DEFLATED of exactly 4 utf-8-sig (BOM) CSVs, dual Gregorian+Jalali date cols, localized headers, `.for_user` per entity, hardcoded member names; `ExportView` IsAuthenticated → HttpResponse application/zip attachment w/ dated Content-Disposition. |

**Score:** 3/3 success criteria verified in code + automated suite.

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `backend/apps/assets/valuation.py` | VERIFIED | value_irr/pivot_irr_to/rate_as_of (fetched_at__date__lte)/quantity_as_of/money_str extracted, as_of-parameterized, wired into AssetSerializer (parity tests green). |
| `backend/apps/assets/models.py` AssetQuantitySnapshot | VERIFIED | append-only OwnedModel (models.py:162); migration 0003 add+backfill present. |
| `backend/apps/cheques/models.py` resolved_on | VERIFIED | nullable db_index DateField; set in cash service + bounce/cancel via _tehran_today(); migration 0002 backfill present. |
| `backend/apps/reporting/services.py` | VERIFIED | net_worth + reconstruct_trend, 19× for_user, Tehran cutoff clamp, terminal-cheque status reversal. |
| `backend/apps/reporting/views.py` | VERIFIED | NetWorthView/TrendView/ExportView all IsAuthenticated, range whitelist 400. |
| `backend/apps/reporting/export.py` | VERIFIED | 4-CSV ZIP, BOM, _csv_safe injection guard. |
| `frontend/src/lib/api/useNetWorth.ts` | VERIFIED | string\|null typed hooks + imperative downloadExport (blob), CD filename parse. |
| `frontend/src/features/networth/*` | VERIFIED | NetWorthPage/HeroTotal/ExportButton/Trend/CompositionBreakdown all present, null-safe, wired. |
| i18n networth (en/fa) + registration | VERIFIED | both json present; registered in i18n/index.ts resources + ns array. |

### Key Link Verification

| From | To | Status | Details |
|------|-----|--------|---------|
| AssetSerializer | valuation.py | WIRED | delegates with as_of=None. |
| net_worth/trend | .for_user(user) | WIRED | 19 for_user calls; snapshot subqueries FK-scoped + defense-in-depth for_user (IN-02). |
| api/urls.py | 3 reporting views | WIRED | literal paths before router.urls. |
| useNetWorth.ts | /api/reporting/{net-worth,trend,export} | WIRED | apiFetch, strings on wire. |
| Router.tsx + AppBar.tsx | NetWorthPage | WIRED | ProtectedRoute /net-worth + nav MenuItem. |
| Trend.tsx | useNetWorthTrendQuery + strokeDasharray split | WIRED | LineChart, boundary split, primary stroke. |
| ExportButton.tsx | downloadExport | WIRED | imperative Blob download + loading + snackbar. |

### Code-Review Fix Confirmation (10-REVIEW.md — all "fixed")

| ID | Sev | Landed in code? | Evidence |
|----|-----|-----------------|----------|
| CR-01 | Critical | YES | wire types string\|null (useNetWorth.ts:21,33,47); formatMoney null→"—" (formatMoney.ts:123,130); HeroTotal null-safe sign+display; isZeroAmount null-guarded (NetWorthPage.ts:24). Never-crash contract held. |
| WR-01 | Warning | YES | num() maps null/""→null gap (Trend.tsx:71); tooltip noData guard. |
| WR-02 | Warning | YES | terminal cheque w/ null resolved_on reversed via status (services.py:347). |
| WR-03 | Warning | YES | Tehran cutoff clamp on txn + installment paid legs (services.py:133,152,210) → hero==trend last point. |
| WR-04 | Warning | YES | _csv_safe prefixes ' on =+-@/tab/CR free-text (export.py:91,127+). |
| IN-01..05 | Info | YES | unused imports dropped; subquery for_user; Tehran resolved_on; all-range 10y floor; CD filename parse. |

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|-------------|--------|----------|
| NETW-01 | 10-03/10-07 | SATISFIED | net_worth aggregator + NetWorthPage/HeroTotal; REQUIREMENTS.md marked Complete. |
| NETW-02 | 10-04/10-07 | SATISFIED | reconstruct_trend + Trend LineChart; marked Complete. |
| EXPORT-01 | 10-05/10-07 | SATISFIED | build_export_zip + ExportButton; marked Complete. |

No orphaned requirements for Phase 10.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Phase-10 backend suite | pytest apps/reporting apps/assets/.../test_valuation_module.py apps/cheques/.../test_resolved_on.py | 65 passed | PASS |
| Full backend suite (regression) | pytest -q | 551 passed | PASS |
| Frontend networth suite | vitest run src/features/networth src/lib/api/useNetWorth | 21 passed (4 files) | PASS |

### Phase 10/11 Boundary

Held: no Celery/delay/apply_async in reporting (export synchronous HttpResponse); no NetWorthSnapshot write-time source-of-truth (trend reconstructed from append-only logs). Only doc-comment references present. Security invariant confirmed: two-user isolation test (test_isolation.py, 5 tests) covers net-worth + trend + export.

### Anti-Patterns Found

None blocking. All grep-flagged null/empty returns are the intentional degrade-to-null contract (money_str) that flows to a rendered em-dash placeholder, not stubs.

### Human Verification Required

3 items (see frontend), all visual/browser/external-app in nature: (1) live trend chart appearance across ranges incl. dashed approximate segment + RTL + negative legibility; (2) real browser ZIP download + Excel/LibreOffice open incl. formula-injection literalization; (3) non-IRR fresh-deploy never-blank confirmation. Automated correctness contracts (hero==trend, byte-stability, isolation, injection, never-crash) are all unit-locked and green — these UAT items are the visual/browser layer Phase 10 left without E2E coverage.

### Gaps Summary

No functional gaps. Every plan must-have, all 3 success criteria, all 3 requirements, and all 10 code-review fixes are present and substantiated by passing tests (551 backend + 21 frontend networth). Status is human_needed solely because the chart-heavy net-worth screen and the browser ZIP download shipped without a dedicated live-browser E2E plan; the flagged items are visual/external-app behaviors not fully verifiable programmatically.

---

_Verified: 2026-07-18_
_Verifier: Claude (gsd-verifier)_
