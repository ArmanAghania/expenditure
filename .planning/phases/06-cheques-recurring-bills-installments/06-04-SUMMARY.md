---
phase: 06-cheques-recurring-bills-installments
plan: 04
subsystem: api-routing
tags: [drf, api-routing, cross-app-aggregation, timezone, isolation, http-tests, python]

# Dependency graph
requires:
  - phase: 06-cheques-recurring-bills-installments
    plan: 02
    provides: ChequeViewSet (cash/bounce/cancel @action → 409), Cheque FSM, cash_cheque atomic service
  - phase: 06-cheques-recurring-bills-installments
    plan: 03
    provides: RecurringItemViewSet + OccurrenceViewSet (pay @action → 409), pay_occurrence atomic service
  - phase: 04-transactions-transfers
    provides: accounting._group_by_currency per-currency grouping precedent, OwnedPrimaryKeyRelatedField, current_balance annotation
provides:
  - "/api/cheques/, /api/recurring-items/, /api/occurrences/ routed + owner-scoped (router registrations in api/urls.py)"
  - "/api/upcoming/ UpcomingView cross-app aggregation — per-currency Expected + overdue/upcoming rows, Asia/Tehran today boundary (matches 06-05 reminder scan)"
  - HTTP-level proof of CHEQ-01/02/03 + RECUR-01/02 (CRUD, transitions→409, D-01/D-03 balance effect, two-user isolation incl. @action)
affects: [06-05, 06-07, 06-11, 06-12]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Cross-app read-only APIView (UpcomingView) is the phase's single legitimate place both apps.cheques and apps.recurring are imported together — the two app plans stayed dependency-free so 06-04 owns the join"
    - "Request-path 'today' anchored explicitly in Asia/Tehran (timezone.now().astimezone(ZoneInfo('Asia/Tehran')).date()), NOT timezone.localdate() — the worker runs TIME_ZONE=UTC, so localdate would disagree with 06-05's reminder scan by up to a day"
    - "Per-currency Expected is a structural dict keyed by currency — a blended cross-currency total is impossible by construction (mirrors accounting._group_by_currency)"
    - "Literal path()s (upcoming/) kept before router.urls by convention even when not shadowed by a {pk} detail route"

key-files:
  created:
    - backend/apps/recurring/upcoming.py
    - backend/apps/recurring/tests/test_upcoming.py
    - backend/apps/cheques/tests/test_cheque_api.py
    - backend/apps/cheques/tests/test_cheque_transitions_api.py
    - backend/apps/cheques/tests/test_cheque_isolation.py
    - backend/apps/recurring/tests/test_recurring_api.py
  modified:
    - backend/api/urls.py
    - backend/apps/recurring/serializers.py

key-decisions:
  - "UpcomingView computes ONE Tehran-anchored today for all three partitions (expected/overdue/upcoming) so the dashboard and 06-05's dispatch_due_reminders agree on the overdue boundary (checker WARNING 3)"
  - "Bounced cheques surface in the overdue list regardless of due_date (follow-up visibility, D-04)"
  - "RecurringItemSerializer.create() seeds next_due_date from start_date (Rule 3 fix): the field is server-managed/read-only over the wire but model-required, so HTTP create would IntegrityError without it — a new item's first due date IS its start_date, and 06-05 rolls it forward"

requirements-completed: []

# Metrics
duration: ~20min
completed: 2026-07-17
---

# Phase 6 Plan 04: API Routing + Cross-App UpcomingView Summary

**Wired the Phase-6 HTTP surface: registered ChequeViewSet / RecurringItemViewSet / OccurrenceViewSet + a literal `upcoming/` path in `api/urls.py`, implemented `UpcomingView` — the phase's single cross-app read that folds pending cheques and unpaid occurrences into one owner-scoped dashboard payload (per-currency Expected + overdue/upcoming rows) partitioned on an Asia/Tehran `today` boundary that matches 06-05's reminder scan, never blending currencies — and proved the whole routed contract with HTTP integration + two-user isolation tests (CRUD, transitions→409, D-01/D-03 balance effect, cross-owner 404 including transition @actions).**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-07-17
- **Completed:** 2026-07-17
- **Tasks:** 3
- **Files created:** 6 (UpcomingView + 5 test modules); **modified:** 2 (api/urls.py, recurring/serializers.py)

## Accomplishments

- **Routes + UpcomingView (Task 1):** Registered the three viewsets on the `DefaultRouter` (`cheques`/`recurring-items`/`occurrences` basenames) and added `path("upcoming/", UpcomingView.as_view())` before `router.urls`. `UpcomingView(APIView, IsAuthenticated)` reads `Cheque.objects.for_user(user)` + `Occurrence.objects.for_user(user).select_related("recurring_item")` (its first legitimate dual import — the app plans stayed cheque-free so this owns the join). It computes ONE `today = timezone.now().astimezone(ZoneInfo("Asia/Tehran")).date()` and reuses it for all three partitions: `expected` (per-currency incoming/outgoing from pending cheques — a structural per-currency dict, money as `str(Decimal)`, blending impossible by construction), `overdue` (pending cheques + non-paid occurrences with `due_date < today`, plus bounced cheques for follow-up, oldest-first), and `upcoming` (pending cheques + non-paid occurrences with `today ≤ due_date ≤ today+30d`, ascending). Each row uses the unified `{type, kind, id, name, amount, currency, due_date, status}` shape. 6 HTTP tests green, incl. a Tehran-vs-UTC boundary test (a 01:00-Tehran instant whose UTC date is the previous day) proving the partition follows the Tehran calendar date.
- **Cheque HTTP contract (Task 2):** `test_cheque_api.py` + `test_cheque_transitions_api.py` — issued create (CHEQ-01), received create without linked_account (CHEQ-02), status not client-writable on POST or PATCH (T-06-03), issued-requires-linked-account 400; cash→200 + a real Transaction, second cash→409 (T-06-05), received cash without income_source→400 (with it→200), bounce-on-cashed→409, bounce-on-pending→200 + a `cheque_bounced` NotificationEvent, cancel-on-pending→200, cancel-on-cashed→409. Balance effect proven over the wire against `GET /api/accounts/{id}/`: a pending issued cheque leaves `current_balance` unchanged (D-03), cashing moves it by `-amount` (D-01). 15 tests green.
- **Isolation + recurring HTTP contract (Task 3):** `test_cheque_isolation.py` mirrors accounting's canonical two-user template (guessed-id 404-not-403 on list/retrieve/update/delete, ORM `for_user` exclusion) and EXTENDS it with a cross-owner `linked_account` on create→400 and cross-owner `cash`/`bounce`/`cancel` @actions→404 (T-06-12, parametrized). `test_recurring_api.py` proves bill (open-ended) + installment (`installment_count=36`) create (RECUR-01), income-category→400, occurrences not client-creatable (405), occurrence `pay`→200 + Transaction (RECUR-02), double-pay→409 (T-06-10), cross-owner occurrence pay→404 (T-06-08), cross-owner recurring-item→404, and both-direction list/ORM isolation. 20 tests green.

## Task Commits

1. **Task 1:** routes + UpcomingView aggregation + upcoming HTTP tests — `3f612cf` (feat)
2. **Task 2:** cheque CRUD/transitions/balance HTTP tests — `d46f83f` (test)
3. **Task 3:** cross-owner isolation + recurring/occurrence HTTP tests + next_due_date seed fix — `7ba33a1` (test)

## Verification

- `pytest apps/cheques apps/recurring` — **69/69 green** (16 cheque model/service + 12 recurring model/service from 06-02/03, plus this plan's 41 HTTP/isolation/upcoming tests).
- `pytest` (full backend suite) — **283/283 green**, no regression. The single `UnorderedObjectListWarning` is the pre-existing Phase-1 `ExampleOwnedRecord` deferred item, out of scope.
- `manage.py check` — 0 issues with all routes registered.
- Acceptance greps: `register("cheques"|"recurring-items"|"occurrences")`=3; `upcoming/`=2; `for_user` in upcoming.py=2; `Asia/Tehran` in upcoming.py=4 (≥1).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] RecurringItem HTTP create would IntegrityError on the required-but-read-only `next_due_date`**
- **Found during:** Task 3 (writing the RECUR-01 create test — the first time RecurringItem is created over the wire; 06-03 only created via the factory, which sets `next_due_date`).
- **Issue:** `RecurringItem.next_due_date` is a non-null model field with no default, but `RecurringItemSerializer` marks it read-only (it is server-managed by 06-05). A `POST /api/recurring-items/` therefore never supplies it and would fail with an `IntegrityError` — RECUR-01 could not be satisfied at the HTTP layer.
- **Fix:** Added `RecurringItemSerializer.create()` that seeds `validated_data.setdefault("next_due_date", validated_data["start_date"])` — a new item's first due date IS its start_date; 06-05's materialize task rolls the anchor forward from there. Keeps the field un-spoofable by the client while making create work.
- **Files modified:** backend/apps/recurring/serializers.py
- **Committed in:** `7ba33a1`

**2. [Rule 1 - Test correction] Protected FSMField can't be `refresh_from_db()`'d**
- **Found during:** Task 3 (cheque isolation test).
- **Issue:** `test_cannot_update_other_users_cheque` called `bob_cheque.refresh_from_db()`, which django-fsm-2's protected `FSMField` rejects with `AttributeError` (the same harness limitation 06-02 documented) — a test-only issue, not a product bug.
- **Fix:** Re-fetch via `Cheque.objects.get(pk=...)` instead of `refresh_from_db()`.
- **Files modified:** backend/apps/cheques/tests/test_cheque_isolation.py
- **Committed in:** `7ba33a1`

**Total deviations:** 1 blocking fix (Rule 3) enabling RECUR-01 HTTP create, 1 test correction (Rule 1). No scope creep; no architectural changes.

## Threat Model Coverage

All three STRIDE-register mitigations for this plan are now proven at the HTTP layer:
- **T-06-12** (cross-owner cheque/occurrence access or transition via crafted id): `test_cheque_isolation.py` asserts guessed-id 404 on CRUD AND parametrized 404 on cross-owner `cash`/`bounce`/`cancel`; `test_recurring_api.py` asserts cross-owner occurrence `pay`→404 and recurring-item→404.
- **T-06-13** (UpcomingView leaking cross-owner rows): `test_upcoming.py::test_cross_owner_rows_excluded` asserts Bob's cheque/occurrence and his currency are absent from Alice's payload (`.for_user` on both queries).
- **T-06-14** (client writes status via POST/PATCH): `test_cheque_api.py` asserts a `status="cashed"` body is ignored on both create and update; occurrence status is proven unwritable by the 405-on-create test.

No new threat surface introduced beyond the plan's `<threat_model>`.

## Known Stubs

None. The frontend hooks/screens that consume `/api/upcoming/` land in 06-07/06-11; that is a documented phase boundary, not a stub.

## Requirements

**CHEQ-01/02/03 + RECUR-01/02 left Pending** in REQUIREMENTS.md, matching every prior Phase-6 plan's precedent: this plan proves the routed HTTP contract + isolation, but the requirements are not marked Complete until the frontend wires them (06-06..06-11) and the phase is live-verified end-to-end in 06-12. The HTTP-level proofs that were deferred by 06-02/06-03 (routed contract, 409, balance movement, two-user isolation incl. @action) are now all in place.

## Next Phase Readiness

- 06-05's materialize/reminder tasks can rely on `next_due_date` being server-seeded on create and on the exact same `timezone.now().astimezone(ZoneInfo("Asia/Tehran")).date()` boundary UpcomingView uses — the dashboard and reminder scan now provably agree.
- 06-07 (`useUpcoming` hook) and 06-11 (dashboard screen) have a stable, documented `/api/upcoming/` response contract (`expected`/`overdue`/`upcoming` with the unified row shape).
- 06-09/06-10 can hit the live `/api/cheques/…/cash|bounce|cancel/` and `/api/occurrences/…/pay/` endpoints — all routed, owner-scoped, and 409-mapped.

## Self-Check: PASSED

All 6 created files verified present; both modified files carry the described changes; all 3 task commits (`3f612cf`, `d46f83f`, `7ba33a1`) verified in git log.

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
