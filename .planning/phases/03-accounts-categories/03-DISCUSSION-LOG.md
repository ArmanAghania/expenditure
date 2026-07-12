# Phase 3: Accounts & Categories - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-12
**Phase:** 03-accounts-categories
**Areas discussed:** Balance model, Account currency scope, Category structure, Archiving semantics

---

## Balance Model

| Option | Description | Selected |
|--------|-------------|----------|
| Opening balance field | Account stores opening_balance; "current balance" = opening_balance for now, Phase 4 redefines as opening_balance + sum(transactions) without a data migration | ✓ |
| Directly editable balance | Simple mutable balance field; would need risky migration to computed value later | |

**User's choice:** Opening balance field (Recommended)

---

## Account Currency Scope

| Option | Description | Selected |
|--------|-------------|----------|
| IRR, USD, EUR only | Matches real bank/cash accounts; gold stays purely an asset type | |
| Same 4-option list as Settings (incl. gold) | Reuse exact curated list from Phase 2 for consistency | ✓ |

**User's choice:** Same 4-option list as Settings (incl. gold) — explicitly kept despite the note that gold is unusual as an account currency.

---

## Category Structure

| Option | Description | Selected |
|--------|-------------|----------|
| Separate expense/income lists | Distinct category pools for expense vs income transactions | ✓ |
| One shared flat list | Same category pool used for both | |

**User's choice:** Separate expense/income lists (Recommended)

---

## Archiving Semantics

| Option | Description | Selected |
|--------|-------------|----------|
| Hide from pickers, keep history, reversible | Archived accounts disappear from new-entry pickers but history/reports stay intact; can be un-archived | ✓ |
| Something stricter | (not chosen) | |

**User's choice:** Hide from pickers, keep history, reversible (Recommended)

---

## Claude's Discretion

- Exact `Account` model fields beyond opening_balance/currency/name (no account "type" behavioral distinction requested)
- Whether `Category` uses a `type` field on one model vs. two separate models for expense/income
- Ordering/display conventions
- Category color/icon fields — default to no, not requested

## Deferred Ideas

None — discussion stayed within Phase 3 scope. Sub-category hierarchy remains deferred to v2 (REFINE-01), not re-discussed.
