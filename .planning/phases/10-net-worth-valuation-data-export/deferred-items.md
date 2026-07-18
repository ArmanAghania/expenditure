# Phase 10 — Deferred Items (out of scope for the current plan)

## From 10-02 (Cheque.resolved_on)

- **Pre-existing random-ordering test flake in the notifications Telegram-polling suite.**
  `apps/notifications/tests/test_polling.py::TestLinking::test_bare_start_gets_help_reply`
  fails under some `pytest-randomly` orderings but passes in isolation and passes
  100% with stable ordering (`-p no:randomly` → full backend suite 509 passed).
  It is unrelated to the cheques change (cheques never touches Telegram polling;
  `django_db` rolls back per-test state). Looks like module/global state bleed in the
  polling tests' fixture setup. NOT fixed here (scope boundary — not caused by this
  task's changes). Owner: whoever next touches `apps/notifications` polling tests.
