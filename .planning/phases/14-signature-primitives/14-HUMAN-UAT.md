---
status: partial
phase: 14-signature-primitives
source: [14-VERIFICATION.md]
started: 2026-07-20
updated: 2026-07-20
---

## Current Test

[awaiting human testing]

## Tests

### 1. `/dev/almanac` real-browser visual pass of the signature primitives (EN + FA/RTL)
expected: All 9 primitives + YearWheel + ink-line chart render correctly in a real browser — jsdom can't render SVG geometry, fonts, or motion, so this is the primitives' real visual proof. All 24 automated must-haves already pass (almanac 52/52, full FE 606/606, build exit 0).
steps:
  1. `docker compose exec frontend npm run dev` → open `http://localhost:<devport>/dev/almanac`.
  2. **YearWheel:** radial 12-spoke geometry; income petals outward (gold) + spending inward (turquoise); 4 season quadrants with upright بهار/تابستان/پاییز/زمستان labels; the current Jalali month lit brighter. Click **Show data table / نمایش جدول داده‌ها** → the 12-row {month, income, spend, net} table appears. Toggle Locale to FA → the wheel mirrors under RTL while digits/labels stay upright; the table figures are Persian-digit + tabular-aligned.
  3. **Ink-line chart:** ivory line stroke, `leaf` hairline horizontal grid, a single gold endpoint dot at the newest (rightmost) point.
  4. **StatFigure:** the hero demo counts up (~1.4s, no overshoot); the static demo does not animate. Both show correct `formatMoney` figures + Persian digits in FA.
  5. **LedgerTable:** gold `border-top` total row, `leaf` hairline rows, right-aligned tabular figures, mini-bars, and the empty/loading states with the bilingual copy.
  6. **Stamp / Masthead / DestructiveConfirmDialog:** Stamp is garnet + rotated; Masthead gold identity rule; the destructive dialog confirm is garnet.
  7. **Reduced motion:** flip the gallery's reduced-motion switch (or set OS `prefers-reduced-motion: reduce`) + Replay → StatFigure count-up, YearWheel petals, and LedgerTable row stagger all snap to final state, no animation; all figures still correct.
  8. Record the confirmed faces + the visual pass in notes (UIQA-01 re-verifies at milestone end).
result: [pending]

## Summary

total: 1
passed: 0
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps
