---
phase: 11-goals-spend-prediction
plan: 04
subsystem: predictions
tags: [django, decimal, jalali, multi-currency, celery-ready, prediction, occurrence, forecast]

# Dependency graph
requires:
  - phase: 11-01
    provides: apps.predictions app skeleton (registered in INSTALLED_APPS + beat entry) and the multicurrency_user/stale_priced_asset conftest fixtures
  - phase: 04-accounting
    provides: Transaction (signed-amount ledger), Category (category_type), per-category expense Sum pattern
  - phase: 06-recurring
    provides: Occurrence (materialized schedule, transaction OneToOne related_name="occurrence"), next_jalali_month cadence primitive
  - phase: 10-assets-valuation
    provides: currency_to_irr / pivot_irr_to conversion chain, FX_SLUG
provides:
  - PredictionSnapshot(OwnedModel) — immutable per-(owner, period, category) forecast row (UniqueConstraint uniq_prediction_period_category)
  - rolling_average(user, category, default_currency, months=3, today=None) — variable-only, exact split, multi-currency, sparse-safe
  - recurring_next_month(user, category, default_currency, today=None) — Σ scheduled recurring due next Jalali month
  - predict_category(...) — the D-03 composed forecast figure the 11-05 beat locks
affects: [11-05 prediction beat + snapshot writing, predictions views/serializers, SpendForecast UI]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Exact recurring/variable split via the reverse OneToOne related_name occurrence__isnull (never transaction__occurrence__isnull)"
    - "Per-currency legs converted to IRR then pivoted once to default_currency — never blend raw per-currency sums"
    - "Immutable snapshot expressed structurally as a UniqueConstraint the beat get_or_creates against"
    - "Rolling average as a single swappable function (v2 seasonality drop-in)"
    - "Injectable today= param for deterministic Jalali-window tests"

key-files:
  created:
    - backend/apps/predictions/models.py
    - backend/apps/predictions/migrations/0001_initial.py
    - backend/apps/predictions/services.py
    - backend/apps/predictions/tests/__init__.py
    - backend/apps/predictions/tests/_builders.py
    - backend/apps/predictions/tests/test_split.py
    - backend/apps/predictions/tests/test_predict.py
  modified:
    - backend/apps/predictions/admin.py

key-decisions:
  - "Rolling-average window = the `months` COMPLETE Jalali months preceding the current month (current partial month excluded — forecast is for next month from settled history)"
  - "Denominator = distinct Jalali months that ACTUALLY have variable history (min(months, available)); 0 history → Decimal(0), never ZeroDivisionError"
  - "Convert each per-currency leg to IRR then pivot the IRR total once to default_currency (linear, equivalent to per-leg pivot; single missing-rate degrade path)"
  - "Added optional today= param to both compute functions for deterministic tests (non-breaking; the 11-05 beat calls with the Tehran wall-clock default)"
  - "Added predict_category() convenience composing rolling_average + recurring_next_month for the 11-05 beat and the formula test"

patterns-established:
  - "occurrence__isnull=True is THE variable/recurring discriminator on a Transaction qs"
  - "Every .values().annotate(Sum) ends with an explicit .order_by() (Pitfall 1)"
  - "Jalali-aware test row builders place history by Jalali-month offset, never Gregorian delta"

requirements-completed: [PRED-01]

# Metrics
duration: ~18min
completed: 2026-07-18
---

# Phase 11 Plan 04: PredictionSnapshot + Compute Core Summary

**Immutable per-(owner, period, category) PredictionSnapshot plus the exact recurring/variable-split, multi-currency, sparse-history-safe rolling-average + next-month recurring compute services (PRED-01).**

## Performance

- **Duration:** ~18 min
- **Tasks:** 3
- **Files created:** 7 (+1 modified)

## Accomplishments
- `PredictionSnapshot(OwnedModel)` with the `uniq_prediction_period_category` UniqueConstraint — the immutability key the 11-05 beat will `get_or_create` against — migrated onto the live dev DB.
- `rolling_average` uses the correct reverse-OneToOne split (`occurrence__isnull=True`) so recurring-originated expenses are excluded — no double-count — with every per-currency leg converted to `default_currency` before summing and a divide-by-history-months guard.
- `recurring_next_month` sums the authoritative materialized `Occurrence` schedule over the next Jalali month via `next_jalali_month`, per-currency legs converted.
- Five green tests covering all three load-bearing traps: split (no double-count), formula (90 + 200 = 290), short-history (÷1 and 0-guard), expense-only, and multi-currency (2 + 3 = 5 USD).

## Task Commits

1. **Task 1: PredictionSnapshot model + migration** — `34303b6` (feat)
2. **Task 2: rolling_average + recurring_next_month services** — `48ec0de` (feat)
3. **Task 3: split/formula/short-history/expense-only/multicurrency tests** — `6c15265` (test)

## Files Created/Modified
- `backend/apps/predictions/models.py` — PredictionSnapshot append-only immutable snapshot + (owner, period, category) uniqueness key.
- `backend/apps/predictions/migrations/0001_initial.py` — generated, applied to the live dev DB.
- `backend/apps/predictions/admin.py` — OwnedModelAdmin registration with owner-scoped category dropdown.
- `backend/apps/predictions/services.py` — `rolling_average`, `recurring_next_month`, `predict_category` + Jalali-window/conversion helpers.
- `backend/apps/predictions/tests/_builders.py` — shared Jalali-aware row builders.
- `backend/apps/predictions/tests/test_split.py` — recurring-excluded-from-average proof.
- `backend/apps/predictions/tests/test_predict.py` — formula, short-history, expense-only, multicurrency.

## Decisions Made
See `key-decisions` frontmatter. Most load-bearing: the rolling-average window is the completed Jalali months preceding the current month, and per-currency legs are converted to IRR then pivoted once to `default_currency`.

## Deviations from Plan

None requiring auto-fix rules. Two additive, non-breaking extensions made for testability/reuse (documented as decisions, not deviations):
- Added an optional `today=` param to both compute functions (deterministic Jalali-window tests; the 11-05 beat uses the Tehran wall-clock default).
- Added a `predict_category()` convenience that composes the two legs (used by the formula test and available to the 11-05 beat).

A `tests/_builders.py` helper module was added beyond the plan's named test files to keep the two test modules DRY and Jalali-correct; it is test-only scaffolding.

## Threat Model Compliance
- **T-11-doublecount** (mitigate): `occurrence__isnull=True`; `test_split` asserts exclusion; grep gate confirms the wrong path is absent (0 occurrences).
- **T-11-blend** (mitigate): each leg → IRR → single pivot to default_currency; `test_prediction_multicurrency` (2 + 3 = 5 USD).
- **T-11-divzero** (mitigate): divide by distinct months with history, 0 → Decimal(0); `test_short_history`.
- **T-11-immutable** (mitigate): `uniq_prediction_period_category` UniqueConstraint present.

## Verification
- `docker compose exec -T backend pytest apps/predictions -x -q` → **5 passed**.
- `manage.py check` clean; `makemigrations --check --dry-run` → no changes.
- Grep gates: `occurrence__isnull=True` = 3 (≥1), `transaction__occurrence__isnull` = 0, `uniq_prediction_period_category` = 1.

## Next Phase Readiness
- 11-05 can now write immutable snapshots: iterate expense categories per user, call `predict_category(user, cat, default_currency)` and `PredictionSnapshot.objects.get_or_create(owner, period, category, defaults={predicted_amount, currency})`. Recurring next-month Occurrences must be materialized before the beat runs (A1) — run after `materialize_recurring_occurrences`.

## Self-Check: PASSED

All 7 created files present on disk; all 3 task commits (`34303b6`, `48ec0de`, `6c15265`) present in git history.

---
*Phase: 11-goals-spend-prediction*
*Completed: 2026-07-18*
