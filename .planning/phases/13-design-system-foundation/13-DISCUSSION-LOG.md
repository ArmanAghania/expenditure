# Phase 13: Design-system foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-19
**Phase:** 13-design-system-foundation
**Areas discussed:** Typeface picks, Font packaging, Verification surface, OPS-01 handling

> Note: this phase's design tokens, motion contract, and scope were already locked upstream
> (`REQUIREMENTS.md`, `design/ALMANAC-DESIGN-SYSTEM.md`, and the APPROVED `13-UI-SPEC.md`).
> Discussion covered only the decisions those docs deliberately left open + the OPS-01 scoping call.

---

## Typeface picks — Serif display face

| Option | Description | Selected |
|--------|-------------|----------|
| Playfair Display (OFL) | Versatile didone, many weights, reliably legible at the huge headline figure, holds hairlines on dark ground. | ✓ |
| Libre Bodoni (OFL) | Truer Bodoni revival, more dramatic contrast/character, but ultra-thin hairlines can thin out on dark at smaller sizes. | |

**User's choice:** Playfair Display
**Notes:** Latin-only display; Persian headlines pair with Vazirmatn bold.

## Typeface picks — Monospace figure face

| Option | Description | Selected |
|--------|-------------|----------|
| JetBrains Mono (OFL) | Tall x-height, excellent tabular figures, built for dense numeric legibility; ligatures unnecessary. | ✓ |
| Fira Code | Fira Mono + programming ligatures — ligatures irrelevant/harmful for money, would need disabling. | |

**User's choice:** JetBrains Mono
**Notes:** Programming ligatures OFF. Neither mono has Persian glyphs → Persian digits stay on Vazirmatn tabular via font-family fallback stack.

## Typeface picks — Latin body / UI sans

| Option | Description | Selected |
|--------|-------------|----------|
| Keep current stack | Latin body continues on Vazirmatn Variable → Roboto/system; zero added bundle; Persian-primary app. | ✓ |
| Add Public Sans | Intentional humanist Latin body paired with the serif; cost = another self-hosted face + bundle weight. | |

**User's choice:** Keep current stack
**Notes:** UI-SPEC explicitly permits keeping the app's existing sans. Persian body stays Vazirmatn.

---

## Font packaging

| Option | Description | Selected |
|--------|-------------|----------|
| @fontsource packages | `@fontsource/playfair-display` + `@fontsource/jetbrains-mono` — consistent with the existing Vazirmatn setup, self-hosted, no CDN, versioned. Documented deviation from "one new dep". | ✓ |
| Bundled woff2 + raw @font-face | Commit woff2 + hand-write @font-face per UI-SPEC strict reading; keeps "only new dep = gsap" literal but diverges from Vazirmatn precedent. | |

**User's choice:** @fontsource packages
**Notes:** Explicitly-approved, documented deviation. Constraint intent (self-hosted, no CDN) is honored; matches how Vazirmatn is already delivered. Planner must record the deviation. `gsap` + `@gsap/react` remain the only new runtime deps.

---

## Verification surface

| Option | Description | Selected |
|--------|-------------|----------|
| Persistent dev-only gallery | `/dev/almanac` route, `import.meta.env.DEV`-guarded (tree-shaken from prod); palette + 3 faces + type scale + hairlines + each motion helper incl. reduced-motion. Reused by Phases 14–18. | ✓ |
| Throwaway demo | Temporary demo, deleted after; clean tree now but no standing reference. | |

**User's choice:** Persistent dev-only gallery
**Notes:** Intended as a standing specimen sheet for the whole v1.1 milestone. Dev-only, no production copy.

---

## OPS-01 handling

| Option | Description | Selected |
|--------|-------------|----------|
| Discrete do-early plan in P13 | Own first plan within Phase 13, independent of frontend, runs first, committed with the phase. Visible in the manifest. | ✓ |
| Handle separately, outside P13 | Standalone ops task done independently; drop from Phase 13 scope so the phase is purely design-system. | |

**User's choice:** Discrete do-early plan in Phase 13
**Notes:** Real leaked-secret rotation (Telegram bot token) — treated with security seriousness, run first, no UI surface, must not block on / be blocked by the design work.

---

## Claude's Discretion

- Motion helper API shape/signatures, exact `gsap` version pin, `src/motion/` module layout, and internal structure of the `/dev/almanac` gallery — within the UI-SPEC's locked motion contract.
- Exact `@fontsource` subset/weights (must cover 400 + 600 per family).

## Deferred Ideas

- Light "ivory paper" theme variant — v1.1 stretch, out of scope.
- Dedicated Latin body face (Public Sans) — rejected this phase; revisitable later.
- Signature primitives / YearWheel / x-charts ink-line restyle — Phase 14. Real-screen re-skins — Phases 15–18.
- Hand-written bundled-woff2 @font-face — rejected in favor of @fontsource consistency.
