# Phase 18 — UI Review (UIQA-01)

**Audited:** 2026-07-23
**Baseline:** `18-UI-SPEC.md` (APPROVED 6/6) + `18-RESEARCH.md` light-WCAG table + `ALMANAC-DESIGN-SYSTEM.md` (LOCKED)
**Scope:** Phase-18 shell (NavRail/AppBar/Router), auth-shell (Login/Signup/VerifyEmail), NotFoundPage, Settings Theme section, and the NEW light "ivory paper" theme (D-03) cross-cutting on every prior screen.
**Audit matrix reasoned:** {dark, light} × {LTR, RTL} × {motion, reduced-motion}, WCAG-AA.
**Screenshots:** NOT captured — pixel/browser fidelity deferred to UAT-01 per audit scope (a Vite dev server is up on :5173, but this is a code-and-contrast-level audit; browser rendering is a human-UAT gate). Contrast ratios computed directly from `tokens.ts` hexes.

---

## Verdict: FINDINGS (1 BLOCKER) — do NOT sign UIQA-01 clean until the blocker is fixed

The dark theme is AA-clean (inherited, previously audited). The **NEW light variant carries one task-breaking regression and three contrast pairs that fall short of the spec's asserted AA claims.** The shell's structure, RTL discipline, copy, spacing, motion guards, and gold-reserved discipline are all correct.

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 4/4 | All new keys present with en/fa parity + ZWNJ; warning-vs-error tone split correct; no generic labels |
| 2. Visuals | 3/4 | Clear hierarchy + aria-labelled icon buttons, but the primary recovery affordance on 404/verify collapses visually in light (see Color) |
| 3. Color | 2/4 | **BLOCKER:** primary-colored text Links = turq `#48C4B0` render at **1.85:1** on ivory in light mode (illegible); + 3 figure colors below AA for normal text |
| 4. Typography | 4/4 | Frozen 5-variant ramp consumed exactly; two weights; no 6th ad-hoc size |
| 5. Spacing | 4/4 | 8-point tokens; 44×44 targets everywhere; RAIL_W=240 documented as layout geometry |
| 6. Experience Design | 4/4 | Full loading/error/404 state coverage; reduced-motion honored; FOUC-safe theme read; aria-current + MUI focus trap |

**Overall: 21/24** — but a BLOCKER gates the verdict regardless of the total.

---

## Light-Variant Contrast Table (computed from `theme/tokens.ts`, WCAG 2.x)

Grounds: ivory `#F4EEDD` (`background.default`), parchment `#EAE3CF` (`background.paper` — cards/rail/tables). AA normal text = 4.5:1; AA large/graphical = 3:1.

| Essential pair | Ratio | AA-normal | Spec claimed | Verdict |
|----------------|-------|-----------|--------------|---------|
| `text.primary` lapis `#0C1330` on ivory | **15.74** | PASS | ~15 | ✅ matches |
| `text.primary` lapis on parchment | **14.23** | PASS | ~15 | ✅ |
| `text.secondary` `#4C5680` on ivory | **6.14** | PASS | ~6 (non-ess.) | ✅ |
| `text.secondary` on parchment | **5.55** | PASS | — | ✅ |
| ink-on-turq **fill** `#0C1330` on `#48C4B0` | **8.51** | PASS | ✅ | ✅ CTA buttons safe |
| ivory-on-garnet **fill** `#F4EEDD` on `#B24A41` | **4.59** | PASS | ✅ | ✅ error fill safe |
| gold ink `#9A7327` on ivory | **3.73** | **FAIL** | ~4.6 ✅ | ⚠️ spec claim wrong |
| gold ink `#9A7327` on parchment | **3.37** | **FAIL** | ~4.6 | ⚠️ |
| grow olive `#6E7A2E` on ivory | **4.04** | **FAIL** | ~4.7 ✅ | ⚠️ spec claim wrong |
| grow olive `#6E7A2E` on parchment | **3.65** | **FAIL** | ~4.7 | ⚠️ |
| garnet `#B24A41` on ivory | **4.59** | PASS | ~4.8 | ✅ (marginal) |
| garnet `#B24A41` on parchment | **4.15** | **FAIL** | ~4.8 ✅ | ⚠️ fails on card ground |
| **turq `#48C4B0` as TEXT on ivory** | **1.85** | **FAIL (severe)** | spec said use `#2E8577` | 🛑 **BLOCKER** |
| (spec's intended turq-text `#2E8577` on ivory, *not implemented*) | 3.82 | FAIL | — | would still fail normal-text AA |
| gold graphic/large (indicator bar, Masthead rule, active icon) `#9A7327` on parchment | 3.37–3.73 | n/a (3:1 graphical) | graphic | ✅ passes 3:1 |

**Bottom line:** the UI-SPEC's asserted light-variant AA ratios (gold ~4.6, grow ~4.7, garnet ~4.8) are **optimistic by ~0.5–1.0**. The identity/graphic uses (gold indicator bar, Masthead rule, active icon) clear the 3:1 graphical threshold and are fine. But **every one of gold/grow/garnet fails 4.5:1 as normal-size essential text**, and the turq-as-text path is catastrophic.

---

## Top 3 Priority Fixes

1. **BLOCKER — Primary text Links are illegible in light mode (turq `#48C4B0` = 1.85:1 on ivory).** MUI `<Link color="primary">` resolves to `primary.main` = turq unchanged in the light tokens, with no mode-based darkening. This is the *primary recovery affordance* on `NotFoundPage` ("Back to dashboard"), `VerifyEmailPage` (success "Log in" + error "Log in"), and the cross-links on `LoginPage`/`SignupPage`. In light mode a user cannot see the link — the 404 and verify-success flows dead-end. **Fix:** add a light-mode text-turquoise token and either (a) add a `MuiLink` styleOverride mapping `color="primary"` to a darkened turq per mode, or (b) point these CTAs at `text.primary`/an accessible token. Note the spec's own suggested `#2E8577` still only reaches 3.82:1 — pick a value ≥ 4.5:1 (e.g. deepen toward `#1F6F62`-range) and verify.

2. **WARNING — gold-ink / grow / garnet figure text fails AA on ivory & parchment.** On the re-skinned data screens (Phases 15–17) rendered in light mode, body-size income figures (`gold.main #9A7327` = 3.73/3.37), positive deltas (`grow #6E7A2E` = 4.04/3.65), and liability/cheque-due figures (`garnet #B24A41` = 4.59 ivory / **4.15 parchment**) are below 4.5:1. **Fix:** darken the three light figure inks until each clears 4.5:1 on **parchment** (the worse, card/table ground) — e.g. push gold toward ~`#7E5E1F` (already 5.17 on ivory) for text, grow toward a deeper olive, garnet a touch darker. Re-run the table above after the nudge.

3. **WARNING — the UI-SPEC contrast claims are unverified transcriptions and should be corrected.** The spec asserts these pairs pass 4.5:1; they do not. Correct the `18-UI-SPEC §Color` AA notes (and `18-RESEARCH` light table) to reflect the computed ratios and the graphical-vs-text distinction, so a future reader does not trust the false "✅ 4.6:1" labels.

---

## Detailed Findings

### Pillar 1: Copywriting (4/4)
- All Phase-18 new keys verified present with **en/fa parity**: `common:{primaryNavLabel, openNavDrawer, closeNavDrawer, notFoundHeading, notFoundBody, backToDashboard}`, `settings:{themeHeading, themeLight, themeDark, themeSystem}`, `auth:{emailUnverified, resendVerification, resendSuccess, resendError, verifyHeading, verifying, verifySuccess, verifyError}`.
- Nav labels correctly **reuse** existing namespaced keys (`common:*MenuItem`, `assets:nav`, `goals:nav`, `predictions:nav`, `achievements:nav`) — no invented destination copy (`NavRail.tsx:50-74`).
- FIX-01 tone is correct: unverified path uses `severity="warning"` + `auth:emailUnverified` (guidance-first), distinct from the garnet `severity="error"` wrong-creds alert (`LoginPage.tsx:97-110`). No generic "Submit/OK/Error" labels.
- **Minor nit (not scored down):** `common:closeNavDrawer` is defined but never wired — the AppBar hamburger only ever sets `openNavDrawer` aria; the temporary Drawer closes via backdrop/Esc with no labelled close control (`AppBar.tsx:44`). Harmless; MUI handles Esc/backdrop.

### Pillar 2: Visuals (3/4)
- Clear focal hierarchy: `Masthead` serif `sectionHeading` + gold rule anchors every heading; the active nav row is "lit" (gold indicator bar + weight-600 label + gold icon) as the illuminated-manuscript margin (`NavRail.tsx:92-107`).
- Icon-only controls are all labelled: hamburger (`aria-label openNavDrawer`), account (`settingsMenuLabel`), theme toggles (`Tooltip` + `aria-label` per option, `ThemeModeToggle.tsx:24-38`), verify spinner (`aria-label verifying`).
- Verify-success uses a `MarkEmailReadOutlined` confirmation glyph (`color="primary"`) — good affirmative signal.
- **Docked one point:** the sole recovery affordance on 404 and verify screens is a `<Link>` whose color is the failing turq (see Color). Visually the "Back to dashboard" / "Log in" CTA all but disappears against ivory — a hierarchy/visibility failure in the light half of the matrix.

### Pillar 3: Color (2/4)
- **Gold-reserved discipline: PASS.** In the shell gold appears ONLY on the active-nav indicator bar + active icon + Masthead rule (`NavRail.tsx:97-100`, `Masthead.tsx:76`); CTAs are turq `contained` (`LoginPage.tsx:122`, `SignupPage.tsx:58`, `SettingsPage.tsx:183`); no gold-filled button/chip anywhere (`theme/index.ts:113-124` bans it). Identity semantics preserved across both modes.
- **One factory, one provider: PASS.** `createAppTheme(direction, mode)` branches `const p = mode === "light" ? lightTokens : darkTokens` with `palette.mode` set so MUI auto-contrasts un-themed slots (`theme/index.ts:16-40`); no parallel theme tree. FOUC-safe synchronous read in `ThemeModeProvider` `useState(read)` (`ThemeModeProvider.tsx:44`).
- **BLOCKER — turq-as-text 1.85:1 in light mode.** `lightTokens.turq` stays the fill hex `#48C4B0` (`tokens.ts:67`) and `primary.main = p.turq` (`index.ts:31`). Every `<Link>` (default `color="primary"`) therefore paints text at `#48C4B0` on ivory = **1.85:1**: `NotFoundPage.tsx:24`, `VerifyEmailPage.tsx:60,71`, `LoginPage.tsx:127`, `SignupPage.tsx:63`. The spec (§Color) explicitly required a separate darkened turq-*text* token (`#2E8577`) for ivory — it was never implemented; there is no `MuiLink` override and no light text-turq token. Dark mode is fine (turq on ink ≈ 6–7:1); this is a light-variant-only regression.
- **WARNING — three figure inks below AA-normal** (see contrast table): gold `#9A7327`, grow `#6E7A2E`, garnet `#B24A41` all fail 4.5:1 for body-size text, garnet failing specifically on the parchment card/table ground (4.15:1). These are the income / positive-delta / liability figures on the light-rendered Phase 15–17 screens — squarely in UIQA-01's "every prior screen in light" scope.

### Pillar 4: Typography (4/4)
- Consumes the frozen Phase-13 five-variant ramp verbatim: `sectionHeading` (Playfair 24/600) for wordmark + all Mastheads, `subtitle1` (20/400) for Settings section labels (`SettingsPage.tsx:132,141,146,164`), `body1` (16) for nav labels + status copy, `microLabel` for eyebrows. No 6th ad-hoc size introduced (`theme/index.ts:41-76`).
- Two weights per family (400/600). `dir="ltr"` preserved on email/password inputs (`LoginPage.tsx:115,120`). Wordmark rendered `component="div"` so it doesn't inject a competing page heading (`AppBar.tsx:54`).

### Pillar 5: Spacing (4/4)
- 8-point tokens throughout (`p:3`, `mb:2/3`, `pt:8`, `gap:1/2`) — all MUI-spacing multiples, no arbitrary px.
- Every interactive target honors 44×44: nav rows (`minHeight:44`, `NavRail.tsx:93`), hamburger + account IconButtons (`sx width/height 44`, `AppBar.tsx:47,68`), theme toggle group `size="small"` ToggleButtons (MUI min 40 — acceptable, tooltip-wrapped).
- `RAIL_W = 240` documented as fixed chrome geometry, not a spacing token (`NavRail.tsx:34-36`); 3px indicator bar is the sanctioned exception.

### Pillar 6: Experience Design (4/4)
- **State coverage complete.** Loading: `CircularProgress aria-label` on VerifyEmail + inherited protected/lazy fallbacks. Error: FIX-01 three-way `reason` branch (`unverified-email` warning + inline Resend / `invalid-credentials` garnet / `network` generic) (`LoginPage.tsx:30-42`), verify `error` state, disabled-in-flight Resend + submit buttons. 404: `<Route path="*">` correctly placed LAST after all real routes (`Router.tsx:124-125`).
- **Reduced-motion honored.** `draw()` snaps to final `scaleX:1` under `prefers-reduced-motion` (`draw.ts:22-24`); temporary Drawer `transitionDuration={reduceMotion ? 0 : undefined}` (`NavRail.tsx:162,177`); theme swap is an instant MUI re-render (no added transition). Zero count-up in chrome, as required.
- **RTL: PASS.** Rail anchors from `theme.direction` (`NavRail.tsx:160`), active bar uses `borderInlineStart` logical prop, AppBar mirrors via flex + RTL plugin. No hardcoded left/right anywhere in the shell.
- **A11y:** `<nav aria-label>`, `aria-current="page"` on active row, MUI Drawer focus-trap/Esc/backdrop, account menu keyboard-navigable. Sign out is a plain reversible session action — correctly no confirm dialog (no data-destructive control in the shell).
- **Cross-impact note (root cause lives in Color, not here):** the blocker degrades the *completion* of the 404 and verify-success recovery flows in light mode — the state machinery is correct, but the exit CTA is invisible. Flagged so it is not lost.

---

## Registry Safety

Not applicable — no `components.json`, MUI (not shadcn), **zero new npm dependency** this phase (`git`-confirmed via UI-SPEC §Registry Safety). No third-party registry blocks to audit.

---

## Files Audited
- `frontend/src/theme/tokens.ts`, `frontend/src/theme/index.ts`
- `frontend/src/app/NavRail.tsx`, `frontend/src/app/AppBar.tsx`, `frontend/src/app/Router.tsx`, `frontend/src/app/App.tsx`
- `frontend/src/features/auth-shell/LoginPage.tsx`, `SignupPage.tsx`, `VerifyEmailPage.tsx`
- `frontend/src/components/NotFoundPage.tsx`
- `frontend/src/features/settings/SettingsPage.tsx`
- `frontend/src/features/theme/ThemeModeProvider.tsx`, `ThemeModeToggle.tsx`
- `frontend/src/features/locale/LocaleProvider.tsx`
- `frontend/src/components/almanac/Masthead.tsx`, `frontend/src/motion/draw.ts`, `frontend/src/motion/index.ts`
- `frontend/src/i18n/locales/{en,fa}/{common,settings,auth}.json` (key-parity verified)
