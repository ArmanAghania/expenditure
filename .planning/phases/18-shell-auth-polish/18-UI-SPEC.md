---
phase: 18
slug: shell-auth-polish
status: approved
reviewed_at: 2026-07-23
shadcn_initialized: false
preset: not applicable (MUI, not shadcn)
created: 2026-07-23
consumes:
  - .planning/design/ALMANAC-DESIGN-SYSTEM.md
  - .planning/phases/18-shell-auth-polish/18-CONTEXT.md
  - .planning/phases/13-design-system-foundation/13-UI-SPEC.md
  - .planning/phases/13-design-system-foundation/13-CONTEXT.md
  - .planning/phases/17-ledger-screens/17-UI-SPEC.md
---

# Phase 18 — UI Design Contract

> Visual and interaction contract for the **app SHELL + auth + polish** (UISC-04 · FIX-01 · UIQA-01 · UIQA-02/UAT-01) — the **FINAL v1.1 phase**. Re-skins the app *chrome* into the almanac language, promotes the **light "ivory paper" theme** into scope, ships one **login unverified-email fix**, and closes the milestone with a **both-theme visual audit + one consolidated EN/FA browser UAT**.
>
> **Surfaces:** the top **`AppBar`** (global chrome) + a NEW **persistent left nav rail / mobile drawer** (D-01), **`Router` chrome** (protected-route redirect, loaders, a NEW styled **404**, and the currently-MISSING **`/verify-email/:key`** landing), the **Settings** screen (`SettingsPage` + `NotificationsSection`, + a NEW **theme toggle** section), and the **auth** screens (`LoginPage` — the FIX-01 site — `SignupPage`, and the new email-verify landing).
>
> **This is a COMPOSITION/DELTA spec over the APPROVED `13`/`14`/`15`/`16`/`17` UI-SPECs.** The dark palette, the five type variants, the 8-point spacing, the motion helpers, and ALL primitive APIs (`Masthead`/`StatFigure`/`LedgerTable`/`Stamp`/`DestructiveConfirmDialog`, the Card/Button/Chip/Dialog overrides) are **inherited verbatim**. This phase changes exactly THREE things beyond paint, each recorded explicitly:
> 1. **D-01 — structural nav change:** dropdown `Menu`-in-`AppBar` → a persistent left **rail** (desktop) + hamburger **Drawer** (mobile). Not paint-only.
> 2. **D-03 — the light "ivory paper" theme variant:** `createAppTheme(direction)` → `createAppTheme(direction, mode)`, plus a **new light-token delta layer** (the ONE sanctioned new-token surface this phase — the locked design system names the light variant's *character* but not its hexes; D-03 promotes it into scope and asks this spec to define the deltas). Extends the Phase-13 foundation, NOT a parallel theme tree.
> 3. **FIX-01 — one functional change:** login distinguishes an unverified email (inline `Alert` + inline **Resend**) from wrong credentials.
>
> **Everything else is a pure almanac re-skin.** v1.0 data layer, RTL/`@mui/stylis-plugin-rtl`, Jalali dates, `toPersianDigits`, `formatMoney`(Decimal), owner-scoped backend, and `@mui/x-charts` stay **exactly as they are**. **Only permitted new runtime dep remains `gsap`/`@gsap/react` (already installed).** No new npm package. The one backend touch is FIX-01's allauth settings/endpoint wiring (below) — a config + resend enablement, not a data-model change.

---

## Scope & Deliverables Inventory

| # | Surface (files) | Deliverable | Change class | Real data / behavior source |
|---|-----------------|-------------|--------------|------------------------------|
| 1 | **Nav rail + `AppBar`** (`app/AppBar.tsx` → rail component + slimmed AppBar; `AppBar.test.tsx`) | UISC-04 / **D-01** | **STRUCTURAL** — new persistent rail + mobile drawer; AppBar keeps global chrome | `useAuthStore` status, `useUserSettingsQuery` (gamification opt-out gate), `react-router` `useNavigate`/`useLocation` (active-route lit) |
| 2 | **Theme toggle + light variant** (`theme/index.ts`, `theme/tokens.ts`, `theme/augmentation.d.ts`, `features/locale/LocaleProvider.tsx`, a new `ThemeModeProvider`/`useThemeMode`, a Settings section) | UISC-04 / **D-03** | **THEME EXTENSION** — `createAppTheme(direction, mode)` + new light tokens + toggle | new `mode` state (localStorage + `prefers-color-scheme`); no server field this phase (see §Theme Mode) |
| 3 | **`LoginPage` unverified fix** (`features/auth-shell/LoginPage.tsx`, `lib/api/allauthClient.ts`) | **FIX-01** / D-02 | **FUNCTIONAL** — detect unverified-email vs wrong-creds; inline Alert + inline Resend | allauth headless `POST /auth/login` response shape (401 + `verify_email` pending flow); resend wiring (below) |
| 4 | **Email-verify landing** (NEW route `/verify-email/:key` + `VerifyEmailPage`, `Router.tsx`) | UISC-04 | **NEW SCREEN** — closes the missing route the backend already emails (`HEADLESS_FRONTEND_URLS.account_confirm_email → /verify-email/{key}`) | allauth headless `POST /_allauth/browser/v1/auth/email/verify` (key body) |
| 5 | **`SignupPage` re-skin** (`features/auth-shell/SignupPage.tsx`) | UISC-04 | RE-SKIN — no behavior change | `allauthSignup` (unchanged) |
| 6 | **Settings re-skin** (`features/settings/SettingsPage.tsx`, `NotificationsSection.tsx`) | UISC-04 | RE-SKIN + the new theme-toggle section | existing RHF form + `useUserSettings`/`useNotificationPreferences` (unchanged) |
| 7 | **Router chrome** (`Router.tsx`, `ProtectedRoute.tsx`, a NEW `NotFoundPage`) | UISC-04 | RE-SKIN + a NEW styled **404** catch-all (`path="*"` — none exists today) | route table + protected-redirect (behavior unchanged) |
| 8 | **UIQA-01 visual audit** | UIQA-01 | GATE — `/gsd-ui-review` across **BOTH themes** × LTR/RTL × reduced-motion × WCAG-AA | the whole restyled shell + every prior screen |
| 9 | **UIQA-02 / UAT-01 browser UAT** | UIQA-02 / UAT-01 | GATE — one consolidated EN+FA/RTL human pass absorbing the open UAT items from Phases 13–17 + the 4 open v1.0 items (P2/P10/P11/P12) | n/a (human) |

**Wave shape (recommendation for the planner):** **Wave A** = the theme-mode foundation (D-03: `createAppTheme(direction, mode)` + light tokens + `ThemeModeProvider` + Settings toggle) — it is the token layer every other surface renders under. **Wave B** = the nav rail + AppBar split (D-01). **Wave C** = auth + FIX-01 + the verify-email route + Router chrome/404. **Wave D** = Settings/Notifications re-skin. **Wave E** = the UIQA-01 audit-fix loop + the consolidated UAT gate. App stays shippable each wave (each theme renders every existing screen unchanged behaviorally).

**Explicitly NOT in this phase:** any new product feature (deferred v1.2+), re-platforming off MUI (rejected), the ledger/front-page/forward-looking screens (done, Phases 15–17 — this phase only re-skins their *chrome*, never their bodies), a `theme_pref` server field (deferred — see §Theme Mode), and OPS-01 live token rotation (D-05 — a release-checklist operator action, NOT a UI gate).

---

## Design System

**MUI theme, not shadcn — inherited from Phases 13–17.** shadcn gate **not applicable** (mature inherited MUI system; no `components.json`; re-platforming off MUI is out of scope). This phase composes the shipped almanac primitives into the shell, adds **zero** npm dependency, and makes **one** theme-factory extension (D-03) + **one** structural nav component (D-01).

| Property | Value | Source |
|----------|-------|--------|
| Tool | none — **MUI (Material UI)** 9.2.0, almanac-themed | Inherited (Phase 13) |
| Component library | `@mui/material` 9.2.0 + `@mui/icons-material` 9.2.0 | Inherited (unchanged) |
| Theme factory | `createAppTheme(direction)` → **`createAppTheme(direction, mode: "dark" \| "light")`** (D-03) | **Extended in place** — NOT a second theme/provider |
| Theme application point | `features/locale/LocaleProvider.tsx` (`useMemo(() => createAppTheme(direction, mode), [direction, mode])`) + a NEW `ThemeModeProvider`/`useThemeMode` sibling of `useLocale` | Extended (Phase 13 provider) |
| Primitive library | `frontend/src/components/almanac/` barrel: `Masthead`, `StatFigure`, `LedgerTable`/`LedgerRow`, `Stamp`, `DestructiveConfirmDialog`, `YearWheel`, chart config | Inherited (Phases 14–16) — **composed for chrome (Masthead heading treatment), not extended** |
| Motion layer | `src/motion/` — `settle`/`draw`/`stagger` + `prefersReducedMotion()` guard + `useGSAP` scope | Inherited (Phase 13) — shell uses **only `draw`** (auth/section heading rule sweep); NO count-up in chrome |
| Money helpers | `lib/money/formatMoney.ts`, `lib/money/decimalMath.ts` | Inherited — **not exercised in the shell** (chrome has no figures) |
| Fonts | Playfair Display (serif display), JetBrains Mono (figures), Vazirmatn (Persian body) | Inherited (Phase 13) |
| Icon library | `@mui/icons-material` 9.2.0 — **no emoji as icons**; verify each glyph export name in-container before import (project idiom). Existing verified shell glyphs: `Menu`, `Savings`, `AccountBalanceWallet`, `TrackChanges`, `Insights`, `EmojiEvents`. New shell glyphs to verify: `Dashboard`/`Home`, `ReceiptLong`, `RequestQuote`/`Payments` (cheques), `EventRepeat`, `AccountBalance`, `Category`, `Source`/`Paid`, `Settings`, `Logout`, `LightMode`, `DarkMode`, `SettingsBrightness` (system), `MailOutline` (verify) | Inherited (unchanged) — **verify exports via `docker compose exec -T frontend` before import** |
| New dependency | **NONE.** | This phase |

---

## Spacing Scale

**Inherited verbatim from Phases 13–17 — no new spacing token.** MUI `spacing(1) = 8px`; 8-point ramp.

| Token | Value | Usage this phase |
|-------|-------|------------------|
| xs | 4px | Nav-row icon→label gap, AppBar chrome gaps, alert inner padding |
| sm | 8px | Compact nav-row vertical padding, chrome cluster gaps |
| md | 16px | Nav-row horizontal padding, AppBar toolbar padding, auth card / settings section padding |
| lg | 24px | Settings section padding, gap between settings `Paper` blocks, auth card content padding |
| xl | 32px | Rail↔content layout gap, page top padding |
| 2xl | 48px | Major layout breaks |
| 3xl | 64px | Page-level top/bottom spacing; AppBar height baseline (MUI default `Toolbar` 64px) |

**Layout dimensions (not spacing tokens — recorded as fixed chrome geometry):**
- **Nav rail width:** `240px` expanded (icon + label rows), desktop `≥ md` (900px). A single fixed layout dimension, not a spacing token.
- **AppBar height:** MUI default `Toolbar` (~64px); the `<Toolbar />` spacer beneath the fixed AppBar is preserved.
- **Breakpoint (D-01):** rail is **permanent at `≥ md` (900px)**; **below `md`** it collapses to a temporary hamburger `Drawer`. Rationale: `md` is MUI's standard content/sidebar threshold and matches the existing app's responsive posture; a 240px rail + content fits comfortably from 900px up.

**Exceptions:** **every interactive nav row, the hamburger `IconButton`, the account-menu `IconButton`, the theme-toggle buttons, `LanguageToggle`, and `NotificationBell` keep a 44×44px minimum touch target** (a11y priority-2, retained/extended verbatim — the existing `sx={{ width: 44, height: 44 }}` idiom carries to every new rail/drawer/toggle control). No other exception.

---

## Typography

**Consume the frozen Phase-13 five-variant ramp — introduce NO 6th ad-hoc size.** Weights stay **two per family** (400 / 600). Body line-height **1.5**, heading **1.2**. The shell's current MUI `h4`/`h6`/`subtitle1` usages remap to the almanac variants below (they already resolve through the almanac theme; the re-skin makes the mapping intentional).

| Shell element | Variant (Phase 13) | Notes |
|---------------|--------------------|-------|
| App wordmark (AppBar, logical start) | `sectionHeading` (Playfair 24px/600) — or `microLabel` eyebrow lockup if the planner prefers a compact mark | Replaces `Typography variant="h6"` app name; the identity mark |
| Settings page heading + auth headings (`LoginPage`/`SignupPage`/verify) | compact **`Masthead`** title (`sectionHeading`, Playfair 24px/600) + gold underline **sweep** (`draw`), origin follows `theme.direction` | Replaces every `Typography variant="h4"` heading |
| Settings section sub-headings (Language / Calendar / Currency / Theme / Notifications) | `subtitle1` (20px/400) — remaps existing `variant="h6"` | Section labels within `Paper` blocks |
| **Nav rail / drawer row labels** | `body1` (16px) at desktop rail; may compact to `body2`/`microLabel` if density requires — planner's call, still ≥ the 44×44 target | Logical-start of its icon; active row weight may lift to 600 |
| AppBar account-menu items, sign-out | `body1` (16px) | Standard menu row |
| Nav group labels (optional dividers eyebrow) | `microLabel` (mono 12px, tracked `.16em`, uppercase), `muted` | If the planner groups rail items (overview / ledger / forward-looking) |
| Auth form labels + inputs | inherited `TextField` (theme default) | `dir="ltr"` on email/password inputs preserved |
| **FIX-01 unverified `Alert` body** | `body2` inside MUI `Alert` (severity `warning`) | Distinct from the `error` wrong-creds alert |
| 404 / verify-email status body | `body1` (16px) + `sectionHeading` heading | Almanac chrome copy |
| Theme-toggle option labels (Light / Dark / System) | `ToggleButton` default (`body2`/button) | Mirrors the existing calendar toggle idiom |

**No money, no data figures render in the shell** — the mono `.figure` face and `formatMoney`/`plainDecimal` discipline are inherited but not exercised here (chrome has no numbers). Persian digits still apply to any date/count that leaks into a menu (none currently do).

---

## Color

Two palettes now: the **inherited dark almanac** (60/30/10, verbatim) **and** the **NEW light "ivory paper" variant** (D-03). Both are selected by `palette.mode` inside `createAppTheme(direction, mode)` so MUI computes correct contrast for any un-themed slot.

### Dark "almanac at night" (inherited verbatim — no new hex)

| Role | Token | Value | Shell usage |
|------|-------|-------|-------------|
| Dominant (60%) | `ink` | `#0C1330` | `background.default` — app ground |
| Secondary (30%) | `panel` | `#111A3D` | `background.paper` — **rail, AppBar, drawer, settings `Paper`, auth `Card`** surfaces |
| Accent (10%) — **identity** | `gold` | `#E3C06A` | **Reserved-for list below ONLY** — custom `palette.gold`, NEVER `primary` |
| Accent pressed | `gold-deep` | `#C99B3F` | Gold hover/pressed |
| Interactive / secondary | `turq` | `#48C4B0` | `primary` contained fill (Log in / Create account / Save) |
| Positive | `grow` | `#C9D18A` | (none essential in chrome; reserved) |
| Destructive / negative | `garnet` | `#D06D63` | `error.main` — the **wrong-credentials** login `Alert` |
| Primary text | `ivory` | `#F2ECD8` | Nav labels, headings, body |
| Secondary text | `muted` | `#9AA4C6` | Inactive nav labels, captions — non-essential only |
| Tertiary | `faint` | `#5C6690` | Decorative / disabled |
| Hairline | `leaf` | `rgba(227,192,106,.22)` | Rail↔content divider, AppBar bottom rule, card/section borders |

### Light "ivory paper" variant — NEW token deltas (D-03, the one sanctioned new-token surface this phase)

> **Why new hexes are in scope here (and only here):** the LOCKED design system names the light variant's *character* — "ivory paper … lapis/garnet ink on warm ivory, gold preserved … NOT a naive color inversion" — but deliberately leaves it as a v1.1 stretch with **no explicit light hexes**. D-03 promotes it into scope and asks this UI-SPEC to *define the deltas*. These are the **only** new hexes this phase introduces; the identity **semantics are preserved** (gold = identity, `grow` = positive, `garnet` = negative, `turq` = secondary), and **every essential (text-carrying) light value is WCAG-AA ≥ 4.5:1 on its ground** (build-time verified; UIQA-01 re-verifies both themes). `palette.mode: "light"` in this variant.

| Role | Dark value | **Light "ivory paper" value** | AA note (on its ground) |
|------|-----------|-------------------------------|--------------------------|
| Ground (60%) `background.default` | `#0C1330` | **`#F4EEDD`** (warm ivory paper — never pure white) | ground |
| Raised surface (30%) `background.paper` | `#111A3D` | **`#EAE3CF`** (deeper parchment — rail/AppBar/drawer/cards) | ground |
| Primary text `text.primary` | `#F2ECD8` | **`#0C1330`** (lapis ink — the dark ground becomes the ink) | ~15:1 ✅ |
| Secondary text `text.secondary` | `#9AA4C6` | **`#4C5680`** (lapis muted) | ~6:1 ✅ (non-essential) |
| Tertiary / disabled `text.disabled` | `#5C6690` | **`#7E87A6`** | decorative only |
| Identity accent — **gold as ink** (income figures, heading-underline text) | `#E3C06A` | **`#7A5A1C`** (deep antique-gold ink) → `palette.gold.main` (light) | 4.96:1 on parchment / 5.48 ivory ✅ (AA for gold figure text) — *UIQA-01 corrected: the original `#9A7327` was only 3.37/3.73 (FAIL), darkened to this AA-safe deep-gold* |
| Gold pressed / graphic rule | `#C99B3F` | **`#63481A`** → `palette.gold.dark` (light); the Masthead rule graphic MAY use `#C99B3F` | graphic (6.63 parchment) — *UIQA-01: darkened from `#7E5E1F` so gold.dark stays darker than the new gold.main* |
| Interactive / secondary `turq` | `#48C4B0` | **fill unchanged `#48C4B0`** (ink text on it) — as text/icon (Links) on ivory/parchment → **`#1F6F62`** (light-mode `MuiLink` override) | fill: ink-on-turq 8.51 ✅ / text ink `#1F6F62` = 5.16 ivory / 4.67 parchment ✅ — *UIQA-01 BLOCKER corrected: the spec's `#2E8577` was only 3.82/3.46 (FAIL as normal text); the fill `#48C4B0` as text = 1.85 (illegible). `#1F6F62` is the AA-safe link ink.* |
| Positive `grow` | `#C9D18A` | **`#5C6626`** (deep olive) | 4.84:1 on parchment / 5.36 ivory ✅ — *UIQA-01 corrected: `#6E7A2E` was only 3.65/4.04 (FAIL), darkened to this AA-safe olive* |
| Destructive / negative `garnet` `error.main` | `#D06D63` | **`#A63E36`** (deep garnet); fill `contrastText` = ivory paper | 4.87:1 text on parchment / 5.39 ivory ✅; ivory-on-garnet fill 5.39 ✅ — *UIQA-01 corrected: `#B24A41` was 4.15 on parchment (FAIL as normal text on the card ground), darkened to this AA-safe garnet* |
| Hairline `leaf` | `rgba(227,192,106,.22)` | **`rgba(154,115,39,.32)`** (goldDeep-tinted — visible on ivory) | border |

**Implementation note:** add a light-token group to `theme/tokens.ts` (e.g. `paperIvory`, `parchment`, `lapisMuted`, `goldInk`, `growDeep`, `garnetDeep`, `leafLight`) and branch inside `createAppTheme(direction, mode)` (`const p = mode === "light" ? lightTokens : darkTokens`). `augmentation.d.ts` needs **no** change (same slot names; only values differ). The Masthead/StatFigure/LedgerTable primitives read palette slots, so they re-skin for free — the two themes MUST both render every prior screen with no per-component light-mode branching.

### Accent (`gold`) reserved-for — explicit list (shell, both themes)

Gold (dark `#E3C06A` / light `#7A5A1C` ink — UIQA-01-corrected) is applied in the shell **only** to: the **active/current nav-row "lit" indicator** (the illuminated-manuscript margin — a gold logical-start indicator bar + gold-tinted `leaf` row background), the **app wordmark / section-heading underline sweep** (Masthead rule), and (inherited) income/gold-asset figures on the screens the shell wraps. **Never** applied to: ordinary nav labels or buttons wholesale, the primary CTAs (Log in / Create account / Save = `turq` contained), the sign-out control, any status/alert fill, or any filled chrome surface. **Gold is identity, never "the nav color," never "the button color," never an attention fill.**

**Contrast (WCAG-AA, mandatory — UIQA-01 re-verifies BOTH themes):** dark `ivory` on `ink`/`panel` passes 4.5:1 (inherited); every light-variant text value above is AA-verified on ivory/parchment at build time. `muted`/`faint` (both modes) remain non-essential/decorative only. `ink`-text-on-`turq` (contained CTAs) verified ≥ 4.5:1 in both modes.

---

## Theme Mode Contract (D-03)

**Toggle mechanism, persistence, and pre-auth support — resolved (researcher discretion per D-03).**

| Concern | Decision | Rationale |
|---------|----------|-----------|
| **Control** | A **3-option `ToggleButtonGroup`** — **Light · Dark · System** — in a new Settings **`Paper`** section titled "Theme" (`settings:themeHeading`), placed **directly under Language & Region** (both are display-preference chrome). Mirrors the existing calendar `ToggleButtonGroup` idiom exactly. | Consistent with the shipped Settings grammar; "System" is required so `prefers-color-scheme` stays honorable after an explicit choice is cleared. |
| **First-load default** | **Honor `prefers-color-scheme`** via `matchMedia("(prefers-color-scheme: light)")` when no stored preference exists; the app opens in **dark** if the OS is dark or unset (dark remains the identity default). | The design system is "dark-first (a manuscript at night)"; light is the honored alternative, not the default. |
| **Persistence** | **`localStorage` (key `theme-mode` = `"light" \| "dark" \| "system"`)**, mirroring the existing `localStorage.setItem("locale", …)` precedent in `LocaleProvider`. **NO server `theme_pref` field this phase.** | The toggle **must** style the **pre-auth** `LoginPage`/`SignupPage`/verify screens, where no user session exists — a server field alone cannot. localStorage keeps Phase 18 a pure frontend re-skin (honors the milestone "v1.0 data layer stays untouched" constraint — no migration in the final polish phase). |
| **Cross-device sync** | **Deferred (v1.2 candidate).** A future `UserSettings.theme_pref` two-way sync could mirror the existing `LocaleSync` pattern (localStorage pre-auth + server post-login). Recorded, not built. | Avoids a backend model/migration change in a UI polish phase; localStorage already satisfies the D-03 requirement (toggle + honor `prefers-color-scheme` + persistence). |
| **Wiring** | New **`ThemeModeProvider`/`useThemeMode`** (a sibling of `useLocale`, above/beside `LocaleProvider`), holding `mode` + `resolvedMode` (system → concrete). `LocaleProvider`'s `useMemo` becomes `createAppTheme(direction, resolvedMode)` with deps `[direction, resolvedMode]`. A `matchMedia` change listener updates `resolvedMode` live when mode is "system". | Single theme provider, single `createTheme` call — NOT a parallel theme tree (D-03 explicit). |
| **Flash-of-wrong-theme** | Read `localStorage`/`matchMedia` **synchronously** on first render (initial `useState`), before paint. | No FOUC between dark and light on reload. |

**Audit consequence (UIQA-01):** the visual audit surface **doubles** — every screen is audited in **dark AND light**, each in **LTR AND RTL**, each with **reduced-motion**, all at **WCAG-AA**.

---

## Navigation Shell Contract (D-01)

**The dropdown `Menu`-in-`AppBar` is replaced by a persistent rail (desktop) + hamburger drawer (mobile). Rail↔AppBar division and breakpoint — resolved (researcher discretion per D-01).**

### Responsibility split (resolved)

| Region | Owns | Contents |
|--------|------|----------|
| **AppBar** (top, fixed, retained) | **Global chrome + identity + account** | App wordmark (logical start) · `LanguageToggle` · `NotificationBell` · account `IconButton` → menu with **Settings** + **Sign out** (logical end). On mobile (`< md`) the **hamburger** `IconButton` sits at the logical start, opening the drawer. |
| **Nav rail** (logical-start side, permanent `≥ md`) | **Primary destination navigation** | The destination list below, each an icon + label row, current route **lit** (gold). |
| **Mobile drawer** (`< md`, temporary) | Same destination list as the rail | Opened by the AppBar hamburger; closes on selection + on backdrop tap. |

**Settings placement:** in the **AppBar account menu** (config, not a primary destination) — NOT a rail row. **Sign out** stays in the account menu. This keeps the rail purely about screens.

### Destination list (rail + drawer) — order, grouping, icon, i18n

| Group | Destination | Route | Icon (verify export) | i18n key (reuse) |
|-------|-------------|-------|----------------------|------------------|
| Overview | Dashboard | `/` | `Dashboard`/`Home` | `common:dashboardMenuItem` |
| Ledger | Transactions | `/transactions` | `ReceiptLong` | `common:transactionsMenuItem` |
| Ledger | Cheques | `/cheques` | `RequestQuote`/`Payments` | `common:chequesMenuItem` |
| Ledger | Recurring | `/recurring` | `EventRepeat` | `common:recurringMenuItem` |
| Ledger | Accounts | `/accounts` | `AccountBalance` | `common:accountsMenuItem` |
| Ledger | Assets | `/assets` | `Savings` | `assets:nav` |
| Ledger | Categories | `/categories` | `Category` | `common:categoriesMenuItem` |
| Ledger | Income sources | `/income-sources` | `Source`/`Paid` | `common:incomeSourcesMenuItem` |
| Forward-looking | Goals | `/goals` | `TrackChanges` | `goals:nav` |
| Forward-looking | Spend forecast | `/spend-forecast` | `Insights` | `predictions:nav` |
| Forward-looking | Achievements **(conditional)** | `/achievements` | `EmojiEvents` | `achievements:nav` |

**Group dividers:** optional `leaf` hairline dividers between the three groups (with optional `microLabel` group eyebrows). Planner's call on whether to label the groups; if unlabeled, keep the hairline dividers for rhythm.

**Rules carried verbatim from `AppBar.tsx`:**
- **Achievements is conditional** — rendered ONLY when `settings?.gamification_enabled === true` (gamification opt-out D-05). Every other item is unconditional.
- **The redundant "Net worth" item is REMOVED** (the AppBar's own `TODO(Phase 18)`) — net worth is merged into `/` (Phase 15). The `/net-worth → /` redirect in `Router.tsx` stays.
- **44×44 minimum** on every nav row and every chrome `IconButton`.

### Active/"lit" state (the illuminated-manuscript margin)

Current route (via `useLocation`, path-prefix match) is **lit**: a **gold logical-start indicator bar** (3px, `gold.main` dark / `goldInk` light) + a **gold-tinted `leaf` row background** + label weight lifted to **600** + icon at `gold`. Inactive rows: `muted` icon+label on the `panel`/`parchment` surface, hover → subtle `leaf` tint (CSS 150–300ms). This is the ONE gold identity use in the nav (per the reserved-for list).

### RTL

The rail sits at the **logical start** (right in RTL, left in LTR) — use a `Drawer variant="permanent"` with `anchor` following `theme.direction`, or logical positioning (`insetInlineStart: 0`); NEVER hardcoded `left`. The active indicator bar uses `borderInlineStart`/logical inset. The mobile `Drawer` anchors to the logical start likewise. Icons are non-directional glyphs (no mirroring). Verified under both locales.

### Accessibility

Rail/drawer is a `<nav aria-label>` (`common:primaryNavLabel`). Active row carries `aria-current="page"`. Hamburger `IconButton` uses `common:openNavDrawer` / `common:closeNavDrawer`; account menu keeps `common:settingsMenuLabel`. Keyboard: rows are focusable, Enter/Space navigate; drawer traps focus + closes on Esc (MUI `Drawer` default).

---

## Auth + FIX-01 Contract (D-02)

### FIX-01 — distinguish unverified email from wrong credentials

**Backend signal (confirmed against `django-allauth[headless]==65.18.0`):** `POST /_allauth/browser/v1/auth/login` returns, for an account whose email is **unverified** under mandatory verification, **HTTP 401 with `meta.is_authenticated: false`** and a **`data.flows` array containing a pending flow `{ id: "verify_email" }`** (allauth's documented followup-flow signal). **Wrong credentials** return a different failure (HTTP 400 with an `errors` array, no `verify_email` flow). So detection = *"login not ok AND `data.flows` includes an `id === "verify_email"` entry → unverified; otherwise → wrong-credentials/generic."*

**`allauthClient.ts` change (extend `LoginResult`):**
```
type LoginResult =
  | { ok: true }
  | { ok: false; reason: "unverified-email" | "invalid-credentials" | "network" };
```
`allauthLogin` inspects the parsed body's `data.flows` for a `verify_email` entry to set `reason: "unverified-email"`; all other non-ok responses stay `"invalid-credentials"`/`"network"`.

### `LoginPage` interaction (D-02)

The user **stays on `LoginPage`**. On `reason === "unverified-email"`:
- Render a distinct **`Alert severity="warning"`** (NOT the garnet `error` alert used for wrong-creds) with body `auth:emailUnverified` ("Your email isn't verified yet. Check your inbox, or resend the verification email.").
- Inside/beneath that Alert, an inline **`Resend verification email`** action — a `Button variant="text"` or the Alert `action` slot — label `auth:resendVerification`.
- On `reason === "invalid-credentials"`: keep the existing generic garnet `error` `Alert` (`auth:authError`). On `"network"`: `common:genericError`.

**Resend wiring (resolved, with one planner confirmation):** enable **`ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND = True`** in `backend/config/settings/base.py` (default is `False`); with it on, **re-invoking the login POST resends the verification email** (allauth issue #2768 resolution). So the inline Resend action **re-calls `allauthLogin(email, password)`** (the credentials are already in state) and shows a toast — `auth:resendSuccess` on success, `auth:resendError` on failure — with the button disabled during the request. **Open Q1** flags confirming this against the installed version vs. a dedicated resend endpoint. This is the single small backend touch in the phase (a settings flag), not a data-model change.

### Email-verify landing (NEW — closes a real route gap)

The backend already emails a link to **`{FRONTEND_URL}/verify-email/{key}`** (`HEADLESS_FRONTEND_URLS.account_confirm_email`), but **the frontend has NO `/verify-email/:key` route** — the verification link currently dead-ends. Add:
- Route `/verify-email/:key` → **`VerifyEmailPage`** (public, not `ProtectedRoute`-wrapped).
- On mount, **`POST /_allauth/browser/v1/auth/email/verify`** with `{ key }` (via a new `allauthClient` helper, using the existing CSRF-cookie priming). Show a `CircularProgress` (aria-labelled) while verifying, then a success state (`auth:verifySuccess` + a `turq` **Log in** CTA → `/login`) or a failure state (`auth:verifyError` + a resend/back-to-login affordance). Almanac `Card` + `Masthead` heading, both themes, RTL-correct.

### Auth screen re-skin (`LoginPage` / `SignupPage` / verify — pure skin beyond FIX-01)

Heading → compact `Masthead` (serif `sectionHeading` + gold rule sweep). `Card`/`CardContent` inherit the `panel`/`parchment` + `leaf` hairline automatically. The primary CTA (`Log in` / `Create account`) stays **`turq` contained** — never gold. `dir="ltr"` on email/password inputs preserved. Existing behavior (`allauthLogin`/`allauthSignup`, the `/api/auth/token/` JWT bridge, signup→`/login` navigation) is **unchanged** except FIX-01. RHF/validation (none currently — plain `useState`) untouched.

---

## Settings + Router Chrome Re-skin

### Settings (`SettingsPage` + `NotificationsSection`) — pure re-skin + the theme toggle

- Page heading → compact `Masthead`. Every `Paper` section inherits `panel`/`parchment` + `leaf` automatically. Section sub-headings remap `h6` → `subtitle1`. `ToggleButtonGroup`/`Select`/`Switch`/`Button`/`Snackbar` inherit the almanac theme.
- **NEW section — "Theme"** (`settings:themeHeading`): a `ToggleButtonGroup` Light/Dark/System bound to `useThemeMode` (this section is display-preference **client state**, NOT part of the RHF Save form — it applies immediately on select, like `LanguageToggle`, and never trips the form's dirty state).
- The Save button, dirty-gating, per-endpoint PATCH split, and the success/error `Snackbar` are **unchanged behaviorally, re-skinned visually**. `NotificationsSection` (channel toggles, lead-time, Telegram connect/unlink/test) re-skins only.

### Router chrome

- **Protected-route redirect** (`ProtectedRoute` → `/login`): behavior unchanged; any visible loading state re-skinned to almanac surfaces (`CircularProgress` aria-labelled).
- **Loaders:** the app's `Suspense`/lazy fallbacks + query-loading spinners re-skinned (`CircularProgress`, `panel`/`parchment` ground) — no behavior change.
- **NEW 404** — add a catch-all `<Route path="*" element={<NotFoundPage />}>` (none exists today). `NotFoundPage` = almanac `Masthead` heading (`common:notFoundHeading`) + body (`common:notFoundBody`) + a `turq`/text **Back to dashboard** link (`common:backToDashboard` → `/`). Both themes, RTL-correct.

---

## Motion — shell is CHROME, not a data screen

The shell carries **no aggregate figure**, so it wires **NO count-up** and **no per-screen orchestrated GSAP sequence**. Motion is limited to:

| Surface | Motion | Reduced-motion |
|---------|--------|----------------|
| App wordmark / Settings / auth / verify / 404 heading | the inherited **`draw`** gold-rule sweep on the `Masthead` (once, on mount) | final-state (full rule, no animation) |
| Nav rows, account menu, toggles, hover/active | **CSS transitions 150–300ms** only (hover tint, active-indicator, drawer slide via MUI `Drawer`) | MUI drawer/hover transitions are fine; no GSAP |
| Theme switch | instant palette swap (MUI `ThemeProvider` re-render); optionally a short CSS `transition` on `background-color`/`color` (≤ 300ms) | honor reduced-motion — instant swap |

**Hard rules (inherited, mandatory):** `prefers-reduced-motion` → final-state everywhere; **zero count-up in the shell**; overshoot easing banned; motion never gates correctness. The rail/drawer must render fully usable with animation disabled.

---

## RTL / Numeral / Money Rules (inherited — re-affirmed for the shell)

- **Full RTL parity.** The **rail sits at the logical start** (right in RTL) — logical props (`insetInlineStart`, `borderInlineStart`, `ms`/`me`, `paddingInline`, `textAlign:"end"`) + `theme.direction` throughout; NEVER hardcoded `left`/`right`. The AppBar chrome order (wordmark start · toggles/bell/account end) mirrors automatically via flex + the RTL plugin (the existing `AppBar.tsx` idiom). The Masthead rule sweep originates from the logical start and mirrors. `<html dir/lang>` stays in lockstep with locale via the existing `LocaleProvider` effect.
- **No money / no data figures in the shell** — the `formatMoney`/`decimalMath`/`plainDecimal` discipline is inherited but not exercised here. Any date/count leaking into chrome (none today) would use the existing `toPersianDigits`/calendar pipeline.
- **Two themes × two directions = four render targets** — every chrome surface composes correctly in {dark,light} × {LTR,RTL}. This is the UIQA-01 matrix.

---

## Copywriting Contract

**Applicable.** All copy is **bilingual (en / fa), ZWNJ-preserved, Persian digits via the existing pipeline**. **REUSE existing keys wherever a string is already owned** (the nav labels all exist across `common`/`assets`/`goals`/`predictions`/`achievements`). New keys land in the owning namespace (en/fa parity, ZWNJ preserved).

| Element | Reuse / New | en | fa (ZWNJ preserved) |
|---------|-------------|-----|---------------------|
| Nav rail / drawer labels | **reuse** `common:{dashboard,transactions,cheques,recurring,accounts,categories,incomeSources,settings}MenuItem` + `assets:nav` + `goals:nav` + `predictions:nav` + `achievements:nav` | existing | existing |
| Nav `<nav>` aria-label | **NEW** `common:primaryNavLabel` | "Primary navigation" | «ناوبری اصلی» |
| Hamburger aria (open/close) | **NEW** `common:openNavDrawer` / `common:closeNavDrawer` | "Open navigation" / "Close navigation" | «باز کردن منو» / «بستن منو» |
| Account menu (Settings / Sign out) | **reuse** `common:settingsMenuItem` / `common:signOut` (+ `common:settingsMenuLabel` aria) | existing | existing |
| **Theme section** | **NEW** `settings:themeHeading` · `settings:themeLight` · `settings:themeDark` · `settings:themeSystem` | "Theme" · "Light" · "Dark" · "System" | «پوسته» · «روشن» · «تیره» · «سیستم» |
| **FIX-01 unverified Alert** | **NEW** `auth:emailUnverified` | "Your email isn't verified yet. Check your inbox, or resend the verification email." | «ایمیل شما هنوز تأیید نشده است. صندوق ورودی خود را بررسی کنید یا ایمیل تأیید را دوباره ارسال کنید.» |
| **FIX-01 Resend action** | **NEW** `auth:resendVerification` | "Resend verification email" | «ارسال دوباره ایمیل تأیید» |
| **FIX-01 Resend result toasts** | **NEW** `auth:resendSuccess` / `auth:resendError` | "Verification email sent." / "Couldn't resend the email. Please try again." | «ایمیل تأیید ارسال شد.» / «ارسال دوباره ممکن نشد. لطفاً دوباره تلاش کنید.» |
| Wrong-credentials error | **reuse** `auth:authError` | existing | existing |
| **Email-verify landing** | **NEW** `auth:verifyHeading` · `auth:verifying` · `auth:verifySuccess` · `auth:verifyError` | "Verify email" · "Verifying your email…" · "Your email is verified. You can log in now." · "This verification link is invalid or expired." | «تأیید ایمیل» · «در حال تأیید ایمیل…» · «ایمیل شما تأیید شد. اکنون می‌توانید وارد شوید.» · «این پیوند تأیید نامعتبر یا منقضی شده است.» |
| **404** | **NEW** `common:notFoundHeading` · `common:notFoundBody` · `common:backToDashboard` | "Page not found" · "That page doesn't exist or has moved." · "Back to dashboard" | «صفحه پیدا نشد» · «این صفحه وجود ندارد یا جابه‌جا شده است.» · «بازگشت به داشبورد» |
| Loading (protected/lazy) | **reuse** existing loading label idiom / `common:genericError` | existing | existing |

**Primary CTAs this phase:** **Log in** (`auth:loginCta`), **Create account** (`auth:signupCta`), **Save changes** (`settings:saveButton`) — all **`turq` contained, never gold-filled** — plus the FIX-01 **Resend verification email** (text action) and the verify/404 **Log in** / **Back to dashboard** links. Nav labels and the theme toggle are controls, not CTAs.

**Empty / loading / error states:** the shell has no data-empty states; its states are **loading** (protected-route/lazy `CircularProgress`, aria-labelled, re-skinned), **error** (the FIX-01 login alerts + verify-failure + `common:genericError`), and the **404**. Each degrades gracefully in both themes.

**Destructive actions this phase:** **NONE that touch data.** **Sign out** is a session action (reversible by logging back in) — a plain account-menu item, **no `DestructiveConfirmDialog`, no confirmation** (unchanged from v1.0). No hard-delete or data-destructive control lives in the shell.

**Anti-cliché copy rules (inherited):** no emoji as icons/labels; neutral, non-alarmist tone (the unverified Alert is `warning`, guidance-first, not scolding); gold stays identity-only.

---

## Registry Safety

**No third-party component registry, no shadcn blocks, NO new npm dependency this phase.** The shell composes the shipped foundation + primitives; the only changes are a theme-factory extension (in-repo), a nav component (in-repo), and one backend allauth **settings flag** (`ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND`) — not a package.

| Package / asset | Version | Safety Gate |
|---|---|---|
| `gsap` | `3.15.0` (Phase 13) | Already-vetted — no version change; only `draw` consumed in the shell. Gate: no change — recorded 2026-07-23. |
| `@gsap/react` | `2.1.2` (Phase 13) | Already-vetted, MIT (`useGSAP`) — no change. Gate: no change — recorded 2026-07-23. |
| `@mui/material`, `@mui/icons-material`, `@emotion/*`, `@mui/stylis-plugin-rtl`, `@fontsource*` | installed | Already-vetted — no version change; composed/restyled, not re-installed. |
| `django-allauth[headless]` | `65.18.0` (backend) | Installed — no version change. FIX-01 flips one existing config flag + consumes the existing `/auth/email/verify` endpoint; no new backend dependency. |

**New-dependency check:** this phase adds **zero** npm packages and **zero** new backend endpoints (FIX-01 uses the existing allauth verify endpoint + a settings flag; the `/verify-email/:key` **frontend route** consumes that existing endpoint). If the executor believes a new dependency is unavoidable, that is a **deviation** from the milestone constraint ("only new dep = `gsap` + `@gsap/react`") and must be raised, not assumed.

---

## UIQA-01 Audit + UIQA-02/UAT-01 Scope

- **UIQA-01 (`/gsd-ui-review`):** the audit matrix is **{dark, light} × {LTR, RTL} × {motion, reduced-motion}, all at WCAG-AA** across the restyled shell **and every prior screen** (both themes now). The light-variant token deltas above are the primary new-contrast surface to verify.
- **UIQA-02 / UAT-01:** ONE consolidated **EN + FA/RTL browser UAT** that **absorbs every open visual human-UAT item** — Phases 13 (`/dev/almanac`), 14 (`/dev/almanac`), 15 (front page), 16 (forward-looking), 17 (ledger screens) — **plus the 4 open v1.0 items (P2/P10/P11/P12)** — rather than re-opening each per-screen (D-04).
- **OPS-01** (live Telegram token rotation) is **NOT a UI gate** (D-05) — a release-checklist operator action; its code seal was verified in Phase 13.

---

## Open Questions (for the planner — none block the contract)

1. **FIX-01 resend mechanism vs installed allauth (65.18.0):** this spec resolves resend as *enable `ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND=True` + re-POST the login credentials* (allauth issue #2768 resolution). Confirm against 65.18.0 that re-calling login resends the verification email; **if** 65.18.0 instead exposes a dedicated headless resend endpoint/flow-resume, wire that helper in `allauthClient.ts` instead — either way the LoginPage interaction contract (inline warning Alert + inline Resend + success/error toast, user stays on page) is unchanged. Also confirm the unverified signal is `401` + a `verify_email` entry in `data.flows` (vs `400`/errors for wrong-creds) on this version.
2. **`theme_pref` server field — confirm deferral:** this spec ships theme persistence via **localStorage only** (required for pre-auth screens; no migration in a UI phase). Confirm the planner should NOT add a `UserSettings.theme_pref` field this phase (adding one is a backend model/migration change; cross-device sync is a recorded v1.2 candidate). 
3. **Rail item grouping labels:** the destination list is grouped Overview / Ledger / Forward-looking with `leaf` dividers. Confirm whether the groups get visible `microLabel` eyebrows or just hairline dividers (recommendation: hairline dividers, optional eyebrows — keep the rail quiet).
4. **App wordmark treatment in the AppBar:** `sectionHeading` serif wordmark vs a compact `microLabel` lockup. Recommendation: serif `sectionHeading` wordmark at the logical start (the identity mark), with the rail carrying the destinations — but this is a small visual call left to the executor within the type ramp.

---

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS

**Approval:** APPROVED by gsd-ui-checker 2026-07-23 - all 6 dimensions PASS. Faithful COMPOSITION/DELTA over the LOCKED almanac design system + the approved Phase-13..17 foundation; within UISC-04 scope. D-01 (nav rail), D-03 (light "ivory paper" variant, the one sanctioned new-token surface; every essential light value AA ≥ 4.5:1, UIQA-01 re-verifies both themes), and FIX-01 (unverified-email login) each recorded explicitly. Zero new npm dependency; RTL rail-at-logical-start, 44×44 targets, reduced-motion final-state, en/fa parity + ZWNJ all satisfied. 4 non-blocking Open Questions remain planner decisions. Note: the only invisible char present is U+200C (ZWNJ), the legitimate Persian half-space required by the ZWNJ-preserved copy contract; confirmed false positive, not an injection risk.

---

### Notes for the checker (deliberate positions, not oversights)

1. **This is a COMPOSITION/DELTA spec over the APPROVED `13`–`17` UI-SPECs** — same shape as `16`/`17`. The dark palette, the five type variants, the 8-point spacing, the motion helpers, and every primitive API are inherited verbatim. The phase changes exactly three things beyond paint (nav structure D-01, light-theme variant D-03, login FIX-01), each recorded explicitly.
2. **The light "ivory paper" hexes are the ONE sanctioned new-token surface this phase — and they are in scope by mandate.** The LOCKED design system names the light variant's character but leaves its hexes undefined as a "v1.1 stretch"; D-03 promotes it into scope and asks this spec to define the deltas. Every essential (text-carrying) light value is WCAG-AA ≥ 4.5:1 on ivory/parchment (build-time verified; UIQA-01 re-verifies). Identity semantics are preserved across both themes (gold=identity, grow=positive, garnet=negative, turq=secondary); no per-component light-mode branching — the primitives read palette slots.
3. **Gold stays reserved** — in the shell, gold is ONLY the active-nav "lit" indicator (the illuminated-manuscript margin) + the Masthead/heading rule sweep. Never the nav color, never a CTA fill (CTAs are `turq` contained), never a status/attention fill.
4. **The shell carries no aggregate figure → zero count-up, no orchestrated GSAP sequence.** Motion is the inherited `draw` heading-rule sweep + CSS hover/drawer transitions only. Reduced-motion → final-state, mandatory. This is the correct posture for chrome (contrast with the data screens' one-count-up-per-screen rule).
5. **No data-destructive action in the shell.** Sign out is a reversible session action (no confirm dialog, unchanged from v1.0). `DestructiveConfirmDialog` is not triggered anywhere in Phase 18.
6. **FIX-01 is the single functional change**, precisely scoped: detect `verify_email` pending flow (unverified) vs wrong-creds, inline `warning` Alert + inline Resend (re-POST login with `SUPPORTS_RESEND=True`), user stays on `LoginPage`. Plus the NEW `/verify-email/:key` route that closes a real gap (the backend already emails that link; the frontend had no route). One backend settings flag, no new endpoint, no data-model change.
7. **RTL / Jalali / Decimal / owner-scoped backend untouched.** The rail sits at the logical start and mirrors; `<html dir/lang>` stays in lockstep via the existing `LocaleProvider` effect; no data-layer, endpoint, or wire-type change (FIX-01's flag + the frontend verify route consume existing allauth surfaces).
8. **Zero new npm dependency.** `createAppTheme` gains a `mode` param (in-repo), a nav rail + `ThemeModeProvider` + `VerifyEmailPage` + `NotFoundPage` are new in-repo components, and `augmentation.d.ts` needs no change (same slot names, different values). Icon export names are verified in-container before import (project idiom).
