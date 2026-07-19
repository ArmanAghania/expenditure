# Phase 13: Design-system foundation - Pattern Map

**Mapped:** 2026-07-19
**Files analyzed:** 19 (create/modify) across 4 plans (OPS / fonts / theme / motion+gallery)
**Analogs found:** 17 / 19 (2 no-analog: GSAP motion helpers, dev gallery — both greenfield, closest structural analog noted)

> Foundation phase: theme tokens + self-hosted faces + GSAP helpers + one backend secret rotation. **No screen behavior changes.** Every excerpt below is a real in-repo pattern the planner can point each plan's actions at. All frontend work extends inherited machinery in place (single `createAppTheme` / single `LocaleProvider` `<ThemeProvider>` / inherited emotion-RTL cache) — no new provider, no re-platform.

---

## File Classification

| New/Modified File | Plan | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|------|-----------|----------------|---------------|
| `frontend/src/theme/index.ts` (MODIFY) | P-theme | config / theme-factory | transform (tokens → MUI theme object) | itself (current `createAppTheme`) + `LocaleProvider` consumer | exact (self) |
| `frontend/src/theme/tokens.ts` (NEW) | P-theme | config / constants module | transform | `lib/date/persianDigits.ts` (const table + pure exports) | role-match |
| `frontend/src/theme/augmentation.d.ts` (NEW) | P-theme | type declaration (ambient) | n/a (compile-time) | `types/react-date-object-subpaths.d.ts` (`declare module`) | exact (role) |
| `frontend/src/main.tsx` (MODIFY) | P-fonts | entry / side-effect imports | file-I/O (CSS `@font-face` injection) | itself (`import "./i18n"` side-effect) | exact (self) |
| `frontend/src/motion/reducedMotion.ts` (NEW) | P-motion | utility / guard | event-driven (`matchMedia`) | `test/setup.ts` matchMedia stub + `persianDigits.ts` pure-fn shape | role-match |
| `frontend/src/motion/gsap.ts` (NEW) | P-motion | config / plugin-register | n/a (side-effect registration) | `theme/emotionCache.ts` (small lib-config module) | role-match |
| `frontend/src/motion/settle.ts` (NEW) | P-motion | utility / animation helper | transform (value → tween) | *no analog* — closest: `lib/date/persianDigits.ts` module shape | no analog |
| `frontend/src/motion/draw.ts` (NEW) | P-motion | utility / animation helper | transform | *no analog* (as above) | no analog |
| `frontend/src/motion/stagger.ts` (NEW) | P-motion | utility / animation helper | transform | *no analog* (as above) | no analog |
| `frontend/src/motion/index.ts` (NEW) | P-motion | barrel export | n/a | none needed (trivial re-export) | n/a |
| `frontend/src/dev/almanac/AlmanacGallery.tsx` (NEW) | P-motion | component / dev page | request-response (renders demo) | `features/*/…Page.tsx` page components + `App.tsx` composition | role-match |
| `frontend/src/app/Router.tsx` (MODIFY) | P-motion | route registration | request-response | itself (`<Routes>`/`<Route>` block) | exact (self) |
| `frontend/src/theme/theme.test.ts` (NEW) | P-theme | test (unit) | n/a | `lib/date/persianDigits.test.ts` (pure Vitest unit) | exact (role) |
| `frontend/src/theme/fonts.test.ts` (NEW) | P-fonts | test (unit + static) | n/a | `lib/date/persianDigits.test.ts` | exact (role) |
| `frontend/src/motion/settle.test.ts` (NEW) | P-motion | test (unit) | n/a | `persianDigits.test.ts` + per-test `matchMedia` override (`setup.ts`) | role-match |
| `frontend/src/motion/draw.test.ts` (NEW) | P-motion | test (unit) | n/a | as above | role-match |
| `frontend/src/motion/stagger.test.ts` (NEW) | P-motion | test (unit) | n/a | as above | role-match |
| `backend/config/settings/base.py` (VERIFY/MODIFY-env) | P-OPS | config / secret read | n/a (env read) | itself (`TELEGRAM_BOT_TOKEN` read + `LOGGING` pin) | exact (self) |
| `backend/apps/notifications/telegram.py` (VERIFY — no code change) | P-OPS | service / channel-adapter | request-response (Bot API) | itself (single interpolation site, ln 43) | exact (self) |
| deployment `.env` / `.env.example` (VERIFY value-less) | P-OPS | config / secret store | n/a | `.env.example:32` (commented, value-less) | exact (self) |

---

## Pattern Assignments

### `frontend/src/theme/index.ts` (config / theme-factory, transform) — P-theme

**Analog:** the file itself (current minimal `createAppTheme`) + its consumer `features/locale/LocaleProvider.tsx`.

**Current full contents to EXTEND IN PLACE** (`theme/index.ts` lines 1-15) — keep the `createAppTheme(direction)` signature and the Fontsource-variable-name comment; layer palette/typography/shape/components onto this same `createTheme` call. Do NOT introduce a second theme or provider:
```typescript
import { createTheme } from "@mui/material/styles";

export function createAppTheme(direction: "ltr" | "rtl") {
  return createTheme({
    direction,
    typography: {
      // Fontsource variable-font packages register as "<Name> Variable" in CSS ...
      fontFamily: '"Vazirmatn Variable", "Roboto", "Segoe UI", Arial, sans-serif',
    },
    palette: { primary: { main: "#1565C0" } },   // ← superseded: primary stays, but ink/panel/gold/... get added
  });
}
```

**Application point (do NOT change)** — `LocaleProvider.tsx` lines 26-28 + 49-54 already call `createAppTheme(direction)` in a `useMemo` keyed on direction and mount it under the single `<ThemeProvider>` + `<CssBaseline/>`. The extended theme flows app-wide, LTR/RTL, for free:
```typescript
const direction = locale === "fa" ? "rtl" : "ltr";
const theme = useMemo(() => createAppTheme(direction), [direction]);
const cache = direction === "rtl" ? rtlCache : ltrCache;
// ...
<CacheProvider value={cache}>
  <ThemeProvider theme={theme}>
    <CssBaseline />
    {children}
```
> **RTL discipline (contract):** `emotionCache.ts` (below) already mirrors physical props via `stylis-plugin-rtl`, but per UI-SPEC every theme override must use **logical** props (`borderInlineStart`, `paddingInline`, `ms`/`me`) + `theme.direction` — never hardcoded `left`/`right`. Inject `@fontsource` `@font-face` + the ligature-off `.figure` global rule via this theme's `CssBaseline`/`GlobalStyles` (Pattern 4 in RESEARCH). Set `MuiPaper.styleOverrides.root.backgroundImage: "none"` + `elevation:0` default to kill the dark-mode overlay (Pitfall 5), differentiate with `leaf` hairline + `ink→panel` step.

**Inherited RTL engine (do NOT touch)** — `theme/emotionCache.ts` (whole file, 9 lines) is the untouched direction engine the theme composes against:
```typescript
import createCache from "@emotion/cache";
import { prefixer } from "stylis";
import rtlPlugin from "@mui/stylis-plugin-rtl";
export const createLtrCache = () => createCache({ key: "mui", stylisPlugins: [prefixer] });
export const createRtlCache = () => createCache({ key: "muirtl", stylisPlugins: [prefixer, rtlPlugin] });
```

---

### `frontend/src/theme/tokens.ts` (config / constants) — P-theme

**Analog:** `frontend/src/lib/date/persianDigits.ts` — the repo's idiom for a small pure constants-plus-exports module (module-level `const` table, named exports, no side effects). Mirror this shape for the raw almanac hexes (`ink`/`panel`/`gold`/`gold-deep`/`turq`/`grow`/`garnet`/`ivory`/`muted`/`faint`/`leaf`), taken verbatim from `ALMANAC-DESIGN-SYSTEM.md`:
```typescript
const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
export function toPersianDigits(input: string | number): string { /* ... */ }
```
> Assumption A1 in RESEARCH: `tokens.ts` is an internal-organization convenience; the executor may inline into `index.ts`. No behavior impact either way.

---

### `frontend/src/theme/augmentation.d.ts` (ambient type declaration) — P-theme

**Analog (exact role):** `frontend/src/types/react-date-object-subpaths.d.ts` — the repo's established ambient `declare module` pattern with an explanatory header comment tying the declaration to a concrete `tsc --noEmit` failure it prevents:
```typescript
// ... Without these ambient declarations, `tsc --noEmit` fails with TS7016 (implicit `any`) ...
declare module "react-date-object/calendars/persian";
declare module "react-date-object/calendars/gregorian";
```
**Adapt to** MUI v9 module augmentation (RESEARCH Pattern 1 & 2): `declare module "@mui/material/styles"` → extend `Palette`/`PaletteOptions` with `gold`/`turq`/`grow` (`Palette["primary"]`) + `leaf` (`{ main: string }`), and `TypographyVariants`/`TypographyVariantsOptions` with `microLabel`/`headlineFigure` (+ the other 3 scale variants); plus `declare module "@mui/material/Typography"` → `TypographyPropsVariantOverrides` for `<Typography variant="…">`. Carry the same "why this file exists" header-comment convention.
> Naming note: this project keeps ambient `.d.ts` under `src/types/`. Planner may place augmentation there (`src/types/mui-augmentation.d.ts`) to match the existing convention, or under `theme/` per RESEARCH's structure — flag the choice, don't silently diverge.

---

### `frontend/src/main.tsx` (entry / side-effect imports) — P-fonts

**Analog:** the file itself, lines 1-4 — it already leads with a side-effect import whose ordering comment explains *why it must run before render*. Add the five `@fontsource` side-effect imports in the same top-of-file, ordering-commented style:
```typescript
import "./i18n"; // must initialize before the first render that calls useTranslation()
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
```
**Add (UITH-02, incl. the MISSING Vazirmatn import — RESEARCH Pitfall 1):**
```typescript
import "@fontsource-variable/vazirmatn";           // MISSING TODAY — theme names it but nothing injects it
import "@fontsource/playfair-display/400.css";
import "@fontsource/playfair-display/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/600.css";
```
> `grep -rn "@fontsource" frontend/src` currently returns nothing — confirmed the Vazirmatn `@font-face` is never injected today. Ligature-off (`font-feature-settings: "liga" 0, "calt" 0`) + the Persian-fallback figure stack (`"JetBrains Mono", "Vazirmatn Variable", monospace`) live in the theme (index.ts), not here — main.tsx only injects the faces.

---

### `frontend/src/motion/reducedMotion.ts` (utility / guard, event-driven) — P-motion

**Analog A (the API to read):** `frontend/src/test/setup.ts` lines 5-17 — the repo's canonical `matchMedia` stub. Note it **always returns `matches:false`**, so a reduce=**true** test needs a per-test `vi.stubGlobal`/spy (RESEARCH Wave-0 gap):
```typescript
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, onchange: null, addListener: () => {}, /* ... */ }) as unknown as MediaQueryList;
}
```
**Analog B (pure-fn module shape):** `persianDigits.ts` — a tiny named-export module. Implement `prefersReducedMotion()` as a **function read at call time** (never a module-load snapshot — RESEARCH Pitfall 4):
```typescript
export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
```

---

### `frontend/src/motion/settle.ts` / `draw.ts` / `stagger.ts` (utility / animation) — P-motion

**Analog:** *none in repo* (GSAP is new). Closest structural analog for a small pure named-export lib module is `lib/date/persianDigits.ts` / `lib/money/formatMoney.ts` (single responsibility, named exports, header comment citing the contract). Follow RESEARCH Patterns 5 & 6 for the GSAP body. **Hard contract** each helper must encode: reduced-motion branch renders **final state** (no tween), `settle` count-up is `ease:"power2.out"` ~1.4s (hero figure only, overshoot banned on data). `motion/gsap.ts` must `gsap.registerPlugin(useGSAP)` once to survive tree-shaking. Shape:
```typescript
import gsap from "gsap";
import { prefersReducedMotion } from "./reducedMotion";
export function settle(node: HTMLElement, to: number, render: (v: number) => void) {
  if (prefersReducedMotion()) { render(to); return; }          // FINAL STATE, no count-up
  const o = { v: 0 };
  return gsap.to(o, { v: to, duration: 1.4, ease: "power2.out", onUpdate: () => render(o.v) });
}
```
> Money contract (CLAUDE.md): `settle` animates a **display-only numeric proxy**; the true value stays a `formatMoney` Decimal string — never `Number()`/`parseFloat()` a money value.

---

### `frontend/src/dev/almanac/AlmanacGallery.tsx` (component / dev page) — P-motion

**Analog (structural):** existing feature page components (`frontend/src/features/*/…Page.tsx`, e.g. `UpcomingDuePage`, `NetWorthPage`) — how a page-level component composes MUI + hooks. It is a plain default-exported React component (see how `App.tsx` and `Router.tsx` import/mount pages). No exact analog for a "specimen sheet" — it is greenfield DEV-only. Every figure in the gallery still goes through `formatMoney`/`toPersianDigits` (re-typeset, never re-compute).

---

### `frontend/src/app/Router.tsx` (route registration, request-response) — P-motion

**Analog:** the file itself — the `<Routes>` block (lines 26-83) is the exact insertion point. Existing routes use `react-router` v7 (`import { Routes, Route } from "react-router"`), element-prop JSX, `<ProtectedRoute>` wrappers:
```typescript
import { Routes, Route } from "react-router";
// ...
<Routes>
  <Route path="/login" element={<LoginPage />} />
  <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
  {/* ... */}
</Routes>
```
**Add (RESEARCH Pattern 7)** a DEV-guarded lazy route that Vite tree-shakes from prod (`import.meta.env.DEV` statically → `false`). Note the app currently imports every page **eagerly** — the gallery is the first `lazy()`/`<Suspense>` usage, so introduce `lazy` + `Suspense` from React here:
```tsx
const AlmanacGallery = import.meta.env.DEV ? lazy(() => import("../dev/almanac/AlmanacGallery")) : null;
// inside <Routes>:
{import.meta.env.DEV && AlmanacGallery && (
  <Route path="/dev/almanac" element={<Suspense fallback={null}><AlmanacGallery /></Suspense>} />
)}
```
> Not `<ProtectedRoute>`-wrapped by design (dev-only specimen, no auth surface). Confirm tree-shake with `npm run build` + bundle grep for "almanac" (Assumption A5).

---

### Test files — P-theme / P-fonts / P-motion

**Analog (exact role):** `frontend/src/lib/date/persianDigits.test.ts` — the repo's canonical pure-unit Vitest style (`globals:true` config, so `describe`/`it`/`expect` imported from `vitest`, one behavior per `it`):
```typescript
import { describe, expect, it } from "vitest";
import { toPersianDigits, toEnglishDigits } from "./persianDigits";
describe("persianDigits", () => {
  it("converts ASCII digits to Persian digits", () => {
    expect(toPersianDigits(1403)).toBe("۱۴۰۳");
  });
});
```
Run: `docker compose run --rm frontend npm test -- <file>` (script is `vitest run`, `package.json:10`).

- **`theme/theme.test.ts`** — assert `createAppTheme("ltr")` exposes `palette.gold.main`, `palette.leaf.main`, `background.default==="#0C1330"`, `background.paper==="#111A3D"`, `error.main==="#D06D63"`, the 5 custom typography variants; and regex-assert the serialized overrides contain no hardcoded `left`/`right`. Builds for both directions.
- **`theme/fonts.test.ts`** — assert figure family stack `=== '"JetBrains Mono", "Vazirmatn Variable", monospace'`, ligature feature-settings disable `liga`/`calt`, and (static) that `main.tsx` contains the Vazirmatn import.
- **`motion/settle.test.ts` / `draw.test.ts` / `stagger.test.ts`** — **critical:** the shared `setup.ts` stub always returns `matches:false`; a reduce=**true** case needs a **per-test** override. Use `vi.stubGlobal("matchMedia", ...)` or a spy returning `{ matches: true }`, assert the helper renders final state and creates **no** tween; with reduce=false assert it returns a gsap tween/timeline and `settle` uses `power2.out`.

---

## Shared Patterns

### Single theme provider (no second `<ThemeProvider>`)
**Source:** `features/locale/LocaleProvider.tsx` lines 26-28, 49-54.
**Apply to:** all P-theme / P-fonts work. Extend `createAppTheme` in place; the app has exactly one provider. Anti-pattern (RESEARCH): a second theme object or provider.

### Direction-agnostic overrides (logical props + `theme.direction`)
**Source:** `theme/emotionCache.ts` (the inherited `stylis-plugin-rtl` mirror) + UI-SPEC RTL rules.
**Apply to:** every `components.*` styleOverride in the theme, and any motion `draw` sweep. Never `left`/`right`/`row-reverse`; use `borderInlineStart`, `paddingInline`, `ms`/`me`, read `theme.direction`.

### Side-effect import with ordering comment
**Source:** `main.tsx:1` (`import "./i18n"; // must initialize before ...`).
**Apply to:** the five `@fontsource` imports (P-fonts) and `motion/gsap.ts` `registerPlugin`.

### Ambient `declare module` with rationale header
**Source:** `types/react-date-object-subpaths.d.ts`.
**Apply to:** `augmentation.d.ts` (MUI v9 palette/typography augmentation).

### Pure named-export lib module + colocated `.test.ts`
**Source:** `lib/date/persianDigits.ts` + `persianDigits.test.ts`, `lib/money/formatMoney.ts`.
**Apply to:** `theme/tokens.ts`, all of `motion/*`, and their tests.

### matchMedia read at call time (never module-load snapshot)
**Source:** `test/setup.ts:5-17` stub (documents the `matches:false` default) + RESEARCH Pitfall 4.
**Apply to:** `motion/reducedMotion.ts` and every motion test's reduce=true override.

### Secret confined to a single interpolation site
**Source:** `apps/notifications/telegram.py` — module docstring (lines 8-14) + line 43 (`base_url=f"https://api.telegram.org/bot{token}"`) + the `telegram_client()` factory (lines 75-83). No logging calls in the module by design.
**Apply to:** P-OPS. **No code change** — the single-site rule is already correct; the plan verifies it stays the only interpolation and that no new logging prints the URL.

### Env-var secret, empty default, never in git
**Source:** `config/settings/base.py:276` (`TELEGRAM_BOT_TOKEN = env("TELEGRAM_BOT_TOKEN", default="")`) + `.env.example:32` (commented, value-less) + `LOGGING` httpx/httpcore→WARNING pin (`base.py:199-206`).
**Apply to:** P-OPS. Rotation touches deployment env value only; `.env.example` stays value-less; confirm the WARNING pin is present so the new token can't re-leak.

---

## P-OPS (OPS-01) — rotation checklist analog (no code delta)

**This is a config/secret-rotation + verify task, not a code change.** Analogs are the files themselves:

- **Read site:** `config/settings/base.py:276` — `TELEGRAM_BOT_TOKEN = env(...)`. Var name unchanged; only the value rotates. Celery worker + beat read `settings` once at boot → **restart both** (RESEARCH Pitfall 6).
- **Interpolation site:** `telegram.py:43` — the only place the token enters a URL. Verify unchanged; `telegram_client()` still constructs from `settings.TELEGRAM_BOT_TOKEN` and short-circuits on empty (existing tests cover this — no new automated test needed).
- **Leak seal:** `base.py:199-206` `LOGGING` pins `httpx`/`httpcore` to WARNING (comment at lines ~195-198 explains the INFO-line leak it prevents). Confirm present.
- **Ops steps (operator, external):** @BotFather revoke old → new value into every deployment env store → restart worker + beat → verify old token `getMe` = `{ok:false, 401}`, new = `{ok:true}`, an existing linked `telegram_chat_id` still receives `sendMessage` (chat IDs survive rotation — bot identity unchanged). Purge historical `docker compose logs` containing the leaked token (defense-in-depth).

---

## No Analog Found

Files with no close in-repo match — planner should lean on RESEARCH.md patterns (5, 6, 7) for these:

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `frontend/src/motion/settle.ts` / `draw.ts` / `stagger.ts` | utility / animation | transform | GSAP is a new dependency; no existing animation module. Structural analog only = `lib/date/persianDigits.ts` module shape. Use RESEARCH Patterns 5 & 6. |
| `frontend/src/dev/almanac/AlmanacGallery.tsx` | component / dev page | request-response | No dev-only specimen page exists; no `lazy()`/`Suspense` usage anywhere yet. Structural analog = feature `…Page.tsx` components + RESEARCH Pattern 7. |

---

## Metadata

**Analog search scope:** `frontend/src/theme`, `frontend/src/app`, `frontend/src/lib/{date,money}`, `frontend/src/features/locale`, `frontend/src/types`, `frontend/src/test`, `frontend/src/main.tsx`; `backend/config/settings/base.py`, `backend/apps/notifications/telegram.py`, `.env.example`.
**Files scanned (read in full or targeted):** theme/index.ts, theme/emotionCache.ts, main.tsx, app/Router.tsx, app/App.tsx, features/locale/LocaleProvider.tsx, lib/date/persianDigits.ts(+test), types/react-date-object-subpaths.d.ts, test/setup.ts, telegram.py, settings/base.py (targeted), package.json (targeted).
**Pattern extraction date:** 2026-07-19
