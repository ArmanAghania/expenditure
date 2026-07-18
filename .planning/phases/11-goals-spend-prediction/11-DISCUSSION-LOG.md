# Phase 11: Goals & Spend Prediction - Discussion Log

> **Audit trail only.** Not consumed by downstream agents — decisions live in CONTEXT.md.

**Date:** 2026-07-18
**Phase:** 11-goals-spend-prediction
**Areas discussed:** Goal progress semantics, Prediction method, Predicted-vs-actual cadence, Goal linkage mechanics (all four selected)

---

## Fork 1 — Goal progress semantics
| Option | Selected |
|--------|----------|
| Absolute balance toward target (raw %, neutral deadline, default_currency) | ✓ |
| Growth since goal creation (needs starting-balance snapshot) | |

→ D-01. Existing funds count immediately; pace/projection deferred (REFINE-03).

## Fork 2 — Prediction method
| Option | Selected |
|--------|----------|
| Split: rolling-avg of NON-recurring txns (3mo) + scheduled recurring | ✓ |
| Flat rolling average of everything | |
| Rolling avg + explicit recurring reconciliation | |

→ D-03. Recurring identified via `Occurrence.transaction` (exact, no double-count); expense categories only; sparse → whatever exists.

## Fork 3 — Predicted-vs-actual cadence
| Option | Selected |
|--------|----------|
| Monthly Celery PredictionSnapshot (locked forecast vs actual) | ✓ |
| On-demand only | |

→ D-04. Immutable per-category monthly snapshot; PRED-02 = locked-prediction-for-M vs actual-so-far.

## Fork 4 — Goal linkage mechanics
| Option | Selected |
|--------|----------|
| Sum links → default_currency, reuse stale, overlap OK | ✓ |
| Sum links + enforce exclusivity | |

→ D-02. M2M links; reuse Phase-10 conversion + Phase-8/9 valuation + stale; same account can back multiple goals.

---

## Deferred
Seasonality forecasting (v2), projected-completion pace (REFINE-03 v2), link exclusivity (rejected), goal-reached notifications (not required), gamification (Phase 12).
