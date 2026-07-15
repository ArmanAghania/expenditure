---
phase: 5
slug: notification-dispatcher-skeleton
status: approved
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-14
updated: 2026-07-15
---

# Phase 5 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Backend: pytest-django (backend/pyproject.toml + backend/conftest.py). Frontend: Vitest 3.x + Testing Library (jsdom) + `tsc --noEmit` gate |
| **Config file** | `backend/pyproject.toml`, `backend/conftest.py`; `frontend/vite.config.ts` |
| **Quick run command** | `docker compose exec -T backend pytest apps/notifications -x -q` / `docker compose exec -T frontend npx vitest run src/features/notifications src/lib/api/useNotifications.test.ts` |
| **Full suite command** | `docker compose exec -T backend pytest -q` + `docker compose exec -T frontend npm test` + `docker compose exec -T frontend npx tsc --noEmit` |
| **Estimated runtime** | Backend quick ~15s, full ~60s; frontend full ~40s + tsc ~15s |

**Load-bearing conftest facts (from 05-PATTERNS.md):** the autouse `_use_real_email_backend` fixture forces real SMTP in every test — email assertions MUST locally override `settings.EMAIL_BACKEND` to locmem; the autouse `_clear_cache` fixture isolates the poll lock and test-endpoint rate limit per test.

---

## Sampling Rate

- **After every task commit:** Run `docker compose exec -T backend pytest apps/notifications -x -q` (backend tasks) or the targeted Vitest file (frontend tasks)
- **After every plan wave:** Full backend pytest + full frontend `npm test` + `tsc --noEmit`
- **Before `/gsd-verify-work`:** Both full suites green + the 05-09 live three-channel E2E complete
- **Max feedback latency:** ~60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 05-01-01 | 01 | 1 | NOTIF-01/04 | T-05-01 | Owner-scoped models; dedupe unique-when-set | integration | `docker compose exec -T backend python manage.py makemigrations notifications --check --dry-run && docker compose exec -T backend migrate + import check` | ❌ created in-task | ⬜ pending |
| 05-01-02 | 01 | 1 | NOTIF-04 | T-05-02 | CSPRNG link codes; preference row guaranteed for every user | unit (TDD) | `docker compose exec -T backend pytest apps/notifications/tests/test_models.py -x -q` | ❌ created in-task | ⬜ pending |
| 05-01-03 | 01 | 1 | NOTIF-01 | T-05-01 | Admin only via superuser-gated admin_site; event FK owner-scoped | integration | `docker compose exec -T backend pytest -q` | ✅ (full suite) | ⬜ pending |
| 05-02-01 | 02 | 1 | NOTIF-01/02/03 | T-05-05 | No token value committed | config grep | `grep -c "httpx==0.28.1" backend/requirements/base.txt && docker compose config \| grep -c notifications` | n/a | ⬜ pending |
| 05-02-02 | 02 | 1 | NOTIF-01/02/03 | T-05-06 | N/A | live infra | `docker compose exec -T celery-worker celery -A config inspect active_queues \| grep -c notifications` | n/a | ⬜ pending |
| 05-03-01 | 03 | 2 | NOTIF-03 | T-05-07 | Token confined to telegram.py; no URL logging | unit (TDD, MockTransport) | `docker compose exec -T backend pytest apps/notifications/tests/test_telegram.py -x -q` | ❌ created in-task | ⬜ pending |
| 05-03-02 | 03 | 2 | NOTIF-01/02/03 | T-05-09 | Copy only from in-repo registry | unit (TDD) | `docker compose exec -T backend pytest apps/notifications/tests/test_channels.py -x -q -k render` | ❌ created in-task | ⬜ pending |
| 05-03-03 | 03 | 2 | NOTIF-01/02/03 | T-05-07/08 | not_configured degradation; 403=permanent; redacted error detail | unit (TDD) | `docker compose exec -T backend pytest apps/notifications/tests/test_channels.py apps/notifications/tests/test_telegram.py -x -q` | ❌ created in-task | ⬜ pending |
| 05-04-01 | 04 | 2 | NOTIF-01 | T-05-11 | 404-not-403 isolation; read-only viewset | integration (TDD, isolation template) | `docker compose exec -T backend pytest apps/notifications/tests/test_notifications_api.py -x -q` | ❌ created in-task | ⬜ pending |
| 05-04-02 | 04 | 2 | NOTIF-04 | T-05-11 | No-ID-in-URL 1:1; lead_time 0-30 validated | integration (TDD) | `docker compose exec -T backend pytest apps/notifications/tests/test_preferences.py -x -q` | ❌ created in-task | ⬜ pending |
| 05-04-03 | 04 | 2 | NOTIF-03 | T-05-10/12/13 | chat_id never client-writable; test endpoint rate-limited 429; no inline channel calls | integration (TDD) | `docker compose exec -T backend pytest apps/notifications/tests/test_linking.py -x -q` | ❌ created in-task | ⬜ pending |
| 05-05-01 | 05 | 3 | NOTIF-01/02/03 | T-05-18 | on_commit queuing; per-channel idempotency (no double-send) | unit (TDD, django_capture_on_commit_callbacks) | `docker compose exec -T backend pytest apps/notifications/tests/test_dispatch.py -x -q` | ❌ created in-task | ⬜ pending |
| 05-05-02 | 05 | 3 | NOTIF-03 | T-05-14/15/16/17 | Single-use claim + expiry; lock; offset-after-processing; redacted logs | unit (TDD, mocked client) | `docker compose exec -T backend pytest apps/notifications/tests/test_polling.py -x -q` | ❌ created in-task | ⬜ pending |
| 05-05-03 | 05 | 3 | NOTIF-01/02/03 | T-05-16 | N/A | live round-trip | `.delay() then docker compose logs celery-worker \| grep poll_telegram_updates` | n/a | ⬜ pending |
| 05-06-01 | 06 | 1 | NOTIF-01/04 | — | N/A | config + tsc | `docker compose exec -T frontend npx tsc --noEmit` + copy greps | n/a | ⬜ pending |
| 05-06-02 | 06 | 1 | NOTIF-01 | T-05-19/20 | Auth-gated polling; 429 via ApiMutationError (no body echo) | unit (TDD, Vitest) | `docker compose exec -T frontend npx vitest run src/lib/api/useNotifications.test.ts` | ❌ created in-task | ⬜ pending |
| 05-06-03 | 06 | 1 | NOTIF-04 | — | N/A | unit (TDD, Vitest) | `docker compose exec -T frontend npx vitest run src/lib/api/useNotificationPreferences.test.ts` | ❌ created in-task | ⬜ pending |
| 05-07-01 | 07 | 2 | NOTIF-01 | — | N/A | unit (TDD, Vitest) | `docker compose exec -T frontend npx vitest run src/features/notifications/relativeTime.test.ts` | ❌ created in-task | ⬜ pending |
| 05-07-02 | 07 | 2 | NOTIF-01 | T-05-21 | React text children only (no HTML injection) | unit (TDD, Vitest) | `docker compose exec -T frontend npx vitest run src/features/notifications/NotificationBell.test.tsx` | ❌ created in-task | ⬜ pending |
| 05-07-03 | 07 | 2 | NOTIF-01 | T-05-22 | Bell only when authenticated | unit + regression | `docker compose exec -T frontend npx vitest run src/app/AppBar.test.tsx && npm test && tsc --noEmit` | ✅ (extends existing) | ⬜ pending |
| 05-08-01 | 08 | 2 | NOTIF-04/03 | T-05-23/24 | noopener deep link; server-truth disabled logic | unit (TDD, Vitest) | `docker compose exec -T frontend npx vitest run src/features/settings/NotificationsSection.test.tsx` | ❌ created in-task | ⬜ pending |
| 05-08-02 | 08 | 2 | NOTIF-04 | — | Dirty-scoped dual PATCH (no cross-endpoint writes) | unit + regression | `docker compose exec -T frontend npx vitest run src/features/settings/ && npm test && tsc --noEmit` | ✅ (extends existing) | ⬜ pending |
| 05-09-01 | 09 | 4 | all | T-05-26/27 | Token never echoed; webhook cleared | live preflight | full suites + active_queues + getMe/getWebhookInfo | n/a | ⬜ pending |
| 05-09-02 | 09 | 4 | NOTIF-03 | — | Real deep-link capture | live browser | Mailpit API + Playwright assertions | n/a | ⬜ pending |
| 05-09-03 | 09 | 4 | NOTIF-03 | — | Proof of chat control (human tap) | checkpoint:human-action | manual | n/a | ⬜ pending |
| 05-09-04 | 09 | 4 | NOTIF-01/02/03/04 | — | N/A | live E2E | DeliveryLog assertion command in plan | n/a | ⬜ pending |
| 05-09-05 | 09 | 4 | NOTIF-03 | — | Device receipt confirmation | checkpoint:human-verify | manual | n/a | ⬜ pending |
| 05-09-06 | 09 | 4 | all | T-05-28 | Zero throwaway residue | live + grep | throwaway-count assertion + full suites | n/a | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

All test files are created TEST-FIRST inside their owning tasks (`tdd="true"` with `<behavior>` blocks) — no standalone Wave 0 plan is needed:

- [ ] `backend/apps/notifications/tests/test_models.py` — 05-01-02
- [ ] `backend/apps/notifications/tests/test_telegram.py` — 05-03-01
- [ ] `backend/apps/notifications/tests/test_channels.py` — 05-03-02/03
- [ ] `backend/apps/notifications/tests/test_notifications_api.py` — 05-04-01
- [ ] `backend/apps/notifications/tests/test_preferences.py` — 05-04-02
- [ ] `backend/apps/notifications/tests/test_linking.py` — 05-04-03
- [ ] `backend/apps/notifications/tests/test_dispatch.py` — 05-05-01
- [ ] `backend/apps/notifications/tests/test_polling.py` — 05-05-02
- [ ] `frontend/src/lib/api/useNotifications.test.ts` + `useNotificationPreferences.test.ts` — 05-06
- [ ] `frontend/src/features/notifications/*.test.ts(x)` — 05-07
- [ ] `frontend/src/features/settings/NotificationsSection.test.tsx` — 05-08

No framework install needed — pytest-django and Vitest fully operational since Phases 1-2. httpx mocking via `httpx.MockTransport`/monkeypatched factory (`respx` NOT installed — do not add it).

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Real Telegram message arrives on the user's device | NOTIF-03 | Only the user's Telegram account can receive it (D-03: tests mock the Bot API; the live pass uses the real one) | 05-09 Tasks 3 & 5: tap Start via the real deep link; confirm link-confirmation + test-notification messages arrived |
| Badge/dropdown RTL mirroring + Persian digits in a real browser | NOTIF-01 | Visual rendering (standing framework rule since Phase 2) | 05-09 Task 4 step 5: fa toggle + screenshots |
| Bell badge increments live after test send | NOTIF-01 | End-to-end async timing (signal → queue → worker → poll refresh) across real services | 05-09 Task 4 step 2 in real Chrome |
| Real email lands in Mailpit | NOTIF-02 | Real SMTP transport proof (locmem covers unit only) | 05-09 Task 4: Mailpit API subject check |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (tests created in-task, TDD-first)
- [x] No watch-mode flags (all Vitest commands use `run`)
- [x] Feedback latency < 60s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-07-15 (planner)
