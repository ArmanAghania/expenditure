# Deferred Items — Phase 15

Out-of-scope discoveries logged during execution (not fixed here per the scope boundary).

## 15-05 — ⚠️ INTERMITTENT FLAKE (not a Phase-15 regression; orchestrator-verified 2026-07-20)

- **Intermittent parallel-suite flake (unrelated to Phase 15):**
  `frontend/src/lib/api/useNotifications.test.ts > useSendTestNotification surfaces a 429 with err.status`
  intermittently fails under the FULL parallel run with `TypeError: Cannot read properties of null (reading 'status')` (the mocked response/error reads `null`).
  - **Orchestrator verification:** the file is NOT in Phase-15's changed files; it **passes 8/8 in isolation (twice)**; and a fresh full FE run passed **647/647** (the failure did not reproduce). This is an intermittent parallel-test-ordering/global-leak flake (same class as the LocaleSync/notifications-polling flakes already tracked in STATE §Deferred Items), NOT a Phase-15 regression.
  - **Disposition:** left for the test-infra owner to stabilize (isolate the file or serialize the shared mock). Does not block Phase 15.
