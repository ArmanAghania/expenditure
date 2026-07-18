---
phase: 10-net-worth-valuation-data-export
plan: 02
subsystem: database
tags: [django, fsm, cheques, migration, backfill, event-log, net-worth, decimal, django-fsm-2]

# Dependency graph
requires:
  - phase: 06-cheques-installments
    provides: "Cheque FSM (pending->cashed/bounced/cancelled) + cash_cheque atomic ledger service + bounce/cancel @actions"
  - phase: 10-net-worth-valuation-data-export (10-01)
    provides: "the D-04 forward event-log pattern (AssetQuantitySnapshot) + notifications/0002 backfill precedent"
provides:
  - "Cheque.resolved_on — a single nullable Gregorian DateField (db_index) recording WHEN a cheque left `pending`"
  - "cash/bounce/cancel wiring that server-sets resolved_on on every pending->terminal transition"
  - "migration 0002: AddField + RunPython backfill recovering resolved_on = transaction.date for existing cashed cheques"
  - "the pending_as_of(D) predicate (created_at.date()<=D AND (resolved_on IS NULL OR resolved_on > D)) proven by test"
affects: [10-03, 10-04, net-worth-aggregator, trend-reconstruction, csv-export]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Single-field terminal-FSM transition log: one nullable resolved_on suffices because status already records WHICH terminal state (vs three cashed_on/bounced_on/cancelled_on fields)"
    - "Recoverable-history backfill: pull the exact date from a linked ledger row (transaction.date) instead of approximating; unrecoverable rows stay null (documented D-05 pre-boundary approximation)"
    - "pending_as_of(D) queryset predicate as the reconstruction contract for a since-resolved liability (no historical double-count)"

key-files:
  created:
    - backend/apps/cheques/migrations/0002_cheque_resolved_on.py
    - backend/apps/cheques/tests/test_resolved_on.py
  modified:
    - backend/apps/cheques/models.py
    - backend/apps/cheques/services.py
    - backend/apps/cheques/viewsets.py
    - backend/apps/cheques/serializers.py

key-decisions:
  - "One resolved_on DateField, not three per-state dates — the FSM is terminal and status carries WHICH state (RESEARCH §Event-Log Shapes a)"
  - "cash sets resolved_on from the SAME confirmed ledger date it books the Transaction with (recoverable/exact); bounce/cancel set date.today() (no linked transaction)"
  - "backfill recovers only cashed cheques (from transaction.date); bounced/cancelled with no transaction stay null (documented pre-boundary approximation, D-05)"
  - "resolved_on exposed READ-ONLY in the serializer (export column) — server-set only, never client-writable (T-10-clientwrite)"
  - "pending_as_of(D) EXCLUDES resolved_on <= D (a cheque cashed on D is NOT pending at D) — no historical double-count (T-10-dblcount)"

patterns-established:
  - "Terminal-FSM single transition-date field + ledger-recovered backfill"
  - "pending_as_of(D) owner-scoped predicate for as-of liability reconstruction"

requirements-completed: [NETW-02]

# Metrics
duration: 7min
completed: 2026-07-18
---

# Phase 10 Plan 02: Cheque resolved_on transition-date log Summary

**A single nullable `Cheque.resolved_on` DateField, server-set on every pending→terminal transition (cash uses the exact ledger date, bounce/cancel use today) and backfilled from `transaction.date` for existing cashed cheques — making the "which cheques were pending as-of date D" set reconstructable for the NETW-02 net-worth trend without historically double-counting a since-resolved cheque.**

## Performance

- **Duration:** 7 min
- **Started:** 2026-07-18T09:48:42Z
- **Completed:** 2026-07-18T09:55:02Z
- **Tasks:** 2
- **Files modified:** 6 (2 created, 4 modified)

## Accomplishments
- `Cheque.resolved_on` added: nullable, `db_index=True`, Gregorian — the D-04 cheque leg of the forward event-log
- Wired into all three terminal transitions: `cash_cheque` sets it to the confirmed ledger `date` (== the created `Transaction.date`); the `bounce` and `cancel` @actions set `date.today()` inside their atomic block before `save()`
- Migration 0002 applied to the live dev DB: `AddField` + a RunPython backfill recovering `resolved_on = transaction.date` for existing `cashed` cheques (bounced/cancelled with no transaction stay null)
- The `pending_as_of(D)` predicate proven at three dates + owner-scoped — the exact queryset 10-04's trend reconstruction will use

## Task Commits

Each task was committed atomically:

1. **Task 1: resolved_on field + cash/bounce/cancel wiring + migration 0002 with backfill** — `4af6dae` (feat)
2. **Task 2: test_resolved_on — transition wiring, backfill, pending-as-of semantics** — `87b8369` (test)

**Plan metadata:** this docs commit

_Note: Task 1 is the implementation + migration; Task 2 is the test file — the plan decomposed the feature this way (feat then test), both committed atomically._

## Files Created/Modified
- `backend/apps/cheques/models.py` — added `resolved_on = models.DateField(null=True, blank=True, db_index=True)` after `status`, with a D-04 comment
- `backend/apps/cheques/services.py` — `cash_cheque` sets `cheque.resolved_on = date` (the confirmed ledger date) before `cheque.cash()`/`save()`
- `backend/apps/cheques/viewsets.py` — imported `date`; `bounce` sets `resolved_on = date.today()` inside the existing NotificationEvent atomic block; `cancel` now wraps its transition+save in `transaction.atomic()` and sets `resolved_on = date.today()` before save
- `backend/apps/cheques/serializers.py` — exposed `resolved_on` READ-ONLY (export column; never client-writable)
- `backend/apps/cheques/migrations/0002_cheque_resolved_on.py` — `AddField` + `RunPython(backfill_resolved_on, noop_reverse)` recovering cashed cheques from `transaction.date`
- `backend/apps/cheques/tests/test_resolved_on.py` — 10 tests across transition wiring, backfill, and the pending-as-of predicate

## Migration / DB confirmation
- `makemigrations cheques` → `0002_cheque_resolved_on` (AddField only); RunPython backfill hand-added after the AddField (notifications/0002 precedent)
- `migrate cheques` → applied OK to the live dev DB
- `manage.py check` → 0 issues; `makemigrations --check --dry-run` → **No changes detected** (clean)
- Column physically confirmed via introspection: `resolved_on` present on `cheques_cheque`

## resolved_on wiring + backfill proof
- **cash → ledger date:** `test_cash_sets_resolved_on_to_ledger_date` — `resolved_on == LEDGER_DATE == transaction.date`
- **bounce/cancel → today:** `test_bounce_sets_resolved_on_today` / `test_cancel_sets_resolved_on_today` via the real @action endpoints
- **no notif regression:** `test_bounce_still_emits_exactly_one_notification_event` — exactly one `cheque_bounced` event AND resolved_on committed alongside it (T-10-notifregress)
- **backfill:** `test_backfill_recovers_cashed_from_transaction_date` calls the REAL migration `backfill_resolved_on` (loaded via importlib since the module name starts with a digit) — a null-resolved cashed cheque recovers `transaction.date`; `test_backfill_leaves_bounced_without_transaction_null` proves bounced/no-transaction stays null
- **pending-as-of (no double-count, T-10-dblcount):** `test_pending_as_of` — cheque created day 1, cashed day 10 → pending at day 5 (True), NOT pending at day 10 (resolved ON D excluded), NOT pending at day 15; plus an open-cheque case and an owner-scoping case (`.for_user`, Pitfall 7)

## Test results
- New file: `pytest apps/cheques/tests/test_resolved_on.py` → **10 passed**
- Cheques suite: `pytest apps/cheques` → **54 passed** (was 44; +10, no regressions)
- Full backend suite (`-p no:randomly`): **509 passed** (was 499 at 10-01 close; +10 exactly)

## Decisions Made
None beyond the plan — followed it as specified (see key-decisions frontmatter for the design rationale carried from RESEARCH).

## Deviations from Plan

None affecting scope. Two minor, plan-sanctioned refinements:

**1. [Rule 2 - Missing critical] `cancel` action wrapped in `transaction.atomic()`**
- **Found during:** Task 1 (viewsets wiring)
- **Issue:** The plan's interface note said `cancel` had no atomic block; setting a new persisted field alongside the FSM advance should commit atomically (consistency with bounce, and the plan's action text explicitly allowed "wrap the transition+save in transaction.atomic()").
- **Fix:** Wrapped `cheque.cancel(); resolved_on = date.today(); cheque.save()` in `with transaction.atomic():`, keeping the TransitionNotAllowed→409 mapping intact.
- **Files modified:** backend/apps/cheques/viewsets.py
- **Verification:** `test_cancel_sets_resolved_on_today` passes; the existing cancel 200/409 tests stay green.
- **Committed in:** `4af6dae`

**2. [Rule 2 - Missing critical] `resolved_on` exposed read-only in the serializer**
- **Found during:** Task 1 (the plan noted "it may be exposed read-only for the export column but writes never accept it")
- **Issue:** The export (10-05) needs the column; it must be readable but never client-writable (T-10-clientwrite).
- **Fix:** Added `resolved_on` to `ChequeSerializer.fields` and `read_only_fields`.
- **Files modified:** backend/apps/cheques/serializers.py
- **Verification:** Full cheques API suite green (no write path accepts it).
- **Committed in:** `4af6dae`

---

**Total deviations:** 2 (both Rule 2, both explicitly sanctioned by the plan text). No scope creep.

## Issues Encountered
- **Pre-existing random-ordering test flake (out of scope):** under some `pytest-randomly` orderings, `apps/notifications/tests/test_polling.py::TestLinking::test_bare_start_gets_help_reply` fails; it passes in isolation and the full suite passes 100% with stable ordering (`-p no:randomly` → 509 passed). Unrelated to cheques (never touches Telegram polling; `django_db` rolls back per test). Logged to `deferred-items.md`; not fixed per the scope boundary.
- **Migration module import in tests:** the migration module name begins with a digit (`0002_...`), so a plain `import` is a SyntaxError — loaded `backfill_resolved_on` via `importlib.import_module` so the test exercises the real migration function.

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- The pending-as-of-D liability reconstruction primitive is ready: 10-03's net-worth aggregator counts pending issued/received cheques, and 10-04's trend replays `pending_as_of(D)` per date using the exact predicate proven here.
- `exact_from` boundary (D-05): cashed cheques are now exact back to their ledger date (backfilled); bounced/cancelled pre-boundary cheques are the documented approximation.
- No blockers.

## Self-Check: PASSED
- FOUND: backend/apps/cheques/migrations/0002_cheque_resolved_on.py
- FOUND: backend/apps/cheques/tests/test_resolved_on.py
- FOUND commit: 4af6dae (Task 1)
- FOUND commit: 87b8369 (Task 2)
- DB column `resolved_on` confirmed present on `cheques_cheque`; makemigrations --check clean

---
*Phase: 10-net-worth-valuation-data-export*
*Completed: 2026-07-18*
