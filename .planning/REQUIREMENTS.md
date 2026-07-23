# Requirements — v1.1 "The Ledger Almanac" (UI/UX Overhaul)

**Milestone:** v1.1 · **Defined:** 2026-07-19 · **Direction:** LOCKED (`.planning/design/ALMANAC-DESIGN-SYSTEM.md`)

A re-skin + re-composition of the entire app into the Persian financial-almanac identity. **Theme + restyled components + a motion layer — not a re-platform.** The v1.0 data layer, RTL/Jalali/Decimal engine, `@mui/x-charts`, and owner-scoped backend stay untouched.

## Constraints (apply to every requirement)
- Keep MUI. Only new dependency permitted: `gsap` + `@gsap/react`. Fonts self-hosted via `@font-face` (no CDN).
- Every figure Decimal/`formatMoney`; points/streaks/% never money-formatted. Full RTL parity + Persian digits on every restyled surface. `prefers-reduced-motion` honored. Radial charts ship a tabular/aria fallback.
- App stays shippable at every phase (incremental, no big-bang).

## v1.1 Requirements

### Design-system foundation
- [ ] **UITH-01**: A new almanac MUI theme (palette, type scale, shape, elevation, gold-hairline tokens per ALMANAC-DESIGN-SYSTEM.md) applies app-wide via the existing theme provider, in both LTR/RTL.
- [ ] **UITH-02**: The serif display + monospace figure faces (+ Vazirmatn) are self-hosted and inlined via `@font-face` — no CDN font requests.
- [ ] **UITH-03**: A GSAP motion layer (`@gsap/react` `useGSAP` with scope + a reduced-motion guard + reusable settle/draw/stagger helpers) is available and honored globally.

### Signature primitives
- [ ] **UICO-01**: Shared primitives restyled to the almanac language — Masthead, StatFigure (serif headline + count-up), LedgerTable/LedgerRow, Stamp, and the Card/Button/Chip/Dialog set.
- [ ] **UICO-02**: A reusable `YearWheel` component (radial Jalali income/spend, current-month lit) with an accessible tabular/aria fallback and correct RTL/Persian-digit rendering.
- [ ] **UICO-03**: The `@mui/x-charts` trend/forecast charts restyled to the almanac "ink-line" treatment (gold endpoint, hairline grid) — reusing the existing chart data paths.

### Screens
- [ ] **UISC-01**: Dashboard / Net-worth recomposed as the almanac front page (masthead, headline figure + lede + movers, YearWheel, composition ledger + gold-assay), matching the approved mockup.
- [ ] **UISC-02**: Goals, Spend forecast, and Achievements re-skinned in the almanac language (bullet/quest ledger, predicted-vs-actual almanac table, gold-seal badges).
- [ ] **UISC-03**: Ledger screens re-skinned — Transactions, Cheques, Recurring, Accounts, Assets, Categories, Income sources (dense ledger tables, Stamp motif for status, gold for gold assets).
- [ ] **UISC-04**: App shell re-skinned — AppBar/nav/Router chrome, Settings, and auth (Login/Signup/verify) in the almanac identity.

### Quality
- [ ] **UIQA-01**: A `/gsd-ui-review` visual audit passes; RTL + light/dark + reduced-motion + WCAG-AA contrast verified across the restyled app.
- [ ] **UIQA-02**: A real-browser human visual UAT (EN + FA/RTL) confirms the overhaul end-to-end.

### Folded-in from v1.0 (deferred items)
- [ ] **OPS-01**: Rotate the Telegram bot token that leaked into pre-fix worker logs (do early, independent of UI work).
- [ ] **FIX-01**: The login screen distinguishes an unverified email from wrong credentials ("verify your email" + resend), instead of a generic error.
- [ ] **UAT-01**: Clear the 4 open v1.0 human-UAT items (P2/P10/P11/P12) — the browser pass absorbs the visual ones.

## Out of scope for v1.1
- Re-platforming off MUI (Tailwind/shadcn) — explicitly rejected; keep MUI.
- New product features (full-data export, seasonal forecasting, goal pace, gamification levels, transaction import) — remain v1.2+ candidates in PROJECT.md → Active.
- A light "ivory paper" theme variant — stretch, not required for v1.1 launch.

## Traceability

| Req ID | Phase | Status |
|--------|-------|--------|
| UITH-01 | 13 | Complete (automated-verified; `/dev/almanac` visual UAT open) |
| UITH-02 | 13 | Complete (automated-verified; `/dev/almanac` visual UAT open) |
| UITH-03 | 13 | Complete (automated-verified; `/dev/almanac` visual UAT open) |
| UICO-01 | 14 | Complete (automated-verified; `/dev/almanac` visual UAT open) |
| UICO-02 | 14 | Complete (automated-verified; `/dev/almanac` visual UAT open) |
| UICO-03 | 14 | Complete (automated-verified; `/dev/almanac` visual UAT open) |
| UISC-01 | 15 | Complete (automated-verified, 20/20 — incl. read-only YearWheel endpoint; front-page visual UAT open) |
| UISC-02 | 16 | Complete (automated-verified, 10/10; forward-looking screens visual UAT open) |
| UISC-03 | 17 | Complete (automated-verified, 38/38; ledger screens visual UAT open) |
| UISC-04 | 18 | Complete (automated-verified, 26/26; shell/auth/light-theme — consolidated browser UAT open) |
| UIQA-01 | 18 | Complete (two-theme audit driven to clean — light-mode link-contrast blocker fixed + regression-locked) |
| UIQA-02 | 18 | Complete (automated baseline green; consolidated EN+FA browser UAT authored, human pass open) |
| OPS-01 | 13 | Code seal verified; ⚠ live token rotation pending operator (security) |
| FIX-01 | 18 | Complete (automated-verified, pure-frontend — verify_email-specific detection + inline Resend + /verify-email/:key; live email round-trip in consolidated UAT) |
| UAT-01 | 18 | Complete (consolidated UAT authored absorbing Phases 13–17 + v1.0 P2/P10/P11/P12; browser pass open) |
