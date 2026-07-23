# Phase 18: Shell + auth + polish - Context

**Gathered:** 2026-07-23
**Status:** Ready for planning

<domain>
## Phase Boundary

The **final v1.1 phase.** Re-skin the app *shell* into the almanac identity and close out milestone quality debt. Four bundled deliverables:

1. **UISC-04** — App-shell re-skin: `AppBar`/nav, `Router` chrome (loaders, redirects, 404), the Settings screen (`SettingsPage` + `NotificationsSection`), and the auth screens (`LoginPage`/`SignupPage`/email-verify) in the almanac language.
2. **FIX-01** — Login distinguishes an unverified email from wrong credentials, with a resend affordance.
3. **UIQA-01** — A `/gsd-ui-review` visual audit passes: RTL + light/dark + reduced-motion + WCAG-AA contrast across the restyled app.
4. **UIQA-02 / UAT-01** — One real-browser human UAT (EN + FA/RTL) that also **absorbs the accumulated open human-UAT items** from Phases 13–17 and the 4 open v1.0 items (P2/P10/P11/P12).

**Still a theme/skin + one small functional fix — NOT a re-platform.** v1.0 data layer, RTL/Jalali/Decimal engine, `@mui/x-charts`, and owner-scoped backend stay untouched. Only permitted new dep remains `gsap`/`@gsap/react` (already in the tree).

**⚠ Scope note for the planner:** two decisions below (D-01 persistent nav rail, D-03 light theme variant) expand this beyond a pure re-skin. This phase is large and heterogeneous — expect to split into multiple waves (or sub-phases) at plan time: shell/nav, auth+FIX-01, Settings, the light-theme token layer, then the audit+UAT gate.

</domain>

<decisions>
## Implementation Decisions

### Navigation structure (UISC-04)
- **D-01: Persistent left nav rail on desktop; hamburger drawer on mobile.** Replace today's dropdown `Menu`-in-`AppBar` pattern (see `app/AppBar.tsx`) with a fixed left rail (icon + label per destination) at desktop breakpoints, collapsing to a temporary Drawer below a breakpoint. This is a structural nav change, not paint-only.
  - Preserve the existing conditional-item behavior: the **Achievements** item stays hidden when `gamification_enabled === false` (currently driven by `useUserSettingsQuery`).
  - The top `AppBar` is retained for global chrome (`LanguageToggle`, `NotificationBell`, account/sign-out menu, Settings entry); the **rail owns primary destination nav**. Planner to resolve exact division + RTL mirroring (rail sits at the logical start) + 44×44 targets.

### Auth / login fix (UISC-04 + FIX-01)
- **D-02: Inline unverified-email handling on the login screen.** When login fails specifically because the email is unverified, show a distinct inline `Alert` ("verify your email") plus an inline **"Resend verification email"** action — user stays on `LoginPage`. Wrong-credentials keeps the existing generic error. (Today `LoginPage.tsx` collapses every failure into `auth:authError`/`common:genericError`.)
  - **Research item:** confirm how django-allauth signals "email not verified" on login and which endpoint resends the verification email — `lib/api/allauthClient.ts` has no resend/verify helper yet, so one must be added. New i18n keys (`auth:emailUnverified`, `auth:resendVerification`, success/failure toasts) en+fa.

### Theme scope (UIQA-01)
- **D-03: Ship the light "ivory paper" theme variant in addition to the dark almanac theme** (promoting what REQUIREMENTS listed as a stretch into v1.1 scope). UIQA-01's audit then covers BOTH themes in LTR+RTL + reduced-motion + WCAG-AA.
  - Extends the Phase-13 `createAppTheme` / `tokens.ts` foundation rather than replacing it. Planner/researcher to define: token deltas for the light palette (ivory paper / lapis-on-ivory / gold), the toggle mechanism (Settings control + honor `prefers-color-scheme` on first load), and persistence (reuse the user-settings pattern via `useUserSettings`, or localStorage — researcher to confirm whether a settings field should be added).
  - **This roughly doubles the visual-audit surface** — size accordingly.

### Milestone close-out (UIQA-02 / UAT-01 / OPS-01)
- **D-04: One consolidated EN + FA/RTL browser UAT** in Phase 18 that absorbs every open visual human-UAT item — Phases 13 (`/dev/almanac`), 14 (`/dev/almanac`), 15 (front page), 16 (forward-looking screens), 17 (ledger screens), plus the 4 open v1.0 items (P2/P10/P11/P12) — rather than re-opening each per-screen.
- **D-05: OPS-01 (live Telegram bot token rotation) is a tracked operator action that does NOT block the UI milestone.** Its code seal is already verified (Phase 13); the live rotation is surfaced as a release checklist item, not a Phase-18 gate.

### Claude's Discretion
- Settings + auth screens beyond FIX-01 are a **pure almanac re-skin** — no new capability, reuse existing forms/hooks/validation.
- `Router` chrome (protected-route redirect, loading states, 404/empty) restyled to almanac surfaces; no routing behavior change.
- Running `/gsd-ui-review` for UIQA-01 and driving the audit-fix loop.
- Exact rail↔AppBar responsibility split, breakpoint values, and the light-theme toggle placement in Settings.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Design system + milestone direction (LOCKED)
- `.planning/design/ALMANAC-DESIGN-SYSTEM.md` — the locked almanac identity (palette, type, motion, surfaces); the source for the light "ivory paper" variant tokens (D-03).
- `.planning/REQUIREMENTS.md` — UISC-04, UIQA-01, UIQA-02, FIX-01, UAT-01, OPS-01 definitions + the milestone-wide constraints.
- `.planning/ROADMAP.md` — Phase 18 line + the milestone Guardrails block.
- `.planning/v1.1-PLAN.md` — milestone phase breakdown (group 6 = shell/auth/polish/review).

### Milestone close-out inputs
- `.planning/milestones/v1.0-MILESTONE-AUDIT.md` — the 4 open v1.0 human-UAT items (P2/P10/P11/P12) to absorb (D-04).
- `.planning/phases/13-design-system-foundation/13-HUMAN-UAT.md` — open `/dev/almanac` visual pass.
- `.planning/phases/14-signature-primitives/14-HUMAN-UAT.md` — open `/dev/almanac` visual pass.
- `.planning/phases/15-dashboard-net-worth-front-page/15-HUMAN-UAT.md` — open front-page visual pass.
- `.planning/phases/16-forward-looking-screens/16-HUMAN-UAT.md` — open 3-screen visual pass.
- `.planning/phases/17-ledger-screens/17-HUMAN-UAT.md` — open 7-screen visual pass.

### Prior-phase decisions to honor
- `.planning/phases/13-design-system-foundation/13-CONTEXT.md` — theme/motion/font foundation (D-03 extends it).
- `.planning/phases/17-ledger-screens/17-CONTEXT.md` — most-recent decision grammar (DestructiveConfirmDialog, hero guards, Stamp scope) for consistency.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `frontend/src/app/AppBar.tsx` + `AppBar.test.tsx` — current nav (dropdown Menu, LanguageToggle, NotificationBell, sign-out, gamification-conditional Achievements item). Rail refactor starts here.
- `frontend/src/app/Router.tsx` + `Router.test.tsx` — route table + protected-route redirect chrome.
- `frontend/src/features/auth-shell/{LoginPage,SignupPage}.tsx` (+ tests) — auth screens; `LoginPage` is the FIX-01 site.
- `frontend/src/features/settings/{SettingsPage,NotificationsSection}.tsx` (+ tests) — Settings re-skin + likely light-theme toggle home.
- `frontend/src/auth/{AuthProvider,authStore,ProtectedRoute}.tsx` — auth state; unchanged behavior, restyle only where visible.
- `frontend/src/theme/{index.ts (createAppTheme),tokens.ts,augmentation.d.ts,emotionCache.ts}` — Phase-13 theme foundation; light variant (D-03) extends `tokens.ts` + `createAppTheme`.
- `frontend/src/components/almanac/*` — Masthead/StatFigure/LedgerTable/Stamp/DestructiveConfirmDialog + the settle/draw/stagger motion helpers, for shell surfaces.
- `frontend/src/lib/api/{allauthClient.ts,useUserSettings.ts}` — login/session; allauthClient needs a resend-verification helper added (FIX-01).
- i18n: `frontend/src/i18n/locales/{en,fa}/{common,settings,auth}.json` — add nav-rail labels, FIX-01 keys, theme-toggle label (en+fa parity + ZWNJ).

### Established Patterns
- Nav item i18n + 44×44 targets + RTL-logical-start ordering already encoded in `AppBar.tsx` — carry into the rail.
- Theme is applied via the existing MUI provider (Phase 13) — the light variant must flow through the same provider/toggle, not a parallel theme tree.
- Reduced-motion guard + Persian-digit + Decimal/`formatMoney` discipline apply to every restyled surface (milestone constraint).

### Integration Points
- Rail ↔ AppBar chrome division; theme toggle ↔ `useUserSettings` (or localStorage); resend-verification ↔ allauth endpoint; `/gsd-ui-review` audit ↔ the full restyled surface (both themes).

</code_context>

<specifics>
## Specific Ideas

- Left rail visual reference: icon + label rows, logical-start aligned, current-route lit (almanac gold accent) — analogous to the illuminated-manuscript margin. Planner to align with ALMANAC-DESIGN-SYSTEM.md.
- Light theme is "ivory paper" (not a naive color inversion) — lapis/garnet ink on warm ivory, gold preserved.

</specifics>

<deferred>
## Deferred Ideas

- New product features (full-data export, seasonal forecasting, goal pace, gamification levels, transaction import) — remain v1.2+ candidates (PROJECT.md → Active), not this phase.
- Re-platforming off MUI — explicitly rejected for v1.1.
- Nyquist coverage gaps (Phase 3 no VALIDATION.md, Phase 7 non-compliant) — optional cleanup, not gated by Phase 18.

</deferred>

---

*Phase: 18-shell-auth-polish*
*Context gathered: 2026-07-23*
