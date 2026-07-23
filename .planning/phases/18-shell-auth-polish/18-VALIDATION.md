---
phase: 18
slug: shell-auth-polish
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-23
---

# Phase 18 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from 18-RESEARCH.md § Validation Architecture. Phase 18 is **pure-frontend** (FIX-01 needs no backend change — resend = re-POST login).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.10 + React Testing Library (jsdom), co-located `*.test.tsx` |
| **Config file** | frontend Vite/Vitest config + `src/test/setup.ts` (existing) |
| **Quick run command** | `docker compose exec -T frontend npx vitest run <path>` |
| **Full suite command** | `docker compose exec -T frontend npx vitest run` then `docker compose exec -T frontend npx tsc --noEmit` |
| **Type gate** | `docker compose exec -T frontend npx tsc --noEmit` (module augmentation + variant/mode types) |
| **Build gate** | `docker compose exec -T frontend npx vite build` (shell/theme waves — DEV gallery tree-shaken) |
| **Estimated runtime** | ~125s full suite (703+ tests) · <5s per targeted file |

*All commands run IN-CONTAINER (Docker toolchain; host node_modules is incomplete). Never run npm/npx/tsc on the host.*

---

## Sampling Rate

- **After every task commit:** Run `docker compose exec -T frontend npx vitest run <changed test>` + `tsc --noEmit`.
- **After every plan wave:** Run full `vitest run` + `tsc --noEmit` (+ `vite build` for the shell/theme waves).
- **Before `/gsd-verify-work`:** Full suite green + zero new dep (`git diff --exit-code frontend/package.json frontend/package-lock.json`).
- **Max feedback latency:** ~125s (full suite).

---

## Per-Task Verification Map

| Req | Behavior | Test Type | Automated Command | File Exists | Status |
|-----|----------|-----------|-------------------|-------------|--------|
| FIX-01 | `allauthLogin` returns `reason:"unverified-email"` when response `data.flows[].id==="verify_email"` | unit | `vitest run src/lib/api/allauthClient.test.ts` | ⚠ extend | ⬜ pending |
| FIX-01 | `allauthLogin` returns `reason:"invalid-credentials"` on error responses (no verify_email flow) | unit | same | ⚠ extend | ⬜ pending |
| FIX-01 | `LoginPage` shows warning Alert + Resend on `unverified-email`; garnet error on `invalid-credentials` | component | `vitest run src/features/auth-shell/LoginPage.test.tsx` | ⚠ extend | ⬜ pending |
| FIX-01 | Resend re-calls `allauthLogin`; success/error toast; button disabled in-flight | component | same | ⚠ extend | ⬜ pending |
| FIX-01 | `VerifyEmailPage` POSTs `/auth/email/verify {key}` on mount; success/failure states | component | `vitest run src/features/auth-shell/VerifyEmailPage.test.tsx` | ❌ W0 | ⬜ pending |
| UISC-04 | Nav rail renders destinations; active row `aria-current="page"`; Achievements hidden when `gamification_enabled===false` | component | `vitest run src/app/NavRail.test.tsx` | ❌ W0 | ⬜ pending |
| UISC-04 | AppBar keeps wordmark/LangToggle/Bell/account menu; hamburger toggles mobile drawer | component | `vitest run src/app/AppBar.test.tsx` | ⚠ update | ⬜ pending |
| UISC-04 | `createAppTheme("ltr","light")` → `palette.mode==="light"` + light ground/paper/text hexes | unit | `vitest run src/theme/theme.test.ts` | ⚠ extend | ⬜ pending |
| UISC-04 | `ThemeModeProvider` resolves system→concrete; persists `localStorage["theme-mode"]`; no post-mount flip | unit/component | `vitest run src/features/theme/ThemeModeProvider.test.tsx` | ❌ W0 | ⬜ pending |
| UISC-04 | Router renders `NotFoundPage` on unknown path; `/verify-email/:key` is public | component | `vitest run src/app/Router.test.tsx` | ⚠ extend | ⬜ pending |
| UISC-04 | Settings "Theme" section applies immediately, does NOT dirty the RHF form | component | `vitest run src/features/settings/SettingsPage.test.tsx` | ⚠ extend | ⬜ pending |
| UIQA-01 | Two-theme visual audit (RTL + light/dark + reduced-motion + WCAG-AA) | manual | `/gsd-ui-review` two-theme matrix | n/a | ⬜ manual |
| UIQA-02 / UAT-01 | Real-browser EN+FA/RTL consolidated pass (absorbs Phases 13–17 + 4 v1.0 items) | manual | HUMAN-UAT checklist | n/a | ⬜ manual |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/app/NavRail.test.tsx` — new (rail render, active-lit `aria-current`, conditional Achievements, RTL anchor).
- [ ] `src/features/theme/ThemeModeProvider.test.tsx` — new (system resolution, localStorage persistence, no-flip).
- [ ] `src/features/auth-shell/VerifyEmailPage.test.tsx` — new (mount POST, success/failure states).
- [ ] `src/components/NotFoundPage.test.tsx` — new (404 render + Back-to-dashboard).
- [ ] Extend existing: `src/lib/api/allauthClient.test.ts` (three `reason` branches + `allauthVerifyEmail`), `AppBar.test.tsx`, `Router.test.tsx`, `SettingsPage.test.tsx`, `LoginPage.test.tsx`, `theme.test.ts`.
- [ ] Framework install: **none** (Vitest present).

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Two-theme visual audit (dark + light "ivory paper") — palette/contrast/hairlines/gold-reserved | UIQA-01 | Pixel/contrast/RTL-mirror fidelity un-assertable in jsdom | Run `/gsd-ui-review`; verify both themes in LTR+RTL, reduced-motion on/off, WCAG-AA ≥ 4.5:1 on essential text |
| Consolidated EN+FA/RTL browser UAT | UIQA-02 / UAT-01 | Real-browser end-to-end appearance + interaction across whole overhaul | HUMAN-UAT checklist absorbing open items from Phases 13–17 + v1.0 P2/P10/P11/P12 |
| Live login-response `flows` JSON nesting confirmation | FIX-01 (A2) | Requires a live unverified-login response | curl/network-tab one unverified login; confirm `data.flows` path (helper has `Array.isArray` guard — 1-line fix if different) |

---

## Validation Sign-Off

- [ ] All tasks have automated verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags (always `vitest run`, never `vitest` watch)
- [ ] Feedback latency < 130s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
