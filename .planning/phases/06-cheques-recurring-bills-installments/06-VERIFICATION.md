---
phase: 06-cheques-recurring-bills-installments
verified: 2026-07-17T01:15:00Z
status: passed
score: 8/8 must-haves verified
overrides_applied: 0
re_verification:
  previous_status: none
  note: initial verification
---

# Phase 6: Cheques & Recurring Bills/Installments Verification Report

**Phase Goal:** Users can track Iranian post-dated cheques and recurring bills/installments end-to-end, with reminders flowing through the shared notification pipeline.
**Verified:** 2026-07-17T01:15:00Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (load-bearing guarantees)

| # | Truth | Status | Evidence |
| --- | ----- | ------ | -------- |
| 1 | Cheque status is a protected FSMField — only cash()/bounce()/cancel() transition; illegal → TransitionNotAllowed → HTTP 409 | ✓ VERIFIED | `models.py:62` `FSMField(default="pending", protected=True)`; 3 `@transition(source="pending")` methods (`models.py:81-122`); viewset maps `TransitionNotAllowed`→`HTTP_409_CONFLICT` for all 3 actions (`viewsets.py:49,61,73`); `test_fsm.py`, `test_cheque_transitions_api.py` green |
| 2 | cash_cheque() & pay_occurrence() are @transaction.atomic cross-app writes — mid-block failure leaves ZERO orphan rows | ✓ VERIFIED | Both decorated `@transaction.atomic` (`cheques/services.py:25`, `recurring/services.py:21`); atomicity tests force a mid-block failure via `mock.patch` and assert `Transaction.objects.count() == 0` + item still pending/unpaid (`test_cash_service.py:114-139`, `test_pay_service.py:85-110`) |
| 3 | Issued→negative expense txn; received→positive income txn w/ income_source; pending cheque never touches balance (D-03) | ✓ VERIFIED | Sign derived from direction (`cheques/services.py:32-33`); `test_issued_cheque_cashes_to_negative_expense`, `test_received_cheque_cashes_to_positive_income_with_source`; D-03 upheld by `upcoming.py` (pending only in `expected` per-currency strip). Live E2E stage 7: 4 pending cheques, balance unchanged, 0 Transactions |
| 4 | Dashboard UpcomingView AND reminder scan/overdue-flip both compute "today" in Asia/Tehran — never worker UTC localdate | ✓ VERIFIED | `upcoming.py:53` and `tasks.py:63,152` all use `timezone.now().astimezone(ZoneInfo("Asia/Tehran")).date()`; grep confirms `timezone.localdate()` appears only in a warning comment, never as code |
| 5 | dispatch_due_reminders emits per-stage NotificationEvents deduped once per (item×period×stage); no residual {placeholder}; all 7 event types registered | ✓ VERIFIED | `tasks.py:44` `_STAGE_SUFFIX`, `_emit` dedupe_key `{domain}:{pk}:{period}:{stage}` (`tasks.py:138`); all 7 types in `messages.py` MESSAGES (61-131) + LINKS (135-144); `_SafeFormatDict` degrades missing keys visibly (175-183); tests: `test_phase6_event_types`, `test_every_emitted_event_renders_with_no_residual_placeholder`, dedup + escalation tests all green |
| 6 | Occurrence unique per (recurring_item, period); materialize idempotent; installments auto-complete | ✓ VERIFIED | `models.py:105-108` `UniqueConstraint(["recurring_item","period"])`; `tasks.py:78` `get_or_create`; `_reached_termination` + end_date guard flip `is_active=False` (`tasks.py:47-92`); `test_materialize.py` green |
| 7 | Owner-scoped isolation (404-not-403 cross-owner incl. transition @actions) | ✓ VERIFIED | `OwnedModelViewSet.get_queryset` scopes `for_user` → `get_object()` 404s cross-owner; `test_cheque_isolation.py:108` parametrized `test_cross_owner_transition_actions_404` for cash/bounce/cancel; recurring isolation tests green |
| 8 | Frontend cash/pay mutations invalidate ["accounts"]+["transactions"]; shared dialog POSTs only to transition endpoints | ✓ VERIFIED | `useCheques.ts:90-93` & `useRecurring.ts:88-92` invalidate accounts+transactions+own keys; `MarkCashedPaidDialog.tsx` uses `useCashCheque`/`usePayOccurrence` only; grep found NO `/api/transactions/` POST in cheques/recurring/dashboard/shared features |

**Score:** 8/8 truths verified

### Required Artifacts

| Artifact | Status | Details |
| -------- | ------ | ------- |
| `backend/apps/cheques/{models,services,viewsets,serializers}.py` | ✓ VERIFIED | Protected FSM, atomic cash service, 3 transition @actions |
| `backend/apps/recurring/{models,services,cadence,tasks,upcoming,viewsets}.py` | ✓ VERIFIED | Jalali cadence, atomic pay, idempotent materialize, escalating reminders, Tehran-anchored dashboard |
| `backend/apps/notifications/messages.py` | ✓ VERIFIED | 7 Phase-6 event types + LINKS, single-brace missing-key-safe interpolation |
| `backend/api/urls.py` | ✓ VERIFIED | cheque/recurring-item/occurrence routers + `/upcoming/` path all registered |
| `backend/config/settings/base.py` | ✓ VERIFIED | `CELERY_TIMEZONE="Asia/Tehran"` + 2 named beat entries |
| `frontend/src/lib/api/use{Cheques,Recurring,Upcoming}.ts` | ✓ VERIFIED | Ledger invalidation, 409 typed error, transition endpoints |
| `frontend/src/features/shared/MarkCashedPaidDialog.tsx` | ✓ VERIFIED | Prefilled confirm, D-12 income-source picker + inline create, transition-only POST |
| `frontend/src/features/{cheques,recurring,dashboard}/*Page.tsx` | ✓ VERIFIED | All routed & nav-reachable; 328 vitest tests green |
| `frontend/src/app/{Router,AppBar}.tsx` | ✓ VERIFIED | Dashboard = index `/`; /cheques,/recurring ProtectedRoute-gated; nav in UI-SPEC order |

### Behavioral Spot-Checks (live re-run)

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Phase-6 backend suites | `pytest apps/cheques apps/recurring apps/notifications` | 171 passed | ✓ PASS |
| Full backend suite (regression) | `pytest` | 304 passed | ✓ PASS (matches SUMMARY 304) |
| Frontend suite | `npx vitest run` | 328 passed (40 files) | ✓ PASS (matches SUMMARY 328) |
| Frontend typecheck | `npx tsc --noEmit` | exit 0 | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan(s) | Description | Status | Evidence |
| ----------- | -------------- | ----------- | ------ | -------- |
| CHEQ-01 | 06-02,04,06,07,09,12 | Record issued cheque (payee, amount, due, account) | ✓ SATISFIED | Cheque model + create API + AddChequeDialog; E2E stage 6 |
| CHEQ-02 | 06-02,04,06,09,12 | Record received cheque (payer, amount, due) | ✓ SATISFIED | direction=received path; E2E stage 6/9 |
| CHEQ-03 | 06-02,04,06,07,08,09,12 | Track/update cheque status (pending/cashed/bounced/cancelled) | ✓ SATISFIED | FSM + transition @actions + 409; E2E stage 8/10 |
| CHEQ-04 | 06-01,05,11,12 | Reminded of upcoming cheque due dates via shared notifications | ✓ SATISFIED | dispatch_due_reminders → NotificationEvent → bell; E2E stage 13 |
| RECUR-01 | 06-03,04,06,07,10,12 | Define recurring monthly expense/installment (amount, cadence, due) | ✓ SATISFIED | RecurringItem model + CRUD; Jalali cadence |
| RECUR-02 | 06-03,04,05,07,08,10,11,12 | Track each item's status each period (paid/unpaid/overdue) | ✓ SATISFIED | Occurrence status + overdue flip + pay; E2E stage 12 |

**All 6 requirement IDs accounted for across plans — no orphaned or unclaimed requirements.** Each ID declared in ≥1 PLAN frontmatter and each maps to REQUIREMENTS.md (lines 47-48, 59-62) marked `Complete (Plan 06-12)`.

### Known Edges Assessed (non-blocking)

| # | Edge | Severity | Assessment |
| --- | ---- | -------- | ---------- |
| a | 06-11 dashboard resolves occurrence→parent RecurringItem by NAME not id (`UpcomingDuePage.tsx:93`) | ℹ️ INFO / low | Data-shape limitation: `/api/upcoming/` row carries item name, not `recurring_item` id. Two ACTIVE items with identical names could mis-resolve the dialog PREFILL, but the pay POST targets `/api/occurrences/{row.id}/pay/` by id — so the payment always hits the correct occurrence. Documented; E2E deliberately used a distinct name. Not a goal blocker. A one-line id match once the contract adds `recurring_item` to the row. |
| b | 06-12 live real-Chrome E2E genuinely exercised real Transactions/balance + NotificationEvent→bell | ✓ CONFIRMED | 13-stage `E2E_OVERALL:PASS` documented; screenshot artifacts independently confirmed present on disk (`/tmp/e2e06/shots/`: `04-issued-cashed.png`, `05-received-cashed.png`, `06-invalid-transition-409.png`, `08-occurrence-paid.png`, `09-notification-bell.png`). Stages assert real signed Transactions (−5M/+3M/−4M), balance moves 10M→5M→8M→2M, D-03 pending-no-balance, 409 surfaced, and `dispatch_due_reminders`→2 NotificationEvents→bell. |

### Anti-Patterns Found

None material. Producer boundary held: `test_module_imports_no_channel_code` confirms tasks never import channel adapters. No stub/placeholder/TODO patterns in phase-6 source affecting behavior. Money is `DecimalField(20,3)` everywhere; amounts serialized as str in contexts.

### Human Verification Required

None outstanding. The visual/real-time/user-flow behaviors that normally require human sign-off were exercised by the documented live real-Chrome E2E, whose screenshot evidence was independently confirmed present on disk and whose backing test suites were re-run green live during this verification (304 backend, 328 frontend, tsc clean).

### Gaps Summary

No gaps. Every load-bearing guarantee of the phase was independently re-verified against current source (not SUMMARY claims): the protected FSM + 409 mapping, the two atomic cross-app ledger writes with forced-failure zero-orphan proofs, the direction-signed / D-03 balance semantics, the identical Asia/Tehran boundary in both the request path and the Celery scan (no `timezone.localdate()`), the 7 registered reminder templates with per-stage dedupe and no residual placeholder, occurrence per-period uniqueness + idempotent materialize + installment auto-complete, 404-not-403 owner isolation on transition @actions, and the frontend ledger-key invalidation + transition-only dialog. All 6 requirement IDs are claimed by plans and traced to REQUIREMENTS.md. The single documented residual limitation (dashboard name-matching) is bounded, does not misroute payments, and does not threaten the phase goal.

---

_Verified: 2026-07-17T01:15:00Z_
_Verifier: Claude (gsd-verifier)_
