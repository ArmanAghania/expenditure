# 18-07 — Milestone quality gate & consolidated UAT (SUMMARY)

**Plan:** 18-07 (wave 4, autonomous: false — blocking human checkpoint)
**Requirements:** UIQA-01, UIQA-02, UAT-01
**Status:** Tasks 1–2 complete; Task 3 (human browser UAT) **deferred — open as tracked debt** (user decision, 2026-07-23), consistent with how Phases 13–17 closed.

## What was done

### Task 1 — Automated baseline + UIQA-01 two-theme audit ✓
- Automated baseline (post-wave-3, re-confirmed): full frontend suite **green**, `tsc --noEmit` clean, `vite build` exit 0, **zero new npm dependency** across the entire phase (`git diff` on package.json/lock empty).
- UIQA-01 visual audit run via the UI auditor over the `{dark, light} × {LTR, RTL} × {motion, reduced-motion}` matrix → `18-UI-REVIEW.md` (score 21/24).
- **Audit-fix loop driven to clean:** the audit found **1 BLOCKER + 2 WARNINGs**, all in the new light "ivory paper" variant, computed from the actual `tokens.ts` hex:
  - BLOCKER — light-mode `<Link color="primary">` = turq `#48C4B0` → **1.85:1** on ivory (illegible); the only recovery affordance on NotFoundPage / VerifyEmailPage / auth cross-links.
  - WARNINGs — gold `#9A7327`, grow `#6E7A2E`, garnet `#B24A41` figure inks failed AA for body text on the light grounds.
  - **Fix (`e174a8b`, `13bfacb`):** new light link-ink `#1F6F62` (5.16 ivory / 4.67 parchment) via a light-mode-only `MuiLink` override; darkened light figure inks — gold `#7A5A1C` (4.96 parchment), grow `#5C6626` (4.84), garnet `#A63E36` (4.87) — all recomputed ≥ 4.5:1 on the lightest ground each renders on. Dark theme byte-identical. Added a `UIQA-01 regression lock` block to `theme.test.ts`. Corrected the false AA-ratio labels in UI-SPEC/RESEARCH. Removed the unwired `closeNavDrawer` i18n key.
  - Post-fix: **738 tests green**, tsc clean, `vite build` exit 0, zero new dep.

### Task 2 — Consolidated 18-HUMAN-UAT.md ✓
- Authored `18-HUMAN-UAT.md` (`test(18)` commit) as ONE milestone-closing checklist: matrix header (theme × locale × reduced-motion), Shell section, the FIX-01 live email round-trip, and an Absorption section itemizing Phases 13–17 visual passes + v1.0 P2/P10/P11/P12, with OPS-01 noted as a non-gating (D-05) operator action. 14 human-only items.

### Task 3 — Consolidated EN + FA/RTL browser UAT (human checkpoint) — DEFERRED
- Presented the blocking checkpoint; user elected to **defer** the browser pass and mark the phase code-complete, with `18-HUMAN-UAT.md` (`status: partial`) tracked as open debt. This mirrors the Phase 13–17 close-out and surfaces in `/gsd-progress` and `/gsd-audit-uat`.

## Gates
- Automated baseline: green (738 tests, tsc clean, build exit 0, zero new dep)
- UIQA-01 audit: driven to clean (blocker + 2 warnings fixed; regression-locked)
- 18-HUMAN-UAT.md: authored, absorbs Phases 13–17 + v1.0 P2/P10/P11/P12 + FIX-01 round-trip
- Human UAT (UIQA-02/UAT-01): **open** (deferred, tracked)
- OPS-01: non-gating release-checklist operator action (D-05)

## Files
- `.planning/phases/18-shell-auth-polish/18-UI-REVIEW.md` (audit)
- `.planning/phases/18-shell-auth-polish/18-HUMAN-UAT.md` (consolidated UAT)
- `frontend/src/theme/{tokens.ts,index.ts,theme.test.ts}` (light-variant AA fix)
