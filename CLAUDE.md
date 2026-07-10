# Expenditure

Bilingual (Persian/English) personal finance tracker. Django + DRF + React + PostgreSQL + Valkey (Redis-compatible) + Celery + SeaweedFS, all via Docker Compose.

## Planning

This project uses GSD (Get Shit Done) for phased planning and execution. Planning docs live in `.planning/`:

- `.planning/PROJECT.md` — project context, core value, requirements, key decisions
- `.planning/REQUIREMENTS.md` — v1 requirements (REQ-IDs), v2 deferrals, out-of-scope items, traceability to phases
- `.planning/ROADMAP.md` — 12-phase build plan with success criteria and requirement mapping
- `.planning/research/` — domain research (stack, features, architecture, pitfalls) backing the roadmap's decisions
- `.planning/config.json` — workflow preferences (fine granularity, YOLO mode, research/plan-check/verifier enabled)
- `.planning/STATE.md` — current phase/progress state

**Next step:** `/gsd-plan-phase 1` (or `/gsd-discuss-phase 1` first to gather implementation context).

Note: this environment does not have the `gsd-sdk` CLI (Node.js) installed, so GSD automation steps that normally shell out to it were done manually — plan/execute phases should check for `gsd-sdk` availability and fall back to manual file edits + direct subagent invocation the same way.

## Key architectural decisions (see PROJECT.md and research/SUMMARY.md for full rationale)

- Money: `DecimalField` everywhere, never float. Exchange rates snapshotted at write time, never joined live for historical reports.
- Dates: stored as Gregorian only; Jalali conversion happens only at the API/UI display boundary (`jdatetime` backend, `react-multi-date-picker` frontend).
- Multi-tenancy: shared-schema, row-level (`owner` FK + scoped manager/queryset) — not schema-per-tenant.
- Assets: shared/unscoped price catalog (prices are the same for every user) + owner-scoped holdings. External price fetches only ever happen in Celery tasks, never in the request/response path. Stale prices are surfaced with a visible indicator, not hidden.
- Notifications: Event → Dispatcher → Channel Adapter (in-app/email/Telegram) — reminder-producing features only ever create a `NotificationEvent`.
- Redis role filled by **Valkey** (BSD-3-Clause, protocol-compatible) instead of Redis, due to Redis Ltd.'s relicensing.
- Object storage: **SeaweedFS** (Apache-2.0, S3-gateway) instead of MinIO or Garage (AGPL).
