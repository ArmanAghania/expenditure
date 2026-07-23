---
phase: 18-shell-auth-polish
verified: 2026-07-23T18:05:00Z
status: human_needed
score: 26/26 automated must-haves verified
overrides_applied: 0
human_verification:
  - test: "Consolidated EN + FA/RTL real-browser UAT (UIQA-02 / UAT-01) — 14-item checklist in 18-HUMAN-UAT.md, both themes × both locales × reduced-motion"
    expected: "Every shell/auth/absorption item renders correctly in Light/Dark/System × EN/FA-RTL; rail mirrors to logical start; Persian digits/ZWNJ intact; reduced-motion → final-state; ivory-paper AA-legible; gold identity-only"
    why_human: "jsdom cannot assert pixel fidelity, RTL mirroring, reduced-motion behavior, or Persian tabular numerals; inherently a real-browser gate. INTENTIONALLY DEFERRED by the user (2026-07-23), mirroring Phase 13–17 close-out; tracked as open debt (18-HUMAN-UAT.md status: partial)."
  - test: "FIX-01 live email round-trip"
    expected: "Unverified-email login → warning Alert + inline Resend (disabled in-flight, toast) → open emailed verification link → /verify-email/:key → verifying → success → Log-in → sign in succeeds; wrong password → generic garnet error (no enumeration)"
    why_human: "Requires a real SMTP send + inbox + click-through of a single-use allauth key; cannot be exercised in jsdom. On the deferred UAT checklist (item 4)."
  - test: "v1.0 absorption items P10/P11/P12 (functional live beats + Excel CSV)"
    expected: "CSV ZIP opens in Excel with Persian/BOM + dual dates (P10); live prediction beat renders /goals & /spend-forecast (P11); reconcile beat idempotent + /achievements + opt-out (P12)"
    why_human: "Live Celery beats, external Excel, and email are outside the jsdom harness; absorbed into 18-HUMAN-UAT.md (items 12–14)."
---

# Phase 18: Shell + Auth + Polish Verification Report

**Phase Goal:** App shell re-skin (persistent nav rail + mobile drawer, Router chrome, Settings, auth screens) in the almanac identity; FIX-01 login distinguishes unverified-email from wrong credentials + inline Resend + new public /verify-email/:key route; UIQA-01 two-theme (dark + new light "ivory paper") visual audit passes; UIQA-02/UAT-01 one consolidated EN+FA/RTL browser UAT. Zero new dependency; theme, not re-platform.
**Verified:** 2026-07-23T18:05:00Z
**Status:** human_needed (automated portion fully verified; the inherently-human browser UAT was intentionally deferred by the user)
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | `createAppTheme('ltr','light')` yields light palette (ivory ground/parchment paper/lapis text) | ✓ VERIFIED | `theme/index.ts:26,36-39`; `tokens.ts:62-84`; `theme.test.ts:86-93` (green) |
| 2 | `createAppTheme('ltr')` (no mode) still yields the dark almanac palette unchanged | ✓ VERIFIED | `index.ts:21` default `="dark"`; `theme.test.ts:95-99` asserts mode dark + `#0C1330` |
| 3 | ThemeModeProvider resolves system→concrete + persists explicit choice to localStorage; FOUC-safe synchronous read; invalid stored value → system | ✓ VERIFIED | `ThemeModeProvider.tsx:34,41,44,61`; `useState<Mode>(read)` sync; 6 tests green |
| 4 | App renders under ONE ThemeProvider = `createAppTheme(direction, resolvedMode)`; ThemeModeProvider mounted outermost | ✓ VERIFIED | `LocaleProvider.tsx` grep==1; `App.tsx` ThemeModeProvider grep==3 |
| 5 | allauthLogin returns `unverified-email` only on a `verify_email` flow (id-specific, not `flows.length`); envelope-tolerant | ✓ VERIFIED | `allauthClient.ts:98-105` `f.id === "verify_email"`; 12 tests green |
| 6 | allauthLogin returns `invalid-credentials` w/o verify_email flow; `ok:true` on 200+auth; `network` on throw | ✓ VERIFIED | `allauthClient.ts:81,106,108`; tests cover all branches |
| 7 | allauthVerifyEmail POSTs `/auth/email/verify {key}` via CSRF-primed postJson → `{ok:res.ok}` | ✓ VERIFIED | `allauthClient.ts:141-149` |
| 8 | No backend change; no `SUPPORTS_RESEND` flag; no `/auth/email/verify/resend` anywhere; resend = re-call allauthLogin | ✓ VERIFIED | `git diff e0a2600..HEAD -- backend/` empty; `grep -r SUPPORTS_RESEND\|verify/resend src/` → none |
| 9 | LoginPage: `unverified-email` → warning Alert + inline Resend, user stays; invalid → garnet; network → generic | ✓ VERIFIED | `LoginPage.tsx` markers (emailUnverified/severity="warning"/resendVerification); 7 tests green |
| 10 | Resend re-calls allauthLogin, disabled in-flight, toasts; JWT bridge `/api/auth/token/` + dir=ltr preserved | ✓ VERIFIED | LoginPage grep (allauthLogin, /api/auth/token/); test "JWT bridge with X-CSRFToken" green |
| 11 | SignupPage re-skinned (Masthead) with no behavior change | ✓ VERIFIED | 18-03 SUMMARY + SignupPage.test green; allauthSignup preserved |
| 12 | VerifyEmailPage POSTs on mount (useParams `:key`), shows verifying→success/error; public route | ✓ VERIFIED | `VerifyEmailPage.tsx` (allauthVerifyEmail+useParams grep==5, no react-router-dom); 3 tests green |
| 13 | NotFoundPage renders almanac 404 (`common:notFoundHeading`) + Back-to-dashboard link to `/` | ✓ VERIFIED | NotFoundPage grep (notFoundHeading, `to="/"`); 2 tests green |
| 14 | Settings shows Theme section (Light/Dark/System) bound to useThemeMode; immediate-apply; does NOT dirty RHF form | ✓ VERIFIED | SettingsPage grep (ThemeModeToggle/themeHeading); 9 tests green incl. does-not-dirty assertion |
| 15 | Persistent rail (≥md permanent Drawer) + mobile temporary Drawer at logical start; hamburger opens drawer <md | ✓ VERIFIED | `NavRail.tsx:171-197` two Drawers; AppBar hamburger `onMenuClick`; 4+6 tests green |
| 16 | Active route "lit" (gold `borderInlineStart` + `aria-current="page"`), path-prefix via useLocation; RTL logical anchor | ✓ VERIFIED | `NavRail.tsx:82,87,96-97,160`; no `borderLeft/borderRight`; anchor from theme.direction |
| 17 | Achievements row gamification-gated; every other destination unconditional; redundant Net worth item gone | ✓ VERIFIED | `NavRail.tsx:70-74,122,158`; AppBar has no destination/networth keys |
| 18 | AppBar slimmed: wordmark, LanguageToggle, NotificationBell, account menu = Settings + Sign out only | ✓ VERIFIED | `AppBar.tsx:54-83`; destinations removed; 6 tests green |
| 19 | Router registers public `/verify-email/:key` + catch-all `path="*"` 404 placed LAST; `/net-worth→/` redirect + DEV-gallery guard preserved | ✓ VERIFIED | `Router.tsx:60,125,87,114`; catch-all is final Route; 4 tests green |
| 20 | Light-variant WCAG-AA fix landed: link `#1F6F62`, gold `#7A5A1C`, grow `#5C6626`, garnet `#A63E36`; regression-locked ≥4.5:1 | ✓ VERIFIED | `tokens.ts:71-80`; `index.ts:119-126` MuiLink light override; `theme.test.ts:106-165` computed-contrast lock |
| 21 | UIQA-01 two-theme audit run + blocker driven to clean | ✓ VERIFIED | `18-UI-REVIEW.md` (1 blocker + 2 warnings); fix commits `e174a8b`, `13bfacb` |
| 22 | Full frontend suite green | ✓ VERIFIED | Re-ran in-container: **738 passed / 102 files** |
| 23 | tsc --noEmit clean | ✓ VERIFIED | Re-ran in-container: TSC CLEAN |
| 24 | vite build exits 0; DEV gallery tree-shaken from prod bundle | ✓ VERIFIED | Re-ran: exit 0; `grep -rl AlmanacGallery dist/` → none |
| 25 | Zero new npm dependency across the phase | ✓ VERIFIED | `git diff e0a2600..HEAD -- frontend/package.json frontend/package-lock.json` empty |
| 26 | Consolidated EN+FA/RTL HUMAN-UAT absorbs Phases 13–17 + v1.0 P2/P10/P11/P12 + FIX-01 round-trip; OPS-01 noted non-gating | ✓ VERIFIED (artifact) | `18-HUMAN-UAT.md` 14 items incl. P2/P10/P11/P12 + FIX-01 + OPS-01 note |
| — | Browser UAT execution (UIQA-02 / UAT-01) confirms overhaul end-to-end | ? HUMAN | Inherently human; intentionally DEFERRED by user — see Human Verification |

**Score:** 26/26 automated must-haves verified. Remaining item (browser UAT execution) is a human-only gate, deferred by user decision.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `frontend/src/theme/tokens.ts` | dark+light token groups, AA-fixed light inks | ✓ VERIFIED | lightTokens with `#1F6F62`/`#7A5A1C`/`#5C6626`/`#A63E36` |
| `frontend/src/theme/index.ts` | `createAppTheme(direction, mode)` + light MuiLink override | ✓ VERIFIED | mode branch + PRIMARY_LINK_COLORS override |
| `frontend/src/theme/theme.test.ts` | light variant + UIQA-01 regression lock | ✓ VERIFIED | 17 tests incl. computed-contrast lock |
| `frontend/src/features/theme/ThemeModeProvider.tsx` | FOUC-safe provider + useThemeMode | ✓ VERIFIED | sync `useState(read)`, union-validated, persisted |
| `frontend/src/features/theme/ThemeModeToggle.tsx` | Light/Dark/System toggle | ✓ VERIFIED | consumed by SettingsPage |
| `frontend/src/lib/api/allauthClient.ts` | FIX-01 reason branch + allauthVerifyEmail | ✓ VERIFIED | verify_email-specific, envelope-tolerant |
| `frontend/src/features/auth-shell/LoginPage.tsx` | FIX-01 three-way UI + inline Resend | ✓ VERIFIED | warning/garnet/generic + Resend re-call |
| `frontend/src/features/auth-shell/VerifyEmailPage.tsx` | public /verify-email/:key landing | ✓ VERIFIED | POST-on-mount states, turq Log-in CTA |
| `frontend/src/components/NotFoundPage.tsx` | almanac 404 | ✓ VERIFIED | heading/body + Back-to-dashboard |
| `frontend/src/features/settings/SettingsPage.tsx` | Theme section outside RHF | ✓ VERIFIED | does-not-dirty test green |
| `frontend/src/app/NavRail.tsx` | responsive rail, active-lit, gamification-gated | ✓ VERIFIED | 200 lines, two Drawers, logical anchoring |
| `frontend/src/app/AppBar.tsx` | slimmed global chrome + hamburger | ✓ VERIFIED | Settings+SignOut only |
| `frontend/src/app/Router.tsx` | shell layout + 2 new routes | ✓ VERIFIED | shared mobileOpen, catch-all LAST |
| `.planning/phases/18-shell-auth-polish/18-UI-REVIEW.md` | UIQA-01 audit | ✓ VERIFIED | blocker found + fixed |
| `.planning/phases/18-shell-auth-polish/18-HUMAN-UAT.md` | consolidated UAT | ✓ VERIFIED | 14 items, absorbs 13–17 + v1.0 |

### Key Link Verification

| From | To | Via | Status |
|------|----|----|--------|
| LocaleProvider | createAppTheme(direction, resolvedMode) | useThemeMode().resolvedMode | ✓ WIRED |
| App.tsx | ThemeModeProvider | outermost provider | ✓ WIRED |
| allauthLogin | `flows[].id === 'verify_email'` | reason branch | ✓ WIRED |
| allauthVerifyEmail | `/auth/email/verify` | CSRF-primed postJson | ✓ WIRED |
| LoginPage Resend | allauthLogin(email,password) | re-POST auto-resend | ✓ WIRED |
| VerifyEmailPage | allauthVerifyEmail(key) | useEffect + useParams | ✓ WIRED |
| Router | NavRail + AppBar | shared mobileOpen state | ✓ WIRED |
| NavRail | useLocation active match | aria-current + gold borderInlineStart | ✓ WIRED |
| Router | NotFoundPage catch-all | `<Route path="*">` LAST | ✓ WIRED |
| Router | VerifyEmailPage | public `/verify-email/:key` route | ✓ WIRED |
| SettingsPage | useThemeMode (ThemeModeToggle) | Paper section outside RHF | ✓ WIRED |
| index.ts MuiLink override | lightTokens.turqText | light-mode primary-link darkening | ✓ WIRED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full suite | `vitest run` | 738 passed / 102 files | ✓ PASS |
| Type safety | `tsc --noEmit` | clean | ✓ PASS |
| Prod build | `vite build` | exit 0 (9.2s) | ✓ PASS |
| DEV gallery not shipped | `grep -rl AlmanacGallery dist/` | none | ✓ PASS |
| Zero new dep | `git diff e0a2600..HEAD -- package*.json` | empty | ✓ PASS |
| No backend touch | `git diff e0a2600..HEAD -- backend/` | empty | ✓ PASS |
| i18n en/fa parity | node key-diff (common/auth/settings) | all OK | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| UISC-04 | 18-01..06 | App shell re-skin (AppBar/nav/Router/Settings/auth) | ✓ SATISFIED | NavRail/AppBar/Router/Settings/auth screens + light theme all verified in code + tests |
| FIX-01 | 18-02, 18-03 | Login distinguishes unverified vs wrong creds + resend | ✓ SATISFIED (code) | allauthClient three-way branch + LoginPage warning Alert + inline Resend; live email round-trip is human (below) |
| UIQA-01 | 18-07 | `/gsd-ui-review` audit passes (RTL/light-dark/reduced-motion/AA) | ✓ SATISFIED | 18-UI-REVIEW.md; blocker + 2 warnings fixed (tokens/index/theme.test) + regression-locked |
| UIQA-02 | 18-07 | Real-browser human visual UAT (EN + FA/RTL) end-to-end | ? NEEDS HUMAN | 18-HUMAN-UAT.md authored (status partial); browser pass deferred by user |
| UAT-01 | 18-07 | Clear 4 open v1.0 human-UAT items (P2/P10/P11/P12) | ? NEEDS HUMAN | Absorbed into 18-HUMAN-UAT.md items 11–14; browser/live pass deferred |

No orphaned requirements: all 5 IDs mapped to Phase 18 in REQUIREMENTS.md are accounted for by plans.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | UI-REVIEW BLOCKER (light-mode turq link 1.85:1) | ✅ RESOLVED | Fixed in `e174a8b` (turqText `#1F6F62` + MuiLink override); regression-locked in theme.test.ts |
| `common.json` closeNavDrawer | — | defined-but-unwired i18n key | ℹ️ Info | Removed per SUMMARY; MUI handles Esc/backdrop close. Non-blocking |

No stubs, no TODO/FIXME/placeholder, no empty-data returns, no unwired state in the phase's modified files.

### Human Verification Required

The single remaining gate is the **consolidated EN + FA/RTL real-browser UAT (UIQA-02 / UAT-01)**, documented in `18-HUMAN-UAT.md` (14 items). Per the phase design (D-04) and the user's decision on 2026-07-23, this browser pass was **intentionally deferred and tracked as open debt** (status: partial), mirroring how Phases 13–17 closed. It is NOT a failure — it is an inherently-human gate that jsdom cannot assert.

1. **Shell + theme + RTL browser walk** — Toggle Light/Dark/System × EN/FA-RTL; confirm rail mirrors to logical start, active-lit gold on correct edge, ≥44×44 targets, Persian digits/ZWNJ intact, ivory-paper AA-legible, gold identity-only, reduced-motion → final-state.
2. **FIX-01 live email round-trip** — Unverified login → warning Alert + Resend → emailed link → `/verify-email/:key` → success → log in; wrong password → generic garnet (no enumeration).
3. **v1.0 absorption (P10/P11/P12)** — Excel CSV Persian/BOM + dual dates; live prediction beat on /goals & /spend-forecast; reconcile beat idempotency + /achievements + opt-out.

### Gaps Summary

No automated gaps. Every code-verifiable must-have across all 7 plans is VERIFIED against the actual codebase (not just SUMMARY claims): the light "ivory paper" theme factory, FOUC-safe mode state machine, the pure-frontend FIX-01 three-way reason branch (backend untouched, no phantom resend flag/endpoint), the public /verify-email/:key landing, the almanac 404, the Settings theme section (outside RHF), and the D-01 nav-rail/AppBar/Router shell restructure. The UIQA-01 audit found and drove a real light-mode contrast blocker to clean, now regression-locked with computed WCAG ratios in theme.test.ts. Automated baseline re-confirmed live: 738 tests green, tsc clean, vite build exit 0 with the DEV gallery tree-shaken, zero new dependency, zero backend change.

The only open item is the inherently-human browser UAT (UIQA-02 / UAT-01), deferred by explicit user decision and tracked in 18-HUMAN-UAT.md — hence overall status **human_needed**, with the full automated portion verified.

---

_Verified: 2026-07-23T18:05:00Z_
_Verifier: Claude (gsd-verifier)_
