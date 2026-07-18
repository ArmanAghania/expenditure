# Phase 11: Goals & Spend Prediction - Context

**Gathered:** 2026-07-18
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 11 delivers **savings goals** tied to real balances (GOAL-01/02/03) and a forward-looking **next-month per-category spend prediction** with predicted-vs-actual (PRED-01/02). It builds on Phase-10 (net-worth/balance conversion), Phase-8/9 (asset valuation + stale), Phase-6 (recurring schedule), and Phase-4 (spend-by-category reporting).

**In scope (GOAL-01/02/03, PRED-01/02):**
- A savings Goal (target amount + deadline, in default_currency) linked to one-or-more accounts/assets, with auto-derived progress.
- A per-category next-month spend prediction (rolling-average variable spend + scheduled recurring), computed into an immutable monthly snapshot.
- A predicted-vs-actual view per category for the current month.

**Out of scope (later / deferred):**
- Seasonality-aware forecasting (v2 — the averaging step must be structured so a statistical model can replace it later).
- Projected-completion-date / on-track-behind pace from contribution velocity (v2 — REFINE-03).
- Gamification (Phase 12); goal-reached notifications (not required — note only).
</domain>

<decisions>
## Implementation Decisions

### Goal progress semantics (Fork 1)
- **D-01:** Progress = **current linked balance ÷ target**, both in **default_currency** — "reach this balance by this date". The absolute linked balance IS the progress (funds already present when the goal is created count immediately). Target + deadline are stored in default_currency. UI shows a **raw progress %** + the **neutral deadline** — NO on-track/behind pace or projected completion (that's v2 / REFINE-03). No starting-balance snapshot needed.

### Goal linkage mechanics (Fork 4)
- **D-02:** A `Goal` links to **many** accounts and/or assets (M2M). Progress denominator is the target; numerator = **sum of each linked account balance + asset value, each converted to default_currency**, reusing the Phase-10 conversion + `apps/assets/valuation.py` (`value_irr`/`pivot_irr_to`) — the SAME leg functions the net-worth aggregator uses. If a linked asset's price is **stale** (Phase-9), surface the stale indicator on the goal (the value still counts, last-known — never blanked). The **same account/asset MAY be linked to multiple goals** (overlap allowed — no exclusivity constraint).

### Prediction method (Fork 2)
- **D-03:** `predicted[category] = rolling_avg( last 3 months of NON-recurring transactions in that category ) + Σ( scheduled recurring amounts due next month in that category )`. Recurring is **excluded from the average** and counted exactly once from the **authoritative Phase-6 schedule** → structurally no double-count. A transaction is "recurring-originated" iff it is the target of an `Occurrence.transaction` OneToOne back-link (confirmed present) — the split is exact, not heuristic. **Expense categories only** (income excluded from spend prediction). A category with < 3 months of history uses whatever months exist. Structure the averaging as a replaceable step (v2 seasonality).

### Predicted-vs-actual — cadence + comparison (Fork 3)
- **D-04:** A **monthly Celery beat task** writes an immutable per-category **`PredictionSnapshot`** for the coming month (snapshot-at-write — the locked forecast for month M; the project earmarks Celery for predictions). **PRED-02 compares the LOCKED prediction for month M against the actual spend accumulating in M** — a true "we predicted X, you've spent Y". The current-month view is per-category **predicted vs actual-so-far**. An on-demand recompute is NOT the source of truth for the comparison (the snapshot is). External/heavy compute stays in Celery, never the request path.

### Reused / locked (restated)
- **D-05:** Prediction v1 is rolling-average/trend + recurring-aware, **NOT seasonal** (PROJECT.md lock). Money = Decimal everywhere; conversion + per-category sums reuse Phase-4 (`transactions` grouped-by-category Sum, per-currency) + Phase-10 conversion. Owner-scoped end-to-end (goals, snapshots, prediction all `.for_user()`).
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Scope & requirements
- `.planning/ROADMAP.md` §"Phase 11" — goal + 5 success criteria; §"Phase 12" boundary.
- `.planning/REQUIREMENTS.md` — GOAL-01/02/03, PRED-01/02; v2 REFINE-03 (projected-completion — OUT).
- `.planning/PROJECT.md` §"Key Decisions" — the rolling-average-not-seasonal + goals-linked-to-balances locks.

### Code to reuse/extend (this repo)
- `backend/apps/accounting/viewsets.py` (≈line 130-144) — the per-currency, per-category `Sum("amount")` spend-by-category reporting aggregation (the base for the prediction's historical average and the actual-so-far figure).
- `backend/apps/recurring/models.py` — `RecurringItem` (schedule: amount, next_due_date, installment_count, category) + `Occurrence.transaction` (OneToOne back-link — the exact recurring-vs-variable discriminator for D-03).
- `backend/apps/reporting/services.py` + `backend/apps/assets/valuation.py` — the account-balance + asset-value legs (converted to default_currency, with `is_stale`) to reuse for goal progress (D-02).
- `backend/config/settings/base.py` `CELERY_BEAT_SCHEDULE` + an existing periodic task (Phase-8/9 `apps/assets/tasks.py`) — the monthly PredictionSnapshot beat task pattern.
- `backend/apps/users/models.py` `UserSettings.default_currency`; `apps/core` OwnedModel/`.for_user()`.
- `.planning/research/PITFALLS.md` — Pitfall 1 (Decimal), Pitfall 2 (snapshot-at-write — the PredictionSnapshot is immutable per month), Pitfall 7 (owner-scoping).
- Frontend: `formatMoney`, i18n namespaces, TanStack Query hooks, the AppBar/Router nav pattern, and whatever chart approach Phase-10 introduced (`@mui/x-charts`) for a predicted-vs-actual bar view.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **Recurring-vs-variable split is free:** `Occurrence.transaction` (OneToOne) identifies every recurring-originated transaction — the D-03 average excludes `transaction__occurrence__isnull=False` and adds the schedule.
- **Per-category spend Sum** already exists (Phase-4 reporting) — the historical average and actual-so-far reuse it.
- **Goal progress legs** = the same account-balance + asset-value (default_currency, stale-aware) functions the Phase-10 net-worth aggregator uses.
- **Celery beat + snapshot discipline** (Phase-8/9 append-only snapshots) — the PredictionSnapshot mirrors it.
- Frontend: `formatMoney`, i18n, query hooks, nav, `@mui/x-charts` (Phase-10) for the predicted-vs-actual bars.

### Established Patterns
- Snapshot-at-write-time — the monthly PredictionSnapshot is immutable (the locked forecast), matching the whole app.
- External/heavy compute only in Celery — the monthly prediction is a beat task, not request-path.
- Owner-scoped everything; Decimal money.

### Integration Points
- Likely a new `apps/goals` (Goal + M2M links + progress endpoint) and prediction lives in `apps/reporting` (or a new `apps/predictions`) — the PredictionSnapshot model + beat task + a predicted-vs-actual endpoint.
- New frontend Goals page + a Predictions/spend-forecast view + nav items (mirror the Assets/Net-Worth wiring).
</code_context>

<specifics>
## Specific Ideas
- The prediction's recurring/variable split must be EXACT (via `Occurrence.transaction`), not a heuristic — that's the whole point of "based on recent history AND known recurring items."
- The monthly snapshot is what makes PRED-02 honest: comparing a *locked* forecast to actuals, not a moving recompute.
- Goal progress is deliberately the simple absolute-balance-toward-target — pace/projection is explicitly deferred.
</specifics>

<deferred>
## Deferred Ideas
- Seasonality-aware / statistical forecasting → v2 (structure the averaging step to be swappable).
- Projected-completion-date / on-track-behind pace → v2 (REFINE-03).
- Envelope-style link exclusivity (one account per goal) → considered, rejected for v1 (overlap allowed).
- Goal-reached notifications (a NotificationEvent when progress hits 100%) → not required; note for a future polish phase.
- Gamification of goals/streaks → Phase 12.

*Discussion stayed within phase scope.*
</deferred>

---

*Phase: 11-goals-spend-prediction*
*Context gathered: 2026-07-18*
