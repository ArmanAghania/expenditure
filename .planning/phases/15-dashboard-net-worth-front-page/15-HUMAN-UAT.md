---
status: partial
phase: 15-dashboard-net-worth-front-page
source: [15-VERIFICATION.md]
started: 2026-07-20
updated: 2026-07-20
---

## Current Test

[awaiting human testing]

## Tests

### 1. The merged almanac front page — real-browser visual pass (EN + FA/RTL)
expected: The flagship front page renders the full almanac composition with the now-LIVE YearWheel — jsdom can't render SVG geometry, fonts, or motion, so this is the front page's real visual proof. All 20 automated must-haves already pass (backend 623 incl. 7 endpoint tests, FE 653, build exit 0).
steps:
  1. Run the app (e.g. `docker compose exec frontend npm run dev`) and open `/` (the front page); also confirm `/net-worth` redirects to `/`.
  2. **Masthead + headline:** the identity masthead + gold rule; the net-worth headline figure is **neutral ivory** (a negative total goes garnet with a leading −), counts up once (~1.4s settle, no overshoot); `StalePriceBadge` shows when prices are stale; the drop-cap serif-italic lede reads correctly; 2–3 movers show with correct signs.
  3. **YearWheel (now LIVE):** with seeded data, the radial 12-month income(gold, outward)/spend(turquoise, inward) wheel matches its a11y table; season quadrants + lit current month; toggle Locale → FA mirrors under RTL, digits Persian + tabular. With a non-convertible/empty month, the section degrades to the a11y **table** (no broken wheel).
  4. **Composition ledger:** LedgerTable with the gold `border-top` total row + gold-assay on gold rows; hairline leaf rows; right-aligned tabular figures.
  5. **Ink-line trend:** ivory stroke + `leaf` hairline grid + a single gold endpoint dot at the newest point (guards gracefully with <2 points).
  6. **Due band:** upcoming/overdue items as garnet `Stamp` callouts (+ the preserved mark-cashed/mark-paid actions); "all caught up" when empty.
  7. **Pull-quote:** renders a genuine monthly insight (serif italic) OR is absent when there's no honest insight (never decoration).
  8. **Reduced motion:** with OS `prefers-reduced-motion: reduce`, the whole page renders in final state — no count-up, no petal draw, no stagger — same information statically.
  9. Confirm the whole page in both EN and FA/RTL; every figure Decimal-correct + Persian digits in FA.
result: [pending]

## Summary

total: 1
passed: 0
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps
