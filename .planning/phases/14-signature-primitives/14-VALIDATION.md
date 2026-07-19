---
phase: 14
slug: signature-primitives
status: approved
nyquist_compliant: true
wave_0_complete: false
created: 2026-07-19
reviewed_at: 2026-07-19
---

# Phase 14 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `14-RESEARCH.md` §Validation Architecture. Task IDs are provisional until `gsd-planner` finalizes plans; the checker/executor bind each row to a concrete task. Primitives live in `frontend/src/components/almanac/` (CONTEXT D-01).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.10 + @testing-library/react 16.3.2 + jsdom + @testing-library/jest-dom 6.9.1 |
| **Config file** | `frontend/vitest.config.ts` (`environment: "jsdom"`, `setupFiles: ["./src/test/setup.ts"]`, `globals: true`) |
| **Quick run command** | `docker compose exec -T frontend npm test -- src/components/almanac/<file>` (vitest run, no watch) |
| **Full suite command** | `docker compose exec -T frontend npm test` (FE 551/551 green as of Phase 13) |
| **Estimated runtime** | single-file quick run < 15s; full FE suite ~ tens of seconds |

---

## Sampling Rate

- **After every task commit:** the affected quick command (`npm test -- src/components/almanac/<changed>`).
- **After every plan wave:** `docker compose exec -T frontend npm test -- src/components/almanac`.
- **Before `/gsd-verify-work`:** full FE suite green (551 + the new primitive tests) + `npm run build` (`tsc && vite build`) exit 0, **plus** the `/dev/almanac` visual pass (RTL + reduced-motion + YearWheel a11y toggle) — jsdom can't fully assert fonts/motion/visual radial geometry.

---

## Per-Task Verification Map

> Task IDs are `TBD` until planning completes. Each requirement's automated behavior below MUST bind to at least one task's `<automated>` verify. All new tests + components under `frontend/src/components/almanac/`.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| TBD | statfigure | — | UICO-01 | — | N/A | unit | `npm test -- src/components/almanac/StatFigure.test.tsx` (static Decimal by default; count-up opt-in via prop; reduced-motion → final state) | ❌ W0 | ⬜ pending |
| TBD | ledger | — | UICO-01 | — | N/A | unit | `npm test -- src/components/almanac/LedgerTable.test.tsx` (rows, gold total row, right-aligned tabular figures, RTL + Persian digits) | ❌ W0 | ⬜ pending |
| TBD | masthead-stamp | — | UICO-01 | — | N/A | unit | `npm test -- src/components/almanac/Masthead.test.tsx src/components/almanac/Stamp.test.tsx` (title/eyebrow/rule; Stamp rotates the element not container; tone→garnet) | ❌ W0 | ⬜ pending |
| TBD | buttons | — | UICO-01 | — | N/A | unit | `npm test -- src/components/almanac` (Button outlined default / turq contained primary / garnet destructive; NO gold fill) | ❌ W0 | ⬜ pending |
| TBD | yearwheel | — | UICO-02 | T-14 a11y | sr-only table stays in a11y tree (clip, not display:none) | unit | `npm test -- src/components/almanac/YearWheel.test.tsx` (`role="img"` + aria summary; 12×{income,spend,net} sr-only table ALWAYS in DOM; wheel↔table toggle; net via subtractDecimals; Persian digits; RTL month order; focusable spokes have aria-label; reduced-motion → petals final state) | ❌ W0 | ⬜ pending |
| TBD | inkline | — | UICO-03 | T-14 supply-chain | zero new dep (lockfile unchanged) | unit | `npm test -- src/components/almanac/charts/inkLine.test.ts` (produced sx/series: leaf grid stroke, gold mark `fillColor` + `showMark:'end'`, ivory line stroke; `valueFormatter` unchanged) | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `frontend/src/components/almanac/*.test.tsx` — one colocated test per primitive (Phase-13 pattern: RTL + Persian-digit + reduced-motion assertions where relevant)
- [ ] `frontend/src/components/almanac/YearWheel.test.tsx` — sr-only 12-row table present regardless of view, `role="img"`, aria summary, net = `subtractDecimals`, focusable spokes with aria-label, RTL month order
- [ ] `frontend/src/components/almanac/charts/inkLine.test.ts` — assert the produced sx/series shape (grid stroke = leaf, mark fillColor = gold, `showMark:'end'`, line stroke = ivory)
- [ ] No new framework install (Vitest/RTL/jsdom present; `setup.ts` already stubs `matchMedia` + `ResizeObserver` — reduced-motion=true tests override `matchMedia` per-test)
- [ ] No new npm dependency (supply-chain gate) — `git diff frontend/package.json frontend/package-lock.json` shows no additions

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| YearWheel radial geometry + season quadrants + lit current month render correctly; RTL mirrors | UICO-02 | jsdom can't render/measure SVG geometry | Open `/dev/almanac`, view the YearWheel demo in EN + FA; confirm month order + season labels + income-outward/spend-inward petals + current-month lit; toggle wheel↔table |
| Ink-line chart visual (gold endpoint, hairline grid, ivory stroke) | UICO-03 | jsdom can't render chart pixels | View the ink-line demo in `/dev/almanac`; confirm the gold endpoint marker + leaf hairline grid |
| Reduced-motion final-state across primitives (StatFigure count-up, YearWheel petal draw, ledger stagger) | UICO-01/02 | Perceptual | Toggle OS/gallery reduced-motion; confirm everything snaps to final state, no animation |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING test files (one per primitive + YearWheel + inkLine)
- [ ] No watch-mode flags (use `vitest run`)
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter (after planner binds task IDs)

**Approval:** pending
