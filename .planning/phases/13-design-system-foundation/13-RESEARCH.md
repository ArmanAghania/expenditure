# Phase 13: Design-system foundation - Research

**Researched:** 2026-07-19
**Domain:** MUI (v9) theming + module augmentation · self-hosted `@fontsource` fonts (serif display + tabular mono + Persian variable) · GSAP motion layer (`useGSAP` + reduced-motion) · one backend secret-rotation task (OPS-01)
**Confidence:** HIGH (versions verified against npm registry; APIs cross-checked against official GSAP/Fontsource docs; codebase extension points read directly)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
**Typefaces (UI-SPEC deferred face selection, mood locked):**
- **D-01: Serif display = Playfair Display (OFL).** Masthead, section headings (gold underline sweep), big net-worth headline figure. Chosen for legibility at `clamp(2.6rem, 7.5vw, 4.4rem)` and holding hairlines on dark `ink`. Persian headlines pair with **Vazirmatn** (bold) — Playfair is Latin-only display.
- **D-02: Monospace figures = JetBrains Mono (OFL).** Figure/data face for **every** ledger figure + numeric label; `font-variant-numeric: tabular-nums`. **Programming ligatures OFF** (no `→`/`≠` in money).
- **D-03: Persian digits stay on Vazirmatn tabular numerals.** JetBrains Mono has no Persian glyphs, so the figure font-family must be a fallback stack (e.g. `"JetBrains Mono", "Vazirmatn Variable", monospace`) that resolves Persian digit runs to Vazirmatn. Executor verifies Persian figures render tabular + aligned in both locales. The numeral/date/money pipeline (`formatMoney`, `toPersianDigits`, calendar engine) is **untouched** — this phase re-typesets, never re-computes.
- **D-04: Latin body / UI sans = keep the current stack** (`"Vazirmatn Variable" → Roboto/system`); **no new body face**. Persian body stays Vazirmatn.

**Font packaging:**
- **D-05: Deliver new faces as `@fontsource` packages** — `@fontsource/playfair-display` + `@fontsource/jetbrains-mono` — consistent with the existing `@fontsource-variable/vazirmatn`. Self-hosted, no CDN, versioned + subsettable.
- **D-06: Explicitly-approved, documented DEVIATION** from the literal "only new dependency = `gsap` + `@gsap/react`" constraint. Intent (self-hosted `@font-face`, no CDN) is satisfied; matches the Vazirmatn precedent. Planner MUST record this deviation. `gsap` + `@gsap/react` remain the only new **runtime** dependencies.

**Verification surface:**
- **D-07: Persistent dev-only gallery route** (e.g. `/dev/almanac`), guarded by `import.meta.env.DEV` so it is **tree-shaken out of the production build**. Demonstrates palette, three faces, full type scale, hairline (`leaf`) treatment, and **each** motion helper — including the `prefers-reduced-motion` final-state path. Kept as a living reference through Phases 14–18. No production copy.

**OPS-01 (leaked Telegram token rotation):**
- **D-08: Handle as a discrete, do-early plan WITHIN Phase 13**, independent of the frontend work (backend/ops, no UI). Security remediation (rotate the bot token that leaked into pre-fix worker logs); runs first, lands committed with the phase; must not block on / be blocked by design-system work.

### Claude's Discretion
- Motion helper API shape/signatures, exact `gsap` version pin (UI-SPEC says pin exact + lockfile review), the `src/motion/` module layout, and the internal structure of the `/dev/almanac` gallery — within the UI-SPEC's locked motion contract.
- Exact `@fontsource` subset/weights to import (must cover 400 + 600 per family, per the UI-SPEC's two-weights rule).

### Deferred Ideas (OUT OF SCOPE)
- **Light "ivory paper" theme variant** → explicit v1.1 stretch, out of scope (REQUIREMENTS §Out of scope). Note only.
- **Dedicated Latin body face (e.g. Public Sans)** → considered and rejected this phase (D-04); revisit only if a Latin-heavy surface justifies the bundle cost.
- **Signature primitives + YearWheel + x-charts ink-line restyle** → Phase 14. **Real-screen re-skins** → Phases 15–18.
- **Hand-written bundled-woff2 `@font-face`** (UI-SPEC's strict packaging reading) → rejected in favor of `@fontsource` consistency (D-05/D-06); recorded as a documented choice.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **UITH-01** | A new almanac MUI theme (palette, type scale, shape, elevation, gold-hairline tokens per ALMANAC-DESIGN-SYSTEM.md) applies app-wide via the existing theme provider, in both LTR/RTL. | `createAppTheme(direction)` extension pattern + **TypeScript module augmentation** for custom palette tokens (`gold`/`accent`, `turq`, `grow`, `leaf`) and custom typography variants (Architecture Pattern 1 & 2); `components.MuiPaper`/`MuiCard`/`MuiDivider` hairline `leaf` overrides + low `shape.borderRadius` (Pattern 3). Applied via existing `LocaleProvider` `<ThemeProvider>` — no second provider (verified in codebase). |
| **UITH-02** | Serif display + monospace figure faces (+ Vazirmatn) self-hosted, inlined via `@font-face`, no CDN. | `@fontsource/playfair-display@5.3.0` + `@fontsource/jetbrains-mono@5.3.0` per-weight CSS imports (400 + 600), JetBrains Mono ligature-disable via `font-feature-settings: "liga" 0, "calt" 0`, Persian-digit fallback stack `"JetBrains Mono", "Vazirmatn Variable", monospace` (Pattern 4). **Critical gap found: Vazirmatn is installed but never imported** (Pitfall 1). |
| **UITH-03** | A GSAP motion layer (`@gsap/react` `useGSAP` with scope + reduced-motion guard + reusable settle/draw/stagger helpers) available and honored globally. | `gsap@3.15.0` + `@gsap/react@2.1.2`, `useGSAP({ scope })` auto-cleanup, `prefers-reduced-motion` guard rendering final-state via `gsap.set` / `gsap.matchMedia` (Pattern 5 & 6). GSAP confirmed 100% free incl. all plugins, no license key (State of the Art). |
| **OPS-01** | Rotate the Telegram bot token that leaked into pre-fix worker logs (do early, independent of UI work). | Env var `TELEGRAM_BOT_TOKEN` (read once in `settings/base.py:276`; interpolated only in `apps/notifications/telegram.py:43`). Rotation = BotFather revoke → new value in deployment env → restart Celery worker + beat. No DB schema; `telegram_chat_id` links survive. Log-leak already mitigated by httpx→WARNING logger pin. Full Runtime State Inventory below. |
</phase_requirements>

## Summary

Phase 13 is a **foundation phase with no screen behavior changes**: it extends the existing minimal MUI theme into the full "Ledger Almanac" design system, self-hosts two new OFL faces, and ships a thin GSAP motion layer — all proven by a dev-only `/dev/almanac` gallery, not a re-skinned screen. Plus one independent backend security task (OPS-01: rotate a leaked Telegram bot token). The stack is almost entirely already-present and inherited (MUI v9 + `@emotion` + `@mui/stylis-plugin-rtl` RTL engine + Vazirmatn + `formatMoney`/`toPersianDigits`); the only new runtime deps are `gsap` + `@gsap/react`, plus two `@fontsource` packages (a documented, approved deviation, D-06).

The three genuinely tricky mechanics — verified this session — are: (1) **TypeScript module augmentation** so custom palette tokens (`gold`, `turq`, `grow`, `leaf`) and custom typography variants typecheck against MUI v9's `@mui/material/styles` types; (2) the **Persian-digit font fallback**: JetBrains Mono has no Persian glyphs, so the figure family must be `"JetBrains Mono", "Vazirmatn Variable", monospace` and Persian digit runs must fall through to Vazirmatn's tabular numerals; (3) the **reduced-motion guard** that renders final-state immediately (no tween, no count-up) — the hard contract carried into every later phase. A real gap surfaced: **`@fontsource-variable/vazirmatn` is installed but never actually `import`-ed anywhere in the frontend** — the theme references `"Vazirmatn Variable"` but no module injects its `@font-face`, so Persian currently renders via system fallback. The executor should add the missing Vazirmatn import alongside the two new faces.

OPS-01 is well-contained: the token lives only in the deployment env (`TELEGRAM_BOT_TOKEN`, empty-default, `.env`/compose — not git), is interpolated in exactly one place, and the log-leak vector (httpx logging the token-bearing URL at INFO) is already sealed by a `LOGGING` config pinning `httpx`/`httpcore` to WARNING. Rotation is: revoke via @BotFather → set the new value in deployment env → restart the Celery worker + beat (they read `settings` once at startup). No DB migration; existing `telegram_chat_id` links survive rotation because the bot identity is unchanged.

**Primary recommendation:** Split into 4 plans — (P-OPS) rotate the token first and independently; (P-fonts) add + import the three `@fontsource` faces (including the missing Vazirmatn import) with ligatures off + Persian fallback; (P-theme) extend `createAppTheme` with module augmentation, palette/typography/shape/`components` overrides; (P-motion+gallery) `src/motion/` helpers with the reduced-motion guard + the DEV-guarded `/dev/almanac` gallery that exercises everything. Pin `gsap@3.15.0`, `@gsap/react@2.1.2`, both `@fontsource@5.3.0` exactly; review lockfile.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Almanac palette/type/shape tokens (UITH-01) | Browser / Client (MUI theme object) | — | Pure client-side design tokens consumed by `<ThemeProvider>`; no server involvement. Applied inside `createAppTheme(direction)`. |
| Self-hosted fonts (UITH-02) | CDN / Static (bundled `woff2` served from the app's own origin) | Browser / Client (`@font-face` injection via JS import) | `@fontsource` ships `woff2` + CSS bundled into the Vite build → served as static assets from the app origin, no third-party CDN. |
| GSAP motion helpers + reduced-motion guard (UITH-03) | Browser / Client | — | DOM animation + `window.matchMedia`; entirely client-side. |
| Dev gallery route `/dev/almanac` (D-07) | Browser / Client (client routing, DEV-only) | — | `react-router` `<Route>` guarded by `import.meta.env.DEV`; tree-shaken from prod. |
| Telegram token rotation (OPS-01) | API / Backend (Django settings + Celery worker/beat) | External service (Telegram @BotFather) | Secret lives in backend deployment env; consumed by the worker/beat processes; the authoritative revoke/reissue happens at Telegram (BotFather). No frontend surface. |

## Standard Stack

### Core (new this phase)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `gsap` | **3.15.0** `[VERIFIED: npm registry, published 2026-04-13]` | Tween/timeline engine for the settle/draw/stagger helpers | Industry-standard animation lib; **100% free incl. all plugins since 2025-04-30**, no license key, no telemetry in the core tween runtime `[CITED: gsap.com/blog/3-13, webflow.com/blog/gsap-becomes-free]` |
| `@gsap/react` | **2.1.2** `[VERIFIED: npm registry, published 2025-01-15]` | `useGSAP()` hook — drop-in `useLayoutEffect` replacement with auto-cleanup/scope | Official GSAP React binding (MIT); `useGSAP({ scope })` auto-reverts all GSAP objects on unmount `[CITED: gsap.com/resources/React]` |
| `@fontsource/playfair-display` | **5.3.0** `[VERIFIED: npm registry, published 2026-07-19]` | Self-hosted serif display face (Latin) | Same self-hosting mechanism as the app's existing Vazirmatn package (D-05); OFL |
| `@fontsource/jetbrains-mono` | **5.3.0** `[VERIFIED: npm registry, published 2026-07-19]` | Self-hosted tabular monospace figure face (Latin) | Same as above; OFL; tabular numerals + code ligatures (disabled per D-02) |

### Supporting (inherited — unchanged, do NOT reinstall or bump)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@mui/material` | **9.2.0** `[VERIFIED: npm registry — 9.2.0 is current latest]` | Theming target (`createTheme`, `@mui/material/styles` augmentation) | The theme is extended in place; augmentation targets v9 types |
| `@fontsource-variable/vazirmatn` | 5.2.8 (installed; 5.3.0 available) | Persian body + Persian-digit tabular figures | **Must be imported** (see Pitfall 1). Keep 5.2.8 for consistency unless the executor deliberately bumps all three to 5.3.0 together. |
| `@emotion/react` / `@emotion/cache` / `@mui/stylis-plugin-rtl` | 11.14.x / 9.1.1 | LTR/RTL cache engine (`createLtrCache`/`createRtlCache`) | **Untouched** — theme overrides must stay direction-agnostic |
| `@mui/x-charts` | ^9.10.0 | Charts | Not restyled this phase (Phase 14) |

### Alternatives Considered
| Instead of | Could Use | Tradeoff | Verdict |
|------------|-----------|----------|---------|
| `@fontsource/*` packages | Hand-written `@font-face` + committed `woff2` (UI-SPEC's strict reading) | Keeps the "one new dep" rule literal, but diverges from the Vazirmatn precedent and hand-maintains subsetting/unicode-range | **Rejected (D-05/D-06)** — `@fontsource` chosen for consistency; deviation documented |
| Playfair Display | Libre Bodoni | Both OFL high-contrast serifs; Bodoni is even higher-contrast | **Rejected (D-01)** — Playfair locked for large-size legibility |
| JetBrains Mono | Fira Code | Both OFL tabular monospace | **Rejected (D-02)** — JetBrains Mono locked |
| GSAP | Framer Motion / CSS `@keyframes` | Framer Motion = new heavy dep + different mental model; CSS can't do count-up cleanly | **Rejected** — GSAP is the locked, free, orchestration-friendly choice |

**Installation:**
```bash
# frontend/ (runtime deps — pin exact, review lockfile)
npm install gsap@3.15.0 @gsap/react@2.1.2 @fontsource/playfair-display@5.3.0 @fontsource/jetbrains-mono@5.3.0
```
OPS-01 requires **no** package changes — it is an env/ops rotation.

## Architecture Patterns

### System Architecture Diagram

```
FRONTEND (UITH-01/02/03) — all client-side
────────────────────────────────────────────────────────────
main.tsx
  ├─ import "@fontsource-variable/vazirmatn"        ┐ (@font-face CSS injected
  ├─ import "@fontsource/playfair-display/400.css"  │  into <head> at load;
  ├─ import "@fontsource/playfair-display/600.css"  │  woff2 served from app
  ├─ import "@fontsource/jetbrains-mono/400.css"    │  origin — NO CDN)
  └─ import "@fontsource/jetbrains-mono/600.css"    ┘
        │
        ▼
LocaleProvider (INHERITED, untouched)
  locale ──► direction ("ltr"|"rtl")
        │              │
        │              ▼
        │      createAppTheme(direction)  ◄── EXTENDED IN PLACE (UITH-01)
        │        • palette: ink/panel/gold/turq/grow/garnet/ivory/muted/faint/leaf
        │        • typography: 5 variants × {Playfair | Vazirmatn→Roboto | JetBrains Mono+Vazirmatn}
        │        • shape.borderRadius ≈ 2–4
        │        • components.MuiPaper/MuiCard/MuiDivider (hairline leaf)
        │              │
        ▼              ▼
  CacheProvider(ltr|rtl) ─► ThemeProvider ─► CssBaseline ─► <App/> (all screens, unchanged behavior)
        │
        └─ Router: {import.meta.env.DEV && <Route "/dev/almanac" = lazy(AlmanacGallery)>}  (D-07, tree-shaken in prod)

src/motion/ (UITH-03, consumed by gallery now; Phases 14–18 later)
  prefersReducedMotion() ─► reads matchMedia("(prefers-reduced-motion: reduce)")
  settle / draw / stagger ─► if reduced → gsap.set(final)  else → gsap.to/from (tween)
  useGSAP(() => {...}, { scope }) ─► auto-revert on unmount

BACKEND (OPS-01) — independent, no UI
────────────────────────────────────────────────────────────
@BotFather (Telegram)  ──revoke old / issue new token──►  deployment env: TELEGRAM_BOT_TOKEN
                                                                │
   settings/base.py: env("TELEGRAM_BOT_TOKEN") ────────────────┘  (read once at process start)
                                                                │
   apps/notifications/telegram.py: base_url=f".../bot{token}"  ◄─┘  (only interpolation site)
                                                                │
   RESTART Celery worker + beat  ──► new token in memory; httpx logger pinned WARNING (leak sealed)
```

### Recommended Project Structure
```
frontend/src/
├── main.tsx                    # add the 5 @fontsource side-effect imports here
├── theme/
│   ├── index.ts                # EXTEND createAppTheme (palette/typography/shape/components)
│   ├── tokens.ts               # NEW: raw hex tokens (ink/panel/gold/... verbatim from design doc)
│   ├── augmentation.d.ts       # NEW: MUI module augmentation (Palette + Typography variants)
│   └── emotionCache.ts         # UNTOUCHED
├── motion/                     # NEW module (UITH-03)
│   ├── index.ts                # barrel export
│   ├── reducedMotion.ts        # prefersReducedMotion() guard
│   ├── gsap.ts                 # gsap.registerPlugin(useGSAP) — prevent tree-shake
│   ├── settle.ts               # count-up hero figure (~1.4s power2.out)
│   ├── draw.ts                 # path/underline draw-in (stagger ~0.03s)
│   └── stagger.ts              # ordered fade reveal
├── dev/almanac/                # NEW dev-only (D-07)
│   └── AlmanacGallery.tsx      # specimen sheet: swatches, type ramp, hairlines, each helper + reduced-motion toggle
└── app/Router.tsx              # add DEV-guarded lazy route
```

### Pattern 1: MUI v9 module augmentation for custom palette tokens
**What:** Teach TypeScript that `theme.palette.gold` / `turq` / `grow` / `leaf` exist so overrides and `sx` typecheck.
**When:** Any custom palette entry not in MUI's defaults.
```typescript
// theme/augmentation.d.ts
// Source: https://mui.com/material-ui/customization/palette/#adding-new-colors
import "@mui/material/styles";

declare module "@mui/material/styles" {
  interface Palette {
    gold: Palette["primary"];       // full color (main/light/dark/contrastText) — supports <Button color="gold">
    turq: Palette["primary"];
    grow: Palette["primary"];
    leaf: { main: string };         // single-value hairline token (rgba) — not a full color
  }
  interface PaletteOptions {
    gold?: PaletteOptions["primary"];
    turq?: PaletteOptions["primary"];
    grow?: PaletteOptions["primary"];
    leaf?: { main: string };
  }
}
// If a custom color is used as a component `color` prop (e.g. <Chip color="gold">),
// ALSO augment that component's PropsColorOverrides, e.g.:
//   declare module "@mui/material/Chip" { interface ChipPropsColorOverrides { gold: true } }
```
> Note (D-03 of the design system): `gold` is the identity accent with an explicit reserved-for list — it is a custom palette entry, **not** `primary`. `garnet` → `error.main`, `ivory/muted/faint` → `text.primary/secondary/disabled`, `ink/panel` → `background.default/paper`.

### Pattern 2: Custom typography variants (the 5-variant scale)
**What:** Register `microLabel`, `headlineFigure`, etc. as first-class MUI typography variants.
```typescript
// theme/augmentation.d.ts (continued)
// Source: https://mui.com/material-ui/customization/typography/#adding-amp-disabling-variants
declare module "@mui/material/styles" {
  interface TypographyVariants {
    microLabel: React.CSSProperties;
    headlineFigure: React.CSSProperties;
  }
  interface TypographyVariantsOptions {
    microLabel?: React.CSSProperties;
    headlineFigure?: React.CSSProperties;
  }
}
declare module "@mui/material/Typography" {
  interface TypographyPropsVariantOverrides {
    microLabel: true;
    headlineFigure: true;
  }
}
```
```typescript
// theme/index.ts — inside createTheme({ typography: {...} })
// Source: MUI typography custom-variants docs
microLabel: {
  fontFamily: '"JetBrains Mono", "Vazirmatn Variable", monospace',
  fontSize: "12px", fontWeight: 400, lineHeight: 1.4,
  letterSpacing: "0.16em", textTransform: "uppercase",
  fontVariantNumeric: "tabular-nums",
},
headlineFigure: {
  fontFamily: '"Playfair Display", "Vazirmatn Variable", serif',
  fontSize: "clamp(2.6rem, 7.5vw, 4.4rem)", fontWeight: 600, lineHeight: 1.05,
},
// Also map default variants (h2/h3/body1/…) to the almanac faces so existing
// screens re-typeset with no per-screen change. Provide MuiTypography.defaultProps
// .variantMapping for the custom variants' semantic HTML element.
```

### Pattern 3: Hairline `leaf` elevation overrides (low radius, no heavy shadows)
```typescript
// theme/index.ts — createTheme({ shape, components })
shape: { borderRadius: 3 }, // low, near-square manuscript feel (down from MUI default)
components: {
  MuiPaper: {
    defaultProps: { elevation: 0 },
    styleOverrides: {
      root: ({ theme }) => ({
        backgroundImage: "none",                       // kill MUI dark-mode elevation overlay
        border: `1px solid ${theme.palette.leaf.main}`,
      }),
    },
  },
  MuiDivider: {
    styleOverrides: { root: ({ theme }) => ({ borderColor: theme.palette.leaf.main }) },
  },
},
```
> **RTL discipline:** in any override that positions the gold underline/hairline sweep, use **logical** props (`borderInlineStart`, `paddingInline`, `ms`/`me`) and read `theme.direction` — **never** hardcoded `left`/`right`. The inherited stylis-rtl cache mirrors physical props, but logical props are the contract the UI-SPEC requires.

### Pattern 4: Font imports — weights, ligature-off, Persian fallback
```typescript
// main.tsx (side-effect imports; @fontsource injects @font-face, woff2 from app origin)
// Source: https://fontsource.org/docs/getting-started/install
import "@fontsource-variable/vazirmatn";           // registers "Vazirmatn Variable" (MISSING today — add it)
import "@fontsource/playfair-display/400.css";
import "@fontsource/playfair-display/600.css";
import "@fontsource/jetbrains-mono/400.css";        // registers "JetBrains Mono"
import "@fontsource/jetbrains-mono/600.css";
```
```css
/* Figure family — resolves Latin digits to JetBrains Mono, Persian digits to Vazirmatn.
   Ligatures OFF (D-02). Applied via theme typography on figure variants + a global rule
   in CssBaseline/GlobalStyles for any raw figure element.
   Source: font-feature-settings — https://developer.mozilla.org/en-US/docs/Web/CSS/font-feature-settings */
.figure {
  font-family: "JetBrains Mono", "Vazirmatn Variable", monospace;
  font-variant-numeric: tabular-nums;
  font-feature-settings: "liga" 0, "calt" 0;   /* disable JetBrains Mono code ligatures */
}
```
> **Why the fallback works:** a Persian digit (U+06F0–U+06F9) has no glyph in JetBrains Mono, so the browser falls through to the next family (`"Vazirmatn Variable"`) for that run. Executor must **visually verify** in both locales that Persian figures render tabular and column-aligned (Vazirmatn Variable supports `tabular-nums`). Optionally scope JetBrains Mono to Latin via a `unicode-range` `@font-face`, but the fallback-stack approach is simpler and sufficient.

### Pattern 5: `useGSAP` scope + auto-cleanup
```tsx
// Any component that animates. Source: https://gsap.com/resources/React/
import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

function Panel() {
  const scope = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    // selectors are scoped to `scope`; every GSAP object here auto-reverts on unmount
    gsap.from(".row", { opacity: 0, y: 8, stagger: 0.03, ease: "power2.out" });
  }, { scope });
  return <div ref={scope}>{/* .row items */}</div>;
}
```
> Register the hook once to survive tree-shaking: `gsap.registerPlugin(useGSAP)` in `motion/gsap.ts`.

### Pattern 6: `prefers-reduced-motion` guard = final-state, no tween (MANDATORY)
```typescript
// motion/reducedMotion.ts
export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
```
```typescript
// motion/settle.ts — count-up hero figure ONLY (~1.4s power2.out); NO overshoot on data.
// Source: gsap.matchMedia() + reduced-motion — https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/
import gsap from "gsap";
import { prefersReducedMotion } from "./reducedMotion";

export function settle(node: HTMLElement, to: number, render: (v: number) => void) {
  if (prefersReducedMotion()) { render(to); return; }          // FINAL STATE, no count-up
  const o = { v: 0 };
  return gsap.to(o, { v: to, duration: 1.4, ease: "power2.out", onUpdate: () => render(o.v) });
}
// draw()/stagger() follow the same shape: reduced → gsap.set(final) / render final; else tween.
// Alternative for reactive toggling (the gallery's reduced-motion switch):
//   const mm = gsap.matchMedia();
//   mm.add("(prefers-reduced-motion: no-preference)", () => { /* full anim */ });
//   mm.add("(prefers-reduced-motion: reduce)", () => { /* set final */ });
```

### Pattern 7: DEV-only gallery route (tree-shaken in prod)
```tsx
// app/Router.tsx — import.meta.env.DEV is statically replaced with false in prod,
// so Vite drops the branch AND the dynamic import (no gallery code in the prod bundle).
import { lazy } from "react";
const AlmanacGallery = import.meta.env.DEV
  ? lazy(() => import("../dev/almanac/AlmanacGallery"))
  : null;
// inside <Routes>:
{import.meta.env.DEV && AlmanacGallery && (
  <Route path="/dev/almanac" element={<Suspense fallback={null}><AlmanacGallery /></Suspense>} />
)}
```

### Anti-Patterns to Avoid
- **Second `<ThemeProvider>` / second theme object.** Extend `createAppTheme` in place; the app has exactly one provider in `LocaleProvider`.
- **Hardcoded `left`/`right`/`row-reverse` in theme overrides.** Breaks RTL; use logical props + `theme.direction`.
- **`gold` as `primary`.** Gold is a custom identity accent with a reserved-for list, never the default button color.
- **Count-up on every figure.** Count-up (`settle`) is the hero figure only, once, ~1.4s. Overshoot easing (`back.out`) is **banned on data values**.
- **Reading `matchMedia(...).matches` once at module load.** Read it at call time (a function) so a runtime preference change / gallery toggle is honored.
- **Re-formatting money in the gallery.** Every figure still goes through `formatMoney` / `toPersianDigits`; this phase re-typesets, never re-computes.
- **Interpolating `TELEGRAM_BOT_TOKEN` anywhere but `telegram.py`.** The single-site rule prevents re-leaks.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Self-hosting `woff2` + `@font-face` + subsetting | Hand-written `@font-face` blocks + manually committed woff2 | `@fontsource/*` packages (D-05) | Matches Vazirmatn precedent; handles subsets, unicode-range, versioning; still self-hosted (no CDN) |
| GSAP cleanup on unmount | Manual `gsap.context()` + `useEffect` teardown | `useGSAP({ scope })` | Official hook auto-reverts every GSAP object created in scope; eliminates leak-prone manual cleanup |
| Reduced-motion reactivity | Custom event listeners on `matchMedia` | `gsap.matchMedia()` (for the reactive/toggle case) + a simple `prefersReducedMotion()` read (for one-shot) | GSAP scopes + auto-reverts matched animations; `matchMediaRefresh()` re-runs on toggle |
| Custom-token TypeScript safety | `as any` casts on `theme.palette.gold` | Module augmentation (`declare module "@mui/material/styles"`) | Type-safe across the whole app; the planner-mandated approach |
| Persian vs Latin digit face routing | JS that swaps font per character | CSS font-family fallback stack (+ optional `unicode-range`) | The browser's font-fallback already routes glyph-by-glyph; no JS needed |
| Telegram secret rotation | Custom token store / rotation script | @BotFather revoke + deployment env var + process restart | Telegram is the authority; env is the existing config surface; no new machinery |

**Key insight:** Nearly everything hard in this phase (RTL mirroring, digit routing, font self-hosting, animation cleanup) is already solved by an inherited or standard mechanism. The phase's real work is *wiring* the locked tokens/faces/helpers into those mechanisms correctly — not building infrastructure.

## Runtime State Inventory

> OPS-01 is a secret-rotation task (refactor/migration-ish). The frontend deliverables are additive/greenfield and have no runtime-state migration. This inventory is scoped to OPS-01.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| **Stored data** | `apps/users/models.py:73` `telegram_chat_id` (per-user CharField) links users to Telegram chats. **Rotating the bot token does NOT invalidate chat IDs** — the bot identity/username is unchanged, only its auth secret changes. | **None** (no data migration). Verify post-rotation that a `sendMessage` to an existing linked chat still succeeds. |
| **Live service config** | The bot itself lives at Telegram / @BotFather (not in git). The live token value lives in the **deployment env** (`.env` / docker-compose environment), NOT in git (`.env.example:32` has `TELEGRAM_BOT_TOKEN=` commented). `TELEGRAM_BOT_USERNAME` is unchanged by rotation. | **@BotFather:** revoke old token (`/revoke` or `/token`), obtain new. **Deployment env:** replace `TELEGRAM_BOT_TOKEN` value. |
| **OS-registered state** | Celery **worker** and **beat** processes read `settings.TELEGRAM_BOT_TOKEN` **once at process start** (`settings/base.py:276` → `telegram_client()` at call time reads `settings`, but the process env is fixed at boot). `poll-telegram-updates` beat entry runs every 30s. No OS scheduler (cron/systemd) embeds the token. | **Restart the Celery worker + beat** (and any web process that could construct `telegram_client()`) so the new env value is loaded. |
| **Secrets / env vars** | Exactly one secret: `TELEGRAM_BOT_TOKEN`. **Var name unchanged — only the value rotates.** Interpolated in exactly one place: `apps/notifications/telegram.py:43` (`base_url=f".../bot{token}"`), via the single `telegram_client()` factory. Also check any secrets manager / CI env / server-side `.env` not in git. The old token leaked into historical `docker compose logs` (pre-fix). | **Rotate value** in every place the deployment stores it. **Confirm** the httpx→WARNING `LOGGING` pin (`settings/base.py:199-206`) is present so the new token won't re-leak. **Recommend purging/rotating old worker logs** that contain the leaked token. |
| **Build artifacts / installed packages** | None — no compiled artifact or installed package embeds the token. | **None.** |

**Canonical check (post-rotation):** old token → any Telegram API call returns `401 Unauthorized`; new token → `getMe` returns `{ok: true}`; an existing linked user still receives a `sendMessage`. The log-leak vector is sealed (httpx/httpcore loggers pinned to WARNING).

## Common Pitfalls

### Pitfall 1: Vazirmatn is installed but NEVER imported (pre-existing gap)
**What goes wrong:** `@fontsource-variable/vazirmatn@5.2.8` is in `package.json`, and `theme/index.ts` sets `fontFamily: '"Vazirmatn Variable", ...'`, but **no module imports the package** (verified: `grep -rn "@fontsource" frontend/src` returns nothing; `main.tsx` only imports `./i18n`). So the `@font-face` is never injected and Persian currently renders via the Roboto/system fallback, not Vazirmatn.
**Why it happens:** `@fontsource` requires an explicit side-effect `import` to inject its CSS; installing the package alone does nothing. The gap went unnoticed because the family name string is present and system fonts render Persian acceptably.
**How to avoid:** Add `import "@fontsource-variable/vazirmatn";` in `main.tsx` alongside the two new faces. Treat this as part of UITH-02 (it's the same mechanism, and the design system's Persian-digit tabular contract depends on Vazirmatn actually loading).
**Warning signs:** DevTools → Computed → `font-family` on a Persian glyph shows a system font, not "Vazirmatn Variable".

### Pitfall 2: `@fontsource` variable vs per-weight registered family name
**What goes wrong:** The variable Vazirmatn package registers the CSS family as **`"Vazirmatn Variable"`** (not `"Vazirmatn"`); the standard `@fontsource/playfair-display` / `jetbrains-mono` packages register **`"Playfair Display"`** / **`"JetBrains Mono"`**. Mixing the wrong name silently falls back.
**Why it happens:** Variable and static Fontsource packages use different family-name conventions (the existing code comment in `theme/index.ts` already flags this).
**How to avoid:** Use the exact names in every family stack: `"Playfair Display"`, `"JetBrains Mono"`, `"Vazirmatn Variable"`. Verify via DevTools computed font-family.

### Pitfall 3: JetBrains Mono ligatures on by default turn money into symbols
**What goes wrong:** JetBrains Mono ships code ligatures (`->`, `>=`, `!=`, `==`) via `calt`/`liga`; without disabling them, sequences in figures/labels can render as arrows/glyphs.
**Why it happens:** The webfont has ligatures enabled by default (`calt` is contextual-alternates).
**How to avoid:** `font-feature-settings: "liga" 0, "calt" 0;` (or `font-variant-ligatures: none;`) on every figure/mono surface — applied in the theme typography variants and a global CssBaseline rule. `[CITED: jessesquires.com/blog/2020/02/25/jetbrains-mono-and-disabling-font-ligatures]`
**Warning signs:** `1 -> 2` or `!=` rendering as a single arrow/glyph in the gallery figures.

### Pitfall 4: Reduced-motion guard read once at module load
**What goes wrong:** Caching `matchMedia(...).matches` at import time means a user toggling the OS preference (or the gallery's reduced-motion switch) isn't honored — the hard contract is violated.
**Why it happens:** The `matches` boolean is a snapshot.
**How to avoid:** Read it via a function at call time (`prefersReducedMotion()`), and for the gallery's live toggle use `gsap.matchMedia()` + `gsap.matchMediaRefresh()`. Every helper must have a reduced-motion branch that renders **final state** (no tween/count-up/draw). `[CITED: gsap.com/docs/v3/GSAP/gsap.matchMedia()]`

### Pitfall 5: MUI dark-mode Paper elevation overlay fights the flat almanac look
**What goes wrong:** MUI applies a semi-transparent `backgroundImage` overlay to `Paper` at higher elevations in dark palettes, lightening `panel` and muddying the `ink→panel` value step.
**Why it happens:** Default MUI dark-mode elevation behavior.
**How to avoid:** In `MuiPaper.styleOverrides.root` set `backgroundImage: "none"` and `elevation: 0` default; differentiate surfaces with the `leaf` hairline + the `ink→panel` value step, not shadows (matches the design doc's "flat/low elevation").

### Pitfall 6: Restarting only the worker, not beat, after token rotation
**What goes wrong:** `poll-telegram-updates` runs under **beat** → worker; if only one is restarted, a stale token can persist in the other process's env.
**Why it happens:** Two long-lived processes each hold the boot-time env.
**How to avoid:** Restart both Celery worker and beat (and any web process that could build `telegram_client()`) after changing the env value.

### Pitfall 7: Contrast regressions on `muted`/`faint` text
**What goes wrong:** `muted` (`#9AA4C6`) / `faint` (`#5C6690`) used for body-critical copy on `ink`/`panel` can fail WCAG-AA 4.5:1.
**Why it happens:** These tokens are intended for non-essential/decorative text only.
**How to avoid:** Body text uses `ivory` (`#F2ECD8`, passes 4.5:1 on `ink`/`panel`). Keep `muted`/`faint` for non-essential/decorative labels. Run a 4.5:1 pair-check on every declared fg/bg pair (UIQA-01 re-audits).

## Code Examples

*(All patterns above include verified, source-cited code. Additional operational snippet for OPS-01:)*

### OPS-01 — post-rotation verification (backend)
```bash
# After setting the NEW token in deployment env and restarting worker + beat:
# 1) old token must be dead:
curl -s "https://api.telegram.org/bot<OLD_TOKEN>/getMe"   # expect {"ok":false, "error_code":401}
# 2) new token healthy:
curl -s "https://api.telegram.org/bot<NEW_TOKEN>/getMe"   # expect {"ok":true, "result":{...}}
# 3) confirm the log-leak seal is in settings (already present):
#    LOGGING.loggers.httpx.level == "WARNING"  (settings/base.py:199-206)
# 4) confirm no new INFO line prints the token URL in `docker compose logs celery-worker`.
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| GSAP "Club GSAP" paid plugins + private registry token | **All GSAP + all plugins free on public npm, no license key, commercial use OK** | 2025-04-30 (Webflow, gsap 3.13+) | UITH-03 needs no token/plugin gate; `npm install gsap` gets everything; lockfile review only `[CITED: gsap.com/blog/3-13]` |
| `gsap.context()` + manual `useEffect` cleanup in React | `useGSAP()` hook (`@gsap/react`) — drop-in `useLayoutEffect` replacement, auto-revert on unmount, `scope` + `contextSafe` | @gsap/react GA | Simpler, leak-free motion in React 19 `[CITED: gsap.com/resources/React]` |
| Hand-written `@font-face` + manual woff2 | `@fontsource/*` packages (per-weight CSS imports, subsettable, self-hosted) | Established | D-05 uses this; consistent with existing Vazirmatn |
| MUI theme custom colors via `as any` | Module augmentation of `@mui/material/styles` (`Palette`/`Typography` interfaces) | MUI v5+ (holds in v9) | Type-safe custom `gold`/`turq`/`grow`/`leaf` + custom variants |

**Deprecated/outdated:** none impacting this phase. Note: `@mui/material` is genuinely at **v9.2.0** in this project's timeline (verified latest) — augmentation targets v9 `@mui/material/styles`, and default `sx`/logical-prop support is present.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `theme/tokens.ts` and a `.figure` global rule are the cleanest structure for the palette/figure treatment | Project Structure / Pattern 4 | LOW — internal organization only; executor may inline. No behavior impact. |
| A2 | Keeping Vazirmatn pinned at 5.2.8 (vs bumping all three to 5.3.0) is preferable for consistency | Standard Stack | LOW — either works; a coordinated bump to 5.3.0 across all three is equally valid and low-risk. Flag for executor. |
| A3 | Existing linked Telegram `telegram_chat_id`s survive token rotation (bot identity unchanged) | Runtime State Inventory | MEDIUM — standard Telegram behavior (token is bot auth, not chat linkage), but the executor should confirm with a live `sendMessage` post-rotation. Verified conceptually, not tested this session. |
| A4 | The old leaked token exists in historical `docker compose logs`; purging them is advisable | Runtime State Inventory | LOW — rotation invalidates the token regardless; log purge is defense-in-depth, not strictly required. |
| A5 | `import.meta.env.DEV`-guarded `lazy()` import fully tree-shakes the gallery from the prod bundle | Pattern 7 | LOW — standard Vite static-replacement behavior; executor should confirm with a `npm run build` + bundle grep for "almanac". |

## Open Questions (RESOLVED)

1. **Does Vazirmatn Variable render `tabular-nums` for Persian digits reliably in both faces' fallback context?**
   - What we know: Vazirmatn is a comprehensive Persian variable font with numeral support; `font-variant-numeric: tabular-nums` is set on figure variants.
   - What's unclear: whether every Persian digit column aligns pixel-perfectly when JetBrains Mono handles Latin and Vazirmatn handles Persian in the *same* table.
   - **RESOLVED:** treated as a manual/visual gate — plan 13-04's terminal `checkpoint:human-verify` requires a mixed FA/EN ledger column check in the `/dev/almanac` gallery (jsdom can't assert font rendering). No planning blocker.

2. **Where does the deployment actually store `TELEGRAM_BOT_TOKEN` (server `.env`, compose env, or a secrets manager)?**
   - What we know: it's read via `env("TELEGRAM_BOT_TOKEN")`; not in git; `.env.example` documents it.
   - What's unclear: the concrete production storage location (out of repo scope).
   - **RESOLVED:** plan 13-01 lists "update the token in every deployment env store" as an explicit operator step; the operator confirms the concrete location at execution time (out-of-repo, handled by the `checkpoint:human-action`).

3. **Weights: is 400 + 600 sufficient, or is a Playfair italic needed for the "lede" pull-quote?**
   - What we know: UI-SPEC mandates two weights/family (400 + 600); the design doc mentions a serif *italic* "lede".
   - What's unclear: whether the italic is needed *this* phase (no screens) or first appears in Phase 15.
   - **RESOLVED:** import 400 + 600 upright this phase (covers the gallery type ramp — plan 13-02); the `400-italic` face is deferred to Phase 15 when a lede surface actually ships.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node/npm (in frontend Docker) | Installing gsap + fontsource | ✓ (existing frontend container) | per Docker image | — |
| `gsap@3.15.0` / `@gsap/react@2.1.2` | UITH-03 | ✓ public npm | 3.15.0 / 2.1.2 | — (no token/plugin gate — GSAP fully free) |
| `@fontsource/playfair-display@5.3.0` / `jetbrains-mono@5.3.0` | UITH-02 | ✓ public npm | 5.3.0 | — |
| Telegram @BotFather access | OPS-01 (revoke/reissue token) | Requires the bot **owner's** Telegram account | — | If owner access unavailable, OPS-01 blocks — flag for human/operator |
| Deployment env write access (`TELEGRAM_BOT_TOKEN`) | OPS-01 | Operator-dependent | — | Operator applies the new value |
| Celery worker + beat restart capability | OPS-01 | ✓ (docker compose) | — | — |

**Missing dependencies with no fallback:**
- **@BotFather owner access** for OPS-01 — the revoke/reissue must be done by whoever owns the bot. If the executing agent lacks this, OPS-01 becomes an operator hand-off (the plan should structure it so the code/log-seal parts are automatable and the revoke step is a documented operator action).

**Missing dependencies with fallback:** none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework (frontend) | **Vitest 4.1.10** + jsdom + `@testing-library/react` 16.3.2 `[VERIFIED: package.json]` |
| Config file | `frontend/vitest.config.ts` (`environment: "jsdom"`, `setupFiles: ["./src/test/setup.ts"]`, `globals: true`) |
| Quick run command | `docker compose run --rm frontend npm test -- <file>` (or `npm test -- <file>` inside the container; `vitest run`) |
| Full suite command | `docker compose run --rm frontend npm test` (frontend) · `docker compose run --rm backend pytest` (OPS-01 backend) |
| Framework (backend, OPS-01) | pytest (`backend/conftest.py`, `pyproject.toml`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| UITH-01 | `createAppTheme("ltr")` exposes `palette.gold.main`, `palette.leaf.main`, `background.default === "#0C1330"`, `background.paper === "#111A3D"`, `error.main === "#D06D63"`, and the 5 custom typography variants | unit | `npm test -- theme/theme.test.ts` | ❌ Wave 0 |
| UITH-01 | Theme builds for both directions; overrides contain no hardcoded `left`/`right` (regex assert on serialized overrides) | unit | `npm test -- theme/theme.test.ts` | ❌ Wave 0 |
| UITH-02 | Figure typography family stack === `"JetBrains Mono", "Vazirmatn Variable", monospace`; ligature feature-settings disable `liga`/`calt`; Vazirmatn import present in `main.tsx` | unit + static | `npm test -- theme/fonts.test.ts` | ❌ Wave 0 |
| UITH-02 | Persian figures render tabular/aligned in both locales | **manual/visual** (gallery) | `/dev/almanac` visual check | N/A (jsdom can't render fonts) |
| UITH-03 | With `matchMedia("(prefers-reduced-motion: reduce)")` mocked true, `settle`/`draw`/`stagger` render final state and create **no** tween; with reduce=false they return a gsap tween/timeline | unit | `npm test -- motion/*.test.ts` | ❌ Wave 0 |
| UITH-03 | `settle` count-up uses `power2.out` (no overshoot ease on data) | unit | `npm test -- motion/settle.test.ts` | ❌ Wave 0 |
| OPS-01 | `telegram_client()` still constructs from `settings.TELEGRAM_BOT_TOKEN`; empty-token short-circuit unchanged | unit (existing) | `pytest backend/apps/notifications/` | ✅ (existing client tests) |
| OPS-01 | Live rotation (old=401, new=ok) | **manual/ops** | operator runs the `curl getMe` checks (Code Examples) | N/A (external) |

### Sampling Rate
- **Per task commit:** the affected quick command (`npm test -- <changed area>`)
- **Per wave merge:** `docker compose run --rm frontend npm test` (+ `pytest` for the OPS-01 plan)
- **Phase gate:** full frontend suite green + backend suite green before `/gsd-verify-work`; plus the manual `/dev/almanac` visual pass (RTL + reduced-motion toggle) since fonts/motion can't be fully asserted in jsdom.

### Wave 0 Gaps
- [ ] `frontend/src/theme/theme.test.ts` — covers UITH-01 (palette tokens, custom variants, both directions, no physical-direction props)
- [ ] `frontend/src/theme/fonts.test.ts` — covers UITH-02 (family stacks, ligature-off, Vazirmatn import present)
- [ ] `frontend/src/motion/settle.test.ts` / `draw.test.ts` / `stagger.test.ts` — covers UITH-03; **each must override `window.matchMedia` per-test** to simulate reduce=true/false (the shared `setup.ts` stub always returns `matches:false` — verified; a `matches:true` case needs a per-test `vi.stubGlobal`/spy)
- [ ] No new framework install needed (Vitest + jsdom + RTL present; `setup.ts` already stubs `matchMedia` and `ResizeObserver`)
- [ ] OPS-01: no new automated test file required (existing `telegram_client` tests suffice); the live rotation is an operator checklist, not an automated test

## Security Domain

> OPS-01 is itself a security remediation; the frontend deliverables (theme/fonts/motion) introduce no auth, input, or crypto surface. ASVS L1.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (frontend) / indirect (OPS-01) | OPS-01: bot token IS a bearer credential — rotate on leak; store in env, never git |
| V3 Session Management | no | — (no session code touched) |
| V4 Access Control | no | `/dev/almanac` is DEV-only + tree-shaken from prod (D-07); ProtectedRoute logic untouched |
| V5 Input Validation | no | Phase ships no user input (foundation only; Copywriting Contract = N/A) |
| V6 Cryptography / Secret Mgmt | **yes (OPS-01)** | Secret rotation via @BotFather; env-var storage; single-site interpolation (`telegram.py`); no secret in code/logs |
| V7 Errors & Logging | **yes (OPS-01)** | Root cause of the leak: httpx logged the token-bearing URL at INFO → sealed by `LOGGING` pinning `httpx`/`httpcore` to WARNING (`settings/base.py:199-206`). Verify present; purge old leaked logs. |
| V14 Config | yes (OPS-01) | Token is an env var with empty-string default (graceful degrade); not committed (`.env.example` documents only) |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Bot token leaked into worker logs (the OPS-01 incident) | Information Disclosure | Rotate token (BotFather revoke → new env value → restart worker+beat); keep httpx logger at WARNING so the token-in-URL never prints; purge historical logs |
| Reused/old token still valid after "rotation" | Elevation / Spoofing | Verify old token returns 401 via `getMe` post-rotation (Code Examples) |
| Token committed to git during rotation | Information Disclosure | Value goes to deployment env only; `.env.example` stays value-less; lockfile/diff review confirms no secret in the commit |
| New npm deps carrying malware/telemetry | Tampering | Pin exact versions; lockfile review; GSAP confirmed no telemetry/network in core tween runtime, `@fontsource`/`@gsap/react` are OSS — standard code review gate (UI-SPEC Registry Safety) |
| Dev gallery leaking into prod | Information Disclosure | `import.meta.env.DEV` guard + `lazy()` → tree-shaken; confirm with a prod `npm run build` bundle grep |

## Project Constraints (from CLAUDE.md)

- **Money:** `DecimalField` / Decimal strings everywhere, never float. This phase re-typesets figures but must never `Number()`/`parseFloat()` a money value — `settle` count-up animates a display-only numeric proxy while the true value stays a `formatMoney`-rendered Decimal string.
- **Dates:** stored Gregorian; Jalali conversion only at the API/UI boundary — untouched this phase.
- **Redis role = Valkey**, object storage = **SeaweedFS** — not relevant to this phase's code but present in `settings/base.py` (Celery broker `VALKEY_URL`) — the OPS-01 worker restart runs against the Valkey-backed Celery.
- **Notifications architecture:** Event → Dispatcher → Channel Adapter (in-app/email/Telegram). OPS-01 touches only the Telegram channel adapter's credential, not the event flow.
- **GSD without `gsd-sdk`:** the CLI is not installed; plan/execute steps fall back to manual file edits + direct subagent invocation + plain `git`.
- **Wire is snake_case** (from auto-memory) — not relevant this phase (no new API surface).

## Sources

### Primary (HIGH confidence)
- **npm registry** (`npm view`) — verified current versions: `gsap@3.15.0` (2026-04-13), `@gsap/react@2.1.2` (2025-01-15), `@fontsource/playfair-display@5.3.0` (2026-07-19), `@fontsource/jetbrains-mono@5.3.0` (2026-07-19), `@fontsource-variable/vazirmatn@5.3.0` avail (app pins 5.2.8), `@mui/material@9.2.0` (latest).
- **Codebase (read directly):** `frontend/src/theme/index.ts`, `theme/emotionCache.ts`, `features/locale/LocaleProvider.tsx`, `app/Router.tsx`, `lib/money/formatMoney.ts`, `lib/date/persianDigits.ts`, `main.tsx`, `vitest.config.ts`, `src/test/setup.ts`, `package.json`; backend `config/settings/base.py`, `apps/notifications/telegram.py`, `apps/users/models.py`, `api/urls.py`, `.env.example`.
- **GSAP official docs** — `gsap.com/resources/React` (useGSAP scope/contextSafe/auto-cleanup), `gsap.com/docs/v3/GSAP/gsap.matchMedia()` (reduced-motion), `gsap.com/blog/3-13` + `webflow.com/blog/gsap-becomes-free` (100% free, no license key, all plugins).
- **MUI official docs** — palette custom colors + typography custom/disable variants (module augmentation) `[CITED: mui.com/material-ui/customization/palette, /customization/typography]`.
- **Fontsource docs** — per-weight `@fontsource/<name>/<weight>.css` imports `[CITED: fontsource.org/docs/getting-started/install]`.

### Secondary (MEDIUM confidence)
- CSS-Tricks — GSAP free announcement (corroborates Webflow/GSAP).
- Jesse Squires blog / MDN `font-feature-settings` — JetBrains Mono ligature disable (`"liga" 0, "calt" 0`).
- Smashing Magazine — respecting `prefers-reduced-motion` patterns.

### Tertiary (LOW confidence)
- None relied upon for load-bearing claims.

## Metadata

**Confidence breakdown:**
- Standard stack: **HIGH** — all versions verified against npm registry this session; APIs cross-checked against official docs.
- Architecture (theme augmentation, font wiring, motion module): **HIGH** — patterns from official MUI/GSAP/Fontsource docs, mapped onto extension points read directly in the codebase.
- Pitfalls: **HIGH** for the codebase-verified ones (Vazirmatn-not-imported, matchMedia stub, single-site token interpolation); **MEDIUM** for the Persian-digit tabular alignment (needs visual confirmation) and chat-ID-survives-rotation (standard behavior, confirm live).
- OPS-01: **HIGH** on mechanics (single interpolation site, log-leak seal present, env-only storage all verified in code); **MEDIUM** on operational specifics (deployment secret store location is out of repo scope).

**Research date:** 2026-07-19
**Valid until:** 2026-08-18 (30 days — stable stack; GSAP/Fontsource/MUI are slow-moving. Re-verify `gsap`/`@fontsource` patch versions if planning slips past this window.)
