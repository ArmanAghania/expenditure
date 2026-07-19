---
status: partial
phase: 12-gamification
source: [12-VERIFICATION.md]
started: 2026-07-19
updated: 2026-07-19
---

## Current Test

[awaiting human testing]

## Tests

### 1. Live daily gamification reconcile beat + idempotency
expected: With the stack up, the `reconcile-gamification` Celery beat is registered and, when it runs, it awards the current user's qualifying badges (streak-milestone, closed-month under-budget tier1/tier2, goal-reached, volume, feature-adoption, on-time) and computes the streak — for EVERY user, owner-scoped. The FIRST run backfills historical one-time badges exactly once; a SECOND run for the same state adds NO new EarnedBadge rows and does NOT change the points total (idempotent). It awards even for a user with `gamification_enabled = false` (compute-while-hidden; only the UI hides).
result: [pending]
how: Confirm the beat entry (`docker compose exec celery-beat sh -c "celery -A config inspect scheduled"` or beat logs). Trigger the task (`docker compose exec backend python manage.py shell -c "from apps.gamification.tasks import reconcile_gamification; reconcile_gamification()"`), load `/achievements`, note earned badges + points, run it again, reload, confirm nothing changed. Optionally set gamification_enabled=false and confirm awards still accrue server-side.

### 2. Browser visual pass of /achievements + widget + toast + opt-out (en + fa/RTL)
expected: In a real browser, both locales render correctly. `/achievements`: the StreakHero (Display figure, flame; a PAUSED streak is NEUTRAL/muted — no red/broken-flame, no shame copy — with longest + total foregrounded), the PointsTally (plain Persian/ASCII digits, NOT money-formatted), and the BadgeGallery (earned badges with the correct family glyph + label incl. "Under budget"/"On-time payment", locked badges neutral with a criterion hint). The Dashboard widget shows streak + latest badge. Earning something shows a subtle one-shot toast (no email/Telegram). Toggling the Settings gamification switch OFF hides the nav item + widget + toast; toggling ON restores them with progress intact.
result: [pending]
how: Log in EN & FA, switch language (confirm RTL mirroring + Persian digits on the streak/points), view /achievements and the Dashboard widget, earn/observe the toast, then toggle the Settings opt-out OFF and confirm all three surfaces disappear while progress is retained on re-enable.

## Summary

total: 2
passed: 0
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
