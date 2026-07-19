"""The badge catalog — a fixed CODE CONSTANT, never a DB table (Open-Q1).

`BADGES` maps every `badge_slug` (the contract shared between server-side awards
and the frontend i18n copy — the slug IS the `family.*` / `criteria.*` key in
12-UI-SPEC) to its `family`, snapshotted `points`, and (where the badge is a
threshold tier) the `threshold` that earns it. `threshold` is `None` for badges
that are not count/streak based (under-budget, goal, feature-adoption, on-time).

Being a code constant, this table has NO runtime/DB mutation surface: it is
code-reviewed and deploy-gated (threat T-12-catalog = accept). Every `EarnedBadge`
row snapshots `points` FROM here at award time, so re-pricing a badge later never
rewrites history.

Open-Q3 decision baked in: "first export" is DROPPED from the feature-adoption
family (ExportView persists no backfillable row — Pitfall 4). Feature adoption is
`feature_txn` / `feature_asset` / `feature_cheque` only, keeping the daily
reconcile the single award path. There is deliberately NO `feature_export` slug.
"""

BADGES = {
    "streak7":          {"family": "streak",       "points": 10,  "threshold": 7},
    "streak30":         {"family": "streak",       "points": 30,  "threshold": 30},
    "streak100":        {"family": "streak",       "points": 100, "threshold": 100},
    "under_budget_t1":  {"family": "under_budget", "points": 15,  "threshold": None},
    "under_budget_t2":  {"family": "under_budget", "points": 25,  "threshold": None},
    "goal_reached":     {"family": "goal",         "points": 50,  "threshold": None},
    "feature_txn":      {"family": "feature",      "points": 5,   "threshold": None},
    "feature_asset":    {"family": "feature",      "points": 5,   "threshold": None},
    "feature_cheque":   {"family": "feature",      "points": 5,   "threshold": None},
    "volume_50":        {"family": "volume",       "points": 10,  "threshold": 50},
    "volume_250":       {"family": "volume",       "points": 25,  "threshold": 250},
    "volume_1000":      {"family": "volume",       "points": 50,  "threshold": 1000},
    "on_time":          {"family": "on_time",      "points": 10,  "threshold": None},
}
