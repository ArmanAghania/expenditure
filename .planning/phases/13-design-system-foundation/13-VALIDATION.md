---
phase: 13
slug: 13-design-system-foundation
status: approved
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-19
reviewed_at: 2026-07-19
---

# Phase 13 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `13-RESEARCH.md` §Validation Architecture. Task IDs are provisional until `gsd-planner` finalizes plans; the checker/executor bind each row to a concrete task.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework (frontend)** | Vitest 4.1.10 + jsdom + `@testing-library/react` 16.3.2 |
| **Framework (backend, OPS-01)** | pytest (`backend/conftest.py`, `pyproject.toml`) |
| **Config file** | `frontend/vitest.config.ts` (`environment: "jsdom"`, `setupFiles: ["./src/test/setup.ts"]`, `globals: true`) |
| **Quick run command** | `docker compose run --rm frontend npm test -- <file>` (frontend) · `docker compose run --rm backend pytest apps/notifications/ -x` (OPS-01) |
| **Full suite command** | `docker compose run --rm frontend npm test` · `docker compose run --rm backend pytest` |
| **Estimated runtime** | frontend suite ~ tens of seconds; single-file quick run < 15s |

---

## Sampling Rate

- **After every task commit:** Run the affected quick command (`npm test -- <changed area>`).
- **After every plan wave:** Run `docker compose run --rm frontend npm test` (+ `pytest` for the OPS-01 plan's wave).
- **Before `/gsd-verify-work`:** Full frontend suite green + backend suite green, **plus** the manual `/dev/almanac` visual pass (RTL + reduced-motion toggle) — fonts/motion can't be fully asserted in jsdom.
- **Max feedback latency:** < 30s for quick runs.

---

## Per-Task Verification Map

> Task IDs are `TBD` until planning completes (recommended 4-plan split: OPS-01 / fonts / theme / motion+gallery). Each requirement's automated behavior below MUST bind to at least one task's `<automated>` verify.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| TBD | theme | — | UITH-01 | — | N/A | unit | `npm test -- theme/theme.test.ts` (asserts `palette.gold.main`, `palette.leaf.main`, `background.default==="#0C1330"`, `background.paper==="#111A3D"`, `error.main==="#D06D63"`, 5 custom typography variants) | ❌ W0 | ⬜ pending |
| TBD | theme | — | UITH-01 | — | N/A | unit | `npm test -- theme/theme.test.ts` (builds both directions; serialized overrides contain no hardcoded `left`/`right`) | ❌ W0 | ⬜ pending |
| TBD | fonts | — | UITH-02 | — | N/A | unit+static | `npm test -- theme/fonts.test.ts` (figure family stack === `"JetBrains Mono", "Vazirmatn Variable", monospace`; ligatures disabled `"liga" 0, "calt" 0`; Vazirmatn import present in `main.tsx`) | ❌ W0 | ⬜ pending |
| TBD | motion | — | UITH-03 | — | N/A | unit | `npm test -- motion/*.test.ts` (matchMedia reduce=true → `settle`/`draw`/`stagger` render final state, create **no** tween; reduce=false → returns gsap tween/timeline) | ❌ W0 | ⬜ pending |
| TBD | motion | — | UITH-03 | — | N/A | unit | `npm test -- motion/settle.test.ts` (`settle` count-up uses `power2.out`, no overshoot ease on data) | ❌ W0 | ⬜ pending |
| TBD | ops | — | OPS-01 | T-13 secret-rotation | `telegram_client()` still builds from `settings.TELEGRAM_BOT_TOKEN`; empty-token short-circuit unchanged; httpx logger pinned WARNING | unit (existing) | `pytest apps/notifications/` | ✅ existing | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `frontend/src/theme/theme.test.ts` — UITH-01 (palette tokens, custom typography variants, builds both directions, no physical-direction props in overrides)
- [ ] `frontend/src/theme/fonts.test.ts` — UITH-02 (family stacks, ligature-off feature settings, Vazirmatn import present)
- [ ] `frontend/src/motion/settle.test.ts` / `draw.test.ts` / `stagger.test.ts` — UITH-03; **each must override `window.matchMedia` per-test** to simulate reduce=true/false (shared `setup.ts` stub always returns `matches:false` — a `matches:true` case needs a per-test `vi.stubGlobal`/spy)
- [ ] No new framework install (Vitest + jsdom + RTL present; `setup.ts` already stubs `matchMedia` + `ResizeObserver`)
- [ ] OPS-01: no new automated test file (existing `telegram_client` tests suffice); live rotation is an operator checklist

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Persian figures render tabular/aligned when JetBrains Mono (Latin) + Vazirmatn (Persian) share a ledger column | UITH-02 | jsdom cannot render fonts | Open `/dev/almanac` in dev, switch locale to fa, visually confirm digit columns align in both EN/FA |
| Live Telegram token rotation (old token → 401, new token → ok) | OPS-01 | External service (@BotFather) + deployment secret store | Operator runs `curl getMe` with old token (expect 401) and new token (expect ok), per RESEARCH Code Examples; restart Celery worker + beat |
| `/dev/almanac` reduced-motion pass | UITH-03 | Visual/perceptual | Toggle OS reduce-motion (or the gallery's reduce toggle); confirm figures/petals/rules appear in final state with no animation |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references (theme/fonts/motion test files)
- [ ] No watch-mode flags (use `vitest run`, not watch)
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter (after planner binds task IDs)

**Approval:** pending
