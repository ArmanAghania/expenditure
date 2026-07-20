---
status: partial
phase: 16-forward-looking-screens
source: [16-VERIFICATION.md]
started: 2026-07-21T22:00:00Z
updated: 2026-07-21T22:00:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Real-browser visual pass of all 3 re-skinned screens (Goals, Spend forecast, Achievements) in LTR + RTL
expected: Almanac surfaces (`background.paper` + `leaf` hairline, no `grey.100`); Goals turq draw-on-load progress bar + "Reached" Stamp + a single aggregate money count-up hero; Spend forecast predicted/actual neutral with delta-only color, gold `border-top` total row, and the KEPT almanac-restyled `BarChart` shown alongside the table; Achievements gold-seal ring/glyph on EARNED badges only (no gold fill), neutral locked badges with `LockOutlined`, one streak-integer count-up; `prefers-reduced-motion` → final state on all; Persian digits + RTL-correct tabular figures.
why_human: Pixel / RTL-mirror / reduced-motion / Persian-tabular fidelity cannot be asserted in jsdom. Mirrors the human-UAT items opened by Phases 13–15.
result: [pending]

## Summary

total: 1
passed: 0
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps
