# Phase 6: Cheques & Recurring Bills/Installments - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-16
**Phase:** 6-cheques-recurring-bills-installments
**Areas discussed:** Ledger relationship, Cheque→balance semantics, Auto-vs-confirm transaction creation, Cheque status states, Recurring cadence, Per-period status, Reminder behavior, Screen structure, Date convention

---

## Ledger relationship (recurring → ledger)

| Option | Description | Selected |
|--------|-------------|----------|
| Creates a real Transaction | Marking a period paid records a real expense Transaction (template → ledger) | ✓ |
| Tracked separately, no Transaction | Own table, no ledger effect | |
| Let me describe it differently | Freeform | |

**User's choice:** Creates a real Transaction.

---

## Cheque → balance semantics

| Option | Description | Selected |
|--------|-------------|----------|
| Affects balance only when it clears | Pending never changes real balance; cashed → Transaction; pending shown as separate "upcoming" | ✓ |
| Pending immediately reduces available balance | Earmarked/available-balance state | |
| Cheques never touch the ledger | Pure register | |
| Let me describe it differently | Freeform | |

**User's choice:** Affects balance only when it clears.

---

## Auto vs confirm (transaction creation)

| Option | Description | Selected |
|--------|-------------|----------|
| Confirmation step with prefilled details | Prefilled transaction form, user confirms/tweaks | ✓ |
| Fully automatic | Instant record with stored values | |
| Let me describe it differently | Freeform | |

**User's choice:** Confirmation step with prefilled details.

---

## Cheque status states

| Option | Description | Selected |
|--------|-------------|----------|
| pending → cashed \| bounced \| cancelled | 4 states, no intermediate | ✓ |
| Add 'presented/in-clearing' intermediate | 5 states | |
| Let me describe it differently | Freeform (incl. endorsed/transferred) | |

**User's choice:** pending → cashed | bounced | cancelled.

---

## Recurring cadence

| Option | Description | Selected |
|--------|-------------|----------|
| Monthly, with optional end/installment count | Monthly; open-ended OR fixed count/end date | ✓ |
| Flexible cadence (weekly/monthly/custom) | Arbitrary intervals | |
| Let me describe it differently | Freeform | |

**User's choice:** Monthly, with optional end/installment count.

---

## Per-period status (RECUR-02)

| Option | Description | Selected |
|--------|-------------|----------|
| Per-period occurrence rows, auto-overdue past due | Daily materialization; unpaid→paid (Transaction)→auto-overdue; real history | ✓ |
| Single 'next due' field, no history | Lighter, no per-period record | |
| Let me describe it differently | Freeform | |

**User's choice:** Per-period occurrence rows, auto-overdue past due date.

---

## Reminder behavior

| Option | Description | Selected |
|--------|-------------|----------|
| One reminder at lead-time, deduped | Single event per item, non-spammy | |
| Escalating: N-days-before + day-of + overdue | Multiple stages per item, + bounced follow-up | ✓ |
| Let me describe it differently | Freeform | |

**User's choice:** Escalating (lead-time + day-of + overdue). Each item × stage fires at most once (deduped).

---

## Screen structure

| Option | Description | Selected |
|--------|-------------|----------|
| Two screens + shared nav | Cheques screen + Recurring screen | |
| Combined 'Upcoming/Due' dashboard + management screens | Unified timeline dashboard PLUS the two management screens | ✓ |
| Let me describe it differently | Freeform | |

**User's choice:** Combined dashboard + two management screens.

---

## Date convention

| Option | Description | Selected |
|--------|-------------|----------|
| Same Jalali/Gregorian convention as Phase 4 | Gregorian storage, calendar_pref picker, Persian digits — reuse apiDate | ✓ |
| Let me describe it differently | Freeform | |

**User's choice:** Same as Phase 4 (reuse).

---

## Claude's Discretion

- dedupe_key construction for escalating reminders (item × stage × period)
- Dashboard grouping/sorting and whether it's the authenticated landing route
- Cheque fields beyond essentials (cheque number yes; SAYAD rating no)
- Bounced follow-up reminder copy/cadence
- Materialization task timing / lookahead window
- Cheque currency (explicit amount+currency, reuse CURRENCY_CHOICES)
- django-fsm-2 wiring, migrations, admin

## Deferred Ideas

- SAYAD status-inquiry + Central Bank bounce credit-rating — out of scope
- 'Presented/in-clearing' cheque state — deferred
- 'Endorsed/transferred' cheque state — deferred
- Weekly/custom recurring cadence — monthly-only this phase
- Partial payments + retroactive mid-stream edits — deferred (edits affect future occurrences only)
- Multi-currency conversion for dashboard aggregates — Phase 10
