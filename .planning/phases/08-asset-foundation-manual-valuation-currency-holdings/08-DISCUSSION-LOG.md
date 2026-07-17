# Phase 8: Asset Foundation — Manual Valuation & Currency Holdings - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-17
**Phase:** 8-asset-foundation-manual-valuation-currency-holdings
**Areas discussed:** Currency holding vs Account, FX source & refresh scope, Manual asset valuation history, Stale-price mechanism (all four gray areas selected)

---

## Fork 1 — Currency holding vs Account

| Option | Description | Selected |
|--------|-------------|----------|
| New Asset entity | Distinct owner-scoped `Asset` (quantity + currency + optional cost basis), valued via the shared FX catalog; Accounts stay spendable containers | ✓ |
| Derive from Accounts | Treat every non-IRR Account balance as a currency holding; no new entity | |
| Hybrid | New entity for gold/crypto/manual, but currency read off foreign-currency Accounts | |

**User's choice:** New Asset entity.
**Notes:** Clean Account (spendable) vs Asset (investment) separation; enables cost basis / gain-loss; one unified generic asset model for Phase 9's gold/crypto/TSE. → D-01/D-02/D-03.

---

## Fork 2 — FX source & refresh scope

| Option | Description | Selected |
|--------|-------------|----------|
| Full pipeline + 1 live adapter | Catalog + adapter interface + per-source Celery task + stale tracking + one live free-market (tgju-style) FX adapter + manual override | ✓ |
| Plumbing now, live adapter in Phase 9 | Build mechanism, seed/enter rates manually, defer live fetch | |
| Manual rates only | No external fetch at all until Phase 9 | |

**User's choice:** Full pipeline + 1 live adapter.
**Notes:** Genuinely meets ASSET-02 "periodically-refreshed" and proves the exact pipeline Phase 9 plugs into. Free-market rate (not CBI official) is a correctness requirement; adapter treated as a fragile scraper with manual-override fallback. → D-04/D-05/D-06/D-07/D-08.

---

## Fork 3 — Manual asset valuation history

| Option | Description | Selected |
|--------|-------------|----------|
| Dated valuation snapshots | Append a dated Valuation row per update; current value = latest snapshot | ✓ |
| Overwrite single current value | One editable field, no history | |

**User's choice:** Dated valuation snapshots.
**Notes:** Matches snapshot-at-write-time rule, feeds Phase 10 net-worth-over-time, preserves appraisal audit trail. → D-11.

---

## Fork 4 — Stale-price mechanism

| Option | Description | Selected |
|--------|-------------|----------|
| Age threshold + per-holding badge | Stale = last-success older than ~24h (configurable) OR last fetch failed; small per-holding badge, last-known value still shown | ✓ |
| Fetch-failure flag only | Stale = last fetch errored (boolean); no age awareness | |
| Global staleness banner | One app-level banner; no per-holding attribution | |

**User's choice:** Age threshold + per-holding badge.
**Notes:** Age-based catches silently-old and never-refreshed prices; per-source attribution reused by every Phase-9 source; value never blanks. → D-09/D-10.

---

## Deferred ideas raised

- Gold/crypto/TSE live pricing → Phase 9.
- Net-worth aggregation + historical trend → Phase 10.
- Asset acquisition linked to account cash flow → future/backlog.
- User-facing staleness-threshold control in Settings → later refinement.
