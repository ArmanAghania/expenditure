# Phase 18: Shell + auth + polish - Pattern Map

**Mapped:** 2026-07-23
**Files analyzed:** 20 (7 new, 13 modified — code + i18n)
**Analogs found:** 20 / 20 (every file has an in-repo analog — pure-frontend re-skin over the shipped Phase 13-17 foundation)

> **Nature of this phase:** a COMPOSITION/DELTA over already-shipped code. Almost every "new" file copies an existing sibling's exact idiom (a provider, a toggle, a page, a theme factory). There is no green-field file — the closest analogs are frequently in the same directory. Match quality is unusually high; the risk is not "no pattern" but "drifting from the established one."

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `frontend/src/app/NavRail.tsx` *(NEW)* | component (nav shell) | event-driven (route nav) | `frontend/src/app/AppBar.tsx` (nav list, i18n, gamification gate, RTL) | role-match (dropdown→rail is structural) |
| `frontend/src/app/NavRail.test.tsx` *(NEW)* | test | — | `frontend/src/app/AppBar.test.tsx` | role-match |
| `frontend/src/app/AppBar.tsx` *(MOD)* | component (chrome) | event-driven | itself (slim down) | exact |
| `frontend/src/app/AppBar.test.tsx` *(MOD)* | test | — | itself | exact |
| `frontend/src/features/theme/ThemeModeProvider.tsx` *(NEW)* | provider | event-driven (matchMedia + localStorage) | `frontend/src/features/locale/LocaleProvider.tsx` | exact (context+localStorage twin) |
| `frontend/src/features/theme/ThemeModeProvider.test.tsx` *(NEW)* | test | — | `frontend/src/features/locale/LocaleProvider.test.tsx` | role-match |
| `frontend/src/features/theme/ThemeModeToggle.tsx` *(NEW, in Settings)* | component | request-response (immediate-apply) | `frontend/src/features/locale/LanguageToggle.tsx` | exact (ToggleButtonGroup twin) |
| `frontend/src/theme/index.ts` *(MOD)* | config (theme factory) | transform | itself (`createAppTheme`) | exact |
| `frontend/src/theme/tokens.ts` *(MOD)* | config (constants) | — | itself | exact |
| `frontend/src/theme/theme.test.ts` *(MOD)* | test | — | itself | exact |
| `frontend/src/features/locale/LocaleProvider.tsx` *(MOD)* | provider | transform | itself (`useMemo` dep add) | exact |
| `frontend/src/lib/api/allauthClient.ts` *(MOD)* | service (API client) | request-response | itself (`allauthLogin`/`allauthSignup`) | exact |
| `frontend/src/lib/api/allauthClient.test.ts` *(MOD/NEW)* | test | — | existing auth-shell tests | role-match |
| `frontend/src/features/auth-shell/LoginPage.tsx` *(MOD)* | component (page) | request-response | itself (FIX-01 branch) | exact |
| `frontend/src/features/auth-shell/LoginPage.test.tsx` *(MOD)* | test | — | itself | exact |
| `frontend/src/features/auth-shell/VerifyEmailPage.tsx` *(NEW)* | component (page) | request-response (POST on mount) | `frontend/src/features/auth-shell/LoginPage.tsx` (Card+Masthead+allauth) | role-match |
| `frontend/src/features/auth-shell/VerifyEmailPage.test.tsx` *(NEW)* | test | — | `frontend/src/features/auth-shell/LoginPage.test.tsx` | role-match |
| `frontend/src/components/NotFoundPage.tsx` *(NEW)* | component (page) | request-response (static) | `frontend/src/components/almanac/Masthead.tsx` + LoginPage Card shell | role-match |
| `frontend/src/components/NotFoundPage.test.tsx` *(NEW)* | test | — | LoginPage.test / Masthead.test | role-match |
| `frontend/src/features/settings/SettingsPage.tsx` *(MOD)* | component (page) | CRUD (RHF) + immediate-apply | itself (+ Theme `Paper` section) | exact |
| `frontend/src/features/settings/SettingsPage.test.tsx` *(MOD)* | test | — | itself | exact |
| `frontend/src/app/Router.tsx` *(MOD)* | route (config) | — | itself (+2 routes) | exact |
| `frontend/src/app/Router.test.tsx` *(MOD)* | test | — | itself | exact |
| `frontend/src/i18n/locales/{en,fa}/{common,auth,settings}.json` *(MOD)* | config (i18n) | — | existing keys in same files | exact |

---

## Pattern Assignments

### `frontend/src/app/NavRail.tsx` (component, event-driven) — NEW

**Analog:** `frontend/src/app/AppBar.tsx` (the destination list, i18n `common:*MenuItem` keys, gamification gate, and RTL discipline all live here today). The dropdown-Menu→Drawer-rail is a *structural* change (D-01), so copy the **data/behavior** from AppBar, the **layout** from the MUI responsive-drawer pattern in `18-RESEARCH.md §Pattern 1`.

**Copy the gamification gate + settings source verbatim** (`AppBar.tsx` lines 26-28):
```typescript
const { data: settings } = useUserSettingsQuery();
const gamificationEnabled = settings?.gamification_enabled === true;
// ... Achievements row rendered ONLY when gamificationEnabled === true
```

**Copy the icon-verification-then-import idiom** (`AppBar.tsx` lines 8-11) — every new glyph (`Dashboard`, `ReceiptLong`, `RequestQuote`/`Payments`, `EventRepeat`, `AccountBalance`, `Category`, `Source`/`Paid`, `Settings`, `Logout`) must be `ls`-verified in-container **before** import (project idiom; `MailOutline` does NOT export — see RESEARCH icon table).

**Copy the i18n destination keys** — reuse, do NOT invent (`AppBar.tsx` lines 71-111): `common:{dashboard,transactions,cheques,recurring,accounts,categories,incomeSources}MenuItem`, `assets:nav`, `goals:nav`, `predictions:nav`, `achievements:nav`. Only nav labels stay; the redundant `networth:nav` item is **removed** (AppBar's own `TODO(Phase 18)`, lines 60-68).

**Router import convention** (`AppBar.tsx` line 13): `import { useNavigate } from "react-router";` — NEVER `react-router-dom`. Add `useLocation` from the same package for the active-lit match.

**Rail layout + active-lit + RTL** — from `18-RESEARCH.md §Pattern 1` (permanent `≥md` + temporary `<md` Drawer, `anchor={theme.direction === "rtl" ? "right" : "left"}`, `borderInlineStart` active bar with `gold.main`, `aria-current="page"`, `minHeight: 44`). NEVER hardcode `left`/`right`. `<nav aria-label={t("common:primaryNavLabel")}>`.

---

### `frontend/src/app/AppBar.tsx` (component, chrome) — MODIFIED (slim down)

**Analog:** itself. Keep lines 40-42 (wordmark + `LanguageToggle`), lines 48 (`NotificationBell`), lines 49-56 (account `IconButton` + `Menu`). **Remove** the destination `MenuItem` list (lines 57-113) — those move to `NavRail`. **Keep** in the account menu only: Settings (line 110-112) + Sign out (line 114). **Add** a mobile hamburger `IconButton` (`< md`) that opens the NavRail drawer (lift `mobileOpen` state to a shared parent or context).

**44×44 touch-target idiom carries verbatim** (`AppBar.tsx` line 52): `sx={{ width: 44, height: 44 }}` on every chrome `IconButton` (hamburger, account, bell, toggle).

**RTL note (line 45-47):** DOM order + flex + the RTL plugin mirror chrome automatically — do NOT hardcode positions.

---

### `frontend/src/features/theme/ThemeModeProvider.tsx` (provider, event-driven) — NEW

**Analog:** `frontend/src/features/locale/LocaleProvider.tsx` — the exact twin. Copy the `createContext` + `useContext` guard-hook shape (`LocaleProvider.tsx` lines 11-18):
```typescript
type LocaleCtx = { locale: Locale; setLocale: (l: Locale) => void };
const LocaleContext = createContext<LocaleCtx | null>(null);
export const useLocale = () => {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within LocaleProvider");
  return ctx;
};
```
→ becomes `ThemeModeCtx = { mode, resolvedMode, setMode }` + `useThemeMode()`.

**Copy the localStorage-write idiom** (`LocaleProvider.tsx` lines 40-47): `setLocale` writes `localStorage.setItem("locale", l)` — mirror as `localStorage.setItem("theme-mode", m)` (key `theme-mode`, union `"light"|"dark"|"system"`).

**Copy the effect-lockstep pattern** (`LocaleProvider.tsx` lines 32-38) for the `matchMedia("(prefers-color-scheme: dark)")` `change` listener.

**FOUC-safe divergence (do NOT copy `useState((i18n.resolvedLanguage) ?? "en")` post-hoc read):** read localStorage + `matchMedia` **synchronously in the `useState` initializer** — see `18-RESEARCH.md §Pattern 3` (`const [mode, setMode] = useState<Mode>(read)`). Validate the stored value against the `light|dark|system` union before use (security note, RESEARCH §Security).

**Wiring into `LocaleProvider.tsx` (MODIFIED, line 27):** `useMemo(() => createAppTheme(direction), [direction])` → `useMemo(() => createAppTheme(direction, resolvedMode), [direction, resolvedMode])`. Read `resolvedMode` from `useThemeMode()`. `ThemeModeProvider` mounts **above** `LocaleProvider` (sibling of `useLocale`) so `resolvedMode` is available. ONE `ThemeProvider`, one `createTheme` call — NEVER a parallel tree (D-03 anti-pattern).

---

### `frontend/src/features/theme/ThemeModeToggle.tsx` (component, immediate-apply) — NEW

**Analog:** `frontend/src/features/locale/LanguageToggle.tsx` — copy verbatim, swap the two-option locale for three-option mode. Full analog (lines 5-29):
```typescript
export function LanguageToggle() {
  const { t } = useTranslation();
  const { locale, setLocale } = useLocale();
  return (
    <ToggleButtonGroup value={locale} exclusive size="small"
      onChange={(_, value) => value && setLocale(value)}
      aria-label={t("common:languageToggle.groupLabel")}>
      <ToggleButton value="en" aria-label="EN">{t("common:languageToggle.en")}</ToggleButton>
      <ToggleButton value="fa" aria-label="فا">{t("common:languageToggle.fa")}</ToggleButton>
    </ToggleButtonGroup>
  );
}
```
→ `value={mode}`, three `ToggleButton`s (Light/Dark/System) bound to `useThemeMode().setMode`, icons `LightMode`/`DarkMode`/`SettingsBrightness` (verified exports), labels `settings:themeLight|themeDark|themeSystem`. The `value && setX(value)` guard (rejects null deselect) is load-bearing — keep it. **Immediate-apply, client-state only** — must NOT be inside the Settings RHF form (Pitfall 7).

---

### `frontend/src/theme/index.ts` (config, theme factory) — MODIFIED

**Analog:** itself. Extend the signature (line 28): `createAppTheme(direction)` → `createAppTheme(direction, mode: "light" | "dark" = "dark")`. Default stays `"dark"` (identity default).

**Branch the token set** at the top and set `palette.mode` from `mode` (currently hardcoded line 33 `mode: "dark"`). Per `18-RESEARCH.md §Pattern 2`:
```typescript
const p = mode === "light" ? lightTokens : darkTokens;
// palette.mode: mode  — drives MUI auto-contrast for un-themed slots
```
Every slot below (lines 38-46: `primary`, `background`, `text`, `error`, `gold`, `turq`, `grow`, `leaf`) reads from `p.*` instead of the bare imports. **Typography (lines 48-83), `shape` (line 85), and ALL `components` overrides (lines 86-164) are UNCHANGED** — they read palette slots, so primitives re-skin for free. NO per-component light-mode branch.

**`augmentation.d.ts` needs NO change** — same slot names, different values (confirmed by reading it: the `gold`/`turq`/`grow`/`leaf` + 3 variants are value-agnostic).

---

### `frontend/src/theme/tokens.ts` (config, constants) — MODIFIED

**Analog:** itself. Current file is flat module-level named exports (dark only, lines 12-26). Add a **light "ivory paper" token group** without disturbing the dark exports. Follow the existing "verbatim from the locked/approved source" comment discipline (lines 1-9) — cite `18-UI-SPEC §Color` as the source of the new hexes (the one sanctioned new-token surface).

**Light deltas to add** (from `18-UI-SPEC §Color` / `18-RESEARCH §Light table`):
| slot | light hex |
|------|-----------|
| ground (`background.default`) | `#F4EEDD` |
| surface (`background.paper`) | `#EAE3CF` |
| text.primary | `#0C1330` |
| text.secondary | `#4C5680` |
| text.disabled | `#7E87A6` |
| gold.main | `#9A7327` |
| gold.dark | `#7E5E1F` |
| turq | `#48C4B0` (fill); `#2E8577` as text |
| grow | `#6E7A2E` |
| garnet/error.main | `#B24A41` |
| leaf | `rgba(154,115,39,.32)` |

Recommended shape: group into `darkTokens`/`lightTokens` objects (or a light-suffixed export set) so `createAppTheme`'s `const p = mode === "light" ? lightTokens : darkTokens` branch reads cleanly. Every essential value is AA ≥ 4.5:1 — UIQA-01 re-verifies.

---

### `frontend/src/lib/api/allauthClient.ts` (service, request-response) — MODIFIED

**Analog:** itself. Extend `LoginResult` (line 70) with the `"unverified-email"` reason and add the FIX-01 detection inside `allauthLogin` (lines 72-87). Per `18-RESEARCH §Pattern 4` (VERIFIED against allauth 65.18.0):
```typescript
export type LoginResult =
  | { ok: true }
  | { ok: false; reason: "unverified-email" | "invalid-credentials" | "network" };
```
Detection rule: `if (res.ok && data?.meta?.is_authenticated === true) return { ok: true }` (keep line 82) → then check `data.flows` for an entry with `id === "verify_email"` → `"unverified-email"`; else `"invalid-credentials"`; catch → `"network"` (keep lines 84-86). **Match `f.id === "verify_email"` specifically — NEVER `flows.length > 0`** (login/signup flows are always present; Pitfall 1). Confirm the `flows` nesting path (`data.flows` vs `data.data.flows`) against one live response (RESEARCH Open Q1 / A2).

**Add `allauthVerifyEmail(key)`** — reuse the existing `postJson` + CSRF-cookie priming (lines 45-68), mirror the `allauthSignup` try/catch shape (lines 91-110):
```typescript
export async function allauthVerifyEmail(key: string): Promise<{ ok: boolean }> {
  try { const res = await postJson("/auth/email/verify", { key }); return { ok: res.ok }; }
  catch { return { ok: false }; }
}
```

**Do NOT** add `ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND` (non-existent in 65.18.0) or call `/auth/email/verify/resend` (409s for link-based). Resend = re-call `allauthLogin` (auto-sends). Backend UNTOUCHED.

---

### `frontend/src/features/auth-shell/LoginPage.tsx` (component, page) — MODIFIED (FIX-01)

**Analog:** itself. The failure branch today collapses everything (lines 22-25):
```typescript
if (!loginResult.ok) {
  setError(loginResult.reason === "network" ? t("common:genericError") : t("auth:authError"));
  return;
}
```
**Split into three `reason` states** (D-02): `"unverified-email"` → a distinct `Alert severity="warning"` (`auth:emailUnverified`) with an inline **Resend** action (`Button variant="text"` / Alert `action` slot, `auth:resendVerification`) that re-calls `allauthLogin(email, password)` (credentials already in state, lines 11-12) → toast `auth:resendSuccess`/`auth:resendError`, button disabled in-flight. `"invalid-credentials"` → keep the existing garnet `error` Alert (`auth:authError`). `"network"` → `common:genericError`.

**Preserve verbatim:** the `Alert` import + placement (lines 2, 60), the JWT bridge (lines 36-47) with its `getCsrfToken()` header (do NOT route through `apiFetch`), `dir="ltr"` on email/password inputs (lines 65, 70), `submitting` disable idiom (lines 14, 72).

**Re-skin:** heading `Typography variant="h4"` (line 59) → compact `Masthead` (serif `sectionHeading` + gold rule sweep). Primary CTA stays `turq` contained (`variant="contained"`, line 72) — NEVER gold.

---

### `frontend/src/features/auth-shell/VerifyEmailPage.tsx` (component, page) — NEW

**Analog:** `frontend/src/features/auth-shell/LoginPage.tsx` — copy the centered `Card`/`CardContent` shell (lines 55-58, 80-81) and the allauth-call + reason-state pattern. Public route (NOT `ProtectedRoute`-wrapped).

**Copy the Card+heading layout** (`LoginPage.tsx` lines 55-59):
```tsx
<Box sx={{ display: "flex", justifyContent: "center", pt: 8 }}>
  <Card sx={{ maxWidth: 440, width: "100%" }}>
    <CardContent>
      {/* Masthead heading (auth:verifyHeading) replaces variant="h4" */}
```

**Behavior:** `useParams().key` → `useEffect(() => { allauthVerifyEmail(key) }, [])` on mount → `CircularProgress` (aria-labelled, `auth:verifying`) while pending, then success (`auth:verifySuccess` + `turq` **Log in** CTA → `/login`, `Link component={RouterLink}` idiom from LoginPage lines 76-78) or failure (`auth:verifyError` + back-to-login affordance). Verify glyph: `MailOutlined`/`EmailOutlined`/`MarkEmailReadOutlined` (`MailOutline` MISSING). Both themes, RTL-correct.

---

### `frontend/src/components/NotFoundPage.tsx` (component, page) — NEW

**Analog:** `frontend/src/components/almanac/Masthead.tsx` (heading treatment) + `LoginPage.tsx` centered layout (lines 55-58). Static — no data, no API. Almanac `Masthead` title (`common:notFoundHeading`) + `body1` (`common:notFoundBody`) + a `turq`/text **Back to dashboard** link (`common:backToDashboard` → `/`, `Link component={RouterLink}` idiom). Both themes, RTL-correct. Placed in `components/` (sibling of `almanac/`).

---

### `frontend/src/features/settings/SettingsPage.tsx` (component, page) — MODIFIED

**Analog:** itself. Add a NEW **"Theme"** `Paper` section directly under Language & Region, mirroring the existing `Paper` + heading + control idiom (lines 127-130):
```tsx
<Paper sx={{ p: 3, mb: 2 }}>
  <Typography variant="h6" gutterBottom>{t("settings:languageRegionHeading")}</Typography>
  <LanguageToggle />
</Paper>
```
→ new `Paper` with `settings:themeHeading` + `<ThemeModeToggle />`. **Like `LanguageToggle`, this section is OUTSIDE the RHF form** (lines 40-56) — client state, immediate-apply, must NOT trip `isDirty`/Save (Pitfall 7). Do NOT add it to `defaultValues`, `reset`, or `dirtyFields`.

**Re-skin only** (Claude's discretion): page heading `variant="h4"` (line 125) → `Masthead`; section sub-headings `variant="h6"` remap to `subtitle1`; the RHF form, PATCH-split (lines 74-121), and `Snackbar` (lines 175-183) are behaviorally UNCHANGED. `ToggleButtonGroup` calendar idiom (lines 138-145) is the template for the theme toggle.

---

### `frontend/src/app/Router.tsx` (route, config) — MODIFIED

**Analog:** itself. Add two `<Route>`s to the existing `<Routes>` table (lines 39-105), following the exact idiom:
- Public verify: `<Route path="/verify-email/:key" element={<VerifyEmailPage />} />` (NOT `ProtectedRoute`-wrapped, like `/login` line 40).
- Catch-all 404: `<Route path="*" element={<NotFoundPage />} />` — **MUST be LAST** (Pitfall 9; place after the DEV-gallery block lines 95-104).

**Preserve:** the `react-router` import (line 2, NOT `-dom`), `ProtectedRoute` wrapping for data routes, the `/net-worth → /` `Navigate replace` redirect (line 68), the `import.meta.env.DEV && AlmanacGallery` guard (lines 30-32, 95-104). Loader/redirect chrome re-skin only (`ProtectedRoute.tsx` returns `null` while `"checking"` — any visible loader is a re-skinned aria-labelled `CircularProgress`; behavior unchanged).

---

### i18n locale files (config) — MODIFIED

**Analog:** existing keys in the same `{en,fa}/{common,auth,settings}.json` files. Add the NEW keys (all others REUSE existing) per `18-UI-SPEC §Copywriting Contract`:
- `common`: `primaryNavLabel`, `openNavDrawer`, `closeNavDrawer`, `notFoundHeading`, `notFoundBody`, `backToDashboard`
- `auth`: `emailUnverified`, `resendVerification`, `resendSuccess`, `resendError`, `verifyHeading`, `verifying`, `verifySuccess`, `verifyError`
- `settings`: `themeHeading`, `themeLight`, `themeDark`, `themeSystem`

**en/fa parity + ZWNJ preserved** (Persian half-space U+200C) — use the exact strings in the UI-SPEC Copywriting table; node-verify key parity (Pitfall 8).

---

## Shared Patterns

### RTL (logical properties + `theme.direction`)
**Source:** `frontend/src/features/locale/LocaleProvider.tsx` lines 26, 32-38 (direction derivation + `<html dir/lang>` lockstep); `frontend/src/components/almanac/Masthead.tsx` lines 30-32 (`draw({ direction: theme.direction })`).
**Apply to:** NavRail (rail `anchor`, `borderInlineStart` active bar), all new pages (Masthead sweep origin), AppBar chrome.
**Rule:** NEVER hardcode `left`/`right`/`borderLeft` — use `anchor={theme.direction === "rtl" ? "right" : "left"}`, `insetInlineStart`, `borderInlineStart`, `ms`/`me`. `<html dir/lang>` stays in lockstep via the existing LocaleProvider effect (do not duplicate).

### 44×44 touch targets
**Source:** `frontend/src/app/AppBar.tsx` line 52 — `sx={{ width: 44, height: 44 }}`.
**Apply to:** every new nav row (`minHeight: 44`), hamburger `IconButton`, account `IconButton`, theme-toggle buttons, `LanguageToggle`, `NotificationBell`.

### Immediate-apply client-state toggle (outside RHF)
**Source:** `frontend/src/features/locale/LanguageToggle.tsx` (whole file) + its placement in `SettingsPage.tsx` lines 127-130 (a bare `Paper` section, NOT a `Controller`).
**Apply to:** the theme toggle — bind to `useThemeMode`, apply on select, never trip the Save/dirty gate.

### Context provider + localStorage persistence
**Source:** `frontend/src/features/locale/LocaleProvider.tsx` lines 11-18 (guarded `useContext` hook), lines 40-47 (`localStorage.setItem`).
**Apply to:** `ThemeModeProvider`/`useThemeMode` — with the FOUC-safe divergence (synchronous `useState` initializer read, NOT post-mount).

### allauth CSRF-primed POST
**Source:** `frontend/src/lib/api/allauthClient.ts` lines 45-68 (`ensureCsrfCookie` + `postJson`).
**Apply to:** `allauthVerifyEmail(key)` — reuse `postJson`, do not hand-roll a second CSRF path.

### Icon-verify-before-import
**Source:** `frontend/src/app/AppBar.tsx` lines 8-11 (comment idiom: verify export in-container before import).
**Apply to:** every new glyph in NavRail / account menu / theme toggle / verify page. `MailOutline` does NOT export — use `*Outlined` alternates. Run `docker compose exec -T frontend sh -c 'cd /app/node_modules/@mui/icons-material && ls <Glyph>.js'` first.

### Auth page shell (centered Card + Masthead heading + turq CTA)
**Source:** `frontend/src/features/auth-shell/LoginPage.tsx` lines 55-81.
**Apply to:** VerifyEmailPage, NotFoundPage (Card optional there), and the LoginPage/SignupPage re-skin. CTAs are `turq` contained; gold is identity-only (Masthead rule + active-nav bar) — NEVER a CTA/nav fill.

---

## Verification Commands (Docker-only — never host npm/npx/tsc)

```bash
# Per changed test:
docker compose exec -T frontend npx vitest run <path>
# Type + augmentation gate (after theme/allauthClient edits):
docker compose exec -T frontend npx tsc --noEmit
# Icon export check (before importing any new glyph):
docker compose exec -T frontend sh -c 'cd /app/node_modules/@mui/icons-material && ls Dashboard.js ReceiptLong.js EventRepeat.js AccountBalance.js Category.js Settings.js Logout.js LightMode.js DarkMode.js SettingsBrightness.js EmailOutlined.js'
# Zero-new-dep gate:
git diff --exit-code frontend/package.json
# Prod build (shell/theme waves — confirms DEV gallery tree-shaken):
docker compose exec -T frontend npx vite build
```

---

## No Analog Found

None. Every file has a strong in-repo analog (this phase is a delta over shipped code). The only *net-new logic* is FIX-01's three-way `reason` branch (analog: existing `allauthLogin`) and the theme-mode state machine (analog: `LocaleProvider`); both have direct templates above.

---

## Metadata

**Analog search scope:** `frontend/src/{app,features/{locale,theme,auth-shell,settings},theme,lib/api,components/almanac,auth,i18n/locales}`
**Files scanned:** 13 read in full (AppBar, LocaleProvider, theme/index, tokens, allauthClient, LoginPage, Router, SettingsPage, Masthead, augmentation.d, LanguageToggle, ProtectedRoute, motion barrel) + directory listings
**Pattern extraction date:** 2026-07-23
**Skills:** no `.claude/skills/` or `.agents/skills/` present — project conventions taken from CLAUDE.md + the approved 18-UI-SPEC/18-RESEARCH.
