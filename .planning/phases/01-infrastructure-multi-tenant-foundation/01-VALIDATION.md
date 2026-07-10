---
phase: 1
slug: infrastructure-multi-tenant-foundation
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-07-11
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pytest + pytest-django (none installed yet — greenfield) |
| **Config file** | none yet — installed in Wave 0 |
| **Quick run command** | `docker compose exec backend pytest -x -q` |
| **Full suite command** | `docker compose exec backend pytest` |
| **Estimated runtime** | ~30-60 seconds |

---

## Sampling Rate

- **After every task commit:** Run `docker compose exec backend pytest -x -q`
- **After every plan wave:** Run `docker compose exec backend pytest` (full suite) + `bash scripts/verify_cold_start.sh`
- **Before `/gsd-verify-work`:** Full suite must be green, cold-start script must be green
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 01-xx-xx | TBD | TBD | INFRA-01 | — | `docker compose up` reaches all-healthy from a cold start | smoke/e2e | `bash scripts/verify_cold_start.sh` | ❌ W0 | ⬜ pending |
| 01-xx-xx | TBD | TBD | AUTH-01 | T-01-01 | Signup creates inactive-until-verified user, sends verification email | integration | `pytest apps/users/tests/test_signup.py -x` | ❌ W0 | ⬜ pending |
| 01-xx-xx | TBD | TBD | AUTH-02 | T-01-02 | Login succeeds only after verification; access token works; refresh extends session | integration | `pytest apps/users/tests/test_login_logout.py -x` | ❌ W0 | ⬜ pending |
| 01-xx-xx | TBD | TBD | AUTH-03 | T-01-03 | Logout blacklists refresh token, clears cookie; reused refresh token rejected | integration | `pytest apps/users/tests/test_login_logout.py -k logout -x` | ❌ W0 | ⬜ pending |
| 01-xx-xx | TBD | TBD | AUTH-04 | T-01-04 | Password-reset-request sends email (verified via Mailpit API); reset-with-key changes password | integration | `pytest apps/users/tests/test_password_reset.py -x` | ❌ W0 | ⬜ pending |
| 01-xx-xx | TBD | TBD | AUTH-05 | T-01-05 | Two users never see/modify/delete each other's owned rows via the API | integration | `pytest apps/users/tests/test_cross_user_isolation.py -x` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky. Task IDs/plan/wave to be filled in by the planner once PLAN.md files exist.*

---

## Wave 0 Requirements

- [ ] `pyproject.toml` (or `pytest.ini`) — `[tool.pytest.ini_options]` with `DJANGO_SETTINGS_MODULE`, test discovery paths
- [ ] `backend/conftest.py` — shared `APIClient` fixture, `django_db` marker defaults
- [ ] `apps/users/tests/__init__.py` + `test_signup.py`, `test_login_logout.py`, `test_password_reset.py`, `test_cross_user_isolation.py`
- [ ] `scripts/verify_cold_start.sh` — cold-start smoke script (`docker compose down -v`, `up -d --wait`, assert all services report healthy, then `down`)
- [ ] Install `pytest-django`, `factory_boy`, `httpx` (httpx needed for Mailpit API assertions in tests)
- [ ] `factory_boy` factory for `User` and for the first `OwnedModel` example used to exercise the cross-user isolation test (planner to decide: throwaway example model in Phase 1, or defer isolation test until Phase 3's real `Account` model exists)

---

## Manual-Only Verifications

*None — all Phase 1 behaviors have automated verification (cold-start script + pytest integration tests).*

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
