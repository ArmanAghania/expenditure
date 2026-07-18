# Phase 12: Gamification - Context

**Gathered:** 2026-07-18
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 12 delivers a **light, non-punitive, fully-optional feedback layer** on top of the real financial actions the app already records — the **final phase** of the milestone. Three mechanics, all tied strictly to events already in the data model:
- **GAME-01:** a daily **logging streak** (consecutive days the user actually logged a transaction).
- **GAME-02:** **budget-discipline badges/points** for keeping a category's actual spend under its forecast.
- **GAME-03:** **engagement badges** for real milestones (goals reached, feature adoption, volume, on-time obligations).
- **GAME-04:** every mechanic is **non-punitive** (streaks pause, never harshly reset) and **fully dismissible/optional**.

**In scope:** streak counter + badge catalog + a cumulative points tally, a dedicated `/achievements` page + a Dashboard widget, a Settings opt-out, and subtle in-app earn feedback — all self-referential (your own history), computed from existing Phase-4/6/11 data.

**Out of scope (locked, do NOT build):**
- **Social/competitive gamification** (leaderboards, friend comparisons, sharing) — conflicts with the single-user-first, private-by-default philosophy (REQUIREMENTS.md out-of-scope; research FEATURES.md).
- **A full game economy** (levels/tiers that unlock, spendable points, a Fortune-City-style city-builder) — over-engineering for a personal tool (research FEATURES.md §Gamification).
- **A new user-set "category budget" concept** — "under budget" reuses the Phase-11 prediction, it does NOT introduce budgets (that would be a new capability / its own phase).
- Rewarding app-opens or any reward disconnected from a real financial action (the research anti-pattern).

</domain>

<decisions>
## Implementation Decisions

### Budget-discipline basis & cadence (GAME-02) — Fork 1
- **D-01:** "Under budget" is **tiered** and reuses the Phase-11 locked monthly `PredictionSnapshot` — NO new budget concept. Evaluated at the **close of each Jalali month, per expense category**, against that category's LOCKED snapshot for the just-completed month: **tier 1** = actual < predicted; **tier 2** = actual < *both* predicted AND the category's 3-month average. A badge + points per qualifying category. Month-end (not live) evaluation is deliberate — it rides the immutable snapshot and avoids a "badge you have then lose" mid-month flip (which would be punitive, cutting against GAME-04).

### Streak rules & non-punitive pause (GAME-01/04) — Fork 2
- **D-02:** A streak day is anchored to the **logging-action date** — a day counts if the user **created a transaction on that calendar day** (keyed off `created_at`, in the **Asia/Tehran** day boundary, consistent with cheques/recurring/predictions "today"). **Back-dating does NOT retroactively fill old streak days** — bulk-entering history cannot farm a streak; the streak measures real consistency, not the transaction date.
- **D-03:** Missing a day is **non-punitive**: the **current** streak resets, but the app **preserves and foregrounds the longest streak / total-days-logged** so progress is never erased, with **neutral "streak paused — pick it back up" copy** (no red/broken-flame/shame framing). Honest ("consecutive" keeps meaning) and gentle. NO freeze tokens/grace days (rejected as extra accounting for a single-user tool).

### Surface, opt-out & notification (GAME-01/03/04) — Fork 3
- **D-04:** Gamification lives on a **dedicated `/achievements` page** (new nav item + route, `ProtectedRoute`, mirroring `/goals`/`/net-worth`) holding the full streak + badge gallery + points, **plus a compact Dashboard widget** showing the current streak + latest badge at a glance.
- **D-05:** GAME-04 opt-out = a **Settings toggle, default ON**; turning it OFF **hides all surfaces** (the `/achievements` nav item + Dashboard widget + earn toasts) but **keeps computing silently** in the background, so re-enabling later shows accurate, uninterrupted history (nothing lost). NOT per-surface toggles; NOT stop-computing.
- **D-06:** Earn feedback is **subtle & in-app only**: a lightweight toast/snackbar on earn + the item appearing on `/achievements`. It does **NOT** create a Phase-5 `NotificationEvent` — email/Telegram stay reserved for financial reminders (due cheques/bills), never congratulatory noise. (When the opt-out is OFF, the toast is suppressed too — D-05.)

### Reward model & engagement triggers (GAME-02/03) — Fork 4
- **D-07:** The model is **discrete named badges + a simple cumulative points tally** (each badge/qualifying event grants points; points are a monotonic "you've done a lot" number). **No levels, no unlock economy, no spendable points** — matches the GAME-02/03 "badges/points" wording without a game economy.
- **D-08:** Engagement-badge families in v1 (GAME-03), all mapped to **existing** events (there is no literal "reconcile accounts" feature — that ROADMAP example is satisfied by these real events instead):
  - **Streak milestones** (GAME-01 tie-in): badges at streak thresholds (e.g. 7 / 30 / 100 days).
  - **Under-budget** (GAME-02, per D-01): tier-1/tier-2 per-category month-end badges.
  - **Goal milestones**: a Phase-11 goal reaching 100% (and/or first goal created) — reuses `goals.services.goal_progress`.
  - **Feature-adoption breadth**: one-time badges for first transaction logged, first asset tracked, first cheque recorded, first data export.
  - **Volume milestones**: cumulative transaction-count badges (e.g. 50 / 250 / 1000 logged).
  - **On-time obligations**: cashing a cheque / paying a recurring installment on or before its due date (reuses Phase-6 cheque `resolved_on` / occurrence dates vs due date).

### Claude's Discretion (settle in research/planning)
- **Compute cadence & architecture:** whether streaks/points/one-time badges are evaluated **on transaction write** (immediate feedback) vs a **nightly Celery job**, and the **month-end under-budget** + streak-pause detection via a **monthly/daily Celery beat** (the project earmarks Celery for periodic compute; mirror the Phase-11 Jalali-period beat). A likely **new `apps/gamification`** app with models for badge **definitions** (a fixed catalog), **earned** records (owner-scoped, append-only/idempotent — never award the same badge twice), **streak state**, and **points**. Owner-scoped end-to-end (`.for_user()`), Decimal-safe where money is involved. Endpoints + hooks mirror the Phase-11 read patterns.
- **Exact badge catalog values** (streak thresholds, volume thresholds, points-per-event, badge names/icons/copy) — propose a concrete set; keep tone neutral/celebratory, never shaming. Persian copy with ZWNJ per house convention; bilingual en/fa i18n namespace.
- **Empty/first-run states** for the page + widget (no streak yet, no badges yet).
- **Idempotency/backfill:** how one-time and historical badges (e.g. volume, feature-adoption, goal-reached for goals already at 100%) are awarded on first run without duplicates.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Scope & requirements
- `.planning/ROADMAP.md` §"Phase 12: Gamification" — goal + GAME-01..04 success criteria; the non-punitive/dismissible mandate.
- `.planning/REQUIREMENTS.md` — GAME-01/02/03/04 (v1); the out-of-scope row "Social/competitive gamification (leaderboards, friend comparisons)".
- `.planning/research/FEATURES.md` §"Gamification: What Works vs. What Feels Gimmicky" — the what-to-keep-vs-avoid guidance (tie to real actions not app-opens; self-referential; lightweight not a game economy; streak resets only on days you actually logged). The tone authority for this phase.
- `.planning/PROJECT.md` — the single-user-first, private-by-default philosophy that makes social gamification out-of-scope.

### Code to reuse/extend (this repo)
- `backend/apps/predictions/` — `PredictionSnapshot` (locked monthly per-category forecast) + `predicted_vs_actual`/`current_month_actual`: the basis for the D-01 under-budget evaluation. Reuse the Jalali-period beat pattern in `apps/predictions/tasks.py` (Asia/Tehran anchor, per-user, idempotent `get_or_create`) for the month-end evaluation.
- `backend/apps/goals/services.py` `goal_progress` — for the "goal reached 100%" engagement badge (D-08).
- `backend/apps/accounting/` (transactions) — `created_at` for the streak (D-02) and cumulative transaction counts for volume badges; the per-category actual-spend Sum for under-budget.
- `backend/apps/cheques/` (`resolved_on` vs due_date) + `backend/apps/recurring/` (Occurrence vs due date) — the on-time-obligations badge (D-08).
- `backend/apps/notifications/` — the Phase-5 pipeline is deliberately NOT used for earn feedback (D-06), but is the reference for "producers only create events" if any future reminder is added.
- `backend/apps/users/models.py` `UserSettings` — add the gamification opt-out toggle (D-05); `apps/core` `OwnedModel`/`.for_user()` for the new owner-scoped models.
- Frontend: `formatMoney`, the i18n namespace + registration pattern (`src/i18n/index.ts`), TanStack Query hooks (`src/lib/api/`), the AppBar/Router nav pattern (mirror `/goals`), the Dashboard for the widget, `@mui/icons-material` (verify export names before import — the `-Outlined` lesson).

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **Phase-11 prediction machinery** gives GAME-02 for free: the locked monthly `PredictionSnapshot` + `predicted_vs_actual` already compute per-category predicted-vs-actual; the under-budget badge is a month-end read over that (plus the 3-month average already available in `rolling_average`).
- **Phase-11 Jalali-period Celery beat** (`apps/predictions/tasks.py`) is the exact pattern for the month-end under-budget + streak-pause evaluation (Asia/Tehran anchor, per-user loop, idempotent `get_or_create` — immutable-award discipline maps directly to "never award the same badge twice").
- **`goal_progress`** (Phase 11) → goal-reached badge; **`Transaction.created_at`** → streak + volume; **`Cheque.resolved_on` / `Occurrence` vs due date** (Phase 6) → on-time badge.
- Frontend: the `/goals` + `/spend-forecast` screens are the template for a new `/achievements` page (four states, nav item, i18n en/fa, hooks); the Dashboard is where the widget mounts.

### Established Patterns
- Owner-scoped everything (`OwnedModel` + `.for_user()`); Decimal-only money; Asia/Tehran day boundary for "today"; heavy/periodic compute in Celery, never the request path; snapshot/append-only discipline (award records are immutable, idempotent).
- Reversible/optional-by-default UX; neutral tone; ZWNJ-preserved bilingual copy.

### Integration Points
- Likely a new `apps/gamification` (badge definitions catalog + owner-scoped earned-badge/streak/points models + endpoints + a Celery beat) — no new dependency.
- New frontend `/achievements` page + Dashboard widget + a Settings opt-out toggle + earn toast; two new nav/i18n additions mirroring Phase 11.

</code_context>

<specifics>
## Specific Ideas
- The whole phase is a **feedback layer on real events** — the recurring theme in every decision. No reward exists that isn't tied to a real financial action already in the data.
- Streak honesty: "consecutive" keeps its literal meaning (D-02/D-03) — the gentleness comes from foregrounding longest-streak/total-days, not from faking an unbroken counter.
- Under-budget deliberately reuses the Phase-11 forecast rather than inventing budgets — the badge rewards beating the app's own prediction the user can already see on `/spend-forecast`.
- Points are a plain cumulative number, not a currency — no spending, no levels.

</specifics>

<deferred>
## Deferred Ideas
- **Levels / tiers / unlock economy** → considered, rejected for v1 (over-engineering per research); could be a future polish phase if engagement fades (the research notes cosmetic rewards' novelty fades).
- **Social / competitive / shareable gamification** (leaderboards, friend comparisons) → permanently out-of-scope (single-user-private philosophy).
- **User-set category budgets** (a real budget feature, distinct from the Phase-11 forecast) → a new capability; its own phase if ever wanted.
- **Goal-reached NotificationEvent** (email/Telegram celebration) → intentionally NOT built (D-06 keeps external channels for financial reminders); note only.
- **A richer game narrative** (Fortune-City-style cumulative visual artifact) → out-of-scope; the badge gallery + points is the proportionate v1.

*Discussion stayed within phase scope.*

</deferred>

---

*Phase: 12-gamification*
*Context gathered: 2026-07-18*
