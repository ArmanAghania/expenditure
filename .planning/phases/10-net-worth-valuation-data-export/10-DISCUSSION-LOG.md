# Phase 10: Net Worth, Valuation & Data Export - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-18
**Phase:** 10-net-worth-valuation-data-export
**Areas discussed:** Net-worth scope, Historical trend mechanism (+ reconstruction-gaps follow-up), CSV export shape, Net-worth screen presentation (all four gray areas selected)

---

## Fork 1 — Net-worth scope (what's summed)

| Option | Description | Selected |
|--------|-------------|----------|
| Assets − liabilities (full picture) | accounts + assets + pending received cheques − pending issued cheques − outstanding installment/loan debt | ✓ |
| Accounts + assets only | literal roadmap wording | |
| Accounts + assets + cheques (no loan debt) | middle ground | |

**User's choice:** Assets − liabilities. → D-01. (Cheques/debt count only while pending/outstanding.)

---

## Fork 2 — Historical trend mechanism

| Option | Description | Selected |
|--------|-------------|----------|
| Forward-only daily snapshots | immutable NetWorthSnapshot written from today; no history before ship | |
| Reconstruct from history | replay transactions + valuations + historical rates per date | ✓ |
| Snapshots + small backfill | forward snapshots + a best-effort recent backfill | |

**User's choice:** Reconstruct from history. → D-02/D-03/D-06/D-07. (Net worth as a pure function of the append-only logs, evaluated per date; snapshot-at-write rates for past points.)

---

## Fork 2 follow-up — Reconstruction gaps (asset quantity + cheque transition dates have no event history)

| Option | Description | Selected |
|--------|-------------|----------|
| Add minimal forward event-logging | record cheque transition dates + an asset quantity-change log → exact from this phase forward; pre-phase points approximated with a documented boundary | ✓ |
| Accept documented approximations | no new logging; assume current quantity + due_date proxy; never becomes exact | |
| Fall back to forward snapshots | reverse the reconstruct choice | |

**User's choice:** Add minimal forward event-logging. → D-04/D-05.

---

## Fork 3 — CSV export shape

| Option | Description | Selected |
|--------|-------------|----------|
| Per-entity files zipped, both dates, Excel-safe | ZIP of accounts/transactions/cheques/assets CSVs; UTF-8 BOM; Gregorian+Jalali columns; localized headers; raw decimal money; sync download | ✓ |
| One combined CSV | single flat file with a type column | |
| Async Celery-generated + link | queued build for large datasets | |

**User's choice:** Per-entity files zipped, Excel-safe. → D-08.

---

## Fork 4 — Net-worth screen presentation

| Option | Description | Selected |
|--------|-------------|----------|
| Total + trend + composition breakdown + stale flag | headline total + trend + breakdown (accounts/currency/gold/crypto/بورس/manual − liabilities) + aggregate stale indicator | ✓ |
| Total + trend only | no breakdown | |
| Total + breakdown (trend separate) | split NETW-01/02 across surfaces | |

**User's choice:** Total + trend + breakdown + stale flag. → D-09.

---

## Deferred ideas raised

- Async/queued CSV export → future if data grows.
- Exact reconstruction of pre-phase-10 history → unrecoverable, documented approximation.
- Write-time NetWorthSnapshot as source of truth → rejected (materialized cache allowed, but derived).
- Goals/prediction → Phase 11; gamification → Phase 12.
