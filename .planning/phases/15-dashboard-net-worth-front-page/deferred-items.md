# Deferred Items — Phase 15

Out-of-scope discoveries logged during execution (not fixed here per the scope boundary).

## 15-05

- **Pre-existing failing test (unrelated to 15-05):**
  `frontend/src/lib/api/useNotifications.test.ts > useNotifications > useSendTestNotification surfaces a 429 with err.status for the rate-limit copy`
  fails with `TypeError: Cannot read properties of null (reading 'status')` (the mocked
  response/error is `null` at the assertion). This file is entirely unrelated to the 15-05
  front-page components (features/frontpage/*), which were the only files touched. The rest of
  the FE suite is green (646/647). Left for the owning subsystem to address.
