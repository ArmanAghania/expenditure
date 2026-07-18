---
status: partial
phase: 10-net-worth-valuation-data-export
source: [10-VERIFICATION.md]
started: 2026-07-18
updated: 2026-07-18
---

## Current Test

[awaiting human testing]

## Tests

Phase 10 passed all automated verification (backend 551, frontend 492, `tsc` clean, two-user isolation across all three reporting endpoints, all code-review fixes confirmed). These three items are visual/browser/external-app confirmations that automated tests cannot cover:

### 1. Live trend chart appearance across ranges
expected: On `/net-worth`, the trend `LineChart` renders correctly across the range toggle — the pre-"exact from {date}" region is a dashed, half-opacity segment with a vertical boundary line + caption; a y=0 reference line is present and a negative net worth dips below it (not clamped); the frame mirrors correctly in RTL (fa) with Persian-digit + Jalali axis labels.
result: [pending]

### 2. Real ZIP download + open in Excel/LibreOffice
expected: The Export button downloads a `.zip`; it contains accounts/transactions/cheques/assets CSVs; opened in Excel/LibreOffice, Persian text renders correctly (UTF-8 BOM), both Gregorian and Jalali date columns are present, and a free-text cell beginning with `=`/`+`/`-`/`@` is shown literally (formula-injection neutralized), not executed.
result: [pending]

### 3. Non-IRR never-blank degrade path (browser)
expected: For a user whose `default_currency` is non-IRR when an FX pivot rate is missing/stale, the Net Worth page renders a neutral em-dash placeholder (and/or the aggregate stale badge) — it never white-screens/crashes, and the total is never silently zeroed.
result: [pending]

## Summary

total: 3
passed: 0
issues: 0
pending: 3
skipped: 0
blocked: 0

## Gaps
