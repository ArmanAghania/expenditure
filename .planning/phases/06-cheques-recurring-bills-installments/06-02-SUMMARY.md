---
phase: 06-cheques-recurring-bills-installments
plan: 02
subsystem: cheques
tags: [django-fsm-2, fsm, drf, atomic-service, cross-app-ledger, notifications, python]

# Dependency graph
requires:
  - phase: 06-cheques-recurring-bills-installments
    plan: 01
    provides: django-fsm-2 importable in the backend image, apps.cheques registered, cheque_bounced event type registered in notifications MESSAGES+LINKS
  - phase: 04-transactions-transfers
    provides: accounting.Transaction signed-amount ledger, OwnedPrimaryKeyRelatedField, create_transfer atomic-service pattern
provides:
  - Cheque(OwnedModel) with a protected django-fsm-2 status machine (pending -> cashed | bounced | cancelled)
  - cash_cheque() atomic cross-app service creating a signed accounting.Transaction and advancing the FSM all-or-nothing
  - ChequeSerializer (status/transaction read-only) + ConfirmedCashSerializer (plain confirmed-payload serializer)
  - ChequeViewSet with cash/bounce/cancel @action endpoints mapping illegal FSM transitions to HTTP 409
  - ChequeFilterSet (direction/status) + ChequeAdmin + ChequeFactory
affects: [06-04]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "First FSM in the project: FSMField(protected=True) + @transition guards; transitions only via @action, never a writable status field"
    - "Cross-app atomic ledger write: cash_cheque creates accounting.Transaction directly (no generic create_transaction service) with sign-by-direction, links + advances FSM in one @transaction.atomic block"
    - "Protected FSMField cannot be refresh_from_db()'d (django-fsm-2 quirk) — tests re-fetch via a fresh query"

key-files:
  created:
    - backend/apps/cheques/models.py
    - backend/apps/cheques/migrations/0001_initial.py
    - backend/apps/cheques/admin.py
    - backend/apps/cheques/serializers.py
    - backend/apps/cheques/services.py
    - backend/apps/cheques/viewsets.py
    - backend/apps/cheques/filters.py
    - backend/apps/cheques/tests/__init__.py
    - backend/apps/cheques/tests/conftest.py
    - backend/apps/cheques/tests/test_fsm.py
    - backend/apps/cheques/tests/test_cash_service.py
  modified: []

key-decisions:
  - "Direction rule (income_source required for received, forbidden for issued) enforced in ConfirmedCashSerializer.validate() via context['direction'] passed by the viewset — one place, reused by the HTTP layer"
  - "Rebuilt the backend Docker image: django-fsm-2 was in requirements but NOT installed in the running image despite 06-01's rebuild claim (Rule 3 blocker)"
  - "cheque.transaction OneToOne uses on_delete=SET_NULL so deleting a ledger Transaction never cascade-deletes cheque history"

requirements-completed: []

# Metrics
duration: ~25min
completed: 2026-07-17
---

# Phase 6 Plan 02: Cheques Backend (FSM + Atomic Cash Service) Summary

**The apps.cheques backend: a Cheque model with a django-fsm-2 protected status machine (pending -> cashed | bounced | cancelled), the cash_cheque atomic service that writes a real signed Phase-4 ledger Transaction and advances the FSM all-or-nothing, status-server-controlled serializers, and a ChequeViewSet exposing one @action per transition that maps illegal transitions to HTTP 409.**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-07-17
- **Completed:** 2026-07-17
- **Tasks:** 3
- **Files created:** 11 (source + tests + migration)

## Accomplishments

- **Cheque model + protected FSM (project's first state machine):** `status = FSMField(protected=True)` — direct assignment raises `AttributeError`, so the only way status ever changes is one of three `@transition` methods (`cash`/`bounce`/`cancel`), each guarded to `source="pending"`. `bounce()` emits exactly one deduped `cheque_bounced` NotificationEvent via `get_or_create` keyed `cheque:{pk}:bounced` (money serialized as `str`, producer contract — a NotificationEvent row and nothing else). `transaction` back-links the ledger row via `OneToOneField(SET_NULL)`. Migration `0001_initial` generated and applied; `makemigrations --check` clean.
- **cash_cheque atomic cross-app service (the load-bearing boundary):** `@transaction.atomic` — creates a real `accounting.Transaction` directly (there is no generic `create_transaction` service), signs by direction (issued → negative expense; received → positive income with `income_source`), links `cheque.transaction`, calls the FSM guard `cheque.cash()`, and saves — all-or-nothing. Proven by the forced-mid-block-failure test: a patched `save()` raising after the Transaction is created leaves **zero** orphan Transaction rows and the cheque still pending.
- **Serializers keep the FSM honest across the wire:** `ChequeSerializer` marks `status` and `transaction` read-only (T-06-03 mitigation); `ConfirmedCashSerializer` (plain serializer, mirrors accounting's `TransferSerializer`) validates `amount > 0`, scopes every FK to the owner via `OwnedPrimaryKeyRelatedField` (T-06-06), and requires `income_source` for received / forbids it for issued (Pitfall 3 — the service bypasses `TransactionSerializer`'s own check).
- **ChequeViewSet with per-transition @action → 409:** `cash`/`bounce`/`cancel` each catch `TransitionNotAllowed` and return HTTP 409 CONFLICT (T-06-05); `cash` validates the confirmed body and delegates to the atomic service. `ChequeFilterSet` declares `direction`/`status` choice filters. Routes are deliberately NOT registered here (06-04 owns `api/urls.py` + HTTP-level isolation/409/balance proofs).

## Task Commits

1. **Task 1 (TDD RED):** failing FSM tests — `f8f4522` (test)
2. **Task 1 (TDD GREEN):** Cheque model + migration + admin — `d29f6b2` (feat)
3. **Task 2 (TDD RED):** failing cash_cheque service + serializer tests — `306921e` (test)
4. **Task 2 (TDD GREEN):** cash_cheque atomic service + serializers — `1a12e4c` (feat)
5. **Task 3:** ChequeViewSet (@action → 409) + filters + factory — `f550346` (feat)

## Verification

- `pytest apps/cheques` — **16/16 green** (8 FSM + 8 cash-service/serializer, incl. the zero-orphan atomicity proof).
- `manage.py makemigrations cheques --check --dry-run` — clean (no pending changes).
- `manage.py check` — 0 issues.
- Full backend suite — **230/230 green** (no regression from the app addition or the image rebuild). The single `UnorderedObjectListWarning` is the pre-existing Phase-1 `ExampleOwnedRecord` deferred item, out of scope.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] django-fsm-2 was in requirements but not installed in the running backend image**
- **Found during:** Execution start (pre-Task 1 environment check).
- **Issue:** `import django_fsm` failed inside the running `backend` container despite 06-01's SUMMARY claiming the images were rebuilt with `django-fsm-2==4.2.4`. `pip show django-fsm-2` → not found; the running stack was on a stale image predating the requirements change. Every FSM task would `ImportError`.
- **Fix:** `docker compose build backend` (installs `django-fsm-2==4.2.4` from the already-updated `requirements/base.txt`); `docker compose run --rm backend` then imports `django_fsm` cleanly, and all subsequent tests run against the rebuilt image.
- **Files modified:** none (image-only rebuild; requirements were already correct from 06-01).

**2. [Rule 1 - Test correction] Dedupe test could not fire bounce() twice**
- **Found during:** Task 1 GREEN.
- **Issue:** The RED dedupe test called `bounce()` twice to prove no duplicate event — but the FSM `source="pending"` guard makes the second `bounce()` raise `TransitionNotAllowed`, so the transition itself can only ever fire once. The `get_or_create` dedupe is really defense against a NotificationEvent with the same `dedupe_key` **already existing** (a prior partial run).
- **Fix:** Rewrote the test to pre-create a `cheque_bounced` event with the matching `dedupe_key`, then call `bounce()` once and assert it reuses that row (no `IntegrityError` on the conditional unique constraint, count stays 1). A stronger, correct proof of the dedupe guarantee.
- **Files modified:** backend/apps/cheques/tests/test_fsm.py (committed in `d29f6b2`).

**3. [Rule 1 - Test correction] Protected FSMField cannot be refresh_from_db()'d**
- **Found during:** Task 2 GREEN.
- **Issue:** Service tests called `cheque.refresh_from_db()` to re-read persisted status; Django's `refresh_from_db` does a direct `setattr(instance, "status", value)`, which a `protected=True` FSMField rejects with `AttributeError` (django-fsm-2 design). This is a test-harness limitation, not a service bug — production code (the viewset) serializes the in-memory instance and never refreshes a protected field.
- **Fix:** Tests re-fetch via `Cheque.objects.get(pk=...)` instead of `refresh_from_db()`.
- **Files modified:** backend/apps/cheques/tests/test_cash_service.py (committed in `1a12e4c`).

### Cosmetic

- Put `FSMField(default="pending", protected=True, choices=...)` on one line and reworded the `filters.py` docstring so the plan's own literal-string acceptance greps (`FSMField(default="pending", protected=True` → 1; `ChoiceFilter` → 2) match exactly. No behavioral change.

**Total deviations:** 1 environment blocker auto-fixed (Rule 3), 2 test corrections (Rule 1), 1 cosmetic. No scope creep; no architectural changes.

## Threat Model Coverage

All STRIDE register mitigations for this plan are implemented (HTTP-level proofs land in 06-04):
- **T-06-03** (client PATCHes status): `FSMField(protected=True)` + `status`/`transaction` read-only in serializer + transitions only via `@action`.
- **T-06-05** (double cash → duplicate Transaction): FSM `source="pending"` makes a 2nd `cash()` raise `TransitionNotAllowed` → 409; `OneToOne cheque.transaction` blocks a 2nd link.
- **T-06-06** (cross-owner Transaction/account in cash): `ConfirmedCashSerializer` FKs are `OwnedPrimaryKeyRelatedField`; the service passes `owner=request.user`.
- **T-06-07** (Decimal→float in event context): `bounce()` serializes `amount` as `str(self.amount)`.
- **T-06-04** (cross-owner transition via crafted id): structurally handled by `OwnedModelViewSet.get_object()` → 404; explicit HTTP proof deferred to 06-04.

No new threat surface introduced beyond the plan's `<threat_model>`.

## Known Stubs

None. Routes are intentionally unregistered (06-04 owns `api/urls.py`) — this is a documented plan boundary, not a stub.

## Requirements

**CHEQ-01/02/03 left Pending** in REQUIREMENTS.md, matching every prior phase's precedent: this plan builds the backend (model + FSM + atomic service + viewset), but the requirements are not genuinely satisfied until the HTTP surface is routed and isolation/409/balance-movement is proven in 06-04, then live-verified end-to-end in 06-12.

## Next Phase Readiness

- 06-04 can register `ChequeViewSet` at `/api/cheques/` and reuse `ChequeFactory` for HTTP-level isolation (cross-owner 404), 409-on-illegal-transition, and balance-movement proofs.
- The `cash_cheque` atomicity guarantee and the `bounce()` deduped-event contract are proven at the service level; 06-04 proves them over the wire.

## Self-Check: PASSED

All 11 created files verified present; all 5 task commits (`f8f4522`, `d29f6b2`, `306921e`, `1a12e4c`, `f550346`) verified in git log.

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
