# Phase 12: Gamification - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-18
**Phase:** 12-gamification
**Areas discussed:** "Under budget" meaning, Streak rules & pause, Where it surfaces, Badges vs points + triggers (all 4 selected)

---

## Area Selection

| Option | Description | Selected |
|--------|-------------|----------|
| "Under budget" meaning (GAME-02) | Define what "under budget" compares against (no user-set budget exists) | ✓ |
| Streak rules & pause (GAME-01/04) | Day anchor, back-dating, non-punitive pause mechanic | ✓ |
| Where it surfaces (GAME-01/03/04) | Page/widget/AppBar placement, opt-out, notification | ✓ |
| Badges vs points + triggers (GAME-02/03) | Reward model + engagement-badge families | ✓ |

**User's choice:** all four areas.

---

## "Under budget" meaning (GAME-02)

### Basis
| Option | Description | Selected |
|--------|-------------|----------|
| Phase-11 predicted spend | actual < predicted for the month (reuses PredictionSnapshot) | |
| Recent 3-month average | actual < rolling 3mo average | |
| Both / tiered | beat predicted = tier 1, beat both predicted & average = tier 2 | ✓ |

**User's choice:** Both / tiered.

### Award timing
| Option | Description | Selected |
|--------|-------------|----------|
| Month-end, per category | Evaluate each expense category vs its LOCKED snapshot at Jalali month close | ✓ |
| Month-end, one summary badge | One "disciplined month" badge if ≥ threshold categories finished under | |
| Live during the month | Real-time per-category status (can flip over → punitive) | |

**User's choice:** Month-end, per category.
**Notes:** Reuses the immutable monthly PredictionSnapshot; month-end avoids a "have then lose" mid-month flip (non-punitive).

---

## Streak rules & pause (GAME-01/04)

### Day anchor & back-dating
| Option | Description | Selected |
|--------|-------------|----------|
| Logging-action date | Day counts if a transaction was created that calendar day (created_at, Asia/Tehran); back-dating doesn't fill old days | ✓ |
| Transaction date | Day counts if a transaction is dated that day (gameable via bulk history entry) | |
| Action date + grace backfill | Action date, but next-day entry still counts yesterday | |

**User's choice:** Logging-action date.
**Notes:** Day boundary locked to Asia/Tehran (Claude's discretion, consistent with app). No streak-farming by bulk-entering history.

### Pause mechanic
| Option | Description | Selected |
|--------|-------------|----------|
| Freeze + keep longest | Current streak resets but longest-streak/total-days preserved & foregrounded; neutral "paused" copy | ✓ |
| Freeze tokens / grace days | A few auto-forgiven skip days per month | |
| Never breaks, only pauses | Counter never drops, just stops advancing (dishonest "consecutive") | |

**User's choice:** Freeze + keep longest.
**Notes:** No shame/red-broken-flame framing; honest "consecutive" meaning retained.

---

## Where it surfaces (GAME-01/03/04)

### Surface
| Option | Description | Selected |
|--------|-------------|----------|
| Dedicated page + Dashboard widget | /achievements page (nav item) + compact Dashboard card | ✓ |
| Dashboard widget only | One summary card, no page | |
| Dedicated page only | Everything on /achievements, nothing on Dashboard | |
| Page + AppBar streak chip | Page + persistent streak chip on every screen | |

**User's choice:** Dedicated page + Dashboard widget.

### Opt-out (GAME-04)
| Option | Description | Selected |
|--------|-------------|----------|
| Hide all surfaces, keep computing | Settings toggle (default ON) hides surfaces + notifications; keeps computing silently | ✓ |
| Hide AND stop computing | Off also stops tracking; re-enable starts fresh/backfills | |
| Per-surface toggles | Separate switches for page/widget/notifications | |

**User's choice:** Hide all surfaces, keep computing.

### Notification
| Option | Description | Selected |
|--------|-------------|----------|
| In-app only, subtle | Toast on earn + on /achievements; NO Phase-5 NotificationEvent | ✓ |
| Reuse Phase-5 pipeline (in-app channel) | Emit NotificationEvent so badges show in NotificationBell | |
| Silent — no notification | No toast, no bell; page/widget update only | |

**User's choice:** In-app only, subtle.
**Notes:** Email/Telegram stay reserved for financial reminders, not congratulatory noise.

---

## Badges vs points + triggers (GAME-02/03)

### Reward model
| Option | Description | Selected |
|--------|-------------|----------|
| Badges + simple points | Discrete badges + a cumulative points tally; no levels/economy | ✓ |
| Badges only | Named badges, no numeric score | |
| Badges + points + levels | Add tiers/levels unlocking as points accumulate | |

**User's choice:** Badges + simple points.

### Engagement-badge families (multi-select)
| Option | Description | Selected |
|--------|-------------|----------|
| Goal milestones | Goal reaches 100% / first goal created (reuses goal_progress) | ✓ |
| Feature-adoption breadth | First transaction / asset / cheque / export | ✓ |
| Volume milestones | Cumulative transaction counts (e.g. 50/250/1000) | ✓ |
| On-time obligations | Cheque cashed / installment paid on or before due date | ✓ |

**User's choice:** all four families (plus the already-decided streak-milestone and under-budget badges).

---

## Claude's Discretion
- Compute cadence & architecture (on-write vs nightly/monthly Celery beat; a new `apps/gamification` app with badge-definition/earned/streak/points models, owner-scoped, idempotent).
- Exact badge catalog values (streak/volume thresholds, points-per-event, names/icons/copy).
- Empty/first-run states for the page + widget.
- Idempotency/backfill of one-time & historical badges on first run.

## Deferred Ideas
- Levels / tiers / unlock economy (future polish if engagement fades).
- Social / competitive / shareable gamification (permanently out — single-user-private).
- User-set category budgets (a real budget feature; its own phase if ever wanted).
- Goal-reached NotificationEvent via email/Telegram (intentionally not built).
- Richer game narrative (Fortune-City-style artifact) — out of scope.
