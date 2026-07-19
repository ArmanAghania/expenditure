# Milestones — Expenditure

A historical record of shipped versions. Full per-milestone detail lives in `.planning/milestones/v[X.Y]-*`.

---

## v1.0 — Bilingual Personal Finance Tracker (MVP)

**Shipped:** 2026-07-19
**Phases:** 12 (all complete) · **Plans:** 102 · **Requirements:** 51/51
**Timeline:** 2026-07-10 → 2026-07-19 (~9 days) · **Commits:** 630 (255 feat/fix)
**Size:** ~23.7k LOC (≈8.7k Python backend, ≈15k TS/React frontend) · **Tests:** 1,144 (616 backend + 528 frontend)
**Audit:** PASSED — 51/51 requirements · 6/6 integration seams wired · 7/7 E2E flows complete · 0 blockers (`milestones/v1.0-MILESTONE-AUDIT.md`)

**Delivered:** a production-quality, multi-tenant, bilingual (Persian/English, RTL, Jalali/Gregorian) personal-finance app — from cold-start Docker Compose + isolated auth all the way to net worth, goals, spend prediction, and non-punitive gamification.

### Key accomplishments
1. **Trustworthy money core** — Decimal-everywhere, per-currency-never-blended reporting, exchange rates snapshotted at write time, and a single net-worth aggregator (Phase 10) that current and historical views both flow through (byte-stable trend across rate refreshes).
2. **Bilingual/Jalali from day one** — full RTL + Jalali-default/Gregorian-toggle, Gregorian-on-the-wire / Jalali-at-the-boundary, a consistent Asia/Tehran "today" reused across every periodic-compute feature.
3. **Multi-tenant discipline that held for all 12 phases** — the `OwnedModel`/`.for_user()` pattern, verified by two-user isolation suites right through goals/predictions/gamification (the M2M IDOR surface guarded by owner-scoped PK fields).
4. **Iranian-context features** — post-dated cheque FSM, recurring bills/installments with Jalali-month cadence, and live gold/crypto/بورس pricing with per-source graceful degradation + a reusable stale-price indicator.
5. **One reusable notification pipeline** — Event→Dispatcher→Channel (in-app/email/Telegram), idempotent, human-verified across all three channels; every later reminder feature only ever creates an event.
6. **Forward-looking layer without over-building** — balance-linked goals with auto-derived progress, an immutable monthly prediction snapshot (predicted-vs-actual), and a fully-optional, non-punitive gamification layer tied strictly to real financial actions (no social, no game economy) — all reusing the shared valuation/prediction/goal services rather than re-implementing them.

### Known deferred items at close (non-blocking → v1.1)
- **Human-UAT (4):** live prediction beat + browser pass (P11), live reconcile beat + browser pass (P12), Excel/BOM CSV open (P10), visual RTL pass (P2) — all automated-green; live-scheduler/human-eyes pending. See each phase's `*-HUMAN-UAT.md`.
- **Ops:** rotate the Telegram bot token that leaked into pre-fix worker logs (Phase 5).
- **Minor:** `notifications/test_polling` ordering flake (passes with `-p no:randomly`); Nyquist coverage gaps (Phase 3 no VALIDATION.md, Phase 7 non-compliant); prod-overlay healthcheck note (Phase 1).
- **Scope:** EXPORT-01 ships accounts/transactions/cheques/assets (matches the requirement); full-data export is a v1.1 candidate.

---
