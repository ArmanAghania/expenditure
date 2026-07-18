---
status: partial
phase: 11-goals-spend-prediction
source: [11-VERIFICATION.md]
started: 2026-07-18
updated: 2026-07-18
---

## Current Test

[awaiting human testing]

## Tests

### 1. Live monthly prediction beat fires on schedule
expected: With the Docker stack up, the `build-prediction-snapshots` Celery beat entry is registered and, when it runs for the current Jalali period, it writes an immutable per-category `PredictionSnapshot` per user (owner-scoped). A second run for the same period does NOT overwrite the locked forecast. Visiting `/spend-forecast` then shows the locked predicted-vs-actual per expense category; the figure does not change on a later beat run within the same month.
result: [pending]
how: `docker compose exec celery-beat sh -c "celery -A config inspect scheduled"` (or check beat logs) to confirm the entry; then trigger the task once for the current period (`docker compose exec backend python manage.py shell -c "from apps.predictions.tasks import build_prediction_snapshots; build_prediction_snapshots()"`), load `/spend-forecast`, note a category's predicted value, run the task again, reload, and confirm the predicted value is unchanged.

### 2. Browser pass of /goals and /spend-forecast (RTL + Persian + visual semantics)
expected: In a real browser, both screens render correctly in English (LTR) and Persian (RTL, Jalali, Persian digits). On `/goals`: create a goal (target in default_currency + deadline picker + grouped Select-multiple accounts/assets), see the card with a determinate progress bar (fill clamped at 100% while the label shows the true % honestly, e.g. over-funded > 100%), the "{current} / {target}" figures via formatMoney, the reused StalePriceBadge beside the total when a linked asset is stale (total never blanked), a neutral deadline (no urgency styling), and the "{count} linked" line; delete a goal and Undo it via the Snackbar. On `/spend-forecast`: the predicted-vs-actual BarChart (predicted=neutral, actual=primary) with the per-category delta as the ONLY colored element (over = Attention red "+…over", under = Positive green "−…under", parity = neutral), value figures neutral; the empty state before the first beat ("No forecast yet").
result: [pending]
how: Log in, switch language EN↔FA (confirm RTL mirroring + Persian digits on every figure/date/%), exercise the create/edit/delete-with-Undo goal flow, and visually confirm the color/clamp/badge/delta semantics above on both screens.

## Summary

total: 2
passed: 0
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
