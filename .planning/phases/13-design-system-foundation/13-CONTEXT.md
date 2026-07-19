# Phase 13: Design-system foundation - Context

**Gathered:** 2026-07-19
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 13 delivers the **almanac design-system foundation** — the first phase of the v1.1 "Ledger Almanac" overhaul. Three deliverables, **no screen behavior changes**:

1. **UITH-01** — an extended almanac MUI theme (palette / type scale / shape / elevation / gold-hairline tokens) applied app-wide via the existing `LocaleProvider` `<ThemeProvider>`, in both LTR/RTL.
2. **UITH-02** — self-hosted serif display + monospace figure faces (+ the existing Vazirmatn) via `@font-face`, no CDN.
3. **UITH-03** — a GSAP motion layer (`useGSAP` scope pattern + a mandatory `prefers-reduced-motion` guard + reusable `settle`/`draw`/`stagger` helpers). Helpers only — no screen wires a sequence yet.

Plus the folded-in security task **OPS-01** (rotate the leaked Telegram bot token — backend/ops, no UI surface).

Proven by a **dev-only token/primitive gallery**, not a re-skinned real screen. Primitive/screen re-skins are Phases 14–18.

**Out of scope (foundation phase):** any real-screen re-skin, the signature primitives (Masthead/StatFigure/LedgerTable/Stamp/YearWheel — Phase 14), the `@mui/x-charts` ink-line restyle (Phase 14), the light "ivory paper" theme variant (v1.1 stretch, deferred). New product features remain v1.2+. Re-platforming off MUI is rejected.
</domain>

<locked_inputs>
## Locked Upstream (do NOT re-decide — read before planning)

The **what** and most of the **how** for this phase are already locked upstream. These are authoritative:

- **`.planning/REQUIREMENTS.md`** — UITH-01 / UITH-02 / UITH-03 + OPS-01 requirement text and the milestone constraints (only new runtime dep = `gsap` + `@gsap/react`; fonts self-hosted, no CDN; Decimal/`formatMoney` + Persian-digit + full RTL parity + `prefers-reduced-motion` on every surface; app stays shippable each phase).
- **`.planning/design/ALMANAC-DESIGN-SYSTEM.md`** (LOCKED 2026-07-19) — every palette hex, the three type roles, layout devices, the motion mood, the anti-cliché checklist. **Invent no token/face/hex beyond this document.**
- **`.planning/phases/13-design-system-foundation/13-UI-SPEC.md`** (APPROVED, 6/6 dimensions) — the concrete theme token map (`ink`/`panel`/`gold`/`turq`/`grow`/`garnet`/`leaf`/`ivory`/`muted`/`faint` → MUI palette slots), the type scale (5 theme variants, 2 weights/family), the gold reserved-for + never lists, the shape/elevation (low radius, hairline `leaf` borders), and the motion helper contract (reduced-motion = final-state; count-up is the hero figure only ~1.4s; overshoot banned on data). This is the design contract downstream agents implement against.

The discussion below only resolves the decisions those documents **deliberately left open** to the executor, plus the OPS-01 scoping call.
</locked_inputs>

<decisions>
## Implementation Decisions

### Typefaces (the UI-SPEC deferred face selection with "mood locked")
- **D-01: Serif display = Playfair Display (OFL).** Used for the masthead, section headings (with the gold underline sweep), and the big net-worth headline figure. Chosen for reliable legibility at the large `clamp(2.6rem, 7.5vw, 4.4rem)` headline size and for holding its hairlines on the dark `ink` ground. Persian headlines pair with **Vazirmatn** (bold) — Playfair is Latin-only display.
- **D-02: Monospace figures = JetBrains Mono (OFL).** The figure/data face for **every** ledger figure + numeric label; `font-variant-numeric: tabular-nums`. **Programming ligatures OFF** (irrelevant/harmful for money — no `→`/`≠` in figures).
- **D-03: Persian digits stay on Vazirmatn tabular numerals.** JetBrains Mono has no Persian glyphs, so the figure font-family must be a fallback stack (e.g. `"JetBrains Mono", "Vazirmatn Variable", monospace`) that resolves Persian digit runs to Vazirmatn. Executor verifies Persian figures render tabular + aligned in both locales. The numeral/date/money pipeline itself (`formatMoney`, `toPersianDigits`, calendar engine) is **untouched** — this phase re-typesets, never re-computes.
- **D-04: Latin body / UI sans = keep the current stack.** Latin body continues on the existing `"Vazirmatn Variable" → Roboto/system` fallback; **no new body face** added. Persian body stays Vazirmatn. (UI-SPEC explicitly permits keeping the app's existing sans; Persian is the primary locale, so the added bundle weight of a dedicated Latin body isn't justified this phase.)

### Font packaging
- **D-05: Deliver the new faces as `@fontsource` packages** — `@fontsource/playfair-display` + `@fontsource/jetbrains-mono` — consistent with how the app **already** self-hosts Vazirmatn (`@fontsource-variable/vazirmatn`). Still fully self-hosted, **no CDN**, versioned + subsettable.
- **D-06: This is an explicitly-approved, documented DEVIATION** from the literal "only new dependency = `gsap` + `@gsap/react`" constraint. Rationale: the constraint's *intent* — "fonts self-hosted via `@font-face`, no CDN" — is satisfied (`@fontsource` generates `@font-face` rules from bundled woff2), and it matches the existing Vazirmatn precedent rather than diverging into hand-written `@font-face`. The planner MUST record this deviation in the plan (it is a conscious choice, not an oversight the UI-SPEC's dep-count note warned against). `gsap` + `@gsap/react` remain the only new **runtime** dependencies.

### Verification surface
- **D-07: Persistent dev-only gallery route** (e.g. `/dev/almanac`), guarded by `import.meta.env.DEV` so it is **tree-shaken out of the production build**. It demonstrates the palette, the three faces, the full type scale, the hairline (`leaf`) treatment, and **each** motion helper — including the `prefers-reduced-motion` final-state path. Phases 14–18 keep it as a living token/primitive reference (not a throwaway). No production copy; dev-only.

### OPS-01 (leaked Telegram token rotation)
- **D-08: Handle as a discrete, do-early plan WITHIN Phase 13**, tracked in the phase manifest but **independent of the frontend work** (backend/ops, no UI surface) so it can run first and land committed with the phase. It is a security remediation (rotate the bot token that leaked into pre-fix worker logs) — must not block on, or be blocked by, the design-system work.

### Claude's Discretion
- Motion helper API shape/signatures, exact `gsap` version pin (UI-SPEC says pin exact + lockfile review), the `src/motion/` module layout, and the internal structure of the `/dev/almanac` gallery are left to research + the executor, within the UI-SPEC's locked motion contract.
- Exact `@fontsource` subset/weights to import (must cover 400 + 600 per family, per the UI-SPEC's two-weights rule) — executor's call.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Design contract & direction (authoritative for this phase)
- `.planning/phases/13-design-system-foundation/13-UI-SPEC.md` — APPROVED design contract: theme token→MUI-slot map, type scale, gold reserved-for list, shape/elevation, motion helper contract. **The primary implementation reference.**
- `.planning/design/ALMANAC-DESIGN-SYSTEM.md` — LOCKED visual direction: palette hexes, type roles, layout devices, motion mood, anti-cliché checklist.
- `.planning/REQUIREMENTS.md` — UITH-01/02/03 + OPS-01 requirement text; §Constraints (dep/font/RTL/reduced-motion/shippable rules); §Out of scope.

### Existing frontend to extend (verified present)
- `frontend/src/theme/index.ts` — `createAppTheme(direction: "ltr" | "rtl")`, **extended in place** (currently just `fontFamily` Vazirmatn + `primary.main: #1565C0`). Do NOT create a second theme/provider.
- `frontend/src/theme/emotionCache.ts` — `createLtrCache()` / `createRtlCache()` (`@emotion` + `@mui/stylis-plugin-rtl`). **Untouched** — theme overrides must be direction-agnostic (logical props, `theme.direction`).
- `frontend/src/app/Router.tsx` — `<Routes>`/`<Route>` structure where the dev-only `/dev/almanac` gallery route mounts (DEV-guarded).
- `frontend/package.json` — `@fontsource-variable/vazirmatn@5.2.8` already present (the packaging precedent for D-05); `gsap`/`@gsap/react` to be added.

### Numeral / money / locale pipeline (re-typeset only, never re-computed)
- `frontend/src/lib/money/formatMoney.ts` — Decimal-string money formatting.
- `frontend/src/lib/date/persianDigits.ts` — `toPersianDigits` / `toEnglishDigits`.
- The `LocaleProvider` (wraps `<ThemeProvider>`, swaps LTR/RTL emotion cache on `direction`) — the single app-wide theme application point.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **`createAppTheme(direction)`** (`frontend/src/theme/index.ts`) — the exact extension point; palette/typography/shape/elevation/`components` overrides all attach here, applied app-wide via the existing provider. No new provider.
- **`@fontsource-variable/vazirmatn` setup** — the established self-hosted-font pattern D-05 mirrors for Playfair Display + JetBrains Mono.
- **`<Routes>` in `frontend/src/app/Router.tsx`** — where the DEV-guarded `/dev/almanac` gallery route slots in.
- **Existing RTL engine** (`emotionCache.ts` + `LocaleProvider`) — inherited untouched; guarantees the almanac composes mirrored for free if theme overrides stay logical/direction-agnostic.

### Established Patterns
- **Extend-in-place, no re-platform** — MUI theme + emotion RTL cache + Vazirmatn stay; this phase adds tokens/faces/motion, never swaps the engine.
- **Decimal-only money + Persian-digit + RTL parity on every surface** (carried from v1.0 / prior phases) — holds even though this phase touches no figure logic; the new mono face must not break tabular Persian digits.
- **Reduced-motion honored / reversible-optional UX / neutral tone** (prior-phase patterns) — the motion layer's reduced-motion guard is the hard-contract expression of this.

### Integration Points
- Theme tokens → MUI palette/typography/shape/`components` slots inside `createAppTheme`, live in both LTR/RTL through `LocaleProvider`.
- `@fontsource` `@font-face` (Playfair + JetBrains Mono) injected via the theme's `CssBaseline`/`GlobalStyles`; figure font-family falls back to Vazirmatn for Persian digits.
- New `src/motion/` module consumed later by Phases 14–18; this phase only ships helpers + the global reduced-motion guard + the gallery demo.
- OPS-01 touches backend/worker Telegram config only — no frontend integration.

</code_context>

<specifics>
## Specific Ideas
- **Playfair Display + JetBrains Mono + Vazirmatn** is the locked three-face pairing; ligatures off on the mono; Persian always resolves to Vazirmatn.
- The `/dev/almanac` gallery is meant to be a **standing reference for the whole v1.1 milestone**, not a disposable check — it should read as a proper specimen sheet (palette swatches, type ramp, hairline rules, motion helpers each with a reduced-motion toggle).
- OPS-01 is a **real leaked-secret rotation**, treated with security seriousness and run first — not a nice-to-have.
- The recurring theme: **this phase changes faces/tokens/motion-helpers ONLY; every screen keeps rendering as-is under the new theme.** A before/after exists only at the token/gallery level.
</specifics>

<deferred>
## Deferred Ideas
- **Light "ivory paper" theme variant** → explicit v1.1 stretch, out of scope (REQUIREMENTS §Out of scope). Note only.
- **Dedicated Latin body face (e.g. Public Sans)** → considered and rejected for this phase (D-04); could be revisited if a Latin-heavy surface ever justifies the bundle cost.
- **Signature primitives + YearWheel + x-charts ink-line restyle** → Phase 14. **Real-screen re-skins** → Phases 15–18. Not this phase.
- **Hand-written bundled-woff2 `@font-face`** (the UI-SPEC's strict packaging reading) → rejected in favor of `@fontsource` consistency (D-05/D-06); recorded so the deviation is a documented choice.

None of the above were pulled into scope — discussion stayed within the foundation boundary.
</deferred>

---

*Phase: 13-design-system-foundation*
*Context gathered: 2026-07-19*
