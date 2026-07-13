# Phase 4: Transactions, Transfers, Income & Reporting - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-13
**Phase:** 4-transactions-transfers-income-reporting
**Areas discussed:** Income model, Overall reports (multi-currency), Transaction entry UX, Screen layout, Income Source fields, Income Source + Category relationship, Income Source archiving

---

## Income model

| Option | Description | Selected |
|--------|-------------|----------|
| Income Source = the income Category | No new model; reuse Phase 3's income-category list directly | |
| Income Source is a separate model alongside Category | New `IncomeSource` model, independently selectable in addition to Category | ✓ |
| Let me describe it differently | Freeform | |

**User's choice:** Income Source is a separate model alongside Category.
**Notes:** User explicitly chose the more expressive two-dimension option over the simpler reuse-Category option — a considered choice, not a default.

---

## Overall reports (multi-currency)

| Option | Description | Selected |
|--------|-------------|----------|
| Group by currency, no conversion | Per-currency subtotals, no exchange-rate math this phase | ✓ |
| Convert everything to default currency now | Build exchange-rate conversion infra now instead of Phase 10 | |
| Restrict 'overall' to same-currency accounts only | Silently sum only default-currency accounts | |

**User's choice:** Group by currency, no conversion.
**Notes:** Keeps conversion infrastructure scoped to Phase 10 (NETW-01) as originally planned in ROADMAP.md.

---

## Transaction entry UX

| Option | Description | Selected |
|--------|-------------|----------|
| One 'Add Transaction' flow with a type toggle | Single dialog, type selector adapts fields | ✓ |
| Three separate entry points | Distinct Add Expense / Add Income / Add Transfer actions | |
| Let me describe it differently | Freeform | |

**User's choice:** One "Add Transaction" flow with a type toggle.

---

## Screen layout

| Option | Description | Selected |
|--------|-------------|----------|
| One Transactions list page with inline filters | Combined list + reporting summary, one nav item | ✓ |
| Separate Transactions list and Reports pages | Two distinct nav items | |
| Let me describe it differently | Freeform | |

**User's choice:** One Transactions list page with inline filters.

---

## Income Source fields

| Option | Description | Selected |
|--------|-------------|----------|
| Just a name | Minimal shape, matching Category | ✓ |
| Name + notes field | Optional free-text notes field added | |
| Let me describe it differently | Freeform | |

**User's choice:** Just a name.

---

## Income Source + Category relationship

| Option | Description | Selected |
|--------|-------------|----------|
| Both, independently | Income transaction has both Category and Income Source | ✓ |
| Source replaces Category for income | Income transactions only pick a Source, Category list unused | |
| Let me describe it differently | Freeform | |

**User's choice:** Both, independently. Both fields required by default (D-04), with the required/optional nuance left as Claude's discretion if a strong reason emerges during planning.

---

## Income Source archiving

| Option | Description | Selected |
|--------|-------------|----------|
| Yes, same archive pattern as Accounts/Categories | `is_archived` flag, reversible, historical data intact | ✓ |
| No archiving needed for v1 | Just delete or leave in list indefinitely | |

**User's choice:** Yes, same archive pattern as Accounts/Categories.

---

## Claude's Discretion

- Exact amount-filter UX (exact match vs. min/max range) — leaning min/max range.
- Exact chart/visualization type for the category-spend reporting summary (bar/pie/table) — resolved during UI-SPEC/planning.
- Default date-range shown on first load of the Transactions screen — no strong user preference expressed.
- Transaction note/memo field structure — plain text, no structure needed.
- Exact `Transaction`/`Transfer`/`IncomeSource` model/table split beyond the paired-atomic-transaction guarantee (D-01).
- Whether income Category is DB-required or UI-enforced only (default: both required per D-04).

## Deferred Ideas

None — discussion stayed within Phase 4 scope. Full cross-currency net-worth conversion remains Phase 10's explicit, pre-existing scope boundary (not a new deferral).
