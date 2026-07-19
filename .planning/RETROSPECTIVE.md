# Retrospective — Expenditure

Living retrospective across milestones. Newest milestone first; cross-milestone trends at the bottom.

---

## Milestone: v1.0 — Bilingual Personal Finance Tracker (MVP)

**Shipped:** 2026-07-19
**Phases:** 12 | **Plans:** 102 | **Timeline:** ~9 days | **Tests:** 1,144

### What Was Built
A full multi-tenant, bilingual (Persian/English, RTL, Jalali/Gregorian) personal-finance app: Docker Compose + isolated auth → accounts/categories → transactions/transfers/income + spend-by-category reporting → a reusable in-app/email/Telegram notification pipeline → cheques + recurring bills/installments → receipt attachments in SeaweedFS → manual/currency assets + live gold/crypto/بورس pricing with graceful degradation → unified net worth + historical trend + CSV export → balance-linked goals + monthly spend prediction → a non-punitive, optional gamification layer.

### What Worked
- **Foundation-first, domain-by-domain sequencing.** Getting the hard-to-retrofit parts right immediately (Docker, multi-tenancy, Decimal money, Jalali dates, RTL) meant every later phase composed cleanly instead of retrofitting. The v1.0 integration audit found zero divergent re-implementations of the money/valuation spine.
- **Shared-service reuse as a first-class constraint.** Net worth, goals, predictions, and gamification all reuse `apps/assets/valuation`, `predictions.services`, and `goal_progress` rather than copying the math — enforced by explicitly telling each planner/executor "compose, don't re-implement." This was the single biggest correctness win.
- **Snapshot-at-write-time discipline** (FX rates, prediction snapshots, append-only badge/valuation rows with `UniqueConstraint` + `get_or_create`) made history byte-stable and awards idempotent/backfill-safe by construction.
- **Verification catching real integration bugs.** The Phase-12 verifier found a snake_case/camelCase badge-family mismatch that every green unit test had masked (mocks happened to use matching families) — exactly the cross-wave blind spot unit tests miss. Adversarial verification earned its cost.
- **Per-wave full-suite gates** on the main working tree caught cross-plan issues immediately; the suite grew monotonically (471 → 1,144) with no lasting regressions.

### What Was Inefficient
- **`gsd-sdk` CLI absent** — every GSD SDK step (init, roadmap/state edits, commits, coverage gates) was done manually. Workable, but added orchestrator overhead each phase; worth installing for v1.1.
- **Docker-in-container forced sequential execution.** Because the whole toolchain runs via `docker compose exec` against the mounted tree, executors couldn't use git-worktree parallelism (edits would be invisible to the containers) — so waves ran plan-by-plan. Correct, but slower than parallel worktrees would be.
- **A stale PROJECT.md.** It sat at "after Phase 2" until milestone close; the Validated/Active split drifted far from reality across 10 phases. Evolving it at each phase transition (not just at milestone) would have kept it honest.
- **Wire-contract casing** bit once (badge family) and could have bit more — there is no camelizing DRF renderer, so any FE lookup key must match snake_case exactly. A boundary convention would remove the whole bug class.

### Patterns Established
- **Sequential-on-main-tree execution** for Docker-in-container projects (never worktrees). Orchestrator owns STATE/ROADMAP writes; executors commit code + SUMMARY only; a per-wave `docs(phase-N): update tracking` commit.
- **The append-only idempotent award/snapshot row** (`OwnedModel` + `UniqueConstraint` + `get_or_create`, derive-the-rest-on-read) — used for valuations, prediction snapshots, and gamification badges.
- **"Value is a fact, the delta is the signal"** UI discipline — figures neutral, only directional deltas colored; carried from assets → net worth → prediction.
- **Reversible-by-default UX** (Undo snackbar, no destructive confirms) and **non-punitive tone** as product constraints, not afterthoughts.

### Key Lessons
- Enforce **compose-don't-reimplement** explicitly in every plan for a feature that touches shared money/date logic — it's the highest-leverage instruction for correctness.
- **Adversarial/integration verification is worth its cost** on the last phase of a milestone specifically, where cross-wave contracts converge and unit mocks hide mismatches.
- Keep **PROJECT.md evolving per phase**, not just at milestone boundaries, to avoid a big drift-correction at the end.
- For Docker-first stacks, decide the **execution isolation model up front** (main-tree sequential) rather than fighting worktree defaults.

### Cost Observations
- Model mix: effectively 100% Opus (quality profile; all GSD agents pinned to `claude-opus-4-8`).
- Delivered ~23.7k LOC + 1,144 tests across 102 plans in ~9 days.
- Notable: the store-almost-nothing architectures (net worth on-demand, gamification derive-on-read) kept the schema small and the later phases cheap to build — reuse compounded.

---

## Cross-Milestone Trends

*(Populated as more milestones ship.)*

| Milestone | Phases | Plans | Tests | Timeline | Audit |
|-----------|--------|-------|-------|----------|-------|
| v1.0 | 12 | 102 | 1,144 | ~9 days | PASSED (0 blockers) |
