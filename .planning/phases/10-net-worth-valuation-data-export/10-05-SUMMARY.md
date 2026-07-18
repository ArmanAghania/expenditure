---
phase: 10-net-worth-valuation-data-export
plan: 05
subsystem: api
tags: [django, drf, csv, zipfile, export, utf-8-sig, jalali, owner-scoping, isolation, tdd]

# Dependency graph
requires:
  - phase: 10-net-worth-valuation-data-export (10-03)
    provides: "apps/reporting app + NetWorthView + the literal reporting/ URL block; services.net_worth (owner-scoped aggregator)"
  - phase: 10-net-worth-valuation-data-export (10-04)
    provides: "TrendView + services.reconstruct_trend at reporting/net-worth/trend/"
  - phase: 10-net-worth-valuation-data-export (10-01)
    provides: "apps/assets/valuation.value_irr / pivot_irr_to / money_str (the shared value + IRR-pivot + plain-decimal code path)"
provides:
  - "apps/reporting/export.py — build_export_zip(user, locale) -> bytes: an in-memory ZIP_DEFLATED of exactly four owner-scoped CSVs (accounts/transactions/cheques/assets), each utf-8-sig (BOM), dual Gregorian+Jalali date columns, raw str(Decimal) money, per-locale headers, hardcoded member-name constants (no path traversal)"
  - "ExportView — IsAuthenticated APIView at /api/reporting/export/ returning HttpResponse(application/zip) with a Content-Disposition attachment (EXPORT-01, D-08)"
  - "apps/reporting/tests/test_isolation.py — the two-user isolation suite across ALL THREE reporting endpoints (net-worth, trend, export)"
affects: []

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Synchronous in-memory export (D-08): io.BytesIO + zipfile.ZIP_DEFLATED; per-CSV StringIO+csv.writer encoded utf-8-sig so the UTF-8 BOM renders Persian in Excel — no Celery, no temp files, correct for one user's modest data"
    - "Hardcoded archive member-name constants (V12): the four .csv names are module constants passed to zipfile.writestr — never derived from user input (path-traversal control)"
    - "Explicit owner scoping in a non-ViewSet export: every entity read via .for_user(user) — the ZIP holds ONLY the requester's rows (Pitfall 7, a data-exfil vector)"
    - "Dual date columns at the boundary: every dated row carries BOTH date.isoformat() (Gregorian) and gregorian_to_jalali_str(date) (Jalali) — jdatetime only at the display boundary (Pitfall 4)"
    - "Raw str(Decimal) money on export: no thousands separators, no currency symbol (re-import round-trips exactly); derived asset values through money_str (the same plain-decimal discipline)"

key-files:
  created:
    - backend/apps/reporting/export.py
    - backend/apps/reporting/tests/test_export.py
    - backend/apps/reporting/tests/test_isolation.py
  modified:
    - backend/apps/reporting/views.py
    - backend/api/urls.py

key-decisions:
  - "Export is a plain django.http.HttpResponse (content_type=application/zip + Content-Disposition attachment), NOT a DRF Response — a browser file download, mirroring the RESEARCH guidance (no prior download precedent in the codebase)"
  - "Header language follows request.user.settings.locale (default fa); build_export_zip takes locale as a param so tests can request en/fa directly; an unknown locale falls back to en"
  - "account current_balance is recomputed in the export as opening_balance + Sum(txn.amount) (Decimal-only) rather than importing the serializer — the export is a standalone read path"
  - "asset value exported as BOTH value_irr (the raw IRR figure via valuation.value_irr) AND value (pivot_irr_to default_currency), both through money_str (degrade-to-blank on an unpriced read, never a crash)"
  - "EXPORT-01 (and, with the phase now fully shipped, NETW-01/NETW-02) flipped Complete in REQUIREMENTS.md — 10-05 is the phase's final plan; the export backend + the net-worth/trend features are all on screen (10-07) and owner-scoped end-to-end"

patterns-established:
  - "In-memory ZIP-of-CSVs export service (build_export_zip) — the reusable download-builder shape for any future bulk export"
  - "Two-user isolation suite decompressing ZIP members to prove no cross-tenant leak in the CSV text (not a substring search on the DEFLATE-compressed blob)"

requirements-completed: [EXPORT-01]

# Metrics
duration: ~25min
completed: 2026-07-18
---

# Phase 10 Plan 05: CSV/ZIP Data Export + Two-User Isolation Suite Summary

**EXPORT-01 (D-08): `build_export_zip(user, locale)` builds a synchronous, owner-scoped in-memory ZIP (`io.BytesIO` + `zipfile.ZIP_DEFLATED`) of EXACTLY four per-entity CSVs — `accounts.csv` / `transactions.csv` / `cheques.csv` / `assets.csv` — each encoded `utf-8-sig` so the UTF-8 BOM renders Persian in Excel, every dated row carrying BOTH a Gregorian ISO and a Jalali column (via `gregorian_to_jalali_str`), money as raw `str(Decimal)` (no separators/symbols), headers localized per `user.settings.locale` (en/fa, ZWNJ preserved), and the four archive member names HARDCODED as module constants (no path traversal, V12). Served by `ExportView` — an `IsAuthenticated` `APIView` at `/api/reporting/export/` returning a plain `HttpResponse(application/zip)` with a `Content-Disposition: attachment` filename. Plus the two-user isolation suite proving one user's data never leaks into another's total, trend series, or export ZIP across ALL THREE reporting endpoints.**

## Performance
- **Duration:** ~25 min
- **Completed:** 2026-07-18
- **Tasks:** 2 (Task 1 TDD RED→GREEN; Task 2 characterization suite)
- **Files modified:** 5 (3 created, 2 modified)

## Accomplishments
- `apps/reporting/export.py`: `build_export_zip(user, locale) -> bytes`. Module constants `ACCOUNTS_CSV`/`TRANSACTIONS_CSV`/`CHEQUES_CSV`/`ASSETS_CSV` + a per-locale `HEADERS = {"en": {...}, "fa": {...}}` dict (Persian preserves ZWNJ in بایگانی‌شده / تمام‌شده). Four `.for_user(user)`-scoped row builders; a `_csv_bytes` helper writing `StringIO`+`csv.writer` then `.encode("utf-8-sig")`; `zf.writestr(MEMBER_CONST, ...)` for each dataset (grep `writestr`=4).
- Columns: **accounts** (name, currency, opening_balance, current_balance = opening + Σtxn, is_archived, created_gregorian, created_jalali); **transactions** (date_gregorian, date_jalali, kind, account, category, income_source, amount, note); **cheques** (direction, counterparty, amount, currency, due_date_g/j, status, resolved_on_g/j — blank when null, bank_name, cheque_number); **assets** (kind, name, symbol, quantity, value_irr, value, cost_basis, cost_currency).
- `ExportView` (`views.py`): `IsAuthenticated`; reads `settings.locale` (default en), delegates to `build_export_zip`, returns `HttpResponse(data, content_type="application/zip")` with `Content-Disposition: attachment; filename="expenditure-export-<today>.zip"`.
- `api/urls.py`: imported `ExportView`; added the literal `path("reporting/export/", …)` in the literal-path block before `router.urls`, adjacent to net-worth / trend.
- `tests/test_isolation.py`: the full two-user suite across net-worth + trend + export.

## The ZIP-shape + BOM + dual-date + owner-scope + auth proof
- **ZIP shape / no traversal** — `test_zip_shape` unzips to exactly `{accounts,transactions,cheques,assets}.csv`; `test_no_path_traversal` asserts the four names are the module constants and contain no `/` or `..`.
- **BOM** — `test_utf8_bom_present`: every member starts with `b"\xef\xbb\xbf"` (utf-8-sig).
- **Dual dates** — `test_dual_date_columns`: the transactions header carries a gregorian AND a jalali column, and the row dated `2024-03-20` carries both `2024-03-20` and `1403-01-01`.
- **Raw money** — `test_raw_decimal_money`: the amount cell equals `str(txn.amount)` with no `,` separator.
- **Localized headers** — `test_localized_headers`: en vs fa header rows differ; en is all-ASCII, fa carries non-ASCII glyphs.
- **Owner scope** — `test_owner_scoped_zip` (service) + `test_endpoint_owner_scoped` (endpoint): bob's account name/values never appear in alice's export.
- **Auth + attachment** — `test_requires_auth` (unauth → 401/403); `test_authenticated_download` (200, `Content-Type: application/zip`, `Content-Disposition` attachment `.zip`, 4 members).
- **Two-user isolation (all three endpoints)** — `test_net_worth_owner_scoped` (alice total == "1000", bob's 5000/asset/cheque absent), `test_trend_owner_scoped` (every point == "1000"), `test_export_owner_scoped` (decompresses the ZIP members and asserts none of bob's four entity strings appear, alice's own does), `test_bob_data_does_not_affect_alice` (snapshots alice's total/trend/export, adds a fresh bob account+asset+cheque, re-asserts all three byte-for-byte unchanged), `test_shared_catalog_not_isolated` (the three endpoints still resolve 200).

## Task Commits
1. **Task 1 (RED): failing export ZIP proofs** — `1907dc6` (test)
2. **Task 1 (GREEN): export.py + ExportView + /api/reporting/export/** — `4c0ce90` (feat)
3. **Task 2: two-user isolation suite** — `bab2512` (test)

**Plan metadata:** this docs commit (SUMMARY + STATE + ROADMAP + REQUIREMENTS).

## Test results
- `pytest apps/reporting/tests/test_export.py` → **10 passed**.
- `pytest apps/reporting/tests/test_isolation.py` → **5 passed**.
- `pytest apps/reporting` → **37 passed** (11 net_worth + 11 trend + 10 export + 5 isolation).
- Full backend suite (`-p no:randomly`): **546 passed** (was 531 at 10-04 close; +15 exactly = 10 export + 5 isolation, no regressions).
- Acceptance greps all pass: `def build_export_zip`=1, `utf-8-sig`=3, `gregorian_to_jalali_str`=6, `for_user`=7, `writestr`=4, `application/zip`(views)=2, `reporting/export/`(urls)=1, isolation `net-worth|trend|export`=18, `def test_`(isolation)=5.

## Deviations from Plan
One benign, **test-only** auto-fix (no product-code change, in-scope):

**1. [Rule 1 - Bug] Isolation export assertion searched the compressed ZIP blob**
- **Found during:** Task 2 (`test_export_owner_scoped`)
- **Issue:** The first draft searched for `b"Alice Only Account"` in `resp.content` (the raw ZIP). A `ZIP_DEFLATE` archive is compressed, so a plain substring search is meaningless — it fails to find alice's own name AND could false-negative on bob's names (a silent isolation blind spot).
- **Fix:** Decompress the ZIP members with `zipfile` and search the decoded (`utf-8-sig`) CSV text instead.
- **Files modified:** backend/apps/reporting/tests/test_isolation.py
- **Committed in:** `bab2512`

No product-code deviations — `export.py` / `ExportView` / the route were implemented exactly as the plan specified.

## Threat Model Verification
- **T-10-export** (Info Disclosure — mitigate): every entity `.for_user(user)`; `test_owner_scoped_zip` + `test_endpoint_owner_scoped` + `test_export_owner_scoped` prove bob's rows are absent from alice's ZIP. ✓
- **T-10-auth** (Spoofing — mitigate): `ExportView.permission_classes=[IsAuthenticated]`; `test_requires_auth` → 401/403. ✓
- **T-10-traversal** (Tampering — mitigate): the four member names are hardcoded module constants passed to `writestr`; `test_no_path_traversal` asserts the constants + no `/`/`..`. ✓
- **T-10-tenant** (Info Disclosure — mitigate): the full two-user suite across net-worth + trend + export; `test_bob_data_does_not_affect_alice` proves bob's new data never changes any of alice's three surfaces. ✓
- **T-10-excelbom** (Correctness — mitigate): `utf-8-sig` per CSV; `test_utf8_bom_present` asserts the BOM. ✓
- **T-10-precision** (Integrity — mitigate): raw `str(Decimal)` money; `test_raw_decimal_money` asserts the raw cell, no separator. ✓

## User Setup Required
None — no external service configuration, no migration (reporting has no models).

## Next Phase Readiness
- Phase 10 is COMPLETE — all 8 plans across 4 waves shipped. The `/net-worth` screen (10-07) drives this export via the imperative `downloadExport()` helper (10-06); `/api/reporting/export/` now serves the real ZIP.
- No blockers.

## Self-Check: PASSED
- FOUND: backend/apps/reporting/export.py, tests/test_export.py, tests/test_isolation.py
- FOUND (modified): backend/apps/reporting/views.py (class ExportView), api/urls.py (reporting/export/)
- FOUND commits: 1907dc6, 4c0ce90, bab2512 (verified in git log)
- Confirmed: NO migration (reporting has no models); full backend suite 546 passed

---
*Phase: 10-net-worth-valuation-data-export*
*Completed: 2026-07-18*
