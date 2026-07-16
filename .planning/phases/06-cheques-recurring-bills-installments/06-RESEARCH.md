# Phase 6: Cheques & Recurring Bills/Installments - Research

**Researched:** 2026-07-16
**Domain:** Django FSM state machines, cross-app atomic ledger writes, Celery-beat occurrence materialization + escalating due-date reminders through the Phase 5 notification pipeline
**Confidence:** HIGH (stack + existing-code audit verified against the live repo; django-fsm-2 version verified against PyPI; the Jalali-monthly-cadence question is the one genuine open design decision, flagged explicitly)

## Summary

Phase 6 adds two owner-scoped tracking domains — **cheques** (issued/received, 4-state FSM lifecycle) and **recurring items** (monthly bills/installments with per-period occurrence rows) — that generate real Phase 4 `Transaction` rows at the paid/cleared moment (D-01) via a prefilled confirmation step (D-02), and produce escalating due-date reminders as `NotificationEvent` rows consumed by the already-built Phase 5 dispatcher (D-07/D-08). This is the project's **first FSM** and the **first consumer of Phase 5's stored `lead_time_days`** preference.

The existing codebase is unusually well-aligned for this work: `OwnedModel`/`OwnedModelViewSet` give structural owner-scoping; `apps/accounting/services.py` establishes the exact `@transaction.atomic` cross-cutting-service pattern the mark-paid flow reuses; the notification producer contract is literally "create a `NotificationEvent` row, done" (a `post_save` signal already queues `dispatch_notification` on commit); `NotificationEvent` already carries a nullable `dedupe_key` with a conditional unique constraint purpose-built for exactly this phase's per-(item×stage×period) dedupe; and `NotificationPreference.lead_time_days` already exists, stored-but-unread, waiting for `dispatch_due_reminders` to consume it. The frontend has `AddTransactionDialog` (prefill source for D-02), `apiDate`/`formatMoney`/`currencyOptions` (reuse verbatim), and an established TanStack-Query hook + nav/route convention.

**Primary recommendation:** Add `django-fsm-2==4.2.4` (import name stays `django_fsm`), create two apps (`apps.cheques`, `apps.recurring`), model status as an `FSMField(protected=True)` with `@transition`-decorated methods, expose transitions as DRF `@action` endpoints (never a writable status field), do the mark-paid/mark-cashed write in a new `@transaction.atomic` service that creates the `Transaction` + advances the FSM/occurrence + sets a back-link FK in one block, materialize occurrences with a **Jalali-month step** (via `jdatetime`, stored Gregorian) guarded by `get_or_create` idempotency, and produce escalating reminders from a single daily `dispatch_due_reminders` scan that `get_or_create`s `NotificationEvent`s keyed by a `dedupe_key` of `{domain}:{id}:{period}:{stage}`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Cheque status lifecycle (pending→cashed/bounced/cancelled) | API/Backend (`apps.cheques` FSM) | — | Valid-transition enforcement + side-effects belong server-side; never a client-mutated status |
| Recurring per-period status tracking | API/Backend (`apps.recurring` Occurrence rows) | Celery (materialize + overdue) | Status is derived/persisted server-side; occurrences materialized by beat task |
| Mark-paid / mark-cashed → Transaction | API/Backend (`services.py` atomic) | — | Cross-app ledger write must be atomic + reuse Phase 4 ledger; not client-composed |
| Prefilled confirmation form (D-02) | Frontend (`AddTransactionDialog` reuse) | API/Backend (dedicated endpoint accepts confirmed payload) | UI prefill + user edit, then one atomic backend endpoint links + transitions |
| Occurrence materialization | Celery beat (`materialize_recurring_occurrences`) | — | Scheduled, idempotent, no request-path involvement |
| Escalating due-date reminders | Celery beat (`dispatch_due_reminders`, PRODUCER) | Notifications (dispatcher fan-out) | Producer creates `NotificationEvent` only; delivery is Phase 5's decoupled dispatcher |
| Combined Upcoming/Due dashboard | Frontend (read-only aggregation) | API/Backend (aggregation endpoint) | Cross-domain at-a-glance view; reads both apps, mutates nothing |
| Due-date entry/display | Frontend (`react-multi-date-picker` + `apiDate`) | — | Jalali↔Gregorian only at the picker boundary (D-10); DB stays Gregorian |

## Standard Stack

### Core (new this phase)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| django-fsm-2 | 4.2.4 | Cheque status FSM; centralized valid-transition enforcement + side-effect hooks | `[VERIFIED: pypi.org/pypi/django-fsm-2/json]` Maintained (django-commons) successor to the abandoned `kmmbvnr/django-fsm`; Production/Stable, MIT. ARCHITECTURE.md §Cheque/status lifecycle mandates it. |

**Version verification** `[VERIFIED: pypi.org 2026-03-16 release]`:
- `django-fsm-2==4.2.4` — released **2026-03-16**, classifiers list Django 4.2/5.0/5.1/**5.2**/6.0 and Python 3.10–3.14. Project runs Django **5.2.16** + Python 3.12-ish → compatible.
- Runtime deps: `django>=4.2.29`, `django-stubs-ext`, `typing-extensions` (py<3.12 only), `graphviz` (optional, viz only — do not install).
- **Import name is unchanged:** `from django_fsm import FSMField, transition, TransitionNotAllowed, can_proceed` `[VERIFIED: github.com/django-commons/django-fsm-2 README + WebSearch]`. The distribution is `django-fsm-2` but the Python module stays `django_fsm` (drop-in for the original). Add `django-fsm-2==4.2.4` to `backend/requirements/base.txt` (baked into backend + celery images). It does **not** need to be added to `INSTALLED_APPS` (it ships no models/migrations of its own — it's a field + decorator library).

### Supporting (already installed — reuse verbatim)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| jdatetime | 5.3.0 | Jalali↔Gregorian conversion (`apps/core/dates.py`) + **Jalali-month arithmetic** for cadence | Already a dep; use for next-due stepping so no `python-dateutil` is added |
| celery | 5.6.3 | Two new beat tasks | Beat schedule already wired (`CELERY_BEAT_SCHEDULE` in base.py) |
| django-celery-beat | 2.9.0 | DatabaseScheduler syncs beat entries | Add two entries; note stable-name caveat below |
| djangorestframework | 3.17.1 | ViewSets/serializers/`@action` transition endpoints | Same patterns as `apps.accounting` |
| django-filter | 25.2 | List filtering (direction, status, kind) | Same `DjangoFilterBackend` pattern |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| django-fsm-2 | Plain `CharField` + manual guards | Rejected by D-04/ARCHITECTURE.md — ad-hoc mutation loses centralized valid-transition enforcement and the single side-effect hook point |
| django-fsm-2 | `drf-fsm` (auto-generates transition endpoints) | Adds a dependency to save ~10 lines of `@action`; explicit `@action` endpoints are clearer and match the repo's hand-written viewset style. **Do not adopt.** |
| jdatetime month step | `python-dateutil.relativedelta` (Gregorian months) | dateutil is not a dep and gives *Gregorian* months, which drift against the user's Jalali mental model — see Cadence decision below |

**Installation:**
```bash
# add to backend/requirements/base.txt, then rebuild images
django-fsm-2==4.2.4
```

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| RECUR-01 | Define a recurring monthly expense or loan installment with amount, cadence, due date | `RecurringItem` model (kind bill\|installment, amount+currency, monthly schedule, start/next-due, optional installment_count/end_date, linked_account, category) — Data Model §; CRUD via `OwnedModelViewSet` |
| RECUR-02 | System tracks each recurring item's status each period (paid/unpaid/overdue) | `Occurrence` rows materialized daily (`materialize_recurring_occurrences`); status unpaid→paid (on confirm) / overdue (derived-at-read or task-flip) — Occurrence Materialization § |
| CHEQ-01 | Record an issued cheque (payee, amount, due date, linked account) | `Cheque(direction="issued")` — Data Model §; `linked_account` FK |
| CHEQ-02 | Record a received cheque (payer, amount, due date) | `Cheque(direction="received")` — same model, `payer` field; linked_account nullable |
| CHEQ-03 | Track cheque status (pending, cashed, bounced, cancelled) | 4-state `FSMField` + `@transition` methods; DRF `@action` per transition — FSM § |
| CHEQ-04 | Reminded of upcoming cheque due dates via shared notification system | `dispatch_due_reminders` creates `NotificationEvent`s consumed by Phase 5 dispatcher — Reminders § |
</phase_requirements>

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Marking a recurring occurrence **paid**, or a cheque **cashed/cleared**, creates a real Phase 4 `Transaction` (expense for paid bill/installment/issued cheque; income for a received cheque that clears) — flows into balances + reports like any other transaction. Recurring items and cheques are templates that *generate* real ledger entries; not a parallel bookkeeping silo.
- **D-02:** Creating the Transaction is a **confirmation step with prefilled details**, not fully automatic. Marking paid/cleared opens a transaction form prefilled from the item (amount, linked account, category, date) the user confirms/edits before it is recorded. Prefill reuses Phase 4's `AddTransactionDialog` conventions.
- **D-03:** A cheque affects the account balance **only when it clears**. Pending/bounced/cancelled cheques never change the actual balance. Pending cheques may be surfaced as an informational "upcoming"/"expected" figure (combined dashboard), clearly separate from the real balance — no phantom/earmarked-balance state.
- **D-04:** Four cheque states, no intermediate "presented/in-clearing": `pending → cashed | bounced | cancelled`. `cashed` (وصول شده) creates the Transaction (D-01); `bounced` (برگشت خورده) stays visible with a follow-up reminder; `cancelled` (ابطال شده) = stop-payment before due. No endorsed/transferred state. Model with `django-fsm-2` (centralized enforcement; natural place to emit `NotificationEvent` on `bounced`), not an ad-hoc CharField.
- **D-05:** Cadence is **monthly**. A recurring item is either **open-ended** OR has a **fixed installment count / end date** (loan: e.g. 36 payments, then auto-completes). No weekly/custom-interval engine this phase.
- **D-06:** Per-period status (RECUR-02) via **per-period occurrence rows**: a daily Celery task materializes each period's expected occurrence (due date + expected amount). Each occurrence is `unpaid` until marked paid (D-02 confirmation → Transaction), flips to `overdue` automatically once due date passes while unpaid. Gives real per-period history for reminders (D-08) and Phase 11 predictions.
- **D-07:** All reminders are produced by creating a `NotificationEvent` only — this phase's scan/FSM never call channel code directly (locked Event→Dispatcher→Channel boundary). The daily `dispatch_due_reminders` scan reads the user's stored lead-time preference (Phase 5 setting nothing consumed until now).
- **D-08:** Reminders are **escalating**: (a) when it enters the lead-time window (N days before due), (b) again on the due date, (c) once when it goes overdue. A bounced cheque also produces a follow-up reminder. Each (item × stage) fires at most once — deduped so the same stage never re-sends on subsequent daily scans. Exact `dedupe_key` construction is Claude's discretion, guided by Phase 5's nullable-key + conditional-unique pattern.
- **D-09:** A **combined "Upcoming/Due" dashboard** (everything due soon across cheques + recurring in one timeline) PLUS two management screens: **Cheques** (issued/received lists + transitions) and **Recurring** (bills/installments + per-period status). The two management screens each get a nav entry alongside Accounts/Categories/Transactions; the dashboard's nav placement is Claude's discretion (could be the authenticated landing route).
- **D-10:** Due dates follow the exact Phase 4 convention: stored Gregorian, entered/displayed via `react-multi-date-picker` in the user's `calendar_pref`, Persian digits in `fa`, conversion at the picker boundary via the existing `apiDate` utility. No new date decision — reuse.

### Claude's Discretion
- Exact `dedupe_key` construction for escalating reminders (one per item × stage × period), following Phase 5's pattern.
- Combined dashboard grouping/sorting (by due date, by type, overdue-first) and whether it's the authenticated landing route.
- Cheque model fields beyond essentials (cheque/serial number, SAYAD ID, bank name, note) — include a cheque-number field; SAYAD-based bounce credit-rating is explicitly NOT in scope.
- Bounced-cheque follow-up reminder copy and cadence.
- `materialize_recurring_occurrences` timing / how far ahead occurrences are materialized.
- Whether cheques carry their own currency field or inherit the linked account's currency (lean: explicit amount + currency reusing `CURRENCY_CHOICES`, since a received cheque may lack a matching linked account).
- FSM library exact wiring, migration shape, admin registration.

### Deferred Ideas (OUT OF SCOPE)
- SAYAD cheque status-inquiry integration + Central Bank bounce credit-rating (white/yellow/…/red).
- "Presented/in-clearing" intermediate cheque state.
- "Endorsed/transferred" cheque state (passing a received cheque to a third party).
- Arbitrary/weekly/custom recurring cadence — monthly-only this phase.
- Partial payments on an installment, and mid-stream editing that retroactively rewrites past occurrences (lean toward edits affecting only future occurrences).
- Multi-currency conversion for dashboard aggregate "expected" figures (per-currency, never-blended, per Phase 4; true conversion stays Phase 10).
</user_constraints>

## Data Model Specifics

All three models inherit `apps.core.models.OwnedModel` (owner FK + created_at/updated_at + `.for_user()` manager). Money is `DecimalField(max_digits=20, decimal_places=3)` — the repo-wide precision ceiling (Account/Transaction use exactly this) `[VERIFIED: apps/accounting/models.py]`. Due dates are `DateField` (never `DateTimeField` — PITFALLS.md Pitfall 3), stored Gregorian. Currency reuses `from apps.users.models import CURRENCY_CHOICES` (the accounting app imports it the same way) — **no new enum** `[VERIFIED: apps/accounting/models.py line 4]`.

### `apps.cheques.models.Cheque(OwnedModel)`

```python
# Source: synthesized from ARCHITECTURE.md §Conceptual Data Model + D-04 + discretion
from django_fsm import FSMField, transition, TransitionNotAllowed
from apps.users.models import CURRENCY_CHOICES

DIRECTION_CHOICES = [("issued", "Issued"), ("received", "Received")]
CHEQUE_STATUS_CHOICES = [
    ("pending", "Pending"), ("cashed", "Cashed"),
    ("bounced", "Bounced"), ("cancelled", "Cancelled"),
]

class Cheque(OwnedModel):
    direction = models.CharField(max_length=10, choices=DIRECTION_CHOICES)
    # payee (issued: to whom) / payer (received: from whom) — one free-text
    # counterparty field is simplest; label flips by direction in the UI.
    counterparty = models.CharField(max_length=200)
    amount = models.DecimalField(max_digits=20, decimal_places=3)  # never Float
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)
    due_date = models.DateField(db_index=True)   # Gregorian; Jalali only at UI boundary
    linked_account = models.ForeignKey(          # nullable for received (D-discretion)
        "accounting.Account", on_delete=models.PROTECT,
        related_name="cheques", null=True, blank=True,
    )
    cheque_number = models.CharField(max_length=32, blank=True, default="")  # discretion
    bank_name = models.CharField(max_length=100, blank=True, default="")     # discretion
    note = models.CharField(max_length=500, blank=True, default="")
    status = FSMField(default="pending", protected=True, choices=CHEQUE_STATUS_CHOICES)
    # Back-link to the ledger row created on cash (D-01). SET_NULL so deleting the
    # Transaction doesn't cascade-delete the cheque; a nulled txn + cashed status is
    # a recoverable inconsistency flagged in the UI (see Runtime/edge notes).
    transaction = models.OneToOneField(
        "accounting.Transaction", on_delete=models.SET_NULL,
        related_name="cheque", null=True, blank=True,
    )

    class Meta:
        ordering = ["due_date", "-id"]   # set explicit ordering (Phase-1 deferred item)
```

**`counterparty` vs separate payee/payer:** a single `counterparty` field with a direction-driven UI label is simpler than two mutually-exclusive nullable fields and matches CHEQ-01/02 (payee for issued, payer for received). `[ASSUMED]` — a planner may prefer explicit `payee`/`payer`; either satisfies the requirements. Flagged in Assumptions Log.

### `apps.recurring.models.RecurringItem(OwnedModel)` + `Occurrence(OwnedModel)`

```python
KIND_CHOICES = [("bill", "Bill"), ("installment", "Installment")]

class RecurringItem(OwnedModel):
    kind = models.CharField(max_length=12, choices=KIND_CHOICES)
    name = models.CharField(max_length=200)
    amount = models.DecimalField(max_digits=20, decimal_places=3)  # expected per-period
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)
    linked_account = models.ForeignKey(
        "accounting.Account", on_delete=models.PROTECT, related_name="recurring_items")
    category = models.ForeignKey(              # expense category the generated txn uses
        "accounting.Category", on_delete=models.PROTECT, related_name="recurring_items")
    start_date = models.DateField()            # first period's due date (Gregorian)
    # Monthly cadence (D-05). next_due_date is the anchor the materialize task rolls.
    next_due_date = models.DateField(db_index=True)
    # Termination (D-05): open-ended when both null; else fixed count or hard end date.
    installment_count = models.PositiveSmallIntegerField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)  # auto-completes to False when done

    class Meta:
        ordering = ["next_due_date", "-id"]

OCCURRENCE_STATUS_CHOICES = [
    ("unpaid", "Unpaid"), ("paid", "Paid"), ("overdue", "Overdue"),
]

class Occurrence(OwnedModel):
    recurring_item = models.ForeignKey(
        RecurringItem, on_delete=models.CASCADE, related_name="occurrences")
    period = models.CharField(max_length=7)     # natural dedupe key, e.g. Jalali "1404-07"
    due_date = models.DateField(db_index=True)  # Gregorian
    expected_amount = models.DecimalField(max_digits=20, decimal_places=3)
    status = models.CharField(  # plain CharField, NOT FSM — simple 3-state, no side-effects
        max_length=10, choices=OCCURRENCE_STATUS_CHOICES, default="unpaid")
    transaction = models.OneToOneField(         # set on pay (D-01)
        "accounting.Transaction", on_delete=models.SET_NULL,
        related_name="occurrence", null=True, blank=True)

    class Meta:
        ordering = ["due_date", "-id"]
        constraints = [
            models.UniqueConstraint(            # idempotent materialization key
                fields=["recurring_item", "period"], name="uniq_recurring_period"),
        ]
```

**Why Occurrence status is a plain CharField, not FSM:** it has only 3 states, no side-effects fire on its transitions (the ledger write happens in the pay service, not on a status transition), and `overdue` may be derived-at-read rather than a real transition. The FSM library earns its keep on `Cheque` (side-effect on bounce) but is overkill for occurrences. `[ASSUMED]` — planner discretion.

**Currency on cheque (discretion resolved):** give `Cheque` an explicit `amount` + `currency` (reusing `CURRENCY_CHOICES`) rather than inheriting from `linked_account`, because a received cheque may have no linked account or a different-currency one. This matches the CONTEXT.md lean.

## Architecture Patterns

### System Architecture Diagram

```
                         ┌─────────────────────────────────────────────┐
  User (browser)         │  Frontend (React + MUI + TanStack Query)     │
  ── creates cheque ────▶│  features/cheques  features/recurring        │
  ── marks paid/cashed ─▶│  features/dashboard (combined Upcoming/Due)  │
                         │  reuses AddTransactionDialog for D-02 prefill │
                         └───────────────┬─────────────────────────────┘
                                         │ /api/cheques/  /api/recurring-items/
                                         │ /api/occurrences/  /api/upcoming/
                                         ▼
   ┌──────────────────────────── API layer (DRF) ───────────────────────────────┐
   │  ChequeViewSet (OwnedModelViewSet)                                           │
   │    ├─ CRUD (pending cheques)                                                 │
   │    └─ @action cash / bounce / cancel  ──┐                                    │
   │  RecurringItemViewSet (CRUD)            │                                    │
   │  OccurrenceViewSet                      │  transition endpoints              │
   │    └─ @action pay  ──────────────────┐  │  validate via can_proceed()        │
   │  UpcomingView (read-only aggregation) │  │                                   │
   └───────────────────────────────────────┼──┼────────────────────────────────-─┘
                                           ▼  ▼
        ┌──────────────── apps.cheques.services / apps.recurring.services ───────┐
        │  @transaction.atomic:                                                  │
        │    cash_cheque(cheque, confirmed_txn_payload):                         │
        │        txn = Transaction.objects.create(... income/expense ...)        │
        │        cheque.transaction = txn                                        │
        │        cheque.cash()          # FSM pending→cashed, guarded            │
        │        cheque.save()                                                   │
        │    pay_occurrence(occ, confirmed_txn_payload): (same shape)            │
        │  bounce_cheque(cheque): cheque.bounce() ── emits NotificationEvent     │
        └───────────────────────────┬───────────────────────────────────────────┘
                                     │ writes                    │ creates event only
                                     ▼                           ▼
                    ┌──────────────────────────┐   ┌──────────────────────────────┐
                    │ accounting.Transaction    │   │ notifications.NotificationEvent│
                    │ (Phase 4 ledger; balances │   │  post_save signal →           │
                    │  + reports update)        │   │  on_commit dispatch_notification│
                    └──────────────────────────┘   └──────────────┬───────────────┘
                                                                   ▼
                                              ┌────────────────────────────────────┐
   Celery beat (daily):                       │ Phase 5 dispatcher (UNCHANGED):     │
   ┌────────────────────────────────────┐     │  render_message → in-app/email/     │
   │ materialize_recurring_occurrences  │     │  telegram fan-out per preference    │
   │   rolls next_due_date (Jalali step)│     └────────────────────────────────────┘
   │   get_or_create Occurrence per period                    ▲
   │ dispatch_due_reminders (PRODUCER)  │─── get_or_create NotificationEvent
   │   scans cheques + occurrences      │     keyed by dedupe_key
   │   reads NotificationPreference      │    {domain}:{id}:{period}:{stage}
   │   .lead_time_days                  │
   └────────────────────────────────────┘
```

The daily reminder scan is a **producer** living in the cheques/recurring domain — it creates `NotificationEvent`s and nothing else; the Phase 5 dispatcher (already built and verified) is untouched. This preserves the locked `cheques/recurring ↔ notifications` decoupling (ARCHITECTURE.md §Bounded contexts line 414).

### Recommended Project Structure

```
backend/apps/
├── cheques/                    # mirrors apps/accounting shape exactly
│   ├── models.py               # Cheque (FSMField + @transition methods)
│   ├── serializers.py          # ChequeSerializer (status read-only)
│   ├── services.py             # cash_cheque() @transaction.atomic
│   ├── tasks.py                # (reminder scan may live here or in recurring)
│   ├── viewsets.py             # ChequeViewSet + @action cash/bounce/cancel
│   ├── filters.py              # direction/status filters
│   ├── admin.py                # OwnedModelAdmin registration
│   ├── migrations/
│   └── tests/
├── recurring/
│   ├── models.py               # RecurringItem + Occurrence
│   ├── serializers.py
│   ├── services.py             # pay_occurrence() @transaction.atomic
│   ├── tasks.py                # materialize_recurring_occurrences (+ maybe dispatch scan)
│   ├── viewsets.py             # RecurringItemViewSet, OccurrenceViewSet, UpcomingView
│   ├── filters.py
│   ├── admin.py
│   ├── migrations/
│   └── tests/

frontend/src/
├── features/cheques/           # ChequesPage (issued/received lists + transition buttons)
├── features/recurring/         # RecurringPage (items + per-period occurrence status)
├── features/dashboard/         # UpcomingDuePage (combined timeline, D-09)
├── lib/api/useCheques.ts       # TanStack Query hooks (mirror useTransactions.ts)
├── lib/api/useRecurring.ts
├── lib/api/useUpcoming.ts
├── i18n/locales/{en,fa}/cheques.json | recurring.json | dashboard.json
```

Both apps must be added to `INSTALLED_APPS` in `base.py` (after `apps.accounting`/`apps.notifications`) and their viewsets registered in `backend/api/urls.py` (mirror the accounting registrations). `[VERIFIED: backend/api/urls.py, backend/config/settings/base.py]`

### Pattern 1: FSM status field + transition methods (django-fsm-2)

```python
# Source: github.com/django-commons/django-fsm-2 README [VERIFIED]
from django_fsm import FSMField, transition, TransitionNotAllowed

class Cheque(OwnedModel):
    status = FSMField(default="pending", protected=True, choices=CHEQUE_STATUS_CHOICES)

    @transition(field=status, source="pending", target="cashed")
    def cash(self):
        """Side-effect-free here — the Transaction is created by the atomic service
        BEFORE calling this; this method just guards the pending→cashed edge.
        The service sets self.transaction then calls self.cash()."""
        pass

    @transition(field=status, source="pending", target="bounced")
    def bounce(self):
        """D-04: emit a follow-up-reminder NotificationEvent on bounce. Safe inside
        the atomic service — the NotificationEvent post_save signal defers dispatch
        to transaction.on_commit, so a rollback also cancels the notification."""
        from apps.notifications.models import NotificationEvent
        NotificationEvent.objects.get_or_create(
            owner=self.owner,
            dedupe_key=f"cheque:{self.pk}:bounced",
            defaults={"event_type": "cheque_bounced",
                      "context": {"cheque_id": self.pk, "amount": str(self.amount),
                                  "currency": self.currency}},
        )

    @transition(field=status, source="pending", target="cancelled")
    def cancel(self):
        pass
```

Key facts `[VERIFIED: README + WebSearch]`:
- `FSMField` is a `CharField` subclass. `protected=True` makes direct assignment (`cheque.status = "x"`) raise `AttributeError` — the *only* way to change status is a `@transition` method. This is the structural guarantee D-04 wants.
- A `@transition` method **changes state in memory only**; you must call `cheque.save()` afterward to persist (do it inside the atomic service).
- Calling a transition from an illegal source raises `TransitionNotAllowed`. Guard with `can_proceed(cheque.cash)` or catch `TransitionNotAllowed` → map to HTTP 409.
- `source` accepts a string, a list, `'*'` (any), or `'+'` (any except target). For this 4-state machine all three transitions have `source="pending"`.
- **DRF integration:** because `FSMField` is a `CharField`, a `ModelSerializer` will render it, but you MUST mark it **read-only** (`status = serializers.CharField(read_only=True)` or list it in `read_only_fields`) so no client can PATCH it directly — transitions happen only via `@action` endpoints. `[VERIFIED: WebSearch — standard drf+fsm guidance]`

### Pattern 2: Transition exposed as a DRF `@action` (one endpoint per transition)

```python
# Source: mirrors apps/accounting/viewsets.py @action + services delegation [VERIFIED pattern]
from django_fsm import TransitionNotAllowed
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from . import services

class ChequeViewSet(OwnedModelViewSet):
    queryset = Cheque.objects.all()
    serializer_class = ChequeSerializer

    @action(detail=True, methods=["post"])
    def cash(self, request, pk=None):
        cheque = self.get_object()   # already owner-scoped via OwnedModelViewSet
        payload = ConfirmedTxnSerializer(data=request.data, context={"request": request})
        payload.is_valid(raise_exception=True)
        try:
            cheque = services.cash_cheque(cheque=cheque, owner=request.user,
                                          **payload.validated_data)
        except TransitionNotAllowed:
            raise ValidationError({"detail": "invalid_transition"})  # → 400/409
        return Response(ChequeSerializer(cheque).data)

    @action(detail=True, methods=["post"])
    def bounce(self, request, pk=None):
        cheque = self.get_object()
        try:
            cheque.bounce(); cheque.save()
        except TransitionNotAllowed:
            raise ValidationError({"detail": "invalid_transition"})
        return Response(ChequeSerializer(cheque).data)
    # cancel() analogous
```

**Recommendation: one `@action` per transition** (`cash`/`bounce`/`cancel`) rather than a single `status`-change endpoint that validates the target against an allowed map. Reasons: (1) `cash` needs a confirmed-transaction body while `bounce`/`cancel` don't — different contracts; (2) explicit endpoints self-document; (3) matches the repo's existing `@action` style (`TransactionViewSet.summary`, `TransferViewSet`). `[VERIFIED: apps/accounting/viewsets.py]`

### Pattern 3: The atomic mark-paid / mark-cashed → Transaction service (D-01/D-02)

This is the load-bearing cross-app boundary. **There is no generic `create_transaction` service in `apps/accounting/services.py` today** — that module only has transfer functions `[VERIFIED: apps/accounting/services.py]`. Transactions are normally created via the DRF serializer or `Transaction.objects.create`. For D-01's atomicity requirement, the cheque/recurring service creates the `Transaction` row **directly** (owner-scoped, sign-correct) and links it, all in one block:

```python
# Source: mirrors apps/accounting/services.py @transaction.atomic pattern [VERIFIED]
from django.db import transaction
from apps.accounting.models import Transaction

@transaction.atomic
def cash_cheque(*, cheque, owner, account, category, amount, date, note=""):
    """D-01/D-02: create the ledger Transaction from the user-CONFIRMED payload,
    link it to the cheque, and advance the FSM — all-or-nothing. `amount` here is
    the confirmed (possibly-edited) magnitude; sign derives from direction:
      issued cheque cashed  -> expense (money leaves)   -> negative
      received cheque clears -> income  (money arrives) -> positive
    """
    kind = "expense" if cheque.direction == "issued" else "income"
    signed = -amount if kind == "expense" else amount
    txn = Transaction.objects.create(
        owner=owner, kind=kind, account=account,
        category=category,                         # required non-null for expense/income
        income_source=None,                        # received-cheque income_source: see note
        amount=signed, date=date, note=note,
    )
    cheque.transaction = txn
    cheque.cash()          # FSM guard pending→cashed (raises TransitionNotAllowed if not)
    cheque.save()
    return cheque
```

**Backend contract for D-02 (confirmation step):** the frontend prefills `AddTransactionDialog` from the cheque/occurrence (amount, linked_account, category, date), the user edits, then submits the **confirmed** payload to the transition endpoint (`POST /api/cheques/{id}/cash/` or `POST /api/occurrences/{id}/pay/`) — **not** to the generic `/api/transactions/` endpoint. The endpoint's service creates the Transaction + links + advances atomically. This keeps D-01's atomicity ("create Transaction + advance occurrence/FSM together") and avoids a two-request race where a Transaction exists but the link/transition failed.

**Linkage (resolved):** `cheque.transaction` (OneToOne, `SET_NULL`) and `occurrence.transaction` (OneToOne, `SET_NULL`). SET_NULL (not CASCADE/PROTECT) chosen so deleting a ledger Transaction later doesn't destroy the cheque/occurrence history; a `cashed` cheque with a nulled transaction is a recoverable inconsistency the UI can surface. `[ASSUMED]` — PROTECT is a defensible alternative (forbid deleting a Transaction that backs a cheque); flag for planner.

**income_source problem for received cheques:** an income `Transaction` requires a non-null `income_source` (D-04 rule, enforced in `TransactionSerializer.validate` — but the service bypasses the serializer) `[VERIFIED: apps/accounting/serializers.py lines 155-163]`. The DB has no CHECK for this (it's serializer-level only), so `Transaction.objects.create` with `income_source=None` will **succeed at the DB layer** but produce a row the reporting summary groups under a null source. **Options:** (a) add an `income_source` FK to `Cheque` (received cheques pick one at confirm time), or (b) auto-create/reuse a system "Cheque" IncomeSource. **Recommendation:** the confirmation dialog (D-02) should collect `income_source` for received cheques just as the income transaction form does — reuse the exact `AddTransactionDialog` income layout. Flag this as a required field in the confirm payload for received cheques. `[VERIFIED: serializer rule + gap]`

### Anti-Patterns to Avoid
- **Writable `status` field:** never let a client PATCH `cheque.status`. `protected=True` + read-only serializer + `@action`-only transitions. (D-04.)
- **Calling channel code from the scan/FSM:** the reminder scan and `bounce()` create `NotificationEvent` rows only — never import `EmailChannel`/`TelegramChannel`. (Locked boundary.)
- **Creating the Transaction in the request path then transitioning in a second request:** breaks D-01 atomicity. One atomic service, one endpoint.
- **Gregorian-month cadence stepping:** drifts against the Jalali calendar the user thinks in — see below.
- **`DateTimeField` for due dates:** use `DateField` (PITFALLS.md Pitfall 3).
- **Float anywhere near amounts:** `DecimalField` on models, `str` in `NotificationEvent.context` JSON (JSONField coerces float) `[VERIFIED: notifications/models.py docstring].`

## Occurrence Materialization & Monthly Cadence (D-05/D-06)

### The Jalali-vs-Gregorian month decision (THE genuine open question)

Dates are stored Gregorian (D-10), but "monthly" for an Iranian user managing bills/installments almost always means **the same Jalali day-of-month each Jalali month** (e.g. "the 15th of every month" = the 15th of each Jalali month, whose Gregorian date shifts ~19–21 days). Stepping by a *Gregorian* month (`relativedelta(months=1)`) would slowly drift relative to the user's mental calendar and land installment due dates on visibly "wrong" Jalali days.

**Recommendation: step by Jalali month, computed via `jdatetime` (already a dependency), store the result Gregorian.** This adds no new dependency and matches the app's Jalali-first orientation. `[ASSUMED — needs user confirmation]`: the CONTEXT.md decisions don't explicitly resolve which calendar defines "monthly"; D-10 only fixes storage/display. This is the single most important thing to confirm with the user before planning the materialize task. Flagged in Assumptions Log (A-CADENCE).

```python
# Source: jdatetime 5.3.0 API + apps/core/dates.py conventions [VERIFIED dep]
import jdatetime
import datetime as dt

def next_jalali_month(greg: dt.date) -> dt.date:
    """Advance a Gregorian date by ONE Jalali month, clamping the day to the target
    month's length (handles Esfand 29/30 and 31→30 rollovers). Returns Gregorian."""
    j = jdatetime.date.fromgregorian(date=greg)
    year, month, day = j.year, j.month + 1, j.day
    if month > 12:
        year, month = year + 1, 1
    # Clamp: Farvardin–Shahrivar=31, Mehr–Bahman=30, Esfand=29/30 (leap).
    last = jdatetime.date(year, month, 1).j_days_in_month  # jdatetime exposes this
    day = min(day, last)
    return jdatetime.date(year, month, day).togregorian()
```

> Verify `j_days_in_month` (or the equivalent month-length accessor) against the installed jdatetime 5.3.0 at implementation time — the attribute name should be confirmed live in the container (the Phase 2 team live-confirmed jdatetime leap-year behavior exactly this way per STATE.md). `[CITED: STATE.md Plan 02-01 live-verification precedent]`

**Esfand edge cases (PITFALLS.md Pitfall 3/4):** an item due on the 31st (only Farvardin–Shahrivar have 31 days) or 30th of Esfand (only leap years) must clamp to the month's real last day. The `min(day, last)` clamp above handles this. Write round-trip tests covering an Esfand-30 (leap) → non-leap-year step and a day-31 → 30-day-month step.

### The `materialize_recurring_occurrences` daily beat task

```python
# Source: ARCHITECTURE.md §Scheduled tasks + PITFALLS.md Pitfall 6 (idempotency) [CITED]
@shared_task
def materialize_recurring_occurrences():
    """Daily. For each active RecurringItem, ensure occurrences exist up to a
    horizon (recommend: through next_due_date + one lead-window buffer, so the
    reminder scan always has the upcoming occurrence to remind on). Idempotent by
    construction via get_or_create on (recurring_item, period)."""
    horizon = timezone.localdate() + timedelta(days=MATERIALIZE_AHEAD_DAYS)  # e.g. 45
    for item in RecurringItem.objects.filter(is_active=True):
        due = item.next_due_date
        while due <= horizon:
            period = jdatetime.date.fromgregorian(date=due).strftime("%Y-%m")  # "1404-07"
            Occurrence.objects.get_or_create(
                recurring_item=item, period=period,          # UniqueConstraint = no dup
                defaults={"owner": item.owner, "due_date": due,
                          "expected_amount": item.amount, "status": "unpaid"},
            )
            # termination (D-05): stop at installment_count or end_date
            if _reached_termination(item):
                item.is_active = False; item.save(update_fields=["is_active"]); break
            due = next_jalali_month(due)
        item.next_due_date = due
        item.save(update_fields=["next_due_date"])
```

**Idempotency (PITFALLS.md Pitfall 6):** the `(recurring_item, period)` UniqueConstraint + `get_or_create` means re-running the task (retry, overlapping beat, manual trigger) never double-creates an occurrence. `period` as a Jalali `"YYYY-MM"` string is the natural key.

**How far ahead (discretion):** materialize through `today + ~45 days` so the lead-time reminder window (default 3, max 30 days) always has the next occurrence present. Small enough to avoid a large speculative backlog, large enough to cover the max lead time.

**Overdue computation (D-06) — two viable approaches, recommend hybrid:**
- **Derive-at-read for display:** an occurrence is visually overdue when `status == "unpaid" and due_date < today`. Always correct regardless of task timing; use this for list/dashboard rendering.
- **Persist the flip for the reminder event:** `dispatch_due_reminders` (below) detects the unpaid-past-due transition and both (a) sets `status = "overdue"` and (b) creates the overdue-stage `NotificationEvent`. Persisting gives a real "went overdue" moment for history/predictions (D-06 says "flips to overdue automatically").
- `[ASSUMED]` planner discretion on whether to persist or purely derive; the hybrid (persist in the daily task, derive as a safety net) is simplest and matches D-06's wording. Flag A-OVERDUE.

## Reminders: escalating scan + dedupe (D-07/D-08, CHEQ-04)

### The `dispatch_due_reminders` daily beat task (PRODUCER)

A single daily scan across **both** cheques and recurring occurrences (ARCHITECTURE.md: one scan, dedupe logic in one place). For each pending cheque and each unpaid occurrence it computes which escalation stage applies today and `get_or_create`s a `NotificationEvent`:

```python
# Source: ARCHITECTURE.md §Scheduled tasks + Phase 5 NotificationEvent shape [VERIFIED]
@shared_task
def dispatch_due_reminders():
    today = timezone.localdate()
    for pref in NotificationPreference.objects.select_related("user"):
        lead = pref.lead_time_days                    # Phase 5 field, first consumer
        window_start = today + timedelta(days=lead)
        user = pref.user
        # --- cheques (pending only) ---
        for cheque in Cheque.objects.for_user(user).filter(status="pending"):
            stage = _stage_for(cheque.due_date, today, lead)   # lead | due | overdue | None
            if stage:
                _emit(user, domain="cheque", obj=cheque, period=cheque.due_date.isoformat(),
                      stage=stage)
        # --- recurring occurrences (unpaid) ---
        for occ in Occurrence.objects.for_user(user).filter(status__in=["unpaid","overdue"]):
            stage = _stage_for(occ.due_date, today, lead)
            if stage:
                if stage == "overdue" and occ.status != "overdue":
                    occ.status = "overdue"; occ.save(update_fields=["status"])
                _emit(user, domain="occurrence", obj=occ, period=occ.period, stage=stage)

def _emit(user, *, domain, obj, period, stage):
    NotificationEvent.objects.get_or_create(
        owner=user,
        dedupe_key=f"{domain}:{obj.pk}:{period}:{stage}",   # per item×period×stage
        defaults={"event_type": f"{domain}_reminder",
                  "context": {"id": obj.pk, "stage": stage,
                              "amount": str(obj.amount if domain=="cheque"
                                            else obj.expected_amount),
                              "due_date": obj.due_date.isoformat()}},
    )
```

### dedupe_key construction (D-08, discretion resolved)

`NotificationEvent` already has `dedupe_key = CharField(null=True)` + a conditional unique constraint `uniq_owner_dedupe_key_notnull` on `(owner, dedupe_key) WHERE dedupe_key IS NOT NULL` `[VERIFIED: apps/notifications/models.py lines 67-79]`. Construct the key as:

```
{domain}:{obj_pk}:{period}:{stage}
  cheque:42:2025-09-15:lead      cheque:42:2025-09-15:due     cheque:42:2025-09-15:overdue
  occurrence:7:1404-07:lead      occurrence:7:1404-07:due     occurrence:7:1404-07:overdue
  cheque:42:bounced              (bounce follow-up, emitted from FSM bounce())
```

- **Use `get_or_create`, NOT `create`** — a raw `create` with a duplicate key raises `IntegrityError` (the unique constraint). `get_or_create` returns `(obj, created)`; the `post_save` signal only queues dispatch when `created=True` `[VERIFIED: notifications/signals.py lines 30-39]`, so a re-scan that finds the existing key silently no-ops. This is exactly the "each stage fires at most once across daily re-scans" requirement (D-08).
- `period` uses the occurrence's Jalali `period` string (naturally unique per period); for cheques the due_date ISO string serves as the "period" (a cheque has one due date).
- The bounce follow-up (D-04) uses a period-less key `cheque:{pk}:bounced` (fires once ever).

### `_stage_for` logic (the three escalation windows, D-08)

```
overdue : due_date <  today                         -> "overdue"
due     : due_date == today                         -> "due"
lead    : today < due_date <= today + lead_days     -> "lead"
else    : None (not yet in window / already handled)
```
Each daily scan emits at most one stage per item (the current one); dedupe prevents re-emitting a stage already sent on an earlier day. As the due date approaches, the item passes through lead → due → overdue, one distinct event each.

### Message registry additions (REQUIRED — will 500 otherwise)

`render_message(event, locale)` **raises `ValueError` on an unknown `event_type`** `[VERIFIED: notifications/messages.py lines 99-103]`. Phase 6 introduces new event types that MUST be added to the `MESSAGES` dict (en + fa) and the `LINKS` dict in `apps/notifications/messages.py`, or every dispatch of a Phase-6 event crashes the worker:
- `cheque_reminder`, `occurrence_reminder` (or per-stage variants), `cheque_bounced`.
- Provide `en` + `fa` title/body for each (the fa copy should use correct ZWNJ typography as the existing entries do).
- `LINKS[event_type]` should point at the client route for the item (e.g. `/cheques` or `/recurring`) so the in-app notification deep-links.
- **This is a cross-app edit to a Phase 5 file** — call it out as an explicit task; the copy is product copy and ideally comes from the phase UI-SPEC.

The `context` payload the renderer needs: whatever the message template interpolates (amount as **string**, due_date, counterparty/name, stage). Keep all Decimals as `str` in `context` (JSONField coerces floats — money rule) `[VERIFIED: notifications/models.py].`

## Celery Beat & Queue Wiring

Two new beat entries added to `CELERY_BEAT_SCHEDULE` in `backend/config/settings/base.py` (which currently holds only `poll-telegram-updates`) `[VERIFIED: base.py lines 249-254]`:

```python
CELERY_BEAT_SCHEDULE = {
    "poll-telegram-updates": {...},  # existing
    "materialize-recurring-occurrences": {
        "task": "apps.recurring.tasks.materialize_recurring_occurrences",
        "schedule": crontab(hour=1, minute=0),   # daily, early local hour
    },
    "dispatch-due-reminders": {
        "task": "apps.recurring.tasks.dispatch_due_reminders",  # or a shared module
        "schedule": crontab(hour=8, minute=0),   # daily, at a sensible reminder hour
    },
}
```

- **Queue routing:** `CELERY_TASK_ROUTES` only routes `apps.notifications.tasks.*` → `notifications` and `apps.assets.tasks.*` → `pricing` `[VERIFIED: base.py lines 227-233]`. New tasks under `apps.recurring.tasks`/`apps.cheques.tasks` match **no route**, so they land on Celery's **default queue named `celery`**. The worker runs `-Q celery,notifications` (live-verified in Phase 5) `[VERIFIED: STATE.md Plan 05-02]`, so the default `celery` queue **is consumed** — these tasks will run. No new queue or worker needed. (If a planner prefers explicit routing, add a route; not required.)
- **DatabaseScheduler stable-name caveat (Pitfall 8 in base.py comment):** entries are synced to `PeriodicTask` DB rows on beat startup; entries *removed* from the dict are NOT auto-deleted. Use stable names (`materialize-recurring-occurrences`, `dispatch-due-reminders`) and never rename casually. `[VERIFIED: base.py line 248 comment]`
- **`crontab` import:** `from celery.schedules import crontab` at the top of base.py (the existing entry uses a raw float `30.0`; the daily tasks want `crontab`).
- **TIME_ZONE caveat:** settings `TIME_ZONE = "UTC"`, `USE_TZ = True` `[VERIFIED: base.py lines 169-171]`. `crontab(hour=8)` fires at 08:00 **UTC**, which is 11:30 Tehran (UTC+3:30). If reminders should fire at a Tehran-local hour, either set the beat entry's hour in UTC deliberately or configure `CELERY_TIMEZONE = "Asia/Tehran"`. PITFALLS.md Pitfall 3 explicitly flags anchoring date-boundary logic to Asia/Tehran. **Flag for planner** — `timezone.localdate()` in the scan also resolves to UTC "today" unless the Celery/Django tz is Tehran, which can shift the "due today" boundary by a day for late-evening-Tehran runs. Recommend setting `CELERY_TIMEZONE = "Asia/Tehran"` (or computing `today` in Tehran) so "overdue"/"due today" match the user's real day.

## Existing-Code Audit (exact shapes to reuse)

| Asset | Location | Exact shape / signature | How Phase 6 uses it |
|-------|----------|-------------------------|---------------------|
| `NotificationPreference.lead_time_days` | `apps/notifications/models.py:183` | `PositiveSmallIntegerField(default=3, validators=[MaxValueValidator(30)])` | `dispatch_due_reminders` reads it per user — FIRST consumer (Phase 5 D-06, stored-but-unread) |
| `NotificationEvent` dedupe | `apps/notifications/models.py:52-79` | `event_type`, `context=JSONField`, `dedupe_key=CharField(null=True)`; conditional `UniqueConstraint(["owner","dedupe_key"], condition=Q(dedupe_key__isnull=False), name="uniq_owner_dedupe_key_notnull")` | `get_or_create` reminder + bounce events keyed as above |
| Producer contract | `apps/notifications/signals.py:30-39` | `post_save(NotificationEvent)` → `transaction.on_commit(lambda: dispatch_notification.delay(pk))`, **only when `created`** | Phase 6 producers just `get_or_create` an event — dispatch is automatic on commit |
| Message renderer | `apps/notifications/messages.py:90-109` | `render_message(event, locale) -> RenderedMessage`; **raises `ValueError` on unknown event_type** | MUST add `cheque_*`/`occurrence_*`/`cheque_bounced` entries to `MESSAGES`+`LINKS` (en+fa) |
| Atomic service pattern | `apps/accounting/services.py` | `@transaction.atomic def create_transfer(*, owner, ...)`; `.for_user(owner)`; `select_for_update()` for pair locks | Template for `cash_cheque`/`pay_occurrence` |
| Transaction model | `apps/accounting/models.py:80-138` | `kind` (expense/income/transfer), `account` PROTECT, `category` PROTECT nullable, `income_source` PROTECT nullable, `amount` Decimal (signed), `date` DateField; CHECK `amount_nonzero` | Service creates rows directly (signed by direction/kind) |
| Income requires source | `apps/accounting/serializers.py:155-163` | serializer-level rule (NOT a DB constraint): income needs non-null `income_source` | Received-cheque confirm payload must include `income_source` (see gap in Pattern 3) |
| `CURRENCY_CHOICES` | `apps/users/models.py:54-59` | `[("IRR",..),("USD",..),("EUR",..),("XAU",..)]` | Reuse verbatim for cheque/recurring `currency` |
| `OwnedModel`/manager | `apps/core/models.py` | `owner` FK CASCADE `related_name="+"`; `.for_user(user)` → `none()` when unauth | Base for all 3 new models |
| `OwnedModelViewSet` | `apps/core/viewsets.py:22-33` | `permission_classes=[IsAuthenticated, IsOwner]`; `get_queryset().for_user()`; `perform_create(owner=request.user)` | Base for Cheque/RecurringItem/Occurrence viewsets |
| `ProtectedErrorDestroyMixin` | `apps/core/viewsets.py:10-19` | maps `ProtectedError` → 409 `{"detail":"in_use"}` | Use if cheque/recurring are PROTECT-referenced |
| `OwnedPrimaryKeyRelatedField` | `apps/core/serializer_fields.py:25-34` | queryset scoped `.for_user()`; cross-owner id → 400 "does not exist" | Every FK in cheque/recurring/confirm serializers (account, category, income_source) |
| `JalaliDateField` | `apps/core/serializer_fields.py:6-22` | wire Jalali↔model Gregorian; use only when client requested Jalali | Due-date field handling (but frontend sends Gregorian via `apiDate` — see below) |
| Date helpers | `apps/core/dates.py` | `gregorian_to_jalali_str`, `jalali_str_to_gregorian` (raises TypeError/ValueError) | Jalali month arithmetic + any server-side conversion |
| API routing | `backend/api/urls.py` | `DefaultRouter().register("transactions", ...)`; literal paths BEFORE `router.urls` | Register `cheques`/`recurring-items`/`occurrences`; put any literal sub-paths (e.g. `upcoming/`) before router.urls |
| INSTALLED_APPS | `backend/config/settings/base.py:42-45` | `apps.core/users/accounting/notifications` | Add `apps.cheques`, `apps.recurring` |
| Frontend hook pattern | `frontend/src/lib/api/useTransactions.ts` | `apiFetch`, `useQuery`/`useMutation`/`useInfiniteQuery`, `invalidateLedger` (invalidates `["transactions"]`+`["accounts"]`) | Mirror for `useCheques`/`useRecurring`; **mark-paid mutation must invalidate `["accounts"]` too** (balances move) |
| Prefill dialog | `frontend/src/features/transactions/AddTransactionDialog.tsx` | RHF form; `wireAmountToInput` trims trailing zeros; `apiToDateObject`/`dateObjectToApi`; `amountPatternFor`; income needs category+income_source | Reuse layout for the D-02 confirm dialog; submit target differs (cash/pay endpoint, not `/transactions/`) |
| Date wire boundary | `frontend/src/lib/date/apiDate.ts` (`dateObjectToApi`/`apiToDateObject`) | Gregorian ISO on the wire; picker in user's calendar | Reuse verbatim for due-date entry (D-10) |
| Money/currency utils | `frontend/src/lib/money/formatMoney.ts`, `lib/currency/currencyOptions.ts` | Decimal-safe display, per-currency patterns | Reuse verbatim |
| Nav/routes | `frontend/src/app/AppBar.tsx`, `app/Router.tsx` | `ProtectedRoute`-gated routes; hamburger `MenuItem`s | Add `/cheques`, `/recurring`, dashboard route + nav entries |
| Notification bell | `frontend/src/features/notifications/NotificationBell.tsx` | already renders in-app notifications (30s poll) | Phase-6 in-app reminders appear here automatically once event types have message copy |

**Frontend due-date handling note:** `AddTransactionDialog` sends **Gregorian ISO** on the wire via `dateObjectToApi` (the picker renders Jalali) `[VERIFIED: AddTransactionDialog.tsx line 265 + apiDate usage]`. So the backend cheque/recurring serializers should use a plain DRF `DateField` (Gregorian), NOT `JalaliDateField` — matching how `TransferSerializer.date = serializers.DateField()` works `[VERIFIED: apps/accounting/serializers.py line 221]`. `JalaliDateField` exists for a different (server-converts) contract that Phase 4 chose NOT to use.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Cheque state transitions | A `CharField` + `if status == ...` guards scattered in views | `django-fsm-2` `FSMField(protected=True)` + `@transition` | Centralized valid-transition enforcement + single side-effect hook; D-04 mandates it |
| Reminder dedupe | A custom "have I sent this?" table or timestamp comparison | Existing `NotificationEvent.dedupe_key` + conditional unique constraint + `get_or_create` | Purpose-built in Phase 5 for exactly this; the DB enforces once-only |
| Notification delivery | Any email/Telegram send in the scan | Create a `NotificationEvent`; Phase 5 dispatcher fans out | Locked boundary; three channels already built + verified |
| Jalali month arithmetic | Manual `+30 days` or day-count math | `jdatetime` month construction + `min(day, last)` clamp | Leap-year/Esfand correctness (PITFALLS Pitfall 4); dateutil not a dep |
| Atomic multi-write | Two API calls (create txn, then link) | One `@transaction.atomic` service | D-01 atomicity; partial writes corrupt the ledger↔tracker link |
| Owner scoping on new models/tasks | `.filter(owner=...)` by hand | `OwnedModel` + `OwnedModelViewSet` + `.for_user()` | Structural, not forgettable (PITFALLS Pitfall 7) |
| Occurrence idempotency | "check then insert" | `get_or_create` on `(recurring_item, period)` UniqueConstraint | Race-safe against retries/overlapping beat (PITFALLS Pitfall 6) |

**Key insight:** almost everything hard about this phase was pre-solved in Phase 4/5. The genuinely new code is small: the FSM declaration, two atomic services, two beat tasks, the message-registry additions, and the frontend screens. Resist re-solving dedupe, delivery, scoping, or atomicity.

## Common Pitfalls

### Pitfall 1: Unknown event_type crashes the dispatcher
**What goes wrong:** A Phase-6 `NotificationEvent` is created with an `event_type` that has no `MESSAGES` entry; `render_message` raises `ValueError` and the worker task fails.
**Why:** `messages.py` is a Phase-5 file; it's easy to add the event producer and forget the copy.
**Avoid:** Add every new `event_type` to `MESSAGES` (en+fa) and `LINKS` in the same wave that introduces the producer; test `render_message` for each new type.
**Warning signs:** Worker `ValueError: No message template for event_type ...` in logs.

### Pitfall 2: `create` vs `get_or_create` for deduped events
**What goes wrong:** Using `NotificationEvent.objects.create` with a reused `dedupe_key` raises `IntegrityError` (the unique constraint), failing the whole scan.
**Avoid:** Always `get_or_create` with `dedupe_key`; rely on `created` to gate dispatch.
**Warning signs:** `IntegrityError uniq_owner_dedupe_key_notnull` during the daily scan.

### Pitfall 3: Received-cheque income with null income_source
**What goes wrong:** The atomic service bypasses `TransactionSerializer.validate`, so it can create an income `Transaction` with `income_source=None` — no DB constraint blocks it, but it corrupts income-by-source reports.
**Avoid:** Collect `income_source` in the received-cheque confirm payload (or model it on `Cheque`); validate non-null in the confirm serializer.
**Warning signs:** Income summary shows a null/blank source bucket after cashing a received cheque.

### Pitfall 4: Gregorian-month drift / UTC day-boundary
**What goes wrong:** Stepping cadence by Gregorian months drifts against Jalali; computing "today"/"overdue" in UTC shifts the boundary for late-Tehran-evening runs.
**Avoid:** Jalali-month step (`jdatetime`); set `CELERY_TIMEZONE = "Asia/Tehran"` or compute `today` in Tehran (PITFALLS Pitfall 3).
**Warning signs:** Installment due dates land on "wrong" Jalali days; a bill shows overdue a day early/late.

### Pitfall 5: Direct status writes / cross-owner transitions
**What goes wrong:** A client PATCHes `status`, or transitions another user's cheque via a crafted id.
**Avoid:** `protected=True` + read-only serializer + `@action`-only transitions; `OwnedModelViewSet.get_object()` scopes to owner (404-not-403).
**Warning signs:** A cheque changes status without going through an `@action`.

### Pitfall 6: Mark-paid mutation doesn't refresh balances
**What goes wrong:** After cash/pay, the frontend account balances/dashboard show stale numbers because only the cheque/recurring query was invalidated.
**Avoid:** The cash/pay mutation's `onSuccess` must invalidate `["accounts"]` (and cheque/recurring/upcoming keys), mirroring `invalidateLedger`.
**Warning signs:** Balance doesn't move after cashing a cheque until a manual refresh.

## Code Examples

### Owner-scoped transition endpoint returning 409 on illegal transition
```python
# Source: django-fsm-2 TransitionNotAllowed + repo @action pattern [VERIFIED]
from django_fsm import TransitionNotAllowed
from rest_framework import status
from rest_framework.response import Response

@action(detail=True, methods=["post"])
def cancel(self, request, pk=None):
    cheque = self.get_object()          # 404 if not owner's
    try:
        cheque.cancel(); cheque.save()
    except TransitionNotAllowed:
        return Response({"detail": "invalid_transition"}, status=status.HTTP_409_CONFLICT)
    return Response(ChequeSerializer(cheque).data)
```

### Read-only status in the serializer
```python
class ChequeSerializer(serializers.ModelSerializer):
    status = serializers.CharField(read_only=True)   # transitions only via @action
    linked_account = OwnedPrimaryKeyRelatedField(
        queryset=Account.objects.all(), required=False, allow_null=True)
    class Meta:
        model = Cheque
        fields = [...]
        read_only_fields = ["owner", "status", "transaction", "created_at", "updated_at"]
```

## Runtime State Inventory

> This is a **greenfield** feature phase (two new apps, new tables) — not a rename/refactor/migration. No pre-existing runtime state carries a renamed string. The only cross-app *edits* are additive: two `INSTALLED_APPS` entries, two `CELERY_BEAT_SCHEDULE` entries, new `MESSAGES`/`LINKS` keys, and new router registrations — all covered in the audit above.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None — new tables only (Cheque/RecurringItem/Occurrence) | Migrations create them |
| Live service config | Two new Celery beat entries sync into `PeriodicTask` DB rows on beat restart (DatabaseScheduler) | Restart `celery-beat` after deploy; entries auto-sync; use stable names |
| OS-registered state | None | — |
| Secrets/env vars | None new — reuses existing Telegram/email/DB config | — |
| Build artifacts | `django-fsm-2` added to requirements → images must be rebuilt | `docker compose build backend celery-worker celery-beat` |

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework (backend) | pytest + pytest-django (`backend/pyproject.toml`, `backend/conftest.py`) `[VERIFIED: STATE.md Plan 01-06]` |
| Framework (frontend) | Vitest + jsdom + jest-dom `[VERIFIED: STATE.md Plan 02-03]` |
| Config file | `backend/pyproject.toml` (pytest), `frontend/vitest` config |
| Quick run (backend) | `docker compose exec backend pytest apps/cheques apps/recurring -x` |
| Quick run (frontend) | `npm run test -- cheques recurring` (vitest, filtered) |
| Full suite (backend) | `docker compose exec backend pytest` |
| Full suite (frontend) | `npm run test` + `tsc --noEmit` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| CHEQ-01 | Create issued cheque (payee/amount/due/linked account) | integration | `pytest apps/cheques/tests/test_cheque_crud.py::test_create_issued -x` | ❌ Wave 0 |
| CHEQ-02 | Create received cheque (payer/amount/due) | integration | `pytest apps/cheques/tests/test_cheque_crud.py::test_create_received -x` | ❌ Wave 0 |
| CHEQ-03 | Track status via FSM transitions; illegal transition rejected | unit+integration | `pytest apps/cheques/tests/test_fsm.py -x` | ❌ Wave 0 |
| CHEQ-03 | `protected=True` blocks direct status write | unit | `pytest apps/cheques/tests/test_fsm.py::test_status_not_directly_assignable -x` | ❌ Wave 0 |
| CHEQ-03 | cash() creates atomic Transaction + links + advances (all-or-nothing) | integration | `pytest apps/cheques/tests/test_cash_service.py::test_cash_is_atomic -x` | ❌ Wave 0 |
| CHEQ-03 | bounce() emits exactly one NotificationEvent (deduped) | integration | `pytest apps/cheques/tests/test_fsm.py::test_bounce_emits_event -x` | ❌ Wave 0 |
| CHEQ-03 | Cross-owner cheque transition → 404 | integration | `pytest apps/cheques/tests/test_isolation.py -x` | ❌ Wave 0 |
| CHEQ-04 | Upcoming cheque due date creates reminder NotificationEvent(s) | integration | `pytest apps/cheques/tests/test_reminders.py -x` (or recurring/tests) | ❌ Wave 0 |
| RECUR-01 | Create recurring bill/installment (amount/cadence/due) | integration | `pytest apps/recurring/tests/test_recurring_crud.py -x` | ❌ Wave 0 |
| RECUR-02 | Occurrence materialization creates one row per period | integration | `pytest apps/recurring/tests/test_materialize.py::test_creates_periods -x` | ❌ Wave 0 |
| RECUR-02 | Materialization idempotent (re-run creates no dup) | integration | `pytest apps/recurring/tests/test_materialize.py::test_idempotent -x` | ❌ Wave 0 |
| RECUR-02 | Jalali-month step clamps Esfand/day-31 correctly | unit | `pytest apps/recurring/tests/test_cadence.py -x` | ❌ Wave 0 |
| RECUR-02 | Occurrence flips to overdue when unpaid past due | integration | `pytest apps/recurring/tests/test_overdue.py -x` | ❌ Wave 0 |
| RECUR-02 | pay_occurrence creates atomic Transaction + links + marks paid | integration | `pytest apps/recurring/tests/test_pay_service.py::test_pay_is_atomic -x` | ❌ Wave 0 |
| CHEQ-04/RECUR-02 | Escalating reminder: lead → due → overdue, each fires once (dedupe) | integration | `pytest apps/recurring/tests/test_reminders.py::test_escalation_dedupe -x` | ❌ Wave 0 |
| CHEQ-04 | render_message resolves every new event_type (no ValueError) | unit | `pytest apps/notifications/tests/test_messages.py::test_phase6_event_types -x` | ❌ Wave 0 |
| D-01 | Cashing an issued cheque moves the account balance; pending does not (D-03) | integration | `pytest apps/cheques/tests/test_balance_effect.py -x` | ❌ Wave 0 |
| D-02 (FE) | Mark-paid dialog prefills from item; submits to cash/pay endpoint | component | `vitest features/cheques/*.test.tsx` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `pytest apps/cheques apps/recurring -x` (+ `vitest` on touched frontend features).
- **Per wave merge:** full backend `pytest` + full frontend `vitest` + `tsc --noEmit`.
- **Phase gate:** full suites green + a live end-to-end pass (create cheque → cash with confirm → balance moves → reminder event fans out) before `/gsd-verify-work`, matching the Phase 4/5 live-verification precedent.

### The two load-bearing atomicity tests (mirror Phase 4's transfer proof)
Phase 4 proved transfer atomicity by forcing a mid-pair failure and asserting zero rows remain `[VERIFIED: STATE.md Plan 04-04]`. Replicate for both services: force the FSM `save()` (or the link) to raise mid-`cash_cheque`/`pay_occurrence` and assert **no orphan Transaction** persists and the cheque/occurrence status is unchanged — proving the `@transaction.atomic` boundary holds.

### Wave 0 Gaps
- [ ] `apps/cheques/tests/` — `test_cheque_crud.py`, `test_fsm.py`, `test_cash_service.py`, `test_isolation.py`, `test_balance_effect.py`, `conftest.py` (ChequeFactory)
- [ ] `apps/recurring/tests/` — `test_recurring_crud.py`, `test_materialize.py`, `test_cadence.py`, `test_overdue.py`, `test_pay_service.py`, `test_reminders.py`, `conftest.py` (RecurringItemFactory/OccurrenceFactory)
- [ ] `apps/notifications/tests/test_messages.py` — extend for Phase-6 event types
- [ ] Frontend `features/cheques/*.test.tsx`, `features/recurring/*.test.tsx`, `features/dashboard/*.test.tsx`
- [ ] Factories follow the existing `factory_boy` convention (`UserFactory` etc. per STATE.md); two-user isolation test per new model (PITFALLS Pitfall 7, non-negotiable project rule)

## Security Domain

`security_enforcement` is not set to `false` in config → **enabled**. This phase adds no new authentication, session, or cryptography surface — it reuses the JWT/allauth stack and adds owner-scoped CRUD + FSM transitions.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (reused) | Existing SimpleJWT/allauth; new endpoints inherit `IsAuthenticated` via `OwnedModelViewSet` |
| V3 Session Management | no | Unchanged |
| V4 Access Control | **yes** | `OwnedModel` + `OwnedModelViewSet.get_queryset().for_user()`; FSM `@action` uses `get_object()` (owner-scoped, 404-not-403); `OwnedPrimaryKeyRelatedField` on all FKs blocks cross-owner references; Celery tasks re-scope via `.for_user(user)` (PITFALLS Pitfall 7) |
| V5 Input Validation | **yes** | DRF serializers; `DecimalField` for amounts (never float); confirm payload validated before the atomic write; illegal FSM transition → 409 not 500 |
| V6 Cryptography | no | No new secrets/tokens (SAYAD/bank integration explicitly out of scope) |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cross-owner cheque/occurrence access or transition via crafted id | Elevation/Info-disclosure | `OwnedModelViewSet.get_object()` scopes to owner → 404; verified by two-user isolation test |
| Client PATCHes `status` to skip the lifecycle | Tampering | `FSMField(protected=True)` + read-only serializer + `@action`-only transitions |
| Replay/double-submit of cash → duplicate ledger Transaction | Tampering | FSM `source="pending"` makes a second `cash()` raise `TransitionNotAllowed`; the OneToOne `cheque.transaction` also prevents a second link |
| Reminder-event storm / duplicate notifications | DoS/nuisance | `dedupe_key` unique constraint + `get_or_create`; dispatch only on `created=True` |
| Decimal→float coercion in event context | Tampering (data integrity) | Amounts serialized as `str` in JSONField context (money rule) |
| Celery task acting on unowned rows from a replayed payload | Elevation | Tasks scan via `.for_user(user)` / `owner`-scoped querysets; no bare object-id trust (PITFALLS Pitfall 7) |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| django-fsm-2 | Cheque FSM | ✗ (to install) | 4.2.4 (target) | none — core to CHEQ-03; add to requirements + rebuild |
| jdatetime | Jalali cadence | ✓ | 5.3.0 | none needed |
| celery + django-celery-beat | beat tasks | ✓ | 5.6.3 / 2.9.0 | none needed |
| Valkey (broker + cache) | Celery, dedupe locks | ✓ | running | none needed |
| PostgreSQL | new tables | ✓ | running | none needed |
| Notification pipeline (Phase 5) | reminders | ✓ | built + verified | none needed |

**Missing dependencies with no fallback:** `django-fsm-2` (install step required — add to `backend/requirements/base.txt`, `docker compose build`). No blocker: it's a maintained, Django-5.2-compatible package.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A-CADENCE | "Monthly" means **Jalali**-month cadence (same Jalali day each Jalali month), not Gregorian | Cadence § | HIGH — installment due dates drift ~20 days/period against the user's calendar if the wrong basis is chosen; hard to change after occurrences exist. **Confirm with user before planning the materialize task.** |
| A-OVERDUE | Overdue is a hybrid: persisted by the daily task + derived-at-read as a safety net | Occurrence § | LOW — either pure-derive or pure-persist also satisfies D-06; affects whether a "went overdue" timestamp exists |
| A-COUNTERPARTY | A single `counterparty` field (label flips by direction) rather than separate `payee`/`payer` | Data Model § | LOW — cosmetic modeling choice; both satisfy CHEQ-01/02 |
| A-LINK-ONDELETE | `cheque.transaction`/`occurrence.transaction` use `SET_NULL` | Pattern 3 § | LOW-MEDIUM — PROTECT is a defensible alternative (forbid deleting a Transaction backing a cheque); affects delete UX |
| A-OCC-STATUS-CHARFIELD | Occurrence status is a plain CharField, not an FSM | Data Model § | LOW — FSM would work too but is overkill for a side-effect-free 3-state field |
| A-RECEIVED-INCOME-SOURCE | Received-cheque cash requires an `income_source` in the confirm payload | Pattern 3 / Pitfall 3 | MEDIUM — if omitted, income-by-source reports get a null bucket; needs a UI/model decision |
| A-BEAT-HOURS | Daily beat hours + `CELERY_TIMEZONE="Asia/Tehran"` recommended | Celery § | MEDIUM — wrong tz shifts the "due today"/"overdue" boundary by a day for late-Tehran runs |
| A-MATERIALIZE-HORIZON | Materialize ~45 days ahead | Occurrence § | LOW — pure tuning; must merely exceed max lead_time (30) |

## Open Questions

1. **Jalali vs Gregorian monthly cadence (A-CADENCE)**
   - What we know: dates stored Gregorian (D-10); cadence is monthly (D-05); the app is Jalali-first.
   - What's unclear: which calendar defines "monthly" — CONTEXT.md doesn't resolve it.
   - Recommendation: default to **Jalali-month** stepping (`jdatetime`), but confirm with the user in `/gsd-discuss-phase` or as a planner-surfaced question before building the materialize task. This is the single highest-impact unresolved decision.

2. **Received-cheque income_source (A-RECEIVED-INCOME-SOURCE)**
   - What we know: income Transactions require a non-null income_source (serializer rule, not DB), and the atomic service bypasses that serializer.
   - What's unclear: whether to collect income_source at confirm time, model it on Cheque, or auto-assign a system source.
   - Recommendation: collect it in the received-cheque confirm dialog (reuse the income layout of `AddTransactionDialog`); validate non-null in the confirm serializer.

3. **Where the single reminder scan lives**
   - What we know: it scans both cheques and occurrences (one place for dedupe/window logic).
   - What's unclear: `apps.recurring.tasks`, `apps.cheques.tasks`, or a small shared module.
   - Recommendation: put `dispatch_due_reminders` in `apps.recurring.tasks` (or a `apps.reminders`-style shared spot) and import Cheque; either lands on the default `celery` queue (consumed). Not load-bearing; planner discretion.

4. **Dashboard as authenticated landing route (D-09 discretion)**
   - Recommendation: make the combined Upcoming/Due dashboard the authenticated landing surface (`/`), since the "what's coming" view is the payoff; keep `/cheques` and `/recurring` as management screens with their own nav entries.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `kmmbvnr/django-fsm` (original) | `django-commons/django-fsm-2` (maintained fork) | original archived; fork active through 2026 | Use `django-fsm-2`; import name stays `django_fsm` (drop-in) |
| `django-fsm` `FSMField` | same API in `django-fsm-2` 4.x | 4.2.4 (2026-03-16) | Django 5.2/6.0 support; no API break for this phase's usage |

**Deprecated/outdated:** the original `django-fsm` (`pip install django-fsm`) is unmaintained — do not install it.

## Sources

### Primary (HIGH confidence)
- Existing repo (direct read): `apps/notifications/{models,tasks,signals,messages,views}.py`, `apps/accounting/{models,services,serializers,viewsets}.py`, `apps/core/{models,viewsets,serializer_fields,dates}.py`, `apps/users/models.py`, `config/settings/base.py`, `config/urls.py`, `api/urls.py`, `frontend/src/features/transactions/AddTransactionDialog.tsx`, `frontend/src/lib/api/useTransactions.ts`, `frontend/src/app/{AppBar,Router}.tsx` — verified 2026-07-16
- [pypi.org/pypi/django-fsm-2/json] — version 4.2.4, release 2026-03-16, Django/Python classifiers, dependencies
- [github.com/django-commons/django-fsm-2] — README: FSMField/`@transition`/`protected`/`TransitionNotAllowed`/`can_proceed` API
- `.planning/research/ARCHITECTURE.md` (§Cheque lifecycle, §Data Model, §Scheduled tasks, §Bounded contexts), `.planning/research/PITFALLS.md` (Pitfalls 1,3,4,6,7), `.planning/STATE.md` (Phase 4/5 build history), `06-CONTEXT.md` (D-01..D-10)

### Secondary (MEDIUM confidence)
- WebSearch: django-fsm-2 import name + DRF read-only status integration (cross-verified against README) — [github.com/sainipray/drf-fsm], [pypi.org/project/drf-fsm]

### Tertiary (LOW confidence)
- None — all load-bearing claims verified against the live repo or official package sources.

## Metadata

**Confidence breakdown:**
- Standard stack (django-fsm-2 version/wiring): HIGH — verified against PyPI + README + repo
- Existing-code integration points: HIGH — every claim cites an exact file/line read this session
- Data model: MEDIUM-HIGH — shapes synthesized from ARCHITECTURE.md + verified repo conventions; a few discretionary choices flagged in Assumptions Log
- Cadence (Jalali vs Gregorian): MEDIUM — the recommendation is well-reasoned but the basis is a genuine unresolved product decision (A-CADENCE), flagged as the top open question
- Reminders/dedupe: HIGH — reuses a Phase-5 mechanism built specifically for this
- Validation architecture: HIGH — mirrors the established Phase 4/5 pytest+vitest+live-E2E pattern

**Research date:** 2026-07-16
**Valid until:** ~2026-08-15 for django-fsm-2 (stable); repo-integration facts valid until the referenced files change
