# Phase 6: Cheques & Recurring Bills/Installments - Context

**Gathered:** 2026-07-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Users can track Iranian post-dated cheques (issued and received) through their full status lifecycle, and define recurring monthly bills / loan installments whose per-period status (paid/unpaid/overdue) is tracked automatically — with upcoming and overdue due dates flowing reminders through the Phase 5 notification pipeline. This is the first real consumer of the notification dispatcher and the first feature that generates ledger transactions from a template. It builds directly on Phase 3 (accounts/categories), Phase 4 (transactions), and Phase 5 (notifications).

</domain>

<decisions>
## Implementation Decisions

### Ledger Relationship (the core data-model decision)
- **D-01:** Marking a recurring bill/installment occurrence **paid**, or marking a cheque **cashed/cleared**, creates a real `Transaction` in the Phase 4 ledger (an expense for a paid bill / installment / issued cheque; income for a received cheque that clears) — so these flow into account balances and spend-by-category reports exactly like any other transaction. Recurring items and cheques are templates/trackers that *generate* real ledger entries at the paid/cleared moment; they are not a parallel bookkeeping silo.
- **D-02:** Creating the Transaction is a **confirmation step with prefilled details**, not fully automatic. Marking paid/cleared opens a transaction form prefilled from the item (amount, linked account, category, date) that the user confirms or edits before it is recorded — this handles the common real case where the actual amount or date differs slightly (variable utility bill, cheque cashed a few days late). The prefill reuses Phase 4's AddTransactionDialog conventions.

### Cheque ↔ Balance Semantics
- **D-03:** A cheque affects the account balance **only when it clears**. A pending (or bounced/cancelled) cheque never changes the account's actual balance — only the `cashed`/`cleared` transition creates the Transaction (per D-01). Pending cheques may be surfaced in the UI as an informational "upcoming"/"expected" figure (part of the combined dashboard, D-09), clearly separate from the real current balance — never mixed into the actual balance number (no phantom/earmarked-balance state to reconcile).

### Cheque Status Lifecycle
- **D-04:** Four states, no intermediate "presented/in-clearing" step: `pending → cashed | bounced | cancelled`. `pending` = issued/received, due date not yet reached or not yet settled; `cashed` (وصول شده) = funds settled → creates the Transaction (D-01); `bounced` (برگشت خورده) = rejected, stays visible with a follow-up reminder to retry/pursue; `cancelled` (ابطال شده) = stop-payment before due. No "endorsed/transferred" state this phase. Model transitions with `django-fsm-2` per research/ARCHITECTURE.md (centralized valid-transition enforcement; the natural place to emit a `NotificationEvent` on `bounced`), not an ad-hoc CharField mutated from views.

### Recurring Cadence & Installments
- **D-05:** Cadence is **monthly** (the requirement's stated scope). A recurring item is either **open-ended** (a bill that recurs indefinitely) OR has a **fixed installment count / end date** (a loan: e.g. 36 payments, then the item auto-completes). No arbitrary weekly/custom-interval schedule engine this phase — monthly with optional end is the whole surface.
- **D-06:** Per-period status (RECUR-02) is tracked via **per-period occurrence rows**: a daily Celery task materializes each period's expected occurrence (due date + expected amount) per research's `materialize_recurring_occurrences` pattern. Each occurrence is `unpaid` until the user marks it paid (which triggers D-02's confirmation → Transaction), and flips to `overdue` automatically once its due date passes while still unpaid. This gives a real per-period history (which past periods were paid/missed), which the escalating reminders (D-08) and future predictions (Phase 11) read.

### Reminders (via the Phase 5 pipeline)
- **D-07:** All reminders are produced by creating a `NotificationEvent` only — this phase's scan/FSM never call channel code directly (the locked Event→Dispatcher→Channel boundary from Phase 5 / CLAUDE.md). The daily `dispatch_due_reminders` scan reads the user's stored lead-time preference (the Phase 5 D-06 setting that nothing consumed until now) to decide the window.
- **D-08:** Reminders are **escalating**: for each cheque and each recurring occurrence the user gets a reminder (a) when it enters the lead-time window (N days before due), (b) again on the due date (day-of), and (c) once when it goes overdue. A bounced cheque also produces a follow-up reminder (D-04). Each (item × stage) fires at most once — deduped so the same stage never re-sends on subsequent daily scans (exact `dedupe_key` construction is Claude's discretion, guided by Phase 5's nullable-key + conditional-unique pattern).

### UI Structure
- **D-09:** A **combined "Upcoming/Due" dashboard** showing everything due soon across cheques + recurring occurrences in one timeline/at-a-glance view, PLUS two management screens: a **Cheques** screen (issued/received lists with status + transitions) and a **Recurring** screen (bills/installments with per-period status). The two management screens each get their own nav entry alongside Accounts/Categories/Transactions; the dashboard's nav placement is Claude's discretion (could be the app's landing surface for authenticated users).

### Dates
- **D-10:** Due dates follow the exact Phase 4 convention: stored Gregorian, entered/displayed via `react-multi-date-picker` in the user's `calendar_pref`, Persian digits in `fa`, conversion at the picker boundary via the existing `apiDate` utility. No new date decision — reuse.

### Monthly Cadence Basis (resolved post-research, 06-RESEARCH.md open question A-CADENCE)
- **D-11:** "Monthly" cadence steps forward by one **Jalali month** (computed via `jdatetime`, already a project dependency), not one Gregorian month — the due date is still STORED as Gregorian per D-10, but the next-due computation advances the Jalali month and converts back. This matches how an Iranian user schedules "the 15th of every month" and keeps recurring due dates stable against the calendar they actually read (a Gregorian step would drift the Jalali date over a year). Edge cases (a due day like Esfand 30/31 that doesn't exist in a shorter Jalali month) clamp to the last valid day of the target Jalali month. The `materialize_recurring_occurrences` task implements this.

### Received-Cheque Income Source (resolved post-research, 06-RESEARCH.md gap)
- **D-12:** When a received cheque is marked **cashed**, the income `Transaction` it creates needs an Income Source (Phase 4 requires income transactions to carry one). The mark-cashed confirmation dialog (D-02) includes an **Income Source picker**, prefilled/suggested from the cheque's payer name when a matching `IncomeSource` already exists, otherwise the user picks or creates one inline. This keeps INCOME-02 reporting consistent without auto-spawning near-duplicate sources. The mark-cashed endpoint therefore accepts an `income_source` in its confirmed payload (issued cheques, being expenses, take a category instead — no income source).

### Claude's Discretion
- Exact `dedupe_key` construction for escalating reminders (one per item × stage × period), following Phase 5's pattern.
- Combined dashboard grouping/sorting (by due date, by type, overdue-first) and whether it's the authenticated landing route.
- Cheque model fields beyond the essentials (cheque/serial number, SAYAD ID, bank name, note) — include a cheque-number field; the SAYAD-based bounce credit-rating system is explicitly NOT in scope (research confirms the personal app doesn't need it).
- Esfand/short-Jalali-month day-clamping specifics for D-11's cadence stepping (last-valid-day clamp is the rule; exact implementation is the planner's).
- `CELERY_TIMEZONE` — research recommends setting it to `Asia/Tehran` so the daily materialize/reminder scans compute "due today / overdue" against the user's local day boundary rather than UTC (planner's call, but honor the intent).
- Bounced-cheque follow-up reminder copy and cadence.
- `materialize_recurring_occurrences` task timing / how far ahead occurrences are materialized.
- Whether cheques carry their own currency field or inherit the linked account's currency (lean: cheques have an explicit amount + currency, since a received cheque may not have a linked account of matching currency — but reuse `CURRENCY_CHOICES`, no new enum).
- FSM library exact wiring (`django-fsm-2`), migration shape, admin registration.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Context & Scope
- `.planning/PROJECT.md` — core value; cheques (چک), Jalali calendar, and multi-channel reminders are standard Iranian-context expectations
- `.planning/REQUIREMENTS.md` — this phase covers RECUR-01, RECUR-02, CHEQ-01, CHEQ-02, CHEQ-03, CHEQ-04
- `.planning/ROADMAP.md` — Phase 6 goal, 5 success criteria, dependency position (depends on Phase 3 + Phase 5); notes cheques/recurring can be built in parallel but land after a working transactions flow (satisfied — Phase 4 done)

### Research (architecture already decided key patterns — implement, don't re-decide)
- `.planning/research/ARCHITECTURE.md` §"Cheque/status lifecycle" (~line 164) — `django-fsm-2` for `pending → cleared|bounced|cancelled` transitions with a NotificationEvent side-effect hook on bounce
- `.planning/research/ARCHITECTURE.md` §"Conceptual Data Model" (~line 135) — `Cheque` (direction issued|received, payee/payer, amount, currency, due_date, linked_account FK, FSM status) and `RecurringItem` (kind bill|installment, amount, schedule, linked_account FK) shapes
- `.planning/research/ARCHITECTURE.md` §"Scheduled tasks" (~line 177) — `materialize_recurring_occurrences` (daily, rolls next_due_date + creates expected occurrences) and `dispatch_due_reminders` (daily, single scan across cheques + recurring creating NotificationEvents — dedupe/window logic in one place)
- `.planning/research/ARCHITECTURE.md` §"Bounded contexts" (~line 414) — the `cheques`/`recurring` ↔ `notifications` boundary MUST stay decoupled: producers create NotificationEvents only, never import EmailChannel/TelegramChannel
- `.planning/research/FEATURES.md` (~line 185) — cheque status lifecycle synthesis + the MEDIUM-confidence flag to validate the enum against real Iranian apps (D-04 resolves this to the 4-state set); reminders reuse the shared multi-channel subsystem
- `.planning/research/PITFALLS.md` — money is DecimalField (cheque/recurring amounts); dates stored Gregorian, Jalali at the boundary

### Existing Code (Phase 1-5 foundation this phase builds on)
- `backend/apps/core/models.py` + `viewsets.py` — `OwnedModel`/`OwnedModelViewSet` chain: `Cheque`, `RecurringItem`, and occurrence rows are all owner-scoped
- `backend/apps/accounting/models.py` — `Account` (linked_account FK target), `Category` (recurring items pick an expense/income category), `Transaction` + `transfer_group` conventions; `CURRENCY_CHOICES` reused for cheque/recurring amounts
- `backend/apps/accounting/services.py` — the `@transaction.atomic` service pattern (Phase 4's transfer service) — the "mark paid/cleared → create Transaction" flow is a natural analog (atomic: create the transaction + advance the FSM/occurrence together)
- `backend/apps/notifications/models.py` + `tasks.py` — `NotificationEvent` creation is the ONLY thing this phase's reminder scan and cheque FSM do toward notifications; `NotificationPreference.lead_time` (Phase 5 D-06, stored-but-unread until now) is what `dispatch_due_reminders` consumes; the `CELERY_BEAT_SCHEDULE` + `-Q notifications` infra is already in place — this phase adds `materialize_recurring_occurrences` and `dispatch_due_reminders` beat entries
- `backend/apps/core/serializer_fields.py` — `JalaliDateField`/date-boundary handling for due dates
- `frontend/src/features/transactions/AddTransactionDialog.tsx` — the prefilled-confirmation transaction form D-02 reuses for mark-paid/mark-cleared
- `frontend/src/lib/date/apiDate.ts`, `frontend/src/lib/money/formatMoney.ts`, `frontend/src/lib/currency/currencyOptions.ts` — reuse verbatim for due-date entry and amount display
- `frontend/src/app/AppBar.tsx` + `Router.tsx` — nav entries + routes for the new screens (bell already present from Phase 5)
- `frontend/src/features/settings/…` and the established feature-screen conventions (RHF/dirty-gate/Snackbar, distinct loading/error/empty states, try/catch on mutating handlers)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `OwnedModel` chain; `services.py` atomic-service pattern; `AddTransactionDialog`; `formatMoney`/`currencyOptions`/`apiDate`; the notification pipeline (`NotificationEvent` + `dispatch_notification`); TanStack Query hook conventions; `CELERY_BEAT_SCHEDULE` + notifications queue.
- `django-fsm-2` is NOT yet a dependency — this phase adds it (first FSM in the project).

### Established Patterns
- Every reminder-producing feature creates a `NotificationEvent` and nothing else (locked). This phase is the pattern's first real exercise.
- Money is DecimalField; dates stored Gregorian with Jalali conversion at the picker boundary; archive/soft-state over hard delete where history matters.
- One Django app per bounded concept: expect a `cheques` app and a `recurring` app (per ARCHITECTURE.md's app layout), not one merged app.

### Integration Points
- Mark-paid / mark-cleared → atomic Transaction creation (D-01/D-02) touches `accounting` (creates a `Transaction`) from the new apps — reuse the services pattern, keep the boundary clean (import the transaction-creation service, don't duplicate ledger logic).
- `dispatch_due_reminders` reads `NotificationPreference.lead_time` and creates `NotificationEvent`s — the first consumer of Phase 5's stored lead-time.
- The combined dashboard aggregates upcoming cheques + recurring occurrences (+ optionally pending-cheque "expected" figures per D-03) — read-only aggregation across both new apps.

</code_context>

<specifics>
## Specific Ideas

- Cheques and recurring items generate REAL ledger transactions on paid/cleared (with a confirm step) rather than being a separate bookkeeping silo — this was a deliberate choice to keep balances/reports trustworthy and avoid double manual entry.
- A pending cheque must never silently alter the real balance — "expected/upcoming" is shown separately, explicitly informational.
- Escalating reminders (lead-time + day-of + overdue, + bounced follow-up) were chosen over a single reminder — the user wants to be insistently reminded about due dates, which is the whole point of the Iranian cheque/installment tracking use case.
- Combined upcoming/due dashboard was chosen over management-screens-only — the at-a-glance "what's coming" view is the payoff of tracking these.

</specifics>

<deferred>
## Deferred Ideas

- SAYAD cheque status-inquiry integration + Central Bank bounce credit-rating (white/yellow/orange/…/red) — explicitly out of scope; a personal tracker doesn't need the issuer credit-rating system.
- "Presented/in-clearing" intermediate cheque state — not this phase (D-04 uses the 4-state set); revisit only if a real need surfaces.
- "Endorsed/transferred" cheque state (passing a received cheque to a third party) — noted as a real-world case, deferred.
- Arbitrary/weekly/custom recurring cadence — monthly-only this phase (D-05).
- Partial payments on an installment, and mid-stream editing that retroactively rewrites past occurrences — not designed this phase; lean toward edits affecting only future occurrences (planner's discretion, but full partial-payment support is deferred).
- Multi-currency conversion for the dashboard's aggregate "expected" figures — follows Phase 4's per-currency, never-blended rule; true conversion stays Phase 10.

</deferred>

---

*Phase: 06-cheques-recurring-bills-installments*
*Context gathered: 2026-07-16*
