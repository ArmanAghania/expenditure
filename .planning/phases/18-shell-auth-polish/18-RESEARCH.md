# Phase 18: Shell + auth + polish — Research

**Researched:** 2026-07-22
**Domain:** MUI app-shell re-skin (nav rail + AppBar split), a second (light) MUI palette mode, one django-allauth headless login fix (FIX-01), and a two-theme × two-direction visual-audit + browser-UAT gate. FINAL v1.1 phase.
**Confidence:** HIGH (all load-bearing claims verified in-container against the installed `django-allauth==65.18.0`, `@mui/material@9.2.0`, `@mui/icons-material@9.2.0`, `react@19.2.7`, `react-router@8.2.0`, `vitest@4.1.10`)

---

<user_constraints>
## User Constraints (from 18-CONTEXT.md)

### Locked Decisions
- **D-01: Persistent left nav rail on desktop; hamburger drawer on mobile.** Replace today's dropdown `Menu`-in-`AppBar` pattern with a fixed left rail (icon + label per destination) at desktop breakpoints, collapsing to a temporary `Drawer` below a breakpoint. Structural nav change, not paint-only.
  - Preserve the conditional **Achievements** item (hidden when `gamification_enabled === false`, driven by `useUserSettingsQuery`).
  - The top `AppBar` is retained for global chrome (`LanguageToggle`, `NotificationBell`, account/sign-out menu, Settings entry); the **rail owns primary destination nav**. Rail sits at the logical start; 44×44 targets; RTL-mirrored.
- **D-02: Inline unverified-email handling on the login screen.** When login fails specifically because the email is unverified, show a distinct inline `Alert` (severity `warning`) plus an inline **"Resend verification email"** action — user stays on `LoginPage`. Wrong-credentials keeps the existing generic error.
- **D-03: Ship the light "ivory paper" theme variant** in addition to the dark almanac theme. UIQA-01's audit covers BOTH themes in LTR+RTL + reduced-motion + WCAG-AA. Extends `createAppTheme`/`tokens.ts` (not a parallel theme tree). Toggle in Settings + honor `prefers-color-scheme` on first load; persistence via user-settings pattern or localStorage (researcher to confirm).
- **D-04: One consolidated EN + FA/RTL browser UAT** absorbing every open visual human-UAT item — Phases 13–17 + the 4 open v1.0 items (P2/P10/P11/P12).
- **D-05: OPS-01 (live Telegram token rotation) is a tracked operator action that does NOT block the UI milestone.**

### Claude's Discretion
- Settings + auth screens beyond FIX-01 are a **pure almanac re-skin** — no new capability, reuse existing forms/hooks/validation.
- `Router` chrome (protected-route redirect, loading states, 404/empty) restyled to almanac surfaces; no routing-behavior change.
- Running `/gsd-ui-review` for UIQA-01 and driving the audit-fix loop.
- Exact rail↔AppBar responsibility split, breakpoint values, light-theme toggle placement in Settings.

### Deferred Ideas (OUT OF SCOPE)
- New product features (full-data export, seasonal forecasting, goal pace, gamification levels, transaction import) — v1.2+.
- Re-platforming off MUI — explicitly rejected for v1.1.
- Nyquist coverage gaps (Phase 3 no VALIDATION.md, Phase 7 non-compliant) — optional cleanup, not gated by Phase 18.
- **Cross-device theme sync (a `UserSettings.theme_pref` server field)** — recorded v1.2 candidate; NOT this phase (would require a backend model/migration in a UI-polish phase).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **UISC-04** | App shell re-skinned — AppBar/nav/Router chrome, Settings, and auth (Login/Signup/verify) in the almanac identity | §Standard Stack (all inherited, zero new dep), §Nav Shell Pattern (permanent+temporary Drawer, RTL logical-start), §Theme Mode (light variant), §Code Examples (rail, 404, verify route) |
| **FIX-01** | Login distinguishes an unverified email from wrong credentials ("verify your email" + resend), instead of a generic error | §FIX-01 (VERIFIED against allauth 65.18.0: 401 + `data.flows[].id==="verify_email"` detection; resend = re-POST login; `/verify-email/:key` → `POST /auth/email/verify {key}`) — **corrects the UI-SPEC's `SUPPORTS_RESEND` assumption** |
| **UIQA-01** | `/gsd-ui-review` visual audit passes: RTL + light/dark + reduced-motion + WCAG-AA contrast across the restyled app | §UIQA-01 Audit Architecture (the {dark,light}×{LTR,RTL}×{motion,reduced} matrix), §Light "ivory paper" WCAG-AA table |
| **UIQA-02** | Real-browser human visual UAT (EN + FA/RTL) confirms the overhaul end-to-end | §UAT Architecture (consolidated pass, both themes) |
| **UAT-01** | Clear the 4 open v1.0 human-UAT items (P2/P10/P11/P12); the browser pass absorbs the visual ones | §UAT Architecture (absorption checklist: Phases 13–17 + P2/P10/P11/P12) |
</phase_requirements>

---

## Summary

Phase 18 is a **frontend re-skin + one small login fix + a milestone-closing audit/UAT gate**. It composes the already-shipped Phase-13..17 almanac foundation (theme factory, five typography variants, motion helpers, primitives) into the app *chrome*, and makes exactly three changes beyond paint: a **structural nav change** (dropdown menu → persistent rail + mobile drawer, D-01), a **second palette mode** (the light "ivory paper" variant, D-03), and **one functional auth fix** (FIX-01 unverified-email login). The 18-UI-SPEC (APPROVED 6/6) has already resolved the visual/interaction contract in detail; this research verifies the load-bearing *technical* claims against the installed dependency versions and records the corrections.

**The single most important finding — a correction to the approved UI-SPEC's FIX-01 resolution:** the UI-SPEC (§Auth+FIX-01 and Open Q1) proposes enabling a backend setting `ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND = True` and then re-POSTing login to resend. **That setting does NOT exist in `django-allauth==65.18.0`** (verified: `AttributeError`), and the dedicated headless resend endpoint (`POST /auth/email/verify/resend`) is **only wired when `EMAIL_VERIFICATION_BY_CODE_ENABLED` is True** — this project uses link-based verification (`EMAIL_VERIFICATION_BY_CODE_ENABLED == False`), so that endpoint returns **409 Conflict**. The *actual* resend mechanism for this project's link-based MANDATORY verification is already automatic: `EmailVerificationStage.handle()` calls `send_verification_email_at_login()` on **every** login POST by an unverified user (subject to allauth's internal send-cooldown). So **the resend is simply "re-call `allauthLogin(email, password)`" with NO backend settings change at all** — making FIX-01 (and the whole phase) a **pure-frontend change** that consumes existing endpoints. Do not add the non-existent flag; it would be a silent no-op that misleads future readers.

**Primary recommendation:** Follow the APPROVED 18-UI-SPEC verbatim for all visual/interaction decisions, with these verified technical corrections baked in: (1) FIX-01 resend = re-POST login, **no backend settings flag**, backend UNTOUCHED; (2) detection = `!res.ok && data.flows` contains an entry with `id === "verify_email"` (note: `data.flows` *always* also contains `login`/`signup` for an unauthenticated response, so match the `verify_email` id specifically, never "flows is non-empty"); (3) the verify glyph `MailOutline` does **not** export — use `MailOutlined` / `EmailOutlined` / `MarkEmailReadOutlined`; (4) light-variant tokens extend `tokens.ts` + branch inside `createAppTheme(direction, mode)` with `augmentation.d.ts` unchanged; (5) FOUC-safe mode read synchronously in a `useState` initializer.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Primary destination navigation (rail + mobile drawer) | Browser / Client (React + react-router `useLocation`/`useNavigate`) | — | Pure client routing over the existing route table; no server involvement |
| Global chrome (wordmark, LanguageToggle, NotificationBell, account menu) | Browser / Client | API (bell polls existing notifications endpoint — unchanged) | Chrome composes existing client state (`useAuthStore`, `useUserSettingsQuery`) |
| Theme mode (light/dark/system) selection + persistence | Browser / Client (`ThemeModeProvider`, `localStorage`, `matchMedia`) | — | Must style **pre-auth** screens where no session exists → client-only; a server field alone can't do it |
| Unverified-vs-wrong-creds detection (FIX-01) | API / Backend (allauth headless `POST /auth/login` response shape) | Browser / Client (parses `data.flows`) | The signal originates in allauth's login-stage machinery; the client only interprets it |
| Resend verification email (FIX-01) | API / Backend (allauth `EmailVerificationStage` auto-sends at login) | Browser / Client (re-POSTs login) | Sending is allauth's responsibility; client just re-triggers it — **no new endpoint, no settings change** |
| Email-verify landing `/verify-email/:key` | Browser / Client (new route + `POST /auth/email/verify {key}`) | API / Backend (existing allauth `VerifyEmailView`) | Closes a real gap — backend already emails the link; frontend had no route to consume it |
| 404 / protected-redirect / loaders chrome | Browser / Client (react-router) | — | Restyle only; routing behavior unchanged |

---

## Standard Stack

**Zero new npm dependency and zero new backend dependency this phase.** Everything is inherited and composed. `[VERIFIED: docker compose exec -T frontend node -e require(...).version, 2026-07-22]`

### Core (all inherited — no install)
| Library | Version (verified) | Purpose | Why standard here |
|---------|--------------------|---------|-------------------|
| `@mui/material` | **9.2.0** | AppBar, Drawer, ToggleButtonGroup, Alert, Menu, CircularProgress, ThemeProvider | The app's UI framework since Phase 13; re-platform off MUI is rejected (out of scope) |
| `@mui/icons-material` | **9.2.0** | Nav + chrome glyphs | Project idiom: "no emoji as icons"; verify each export name in-container before import |
| `react` | **19.2.7** | Component model | Inherited |
| `react-router` | **8.2.0** | Route table, `useLocation`/`useNavigate`, `Navigate`, catch-all `path="*"` | Inherited (note: import from `"react-router"`, not `react-router-dom`, per existing `AppBar.tsx`/`Router.tsx`) |
| `@emotion/react` + `@mui/stylis-plugin-rtl` | installed | RTL style cache (LTR/RTL emotion caches in `theme/emotionCache.ts`) | Inherited RTL engine — unchanged |
| `gsap` + `@gsap/react` | **3.15.0 / 2.1.2** | The `draw` heading-rule sweep only (shell has no count-up) | Already the sole sanctioned new v1.1 dep; no version change |
| `django-allauth[headless]` | **65.18.0** | Login / signup / email-verify headless endpoints | Installed; FIX-01 consumes existing endpoints — **no config change, no new endpoint** |

### Supporting (inherited)
| Asset | Purpose | When used |
|-------|---------|-----------|
| `frontend/src/theme/{index.ts,tokens.ts,augmentation.d.ts,emotionCache.ts}` | Theme factory + raw tokens + MUI module augmentation | D-03 extends `index.ts` + `tokens.ts`; `augmentation.d.ts` needs **no** change (same slot names) |
| `frontend/src/features/locale/LocaleProvider.tsx` | Single `ThemeProvider` + `<html dir/lang>` lockstep + `createAppTheme(direction)` `useMemo` | Becomes `createAppTheme(direction, resolvedMode)`; a sibling `ThemeModeProvider` supplies `resolvedMode` |
| `frontend/src/components/almanac/*` | `Masthead`, `Stamp`, motion helpers | `Masthead` heading treatment for auth/Settings/404/verify headings |
| `frontend/src/lib/api/allauthClient.ts` | `allauthLogin`/`allauthSignup` + CSRF priming | Extend `LoginResult` + add `allauthVerifyEmail(key)` helper (FIX-01) |
| `frontend/src/lib/api/useUserSettings.ts` | `useUserSettingsQuery` → `{locale, calendar_pref, default_currency, gamification_enabled, …}` | Gamification gate for the conditional Achievements rail item (no new field added) |
| i18n `frontend/src/i18n/locales/{en,fa}/{common,settings,auth}.json` | Nav labels (reuse) + new FIX-01/theme/404/verify keys (en/fa parity + ZWNJ) | Per the UI-SPEC Copywriting Contract |

### Alternatives Considered
| Instead of | Could Use | Tradeoff / Why rejected |
|------------|-----------|-------------------------|
| localStorage theme persistence | `UserSettings.theme_pref` server field | Server field can't style **pre-auth** login/signup/verify (no session); and it forces a backend migration in a UI-polish phase. localStorage satisfies D-03 fully. Cross-device sync deferred to v1.2. |
| Dedicated resend endpoint `POST /auth/email/verify/resend` | re-POST `/auth/login` | The dedicated endpoint returns **409** unless `EMAIL_VERIFICATION_BY_CODE_ENABLED=True` (this project is link-based). Re-POST login auto-resends. `[VERIFIED]` |
| Backend flag `ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND=True` | (nothing — remove it) | **Setting does not exist in 65.18.0** (`AttributeError`). A no-op if added. `[VERIFIED]` |

**Installation:** none. Verify before any code that a needed icon exports:
```bash
docker compose exec -T frontend sh -c 'cd /app/node_modules/@mui/icons-material && ls Dashboard.js ReceiptLong.js ... '
docker compose exec -T frontend npx tsc --noEmit   # after edits
```

**Icon export verification** `[VERIFIED: docker compose exec -T frontend, 2026-07-22]` — all present **except `MailOutline`**:

| Glyph | Exports? | Use |
|-------|----------|-----|
| `Dashboard`, `Home` | ✓ / ✓ | Dashboard rail row |
| `ReceiptLong` | ✓ | Transactions |
| `RequestQuote`, `Payments` | ✓ / ✓ | Cheques (pick one) |
| `EventRepeat` | ✓ | Recurring |
| `AccountBalance` | ✓ | Accounts |
| `Savings` | ✓ | Assets (already imported) |
| `Category` | ✓ | Categories |
| `Source`, `Paid` | ✓ / ✓ | Income sources (pick one) |
| `TrackChanges`, `Insights`, `EmojiEvents` | ✓ | Goals / Forecast / Achievements (already imported) |
| `AccountBalanceWallet` | ✓ | (already imported) |
| `Settings`, `Logout` | ✓ / ✓ | Account menu |
| `LightMode`, `DarkMode`, `SettingsBrightness` | ✓ | Theme toggle (Light/Dark/System) |
| **`MailOutline`** | **✗ MISSING** | **Use `MailOutlined` / `EmailOutlined` / `MarkEmailReadOutlined` instead** (all ✓) — verify glyph on the `/verify-email` landing |
| `Menu` | ✓ | Mobile hamburger |

---

## FIX-01 — Verified allauth 65.18.0 Behavior (the load-bearing findings)

> All claims below `[VERIFIED]` by reading the installed package source and app_settings inside the running backend container on 2026-07-22 (`docker compose exec -T backend`). Backend config confirmed at `backend/config/settings/base.py` lines 102–141.

### Current backend config (do NOT change for FIX-01)
`[VERIFIED: backend/config/settings/base.py:102-141]`
- `ACCOUNT_LOGIN_METHODS = {"email"}`
- `ACCOUNT_EMAIL_VERIFICATION = "mandatory"` — email must be verified before first login
- `ACCOUNT_RATE_LIMITS = {}` — keeps allauth's **secure-by-default** rate limits (see table below)
- `ACCOUNT_EMAIL_CONFIRMATION_EXPIRE_DAYS = 3`
- `HEADLESS_CLIENTS = ("browser",)` — session+CSRF client only
- `HEADLESS_FRONTEND_URLS["account_confirm_email"] = f"{FRONTEND_URL}/verify-email/{{key}}"` — **the backend already emails this link; the frontend has no route for it yet (the gap this phase closes).**
- `EMAIL_VERIFICATION_BY_CODE_ENABLED` = **False** `[VERIFIED via app_settings]` — this project uses **link-based** (key) verification, not code-based.

### (1) Detection: unverified-email vs wrong-credentials

`[VERIFIED: allauth/headless/base/response.py + allauth/account/stages.py + LoginStageKey]`

A `POST /_allauth/browser/v1/auth/login` for a user whose email is unverified under MANDATORY verification returns:
- **HTTP 401** (`BaseAuthenticationResponse`: any non-authenticated user → `HTTPStatus.UNAUTHORIZED`).
- `meta.is_authenticated: false`.
- `data.flows` array (populated whenever status ≠ 200) that **includes a pending entry `{ "id": "verify_email", "is_pending": true }`** — because `auth_status.get_pending_stage()` returns the `EmailVerificationStage` (`LoginStageKey.VERIFY_EMAIL.value == "verify_email"`, one of exactly `['login_by_code', 'verify_email', 'verify_phone']`).

**CRITICAL detail** `[VERIFIED: _get_flows() in response.py]`: for *any* unauthenticated response, `data.flows` **always also contains** `{"id": "login"}` and `{"id": "signup"}` (the base auth flows). So the FE must match the **`verify_email` id specifically** — never "flows array is non-empty."

**Wrong credentials** short-circuit at `LoginInput` validation (bad password → form error) → an `ErrorResponse` (**HTTP 400** with an `errors` array), **no `verify_email` flow, no pending stage**. `[CITED: allauth headless input-validation pattern — ErrorResponse/LoginInput]` (400-vs-401 for wrong creds is the documented allauth behavior; the robust detection rule below does not depend on the exact wrong-creds status code).

**Recommended detection rule (robust, version-tolerant):**
```
login not ok (res.ok === false OR meta.is_authenticated !== true)
  AND Array.isArray(data.flows)
  AND data.flows.some(f => f.id === "verify_email")
    → reason: "unverified-email"
else if not ok → reason: "invalid-credentials"
(network/parse failure → reason: "network")
```

### (2) Resend: re-POST login (NO backend change)

`[VERIFIED: allauth/account/stages.py EmailVerificationStage.handle()]`
```python
elif email_verification == EmailVerificationMethod.MANDATORY:
    if not has_verified_email(login.user, login.email):
        send_verification_email_at_login(self.request, login)   # ← sends on EVERY login POST
        response = get_adapter().respond_email_verification_sent(self.request, login.user)
```
So **re-calling `allauthLogin(email, password)` resends the verification email** for this project's link-based MANDATORY config. Nothing to enable.

- **`ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND` does NOT exist in 65.18.0** `[VERIFIED: AttributeError from app_settings]` — do not add it (silent no-op).
- The dedicated `POST /_allauth/browser/v1/auth/email/verify/resend` (`ResendEmailVerificationCodeView`) **returns 409 unless `EMAIL_VERIFICATION_BY_CODE_ENABLED`** `[VERIFIED: views.py]` — unusable here. Do not call it.
- **FE resend action** = re-invoke `allauthLogin(email, password)` (credentials already in `LoginPage` state) → toast `auth:resendSuccess` / `auth:resendError`; disable the button during the request. Governed by allauth's internal email-send cooldown + the `login` rate limit (below).

### (3) `/verify-email/:key` landing → existing endpoint

`[VERIFIED: allauth/headless/account/{urls.py,views.py,inputs.py}]`
- Route (unconditional, always registered): `POST /_allauth/browser/v1/auth/email/verify` → `VerifyEmailView`.
- Body: `{ "key": "<the key from the emailed URL>" }` (`VerifyEmailInput` has a `key` field).
- For link-based verification (`EMAIL_VERIFICATION_BY_CODE_ENABLED=False`), the view uses `input.verification.confirm(request)` (the `process` branch is code-only). Returns an `AuthenticationResponse`.
- **Add a helper** `allauthVerifyEmail(key)` in `allauthClient.ts` reusing the existing `postJson`/CSRF-cookie priming; the new public route `/verify-email/:key` (NOT `ProtectedRoute`-wrapped) POSTs it on mount, shows a `CircularProgress` (aria-labelled), then success (`auth:verifySuccess` + `turq` **Log in** CTA → `/login`) or failure (`auth:verifyError` + resend/back affordance).
- Optional: a **GET** variant exists (`x-email-verification-key` header) to inspect the key without consuming it — not required; POST-on-mount is sufficient.

### allauth rate limits in force (secure defaults — `ACCOUNT_RATE_LIMITS={}`)
`[VERIFIED: account app_settings.RATE_LIMITS]`

| Action | Limit | FIX-01 relevance |
|--------|-------|------------------|
| `login` | `30/m/ip` | Governs re-POST-login resend clicks — generous |
| `login_failed` | `10/m/ip, 5/300s/key` | Wrong-password attempts (an unverified-but-correct-password login is a *pending stage*, not a failure) |
| `confirm_email` | `1/180s/key` | Caps verification-link confirmations per key (~3 min) |
| `signup` | `20/m/ip` | Signup screen |

**Implication:** the FIX-01 Resend button should disable during the request (UI-SPEC already requires this) and rely on allauth's own send-cooldown; no custom throttle needed. Do not disable/relax any rate limit.

---

## Architecture Patterns

### System Architecture Diagram (shell data-flow)

```
                         ┌─────────────────────────────────────────────┐
   OS prefers-color ────▶│ ThemeModeProvider (NEW)                      │
   localStorage[theme-mode]│  mode: light|dark|system (useState init:   │
   matchMedia listener ──▶│   read localStorage/matchMedia SYNC → no FOUC)│
                         │  → resolvedMode: light|dark                  │
                         └───────────────┬─────────────────────────────┘
                                         │ resolvedMode
                         ┌───────────────▼─────────────────────────────┐
   locale (fa|en) ──────▶│ LocaleProvider                              │
   → direction (rtl|ltr) │  useMemo(createAppTheme(direction,resolvedMode))│
                         │  <html dir/lang> lockstep effect            │
                         │  emotion cache: rtl|ltr                     │
                         └───────────────┬─────────────────────────────┘
                                         │ single ThemeProvider (NOT a parallel tree)
        ┌────────────────────────────────┼────────────────────────────────┐
        ▼                                ▼                                ▼
┌──────────────┐   ┌──────────────────────────────┐   ┌────────────────────────┐
│ AppBar (top) │   │ Nav shell (NEW)              │   │ Routes                 │
│ wordmark·    │   │  ≥md: Drawer variant=        │   │  /login  → FIX-01       │
│ LangToggle·  │   │       "permanent" (logical   │   │  /signup → re-skin      │
│ Bell·account │   │       start anchor)          │   │  /verify-email/:key NEW │
│ menu(Settings│   │  <md: Drawer variant=        │   │  *  → NotFoundPage NEW   │
│ ·SignOut)·   │◀──│       "temporary" (hamburger)│   │  (existing protected    │
│ <md hamburger│   │  active row = useLocation    │   │   screens: chrome only) │
└──────────────┘   │  path-prefix → "lit" gold    │   └────────────────────────┘
                   │  Achievements row gated on   │
                   │  gamification_enabled        │
                   └──────────────────────────────┘

FIX-01 auth flow:
 LoginPage.onSubmit ─▶ allauthLogin(email,pw) ─▶ POST /_allauth/browser/v1/auth/login
   res 401 + data.flows[].id=="verify_email"  ─▶ reason:"unverified-email"
        └▶ warning Alert + inline "Resend" ─▶ re-call allauthLogin (auto-resends)
   res 400 / errors                          ─▶ reason:"invalid-credentials" (garnet Alert)
   res 200 + is_authenticated                ─▶ POST /api/auth/token/ (existing JWT bridge)
 VerifyEmailPage(mount) ─▶ allauthVerifyEmail(key) ─▶ POST /_allauth/browser/v1/auth/email/verify {key}
```

### Recommended structure (delta over the shipped tree)
```
frontend/src/
├── app/
│   ├── AppBar.tsx            # SLIM DOWN: keep wordmark+LangToggle+Bell+account menu; drop dropdown destination list
│   ├── NavRail.tsx           # NEW: permanent (≥md) + temporary (<md) Drawer, destination list, active-lit, RTL logical-start
│   └── Router.tsx            # + /verify-email/:key, + path="*" NotFoundPage; existing routes unchanged
├── theme/
│   ├── tokens.ts             # + light "ivory paper" token group (paperIvory, parchment, lapisMuted, goldInk, growDeep, garnetDeep, leafLight)
│   └── index.ts              # createAppTheme(direction, mode) — branch const p = mode==="light" ? lightTokens : darkTokens
├── features/
│   ├── locale/LocaleProvider.tsx  # useMemo(createAppTheme(direction, resolvedMode))
│   ├── theme/                     # NEW: ThemeModeProvider.tsx + useThemeMode + ThemeModeToggle (ToggleButtonGroup)
│   ├── auth-shell/
│   │   ├── LoginPage.tsx     # FIX-01: reason branching + warning Alert + inline Resend
│   │   └── VerifyEmailPage.tsx    # NEW public route
│   └── settings/SettingsPage.tsx  # + "Theme" Paper section (client-state, OUTSIDE the RHF form)
├── lib/api/allauthClient.ts  # extend LoginResult; add allauthVerifyEmail(key)
└── components/NotFoundPage.tsx    # NEW almanac 404
```

### Pattern 1: Responsive nav — one permanent + one temporary Drawer
**What:** MUI's canonical responsive-drawer pattern — render **two** `Drawer`s in a `<nav>` box, toggled by `display` breakpoints, sharing one destination-list child.
**When:** the D-01 rail (≥md permanent) + mobile hamburger (<md temporary).
```tsx
// Source: MUI Drawer "Responsive drawer" pattern — https://mui.com/material-ui/react-drawer/#responsive-drawer
// RTL: anchor follows theme.direction; never hardcode left/right.
const RAIL_W = 240;
<Box component="nav" aria-label={t("common:primaryNavLabel")} sx={{ width: { md: RAIL_W }, flexShrink: { md: 0 } }}>
  {/* mobile: temporary, opened by the AppBar hamburger */}
  <Drawer
    variant="temporary" open={mobileOpen} onClose={closeMobile}
    anchor={theme.direction === "rtl" ? "right" : "left"}
    ModalProps={{ keepMounted: true }}
    sx={{ display: { xs: "block", md: "none" }, "& .MuiDrawer-paper": { width: RAIL_W } }}
  >
    <NavList onNavigate={closeMobile} />
  </Drawer>
  {/* desktop: permanent rail */}
  <Drawer
    variant="permanent" open
    anchor={theme.direction === "rtl" ? "right" : "left"}
    sx={{ display: { xs: "none", md: "block" }, "& .MuiDrawer-paper": { width: RAIL_W, boxSizing: "border-box" } }}
  >
    <Toolbar />  {/* spacer so the rail starts below the fixed AppBar */}
    <NavList />
  </Drawer>
</Box>
```
Active-row "lit" state (illuminated-manuscript margin):
```tsx
// active = useLocation().pathname path-prefix match; ONE gold identity use in the nav.
const active = pathname === to || (to !== "/" && pathname.startsWith(to));
<ListItemButton
  selected={active}
  aria-current={active ? "page" : undefined}
  onClick={() => { navigate(to); onNavigate?.(); }}
  sx={{
    minHeight: 44,
    borderInlineStart: active ? "3px solid" : "3px solid transparent", // logical, RTL-safe
    borderInlineStartColor: active ? "gold.main" : "transparent",
    bgcolor: active ? "action.selected" : "transparent",
    "& .MuiListItemIcon-root": { color: active ? "gold.main" : "text.secondary", minWidth: 40 },
    "& .MuiListItemText-primary": { fontWeight: active ? 600 : 400, color: active ? "text.primary" : "text.secondary" },
  }}
>
```

### Pattern 2: `createAppTheme(direction, mode)` — one factory, two palettes
**What:** add a `mode` param, branch the token set, set `palette.mode` so MUI computes correct contrast for un-themed slots. Same slot **names** → `augmentation.d.ts` unchanged; primitives re-skin for free.
```tsx
// theme/index.ts
export function createAppTheme(direction: "ltr"|"rtl", mode: "light"|"dark" = "dark") {
  const p = mode === "light" ? lightTokens : darkTokens; // { ink, panel, gold, goldDeep, garnet, turq, grow, ivoryText, muted, faint, leaf }
  return createTheme({
    direction,
    palette: {
      mode,                                   // "light" | "dark" — drives MUI's auto-contrast
      primary:   { main: p.turq,  contrastText: p.onTurq },
      background:{ default: p.ground, paper: p.surface },
      text:      { primary: p.textPrimary, secondary: p.textSecondary, disabled: p.textDisabled },
      error:     { main: p.garnet, contrastText: p.onGarnet },
      gold: { main: p.gold, dark: p.goldDeep, contrastText: p.onGold },
      turq: { main: p.turq, contrastText: p.onTurq },
      grow: { main: p.grow, contrastText: p.onGrow },
      leaf: { main: p.leaf },
    },
    typography: {/* unchanged — five variants inherited */},
    shape: { borderRadius: 3 },
    components: {/* unchanged — MuiPaper/leaf hairline etc. read palette slots */},
  });
}
```

### Pattern 3: FOUC-safe `ThemeModeProvider`
**What:** read persisted mode + `matchMedia` synchronously in the initial `useState`, before first paint; keep a `matchMedia` change listener live for "system".
```tsx
// features/theme/ThemeModeProvider.tsx
type Mode = "light"|"dark"|"system";
const read = (): Mode => (localStorage.getItem("theme-mode") as Mode) ?? "system";
const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
export function ThemeModeProvider({ children }) {
  const [mode, setMode] = useState<Mode>(read);              // SYNC first render → no flash
  const [sysDark, setSysDark] = useState<boolean>(systemDark);
  useEffect(() => {
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setSysDark(mql.matches);
    mql.addEventListener("change", on); return () => mql.removeEventListener("change", on);
  }, []);
  const resolvedMode: "light"|"dark" = mode === "system" ? (sysDark ? "dark" : "light") : mode;
  const set = (m: Mode) => { setMode(m); localStorage.setItem("theme-mode", m); };
  // provide { mode, resolvedMode, setMode: set }; LocaleProvider reads resolvedMode into createAppTheme
}
```
First-load default: **dark** if OS is dark or unset (dark is the identity default); light only when OS explicitly prefers light and no stored choice.

### Pattern 4: FIX-01 `LoginResult` extension
```ts
// lib/api/allauthClient.ts
export type LoginResult =
  | { ok: true }
  | { ok: false; reason: "unverified-email" | "invalid-credentials" | "network" };

export async function allauthLogin(email: string, password: string): Promise<LoginResult> {
  try {
    const res = await postJson("/auth/login", { email, password });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.meta?.is_authenticated === true) return { ok: true };
    const flows: Array<{ id?: string }> = Array.isArray(data?.data?.flows) ? data.data.flows : [];
    if (flows.some((f) => f.id === "verify_email")) return { ok: false, reason: "unverified-email" };
    return { ok: false, reason: "invalid-credentials" };
  } catch { return { ok: false, reason: "network" }; }
}

export async function allauthVerifyEmail(key: string): Promise<{ ok: boolean }> {
  try { const res = await postJson("/auth/email/verify", { key }); return { ok: res.ok }; }
  catch { return { ok: false }; }
}
```
Note the allauth JSON envelope: fields live under `data.*` (`data.flows`, `data.methods`) and `meta.is_authenticated` — the existing client already reads `data.meta.is_authenticated`; confirm the `flows` nesting (`data.data.flows` vs `data.flows`) against a live response during implementation (see Open Q1).

### Anti-Patterns to Avoid
- **Two theme trees / a second `ThemeProvider`.** D-03 is explicit: one `createTheme` call, one provider. Branch tokens inside the factory.
- **`data.flows.length > 0` as the unverified signal.** `login`/`signup` flows are always present for unauthenticated responses — match `id === "verify_email"`.
- **Adding `ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND`.** Non-existent in 65.18.0; silent no-op.
- **Hardcoded `left`/`right` on the rail/drawer/active-bar.** Use `anchor={direction==='rtl'?'right':'left'}` and `borderInlineStart`. RTL parity is a hard gate.
- **Theme toggle inside the Settings RHF form.** It is immediate-apply client state (like `LanguageToggle`) — must not trip the form's dirty/Save gate.
- **Gold as the nav/CTA color.** Gold is identity-only: active-lit indicator + Masthead rule sweep. CTAs stay `turq` contained.
- **Reading theme mode in `useEffect` (post-paint).** Causes a dark↔light flash on reload; read in the `useState` initializer.

---

## Don't Hand-Roll

| Problem | Don't build | Use instead | Why |
|---------|-------------|-------------|-----|
| Responsive rail/drawer | Custom slide-out + backdrop + focus trap | MUI `Drawer` (`permanent` + `temporary`) | Focus trap, Esc-close, backdrop, scroll-lock, RTL anchoring all handled |
| Light/dark contrast for un-themed slots | Manually recolor every MUI component | `palette.mode: "light"` | MUI auto-computes text/divider/action contrast per mode |
| Resend verification email | New backend endpoint / custom mailer | Re-POST `/auth/login` (allauth auto-sends at login) | allauth owns sending + cooldown + templating |
| Email-link confirmation | Custom token table/verify view | `POST /auth/email/verify {key}` | Endpoint already exists; backend already emails the link |
| Unverified-vs-wrong-creds signal | Parse error strings | `data.flows[].id === "verify_email"` (401) vs 400/errors | allauth's documented stage/flow machinery |
| System-theme following | Custom media polling | `matchMedia("(prefers-color-scheme: dark)")` + `change` listener | Native, event-driven |
| Active-route highlight | Manual string compares scattered per item | `useLocation()` + path-prefix helper | react-router is the source of truth |
| RTL style flipping | Hand-written mirror CSS | `@mui/stylis-plugin-rtl` (already wired) + logical props | Inherited engine; logical props need no plugin help |

**Key insight:** the whole shell is composition of shipped primitives + framework affordances. The *only* net-new logic is FIX-01's three-way `reason` branch and the theme-mode state machine — everything else is wiring.

---

## Common Pitfalls

### Pitfall 1: Treating a non-empty `flows` array as "unverified"
**What goes wrong:** every unauthenticated login response carries `login`/`signup` flows, so "flows present" is always true → wrong-credentials misclassified as unverified.
**Why:** `_get_flows()` seeds base flows before appending the pending stage.
**Avoid:** match `f.id === "verify_email"` specifically. **Warning sign:** wrong password shows the "verify your email" Alert.

### Pitfall 2: Adding the non-existent resend setting / calling the code-only resend endpoint
**What goes wrong:** `ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND=True` does nothing; `POST /auth/email/verify/resend` 409s.
**Why:** the setting isn't in 65.18.0; the endpoint requires `EMAIL_VERIFICATION_BY_CODE_ENABLED`.
**Avoid:** resend = re-call `allauthLogin`. **Warning sign:** resend button "succeeds" but no email; or 409 in the network tab.

### Pitfall 3: Theme-flash (FOUC) on reload
**What goes wrong:** app paints dark, then jumps to light (or vice-versa).
**Why:** mode read in `useEffect` after first paint.
**Avoid:** synchronous `useState(read)` initializer (localStorage + `matchMedia`). **Warning sign:** a visible flash on hard-refresh in light mode.

### Pitfall 4: RTL mirroring of the rail / active indicator
**What goes wrong:** rail stays on the left in Persian; active bar on the wrong edge.
**Why:** hardcoded `left`/`borderLeft`.
**Avoid:** `anchor` from `theme.direction`; `borderInlineStart`, `insetInlineStart`, `ms`/`me`. **Warning sign:** rail overlaps content in RTL, or hamburger drawer slides from the wrong side.

### Pitfall 5: Light-variant contrast regressions (WCAG-AA)
**What goes wrong:** gold/turq/muted text that passed on dark `ink` fails on ivory.
**Why:** naive inversion; identical hexes on a light ground.
**Avoid:** use the derived light-ink deltas (§Light table); every *essential* text value ≥ 4.5:1 on its ground; keep `muted`/`faint` for non-essential only. UIQA-01 re-verifies both themes. **Warning sign:** `/gsd-ui-review` contrast failures on ivory surfaces.

### Pitfall 6: Reduced-motion on rail/drawer/theme-swap
**What goes wrong:** GSAP or long CSS transitions ignore `prefers-reduced-motion`.
**Why:** the shell should carry near-zero motion.
**Avoid:** MUI Drawer/hover transitions only (150–300ms); the inherited `draw` guard renders final-state; theme swap is instant under reduced-motion. **Warning sign:** animation persists with reduced-motion on.

### Pitfall 7: Theme toggle trips the Settings Save/dirty gate
**What goes wrong:** selecting a theme marks the form dirty / requires Save.
**Why:** wiring the toggle into the RHF form.
**Avoid:** the "Theme" section binds to `useThemeMode` client state, applies immediately (like `LanguageToggle`), outside RHF. **Warning sign:** an unsaved-changes prompt after changing theme.

### Pitfall 8: ZWNJ / Persian-digit parity on new shell copy
**What goes wrong:** new keys (nav aria, FIX-01, theme, 404, verify) drift between en/fa or lose the ZWNJ half-space.
**Avoid:** add keys in both `en`/`fa` with ZWNJ preserved (`«ارسال دوباره ایمیل تأیید»` etc. per the UI-SPEC Copywriting Contract); node-verify key parity. **Warning sign:** missing-key fallbacks or broken Persian word joins.

### Pitfall 9: `import.meta.env.DEV` gallery / catch-all ordering
**What goes wrong:** a `path="*"` catch-all placed before real routes swallows them; or the DEV gallery leaks to prod.
**Avoid:** put `path="*"` last; keep the existing `import.meta.env.DEV && AlmanacGallery` guard. **Warning sign:** every route renders 404, or the gallery chunk appears in a prod bundle grep.

---

## Light "Ivory Paper" Variant — Token Deltas (D-03)

Source of hexes: 18-UI-SPEC §Color (APPROVED). Add a light token group to `tokens.ts`; branch in `createAppTheme`. `augmentation.d.ts` unchanged. Every *essential* value AA-verified in the UI-SPEC; **UIQA-01 re-verifies both themes at build/audit time.**

| Role → MUI slot | Dark | Light "ivory paper" | AA target |
|-----------------|------|---------------------|-----------|
| `background.default` | `#0C1330` | `#F4EEDD` (warm ivory, never pure white) | ground |
| `background.paper` | `#111A3D` | `#EAE3CF` (parchment — rail/AppBar/drawer/cards) | ground |
| `text.primary` | `#F2ECD8` | `#0C1330` (lapis ink) | ~15:1 ✅ |
| `text.secondary` | `#9AA4C6` | `#4C5680` | ~6:1 ✅ (non-essential) |
| `text.disabled` | `#5C6690` | `#7E87A6` | decorative |
| `gold.main` (ink) | `#E3C06A` | `#7A5A1C` (deep antique-gold ink) | 4.96 parchment / 5.48 ivory ✅ — *UIQA-01 corrected from `#9A7327` (was 3.37/3.73, FAIL)* |
| `gold.dark` / rule graphic | `#C99B3F` | `#63481A` (rule graphic may use `#C99B3F`) | graphic (6.63 parchment) — *UIQA-01: darkened from `#7E5E1F` to stay darker than gold.main* |
| `turq` fill / as-text | `#48C4B0` | fill `#48C4B0`; as Link text `#1F6F62` (light-mode MuiLink override) | fill ink-on-turq 8.51 ✅ / text ink 5.16 ivory / 4.67 parchment ✅ — *UIQA-01 BLOCKER: `#2E8577` was 3.82/3.46 & the fill as text = 1.85 (illegible); `#1F6F62` is AA-safe* |
| `grow` | `#C9D18A` | `#5C6626` (deep olive) | 4.84 parchment / 5.36 ivory ✅ — *UIQA-01 corrected from `#6E7A2E` (was 3.65/4.04, FAIL)* |
| `error.main` (garnet) | `#D06D63` | `#A63E36`; `contrastText` = ivory | text 4.87 parchment / 5.39 ivory ✅; fill 5.39 ✅ — *UIQA-01 corrected from `#B24A41` (was 4.15 on parchment, FAIL)* |
| `leaf` hairline | `rgba(227,192,106,.22)` | `rgba(154,115,39,.32)` | border |

**Verification step (build-time, before UIQA-01):** compute each essential pair's ratio (e.g. a tiny node script or an online checker) and assert ≥ 4.5:1; the UI-SPEC already asserts these — re-confirm after implementation since hexes are transcribed by hand.

---

## UIQA-01 Audit Architecture

The audit surface **doubles** vs prior phases (second theme). Matrix:

**{dark, light} × {LTR, RTL} × {motion, reduced-motion}, all at WCAG-AA** — 8 render configurations per screen, contrast checked on the light variant's new surfaces especially.

Structure for `/gsd-ui-review`:
1. **Chrome surfaces (new/changed):** AppBar, nav rail (≥md) + mobile drawer (<md), account menu, Settings incl. the new Theme section, LoginPage (both `reason` states + Resend), SignupPage, VerifyEmailPage (verifying/success/failure), NotFoundPage, protected-redirect + loaders.
2. **Every prior screen (chrome now re-skinned + light variant new):** Dashboard/front page, Transactions, Cheques, Recurring, Accounts, Assets, Categories, Income sources, Goals, Spend forecast, Achievements — each re-audited in **light** (dark was audited in 13–17).
3. **Per config assert:** RTL logical-start rail + mirrored chrome; 44×44 targets; active-lit gold correct; AA contrast (esp. gold-ink `#7A5A1C`, garnet `#A63E36`, grow `#5C6626`, link-ink `#1F6F62` on ivory/parchment — UIQA-01-corrected); reduced-motion → final-state; Persian digits/ZWNJ intact; no gold-as-CTA/nav.
4. **Drive the audit-fix loop** (Claude's discretion per CONTEXT.md) until clean.

---

## UAT-01 / UIQA-02 Architecture (milestone close-out)

ONE consolidated **EN + FA/RTL real-browser human UAT** that **absorbs** every open visual human-UAT item rather than re-opening per screen (D-04). Absorption checklist:

| Source | Item | Absorbed into |
|--------|------|---------------|
| Phase 13 | `/dev/almanac` visual pass (+ note OPS-01 live rotation is D-05, NOT a UI gate) | consolidated pass, both themes |
| Phase 14 | `/dev/almanac` visual pass | consolidated pass |
| Phase 15 | front-page visual pass | consolidated pass |
| Phase 16 | forward-looking (Goals/Forecast/Achievements) visual pass | consolidated pass |
| Phase 17 | 7 ledger screens visual pass | consolidated pass |
| v1.0 P2 | Phase 2 RTL/Jalali visual pass | consolidated pass |
| v1.0 P10 | Phase 10 CSV ZIP in Excel (Persian/BOM + dual dates) | consolidated pass (functional item — verify export opens correctly) |
| v1.0 P11 | Phase 11 live prediction beat + /goals & /spend-forecast browser pass | consolidated pass |
| v1.0 P12 | Phase 12 live reconcile beat + idempotency + /achievements + opt-out browser pass | consolidated pass |

Human-only (jsdom can't assert): pixel fidelity, RTL mirroring, reduced-motion behavior, Persian tabular numerals, real email round-trip for FIX-01. Structure the UAT doc as a checklist over both themes (`theme-mode` toggle) × both locales (`LanguageToggle`), plus the FIX-01 live email round-trip (unverified login → warning Alert → Resend → click emailed link → `/verify-email/:key` → success → login).

---

## Runtime State Inventory

> Phase 18 is a re-skin + one login-fix; there is **no rename/refactor/migration of stored identifiers**. Categories checked explicitly:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | **None** — no DB key/collection/user_id renamed. FIX-01 adds no model/field; theme mode is localStorage-only (no `theme_pref` field). `[VERIFIED: no migration; base.py unchanged for FIX-01]` | none |
| Live service config | **None** — no allauth setting changes (resend is automatic; `SUPPORTS_RESEND` not added). `HEADLESS_FRONTEND_URLS.account_confirm_email` already points at `/verify-email/{key}` — the phase closes the FE gap, no backend edit. | none (verify FE route matches existing backend URL) |
| OS-registered state | **None** — no Task Scheduler / systemd / pm2 changes. | none |
| Secrets / env vars | **None** — no new secret. `FRONTEND_URL` env already drives the verify link. | none |
| Build artifacts | **New client-side localStorage key** `theme-mode` (`light|dark|system`) — additive, no cleanup of `locale` key. No egg-info/compiled artifacts affected. | none |

**Net:** Phase 18 is **pure-frontend** at runtime (backend config and data layer untouched), which simplifies the plan and de-risks the milestone close.

---

## Environment Availability

| Dependency | Required by | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `@mui/material` | rail/drawer/toggle/alert chrome | ✓ | 9.2.0 | — |
| `@mui/icons-material` | nav + chrome glyphs | ✓ | 9.2.0 | `MailOutline` missing → `MailOutlined`/`EmailOutlined`/`MarkEmailReadOutlined` |
| `react` / `react-router` | components / routing | ✓ / ✓ | 19.2.7 / 8.2.0 | — |
| `django-allauth[headless]` | FIX-01 endpoints | ✓ | 65.18.0 | — (consume existing endpoints; no config change) |
| `vitest` | unit/component tests | ✓ | 4.1.10 | — |
| Docker toolchain (`docker compose exec -T frontend|backend`) | all verification/builds | ✓ | — | — |
| Real SMTP / email inbox (FIX-01 live round-trip) | UAT only | Human/UAT | — | Dev email backend logs the link; UAT uses a real inbox |

**Blocking with no fallback:** none. **With fallback:** the verify glyph (use an existing `*Outlined` export).

---

## Validation Architecture

> `workflow.nyquist_validation: true` in `.planning/config.json` → this section is included.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | **Vitest 4.1.10** + React Testing Library (jsdom) — co-located `*.test.tsx` |
| Config file | frontend Vite/Vitest config + `src/test/setup.ts` (existing) |
| Quick run command | `docker compose exec -T frontend npx vitest run <path>` |
| Full suite command | `docker compose exec -T frontend npx vitest run` then `docker compose exec -T frontend npx tsc --noEmit` |
| Type gate | `docker compose exec -T frontend npx tsc --noEmit` (module augmentation + variant types) |
| Build gate | `docker compose exec -T frontend npx vite build` (prod bundle; DEV gallery tree-shaken) |
| Backend | **No backend test needed for FIX-01** (no backend change); allauth's own behavior is covered upstream |

### Phase Requirements → Test Map
| Req | Behavior | Type | Automated command | File exists? |
|-----|----------|------|-------------------|-------------|
| FIX-01 | `allauthLogin` returns `reason:"unverified-email"` when response has `data.flows[].id==="verify_email"` | unit | `vitest run src/lib/api/allauthClient.test.ts` | ❌ Wave 0 (extend) |
| FIX-01 | `allauthLogin` returns `reason:"invalid-credentials"` on 400/errors (no verify_email flow) | unit | same | ❌ Wave 0 |
| FIX-01 | `LoginPage` shows warning Alert + Resend on `unverified-email`; garnet error on `invalid-credentials` | component | `vitest run src/features/auth-shell/LoginPage.test.tsx` | ⚠ exists — extend |
| FIX-01 | Resend re-calls `allauthLogin`; success/error toast; button disabled in-flight | component | same | ❌ Wave 0 |
| FIX-01 | `VerifyEmailPage` POSTs `/auth/email/verify {key}` on mount; success/failure states | component | `vitest run src/features/auth-shell/VerifyEmailPage.test.tsx` | ❌ Wave 0 |
| UISC-04 | Nav rail renders destination list; active row `aria-current="page"`; Achievements hidden when `gamification_enabled===false` | component | `vitest run src/app/NavRail.test.tsx` | ❌ Wave 0 |
| UISC-04 | AppBar keeps wordmark/LangToggle/Bell/account menu; hamburger toggles mobile drawer | component | `vitest run src/app/AppBar.test.tsx` | ⚠ exists — update (nav order asserts change) |
| UISC-04 | `createAppTheme("ltr","light")` yields `palette.mode==="light"` + light ground/paper/text hexes | unit | `vitest run src/theme/theme.test.ts` | ⚠ exists — extend |
| UISC-04 | `ThemeModeProvider` resolves system→concrete; persists to `localStorage["theme-mode"]`; no post-mount flip | unit/component | `vitest run src/features/theme/ThemeModeProvider.test.tsx` | ❌ Wave 0 |
| UISC-04 | Router renders `NotFoundPage` on unknown path; `/verify-email/:key` is public | component | `vitest run src/app/Router.test.tsx` | ⚠ exists — extend |
| UISC-04 | Settings "Theme" section applies immediately, does NOT dirty the RHF form | component | `vitest run src/features/settings/SettingsPage.test.tsx` | ⚠ exists — extend |
| UIQA-01 | (visual audit — human/tooling) | manual | `/gsd-ui-review` two-theme matrix | n/a |
| UIQA-02 / UAT-01 | (real-browser EN+FA/RTL consolidated pass) | manual | HUMAN-UAT checklist | n/a |

### Sampling rate
- **Per task commit:** `docker compose exec -T frontend npx vitest run <changed test>` + `tsc --noEmit`.
- **Per wave merge:** full `vitest run` + `tsc --noEmit` (+ `vite build` for the shell/theme waves).
- **Phase gate:** full suite green + zero new dep (`git diff --exit-code frontend/package.json`) before `/gsd-verify-work`; then UIQA-01 audit, then the consolidated UAT.

### Wave 0 gaps
- [ ] `src/lib/api/allauthClient.test.ts` — extend for the three `reason` branches + `allauthVerifyEmail`.
- [ ] `src/app/NavRail.test.tsx` — new (rail render, active-lit, conditional Achievements, RTL anchor).
- [ ] `src/features/theme/ThemeModeProvider.test.tsx` — new (system resolution, persistence, no-flip).
- [ ] `src/features/auth-shell/VerifyEmailPage.test.tsx` — new.
- [ ] `src/components/NotFoundPage.test.tsx` — new.
- [ ] Extend existing: `AppBar.test.tsx`, `Router.test.tsx`, `SettingsPage.test.tsx`, `LoginPage.test.tsx`, `theme.test.ts`.
- [ ] Framework install: none (Vitest present).

---

## Security Domain

> `security_enforcement` not explicitly set in config → treated as enabled. Scope is narrow: the FIX-01 auth surface. The rest of the phase is presentational.

### Applicable ASVS categories
| Category | Applies | Standard control (already in place) |
|----------|---------|-------------------------------------|
| V2 Authentication | yes | allauth headless session+CSRF; JWT bridge (`/api/auth/token/`); MANDATORY email verification. FIX-01 adds only a clearer *message*, no auth weakening. |
| V3 Session Management | yes | SimpleJWT (15-min access / 14-day rotating refresh, blacklist-after-rotation); httpOnly refresh cookie. Unchanged. |
| V4 Access Control | yes | `/verify-email/:key` is public by design (pre-auth); all data routes stay `ProtectedRoute` + owner-scoped backend. |
| V5 Input Validation | yes | allauth validates `key`/credentials server-side; FE passes through. |
| V6 Cryptography | n/a-ish | Verification keys are allauth-managed (never hand-rolled). |
| V11 Rate limiting / anti-automation | yes | allauth secure defaults kept (`ACCOUNT_RATE_LIMITS={}`): `login 30/m/ip`, `login_failed 10/m/ip,5/300s/key`, `confirm_email 1/180s/key`, `signup 20/m/ip`. Do NOT relax. |

### Known threat patterns for this stack
| Pattern | STRIDE | Standard mitigation (status) |
|---------|--------|------------------------------|
| **Account enumeration via the unverified message** | Information disclosure | The "verify your email" Alert only appears **after correct credentials** for that email (unverified path requires a valid password → pending stage). Wrong password → generic error. So the message does not leak *existence* to an attacker without the password. Keep wrong-creds generic (existing behavior). |
| Resend abuse / mail bombing | DoS | Resend re-POSTs login → governed by `login` rate limit + allauth's internal email send-cooldown; button disabled in-flight. No custom endpoint that bypasses limits. |
| CSRF on auth POSTs | Tampering | Existing `ensureCsrfCookie()` priming + `X-CSRFToken` header on every `/_allauth/browser/v1/*` POST (allauth `browser_view` is not csrf-exempt). Reuse for `allauthVerifyEmail`. |
| Verify-link replay / expiry | Tampering | allauth keys expire (`ACCOUNT_EMAIL_CONFIRMATION_EXPIRE_DAYS=3`) and are single-use; failure → `auth:verifyError` state. |
| Theme mode as an injection vector | Tampering | `theme-mode` localStorage value is validated against the `light|dark|system` union before use; never interpolated into markup. |

**No new attack surface** beyond restyling: no new endpoint, no new backend config, no relaxed limit.

---

## State of the Art

| Old approach | Current approach | When changed | Impact |
|--------------|------------------|--------------|--------|
| allauth `ACCOUNT_*` boolean-flag settings for verification resend | Automatic resend at login + code-based resend endpoint gated on `EMAIL_VERIFICATION_BY_CODE_ENABLED` | allauth 65.x headless flow model | The UI-SPEC's assumed `SUPPORTS_RESEND` flag is obsolete/non-existent; re-POST login is the link-based path |
| Dropdown `Menu`-in-AppBar navigation | Persistent responsive `Drawer` rail + mobile temporary drawer | This phase (D-01) | Standard MUI app-shell layout |
| Single dark theme | `palette.mode`-switched dark/light from one factory | This phase (D-03) | MUI's first-class two-mode pattern; no parallel provider |

**Deprecated/outdated in this context:**
- `ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND` — not a real 65.18.0 setting.
- Importing from `react-router-dom` — this project imports from `react-router` (v7/8 unified package).

---

## Assumptions Log

| # | Claim | Section | Risk if wrong |
|---|-------|---------|---------------|
| A1 | Wrong-credentials login returns HTTP 400 with an `errors` array (no `verify_email` flow) — inferred from allauth's `ErrorResponse`/`LoginInput` pattern, not observed live this session | FIX-01 §(1) | LOW — the recommended detection rule keys off the *presence* of the `verify_email` flow, so it classifies correctly even if wrong-creds returns a different non-401 status |
| A2 | The allauth JSON envelope nests flows at `data.flows` (login response) — the existing client reads `data.meta.is_authenticated`; exact nesting for `flows` (`data.flows` vs `data.data.flows`) should be confirmed against one live response | Pattern 4 | LOW — a one-line path fix during implementation; both nestings are easy to probe in the network tab / a quick curl |
| A3 | Light-variant hexes (transcribed from the UI-SPEC) all meet AA ≥ 4.5:1 on their grounds | §Light table | LOW-MED — UIQA-01 re-verifies; a failing pair is a small hex nudge, contained to `tokens.ts` |
| A4 | Re-POST login within allauth's send-cooldown silently skips the email without erroring (so rapid Resend clicks are safe) | FIX-01 §(2) | LOW — button is disabled in-flight regardless; worst case is a user-visible "sent" toast with no new email inside the cooldown |

*(These are the only unverified items; every other FIX-01/stack claim is `[VERIFIED]` in-container.)*

---

## Open Questions

1. **allauth login-response `flows` nesting (`data.flows` vs `data.data.flows`).**
   - Known: the response has `meta.is_authenticated` and a `data`/`flows` structure; status 401 for unauthenticated; `verify_email` is the pending-stage id.
   - Unclear: exact JSON path of the `flows` array in the outer envelope.
   - Recommendation: during implementation, `curl`/network-tab one unverified-login response and confirm the path; the helper's `Array.isArray(data?.data?.flows)` guard makes this a trivial adjustment. (Non-blocking.)

2. **Rail item grouping labels (Overview / Ledger / Forward-looking).** UI-SPEC Open Q3 recommends hairline `leaf` dividers, optional `microLabel` eyebrows. Recommendation: hairline dividers only (keep the rail quiet); executor's small call.

3. **App wordmark treatment in the AppBar** (serif `sectionHeading` vs compact `microLabel` lockup). UI-SPEC Open Q4 recommends serif `sectionHeading` at the logical start. Executor's call within the type ramp.

4. **`theme_pref` server field — confirmed deferred.** localStorage-only satisfies D-03 (required for pre-auth screens); do NOT add a `UserSettings.theme_pref` field this phase (backend migration in a UI-polish phase). Cross-device sync is a recorded v1.2 candidate. (Resolved — recorded so the planner doesn't reopen it.)

---

## Sources

### Primary (HIGH confidence — in-container verification, 2026-07-22)
- `django-allauth==65.18.0` installed source: `allauth/headless/account/{urls.py,views.py,inputs.py}`, `allauth/headless/base/response.py`, `allauth/account/stages.py`, `allauth/account/app_settings.py`, `LoginStageKey` — FIX-01 detection (401 + `verify_email` flow), resend (auto at login), verify endpoint (`POST /auth/email/verify {key}`), rate limits, non-existence of `SUPPORTS_RESEND`, code-only resend endpoint gating.
- `backend/config/settings/base.py:99-158` — allauth config (MANDATORY verification, `ACCOUNT_RATE_LIMITS={}`, `HEADLESS_FRONTEND_URLS.account_confirm_email`), JWT/session bridge.
- `@mui/material@9.2.0`, `@mui/icons-material@9.2.0`, `react@19.2.7`, `react-router@8.2.0`, `vitest@4.1.10` — versions via `require(...).version`; icon export presence (`MailOutline` MISSING; alternatives present) via `ls` in `node_modules/@mui/icons-material`.
- Existing code read: `frontend/src/app/{AppBar.tsx,Router.tsx}`, `frontend/src/theme/{index.ts,tokens.ts,augmentation.d.ts}`, `frontend/src/features/locale/LocaleProvider.tsx`, `frontend/src/features/auth-shell/LoginPage.tsx`, `frontend/src/lib/api/allauthClient.ts`, `frontend/src/features/settings/SettingsPage.tsx` (imports/ToggleButtonGroup idiom), `frontend/src/lib/api/useUserSettings.ts` (settings type).
- `.planning/phases/18-shell-auth-polish/18-UI-SPEC.md` (APPROVED 6/6), `18-CONTEXT.md` (D-01..D-05), `.planning/design/ALMANAC-DESIGN-SYSTEM.md` (LOCKED), `.planning/REQUIREMENTS.md`, `.planning/config.json`.

### Secondary (MEDIUM confidence — official docs pattern)
- MUI Drawer "Responsive drawer" pattern (permanent + temporary): https://mui.com/material-ui/react-drawer/#responsive-drawer
- MUI palette modes / adding custom colors: https://mui.com/material-ui/customization/palette/ and .../dark-mode/
- MUI typography custom variants: https://mui.com/material-ui/customization/typography/#adding-amp-disabling-variants
- django-allauth headless API (login flows, email verification): https://docs.allauth.org/en/latest/headless/

### Tertiary (LOW confidence — flagged in Assumptions Log)
- Wrong-creds exact status code (A1) and `flows` envelope nesting (A2) — to confirm against one live response during implementation.

---

## Metadata

**Confidence breakdown:**
- FIX-01 (allauth behavior): **HIGH** — read the installed 65.18.0 source directly; corrected the UI-SPEC's `SUPPORTS_RESEND` assumption.
- Standard stack / zero-dep: **HIGH** — versions + icon exports verified in-container.
- Nav rail / theme-mode patterns: **HIGH** — standard MUI patterns over already-shipped foundation; code examples grounded in the existing `LocaleProvider`/`createAppTheme`.
- Light-variant contrast: **MEDIUM-HIGH** — hexes from the APPROVED UI-SPEC; UIQA-01 re-verifies both themes (A3).
- Response-envelope nesting: **MEDIUM** — one path detail to confirm live (A2), trivially adjustable.

**Research date:** 2026-07-22
**Valid until:** ~2026-08-21 (30 days; stable inherited stack). Re-verify only if `django-allauth` or `@mui/material` is upgraded before implementation.
