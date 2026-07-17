---
phase: 06-cheques-recurring-bills-installments
reviewed: 2026-07-17T00:00:00Z
depth: standard
files_reviewed: 33
files_reviewed_list:
  - backend/api/urls.py
  - backend/apps/cheques/models.py
  - backend/apps/cheques/services.py
  - backend/apps/cheques/viewsets.py
  - backend/apps/cheques/serializers.py
  - backend/apps/cheques/filters.py
  - backend/apps/cheques/admin.py
  - backend/apps/cheques/migrations/0001_initial.py
  - backend/apps/recurring/models.py
  - backend/apps/recurring/services.py
  - backend/apps/recurring/cadence.py
  - backend/apps/recurring/upcoming.py
  - backend/apps/recurring/tasks.py
  - backend/apps/recurring/viewsets.py
  - backend/apps/recurring/serializers.py
  - backend/apps/recurring/filters.py
  - backend/apps/recurring/admin.py
  - backend/apps/recurring/tests/test_cadence.py
  - backend/apps/notifications/messages.py
  - backend/config/settings/base.py
  - backend/apps/accounting/models.py
  - frontend/src/features/shared/MarkCashedPaidDialog.tsx
  - frontend/src/features/dashboard/dueRelativeTime.ts
  - frontend/src/features/dashboard/UpcomingDuePage.tsx
  - frontend/src/features/recurring/OccurrenceList.tsx
  - frontend/src/features/recurring/RecurringPage.tsx
  - frontend/src/features/recurring/AddRecurringDialog.tsx
  - frontend/src/features/cheques/ChequesPage.tsx
  - frontend/src/features/cheques/AddChequeDialog.tsx
  - frontend/src/features/cheques/ChequeTransitionDialogs.tsx
  - frontend/src/lib/api/useCheques.ts
  - frontend/src/lib/api/useRecurring.ts
  - frontend/src/lib/api/useUpcoming.ts
findings:
  critical: 2
  warning: 4
  info: 2
  total: 8
status: fixed
fixed_at: 2026-07-17T00:00:00Z
fixed:
  - CR-01
  - CR-02
  - WR-01
  - WR-02
  - WR-03
  - WR-04
  - IN-02
verified_non_issue:
  - IN-01
---

# Phase 6: Code Review Report

**Reviewed:** 2026-07-17
**Depth:** standard
**Files Reviewed:** 33
**Status:** fixed (7 findings fixed, IN-01 verified as a non-issue)

## Summary

Phase 6 adds Iranian cheques (FSM lifecycle), recurring bills/installments with a
Jalali-month materialize/reminder beat, and a combined Upcoming/Due dashboard. The
FSM protection, owner-scoping, per-currency structural grouping, reminder dedupe
keys, message interpolation (`_SafeFormatDict`), and the atomic `cash_cheque`
service are well-constructed and the i18n en/fa key + placeholder sets match.

Two correctness defects are load-bearing and must block:

1. The Jalali cadence stepper **permanently drifts** any bill/installment anchored
   on day 29–31: it steps from the *previously clamped* date, so once a short month
   forces a clamp the original day-of-month is lost forever (empirically verified in
   the container — a Farvardin-31 anchor materializes on the 30th, then 29th, and
   never returns to 31). This misfires the core scheduling promise of the feature.

2. Neither `cash_cheque` nor `pay_occurrence` (nor their serializers/dialog)
   validate that the chosen account's currency matches the cheque/occurrence
   currency. Because `Transaction` has no currency field and is denominated by its
   account, cashing e.g. a USD cheque into an IRR account books the magnitude as
   IRR — silent balance corruption, a direct violation of the project's money
   invariant.

Four warnings (non-atomic bounce side-effect, name-based occurrence→item matching,
UTC-vs-Tehran read-derived overdue, unrestricted delete of terminal cheques) and
two info items follow.

## Critical Issues

### CR-01: Jalali cadence stepper permanently drifts day-29/30/31 anchors

**RESOLVED:** `next_jalali_month` now takes an `anchor_day` (defaulting to the
incoming date's Jalali day for backward-compat); `materialize_recurring_occurrences`
derives the anchor ONCE per item from `start_date`'s Jalali day-of-month and
threads it into every step, so a day-31 anchor clamps from the true anchor each
period instead of from the previous clamped result. Added a chained multi-month
regression test (day-31 -> 30-day months -> non-leap Esfand 29 -> returns to 31).
No model field / migration needed. Commit: `fix(06): CR-01 ...`.

**File:** `backend/apps/recurring/cadence.py:34-47` (consumed by `backend/apps/recurring/tasks.py:93`)
**Issue:** `next_jalali_month` derives the next period's day from `j.day` of the
*incoming* Gregorian date — which is itself the already-clamped result of the prior
step. Once any short month forces a clamp (e.g. day 31 → Mehr's 30, or day 30 →
non-leap Esfand's 29), the original anchor day is lost and never restored in later
long months. The materialize task then persists this drifted value into
`RecurringItem.next_due_date` (`tasks.py:94-95`), so the corruption compounds across
daily runs. Verified live against jdatetime 5.3.0:

```
anchor 1404-01-31
 ... 1404-06-31   (still 31 while months have 31 days)
 1404-07-30       (Mehr has 30 → clamped)
 1404-11-30
 1404-12-29       (Esfand non-leap → clamped)
 1405-01-29       (Farvardin has 31 days but stays 29 — should be 31)
 1405-03-29
```

A user whose rent/loan is due "the 31st" (or the last day of the month) will have
occurrences materialized on progressively wrong dates, drifting the due date — and
therefore every downstream reminder and overdue flip — earlier by 1–2 days
permanently. `test_cadence.py` only asserts single steps, so the chained drift is
uncaught.
**Fix:** Preserve the intended anchor day-of-month and clamp from it each period
rather than from the previous clamped date. Thread the anchor day through the
stepper, e.g.:

```python
def next_jalali_month(greg: dt.date, anchor_day: int | None = None) -> dt.date:
    j = jdatetime.date.fromgregorian(date=greg)
    anchor_day = anchor_day or j.day
    year, month = (j.year, j.month + 1)
    if month > 12:
        year, month = year + 1, 1
    day = min(anchor_day, _days_in_jalali_month(year, month))
    return jdatetime.date(year, month, day).togregorian()
```

and have the materialize loop carry the anchor from `item.start_date`'s Jalali day
(compute it once per item and pass it into every step) instead of re-deriving from
each clamped result. Add a multi-month chained test starting from a 31-day anchor
that asserts the day returns to 31 in the following 31-day month.

### CR-02: No currency-match validation — cashing/paying into a mismatched-currency account corrupts balances

**RESOLVED:** Server-side rejection added in `ConfirmedCashSerializer.validate`
and `ConfirmedPaySerializer.validate` (cheque/item currency supplied via
serializer context, mirroring the `direction` wiring); an issued cheque's
`linked_account.currency` is also validated against the cheque currency at
create time in `ChequeSerializer.validate`. Client-side, `MarkCashedPaidDialog`
filters the account dropdown to `a.currency === currencyCode` (keeping the
prefilled-archived exception, now also currency-gated). Rejection-path tests
added for cash, pay, and create. Commit: `fix(06): CR-02 ...`.

**File:** `backend/apps/cheques/services.py:26-47`, `backend/apps/recurring/services.py:22-43`, serializers `backend/apps/cheques/serializers.py:77-110` / `backend/apps/recurring/serializers.py:112-131`, dialog `frontend/src/features/shared/MarkCashedPaidDialog.tsx:191-197`
**Issue:** `Transaction` has no `currency` field (`backend/apps/accounting/models.py:80-138`); a transaction's amount is denominated implicitly by its `account.currency`. A `Cheque`/`RecurringItem` carries its *own* `currency`, independent of the account. Nothing enforces `account.currency == cheque.currency` (or `== item.currency`):

- `ConfirmedCashSerializer.validate` only checks the `income_source` direction rules; `ConfirmedPaySerializer.validate` only checks expense-category.
- `cash_cheque`/`pay_occurrence` call `Transaction.objects.create` directly, bypassing any serializer check.
- `MarkCashedPaidDialog` populates the account dropdown from *all* active accounts (`accountOptions`) with no currency filter, while the amount adornment and validation use the cheque/item currency.

So a user cashing a USD 5,000 cheque into an IRR account creates `amount = -5000.000` **in the IRR account**, silently dropping that account's IRR balance by 5,000 and poisoning per-currency reports. Issued cheques aren't currency-validated against their `linked_account` at creation either.
**Fix:** Reject a currency mismatch server-side (authoritative) and filter the account list client-side. In each confirm serializer's `validate` (with the cheque/occurrence currency supplied via context, mirroring the existing `direction` context wiring):

```python
def validate(self, attrs):
    account = attrs["account"]
    if account.currency != self.context["currency"]:
        raise serializers.ValidationError(
            {"account": ["The account currency must match the cheque currency."]}
        )
    ...
```

and in `MarkCashedPaidDialog`, restrict `accountOptions` to `a.currency === currencyCode` (keeping the prefilled-archived exception).

## Warnings

### WR-01: `bounce` @action is not atomic — notification side-effect can fire without the status persisting

**RESOLVED:** The `bounce` @action now wraps `cheque.bounce()` + `cheque.save()`
in `with transaction.atomic():`, so the NotificationEvent insert and the status
advance commit together and the on_commit dispatch binds to that same commit
(mirroring the atomic `cash_cheque` service). Commit: `fix(06): WR-01 ...`.

**File:** `backend/apps/cheques/viewsets.py:55-65` (contract asserted in `backend/apps/cheques/models.py:89-117`)
**Issue:** `Cheque.bounce()` `get_or_create`s a `NotificationEvent` (whose post_save signal dispatches via `transaction.on_commit`), then the viewset separately calls `cheque.save()`. The action is **not** wrapped in `@transaction.atomic`, and there is no `ATOMIC_REQUESTS` in `DATABASES`. In autocommit mode the event INSERT commits immediately and its on_commit dispatch fires *before* `cheque.save()` — so if the subsequent `save()` fails (connection drop, etc.) the user is notified the cheque "bounced" while it remains `pending`, and a re-try emits nothing (dedupe key already exists). This directly contradicts the model docstring's claim that "if the surrounding block rolls back the notification is cancelled too" — no surrounding block exists. Inconsistent with `cash_cheque`, which *is* atomic.
**Fix:** Wrap the transition in an atomic block so the event and status advance commit together (and the on_commit dispatch is bound to that commit):

```python
from django.db import transaction
...
@action(detail=True, methods=["post"])
def bounce(self, request, pk=None):
    cheque = self.get_object()
    try:
        with transaction.atomic():
            cheque.bounce()
            cheque.save()
    except TransitionNotAllowed:
        return Response({"detail": "invalid_transition"}, status=status.HTTP_409_CONFLICT)
    return Response(ChequeSerializer(cheque).data)
```

### WR-02: Dashboard occurrence→parent-item matched by name; duplicate names silently break "Mark paid"

**RESOLVED:** `_occurrence_row` now includes `recurring_item` (the parent item
id), the `UpcomingRow` type carries an optional `recurring_item`, and
`OccurrenceMarkLauncher` matches `items.find((i) => i.id === row.recurring_item)`
instead of by name. Added a duplicate-name regression test proving id-based
resolution. Commit: `fix(06): WR-02 ...`.

**File:** `frontend/src/features/dashboard/UpcomingDuePage.tsx:86-106`
**Issue:** The `/api/upcoming/` row carries the item *name* but not `recurring_item` id, so `OccurrenceMarkLauncher` does `items.find((i) => i.name === row.name)`. Two recurring items with the same name (e.g. two "Rent" bills) resolve to the *first* match; `useOccurrencesQuery(item.id)` then fetches only that item's occurrences and `occurrences.find((o) => o.id === row.id)` misses (occurrence ids are global), returning `null`. Result: the dashboard "Mark paid" button for the second item's occurrence opens no dialog and does nothing — a dead control with no error. (No wrong-data write occurs, since a mismatched id yields no occurrence, so severity is UX-breakage, not corruption.)
**Fix:** Add `recurring_item` (the item id) to the `_occurrence_row` payload in `backend/apps/recurring/upcoming.py:126-138` and match by id in the launcher. This is the "future contract" the code comment already anticipates; ship it now rather than relying on name uniqueness.

### WR-03: Read-derived overdue chips use a UTC day boundary, contradicting the Asia/Tehran invariant

**RESOLVED:** Added a shared `tehranToday()` helper
(`frontend/src/lib/date/tehranToday.ts`) using
`new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" })`; both
`OccurrenceList` and `RecurringPage` now derive `today` from it so the read-side
overdue chips share the backend's Asia/Tehran boundary and cannot drift. Added a
helper test. Commit: `fix(06): WR-03 ...`.

**File:** `frontend/src/features/recurring/OccurrenceList.tsx:59` and `frontend/src/features/recurring/RecurringPage.tsx:94`
**Issue:** Both compute `today = new Date().toISOString().slice(0, 10)`, which is the **UTC** calendar day, then feed it to `isOccurrenceOverdue`. The backend (`upcoming.py`, `tasks.py`) deliberately anchors overdue/upcoming on `Asia/Tehran` (UTC+3:30) precisely so the dashboard, reminder scan, and overdue flip agree. For roughly the first 3.5 hours of each Tehran day the UTC date is still "yesterday," so an occurrence that is overdue by the Tehran boundary renders with the plain Unpaid chip (or vice-versa) on the Recurring page — a client-side disagreement with the very boundary this phase pins. (`dueRelativeTime` uses browser-local midnight, a third boundary, tolerable for a relative phrase but worth noting.)
**Fix:** Derive `today` in Asia/Tehran on the client too, e.g. `new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date())` (yields `YYYY-MM-DD`), and share it via a small helper so the three call sites cannot drift.

### WR-04: Cheque delete is unrestricted; deleting a cashed cheque orphans its ledger row and Undo re-creates it as pending

**RESOLVED:** `ChequeViewSet.destroy` now returns 409 (`delete_not_allowed`) for
any non-pending cheque, and `ChequesPage` renders the delete button only for
pending rows. Added backend tests for the 409 and the pending happy path.
Commit: `fix(06): WR-04 ...`.

**File:** `frontend/src/features/cheques/ChequesPage.tsx:118-151` (backend `ChequeViewSet` inherits unguarded `destroy`)
**Issue:** The delete IconButton is rendered for every row regardless of status, and `ChequeViewSet` places no guard on `destroy`. Deleting a `cashed` cheque leaves its ledger `Transaction` behind (`on_delete=SET_NULL` nulls the reverse link — the money stays moved) with no cheque record. `handleUndoDelete` then re-creates the cheque via `useCreateCheque`, which yields a fresh **pending** cheque (default status) with no transaction link — so the user can `cash` it again, booking a *second* Transaction and double-counting the expense/income. Terminal-state cheques should not round-trip through create-based Undo.
**Fix:** Either restrict deletion to `pending` cheques (409/validation in the viewset + hide the button for non-pending rows), or make Undo of a non-pending cheque a true restore that preserves status/transaction rather than a create. At minimum, gate the Undo affordance so it is offered only for pending cheques.

## Info

### IN-01: Reminder scan silently skips users without a NotificationPreference row

**VERIFIED NON-ISSUE (no change):** Phase 5 guarantees a `NotificationPreference`
for every user — `apps/notifications/signals.py` registers a `post_save(User)`
receiver that `get_or_create`s the preference for every new user, and migration
`0002_backfill_notification_preferences` backfills every pre-existing user. So
iterating `NotificationPreference.objects.select_related("user")` covers every
user with no silent gap; the scan's iteration is left as-is.

**File:** `backend/apps/recurring/tasks.py:153`
**Issue:** `dispatch_due_reminders` iterates `NotificationPreference.objects.select_related("user")`. A user with cheques/occurrences but no preference row receives zero reminders. If Phase 5 guarantees a preference per user (signal on creation) this is fine; otherwise it is a silent gap.
**Fix:** Confirm a preference is auto-created for every user, or iterate users and fall back to default `lead_time_days` when the preference is absent.

### IN-02: `get_or_create` keys on `due_date` in addition to `(recurring_item, period)`

**RESOLVED:** `due_date` moved into `defaults` so the sole dedupe key is the uniq
`(recurring_item, period)` constraint; a future recompute of a period's due_date
now degrades gracefully instead of raising IntegrityError. Commit:
`fix(06): IN-02 ...`.

**File:** `backend/apps/recurring/tasks.py:78-87`
**Issue:** `due_date=due` is a lookup argument, not a `default`. The uniqueness constraint is only `(recurring_item, period)`. Today `due` is deterministic per period, so this is idempotent — but any future change that recomputes a period's `due_date` differently would make the lookup miss and the INSERT hit the unique constraint, raising `IntegrityError` and crashing the run instead of degrading gracefully.
**Fix:** Move `due_date` into `defaults` so only `(recurring_item, period)` is the dedupe key:

```python
Occurrence.objects.get_or_create(
    recurring_item=item, period=period,
    defaults={"due_date": due, "owner": item.owner,
              "expected_amount": item.amount, "status": "unpaid"},
)
```

---

_Reviewed: 2026-07-17_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
