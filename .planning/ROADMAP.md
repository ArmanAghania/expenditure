# Roadmap: Expenditure — Bilingual Personal Finance Tracker

## Milestones

- ✅ **v1.0 MVP** — Phases 1–12 (shipped 2026-07-19) — full detail in `milestones/v1.0-ROADMAP.md`
- 🚧 **v1.1 "Ledger Almanac"** — Phases 13–18 (UI/UX overhaul, in progress)

## Phases

<details>
<summary>✅ v1.0 MVP (Phases 1–12) — SHIPPED 2026-07-19</summary>

- [x] Phase 1: Infrastructure & Multi-Tenant Foundation (8/8 plans) — completed 2026-07-11
- [x] Phase 2: Locale, Calendar & RTL Foundation (7/7 plans) — completed 2026-07-12
- [x] Phase 3: Accounts & Categories (6/6 plans) — completed 2026-07-13
- [x] Phase 4: Transactions, Transfers, Income & Reporting (10/10 plans) — completed 2026-07-14
- [x] Phase 5: Notification Dispatcher Skeleton (9/9 plans) — completed 2026-07-16
- [x] Phase 6: Cheques & Recurring Bills/Installments (12/12 plans) — completed 2026-07-17
- [x] Phase 7: Document Attachments & Receipt Storage (8/8 plans) — completed 2026-07-17
- [x] Phase 8: Asset Foundation — Manual Valuation & Currency Holdings (8/8 plans) — completed 2026-07-17
- [x] Phase 9: Live Market Pricing — Gold, Crypto & TSE (8/8 plans) — completed 2026-07-17
- [x] Phase 10: Net Worth, Valuation & Data Export (8/8 plans) — completed 2026-07-18
- [x] Phase 11: Goals & Spend Prediction (8/8 plans) — completed 2026-07-18
- [x] Phase 12: Gamification (10/10 plans) — completed 2026-07-19

Definition of done: 51/51 v1 requirements Complete; milestone audit PASSED (6/6 integration seams, 7/7 E2E flows, 0 blockers). See `milestones/v1.0-MILESTONE-AUDIT.md`.

</details>

### 🚧 v1.1 "Ledger Almanac" — UI/UX overhaul (Phases 13–18)

**Goal:** re-skin + re-compose the whole app into the Persian financial-almanac identity — editorial front page, illuminated-manuscript palette (lapis/gold/turquoise/garnet), serif figures, dense ledger data, the signature Jalali **year-wheel**, and a restrained GSAP motion layer — **without touching the v1.0 data layer, RTL/Jalali/Decimal engine, or owner-scoped backend.** Direction LOCKED: `.planning/design/ALMANAC-DESIGN-SYSTEM.md` · plan: `.planning/v1.1-PLAN.md` · reqs: `.planning/REQUIREMENTS.md`.

- [ ] Phase 13: Design-system foundation — almanac MUI theme + self-hosted fonts + GSAP motion layer (UITH-01/02/03; + OPS-01 rotate Telegram token) — **4 plans, 3 waves** — code executed + verified (17/17 automated must-haves; FE 551/551, BE 616, build exit 0); **2 human-UAT items open** (see `13-HUMAN-UAT.md`)
  - [x] 13-01-PLAN.md — OPS-01: code seal verified (single interpolation site + httpx WARNING pin + value-less .env.example; 81 notifications tests) — ⚠ **live token rotation pending operator** (security) [Wave 1]
  - [x] 13-02-PLAN.md — UITH-02: self-host the three @fontsource faces + close the missing Vazirmatn import [Wave 1]
  - [x] 13-03-PLAN.md — UITH-01: extend createAppTheme (almanac palette/type/shape/hairline + MUI v9 augmentation) [Wave 2]
  - [x] 13-04-PLAN.md — UITH-03: GSAP motion layer (reduced-motion guard + settle/draw/stagger) + DEV /dev/almanac gallery — ⚠ **visual browser pass pending human** [Wave 3]
- [ ] Phase 14: Signature primitives — Masthead/StatFigure/LedgerTable/Stamp/Card set + the `YearWheel` (a11y fallback) + ink-line chart restyle (UICO-01/02/03) — **6 plans, 2 waves** — code executed + verified (24/24 automated must-haves; almanac 52/52, FE 606/606, build exit 0); **1 human-UAT item open** (`/dev/almanac` visual pass — see `14-HUMAN-UAT.md`)
  - [x] 14-01-PLAN.md — UICO-01: theme Card/Button/Chip/Dialog overrides (D-14-01) + reusable DestructiveConfirmDialog [Wave 1]
  - [x] 14-02-PLAN.md — UICO-01: StatFigure (opt-in count-up) + Masthead + Stamp [Wave 1]
  - [x] 14-03-PLAN.md — UICO-01: LedgerTable/LedgerRow (gold total row, states, stagger, mini-bars) [Wave 1]
  - [x] 14-04-PLAN.md — UICO-02: YearWheel custom SVG + always-in-DOM a11y table + toggle [Wave 1]
  - [x] 14-05-PLAN.md — UICO-03: reusable ink-line x-charts config/wrapper (config-only, live charts untouched) [Wave 1]
  - [x] 14-06-PLAN.md — barrel + extend /dev/almanac gallery (demo per primitive incl. YearWheel toggle + ink-line) [Wave 2]
- [ ] Phase 15: Dashboard / Net-worth = the almanac front page (UISC-01) — flagship — **6 plans, 4 waves** · FULL-STACK (read-only YearWheel endpoint) — code executed + verified (20/20 automated must-haves; backend 623, FE 653, build exit 0; zero new dep, no migration); **1 human-UAT item open** (front-page visual pass — see `15-HUMAN-UAT.md`)
  - [x] 15-01-PLAN.md — read-only `year_wheel` service + `YearWheelView` + url + test_year_wheel.py (D-01/D-01a null-degrade, IDOR-safe; 7 tests) [Wave 1]
  - [x] 15-02-PLAN.md — promote `subtractDecimals` → lib/money/ + rewire 3 imports (D-04) [Wave 1]
  - [x] 15-03-PLAN.md — `useYearWheelQuery` + decimal-safe movers/insight selectors + frontpage i18n (D-03/D-04) [Wave 2]
  - [x] 15-04-PLAN.md — Headline (ivory + settle + lede + movers) + YearWheelSection (null-boundary degrade) [Wave 3]
  - [x] 15-05-PLAN.md — LedgerBand (gold total + gold-assay + ink-line trend) + DueBand (Stamps) + conditional PullQuote [Wave 3]
  - [x] 15-06-PLAN.md — FrontPage assembly + load sequence + reduced-motion + Router redirect + AppBar flag (D-02/D-02a) [Wave 4]
- [ ] Phase 16: Forward-looking screens — Goals, Spend forecast, Achievements (UISC-02) — **5 plans, 2 waves** · FRONTEND-ONLY re-skin — code executed + verified (10/10 automated must-haves; FE 683/683, tsc clean, build exit 0; zero new dep, no data-layer change); **1 human-UAT item open** (3-screen visual pass — see `16-HUMAN-UAT.md`)
  - [x] 16-01-PLAN.md — shared foundation: promote addDecimals → lib/money/decimalMath + rewire LedgerBand; reusable almanacBarChartSx (D-02); +2 predictions i18n keys (series.delta/total) en+fa + parity gate [Wave 1]
  - [x] 16-02-PLAN.md — Goals quest ledger: almanac GoalCard (Stamp + turq draw bar) + GoalsPage Masthead + one aggregate StatFigure money hero (D-03) + reversible-delete/Undo preserved [Wave 2]
  - [x] 16-03-PLAN.md — Spend forecast: 3-figure predicted/actual/delta ledger table (D-01, gold total via addDecimals, delta-only color) + KEPT almanac-restyled BarChart (D-02) [Wave 2]
  - [x] 16-04-PLAN.md — Achievements figures: StreakHero raw-settle count-up (plain int, NOT StatFigure — D-03) + PointsTally/Widget surfaces + AchievementsPage Masthead + 5-state/opt-out preserved [Wave 1]
  - [x] 16-05-PLAN.md — Achievements gold-seal (D-04): bespoke earned gold ring+glyph on BadgeCard (no fill, no Stamp) + neutral locked + BadgeGallery stagger [Wave 1]
- [ ] Phase 17: Ledger screens — Transactions, Cheques, Recurring, Accounts, Assets, Categories, Income sources (UISC-03) — **8 plans, 2 waves** · FRONTEND-ONLY re-skin — code executed + verified (38/38 automated must-haves; FE 703/703, tsc clean; zero new dep, no data-layer/endpoint change); **1 human-UAT item open** (7-screen visual pass — see `17-HUMAN-UAT.md`)
  - [x] 17-01-PLAN.md — shared foundation: backward-compatible LedgerTable/LedgerRow extension (figure-optional + actions slot + meta cell; LedgerBand + 9 tests stay green) + all new i18n (col.* headers, 3 hero.* eyebrows, recurring:delete.*) en/fa [Wave 1]
  - [x] 17-02-PLAN.md — Transactions (dense screen-local table + FilterBar/SummarySection re-skin + month-spend hero, single-currency-guarded; reversible delete preserved) [Wave 2]
  - [x] 17-03-PLAN.md — Cheques (dense table + Stamp status D-02 + client-derived overdue; FSM/transitions/reversible-delete preserved) [Wave 2]
  - [x] 17-04-PLAN.md — Recurring (dense accordion-in-table + lighter markers; delete → DestructiveConfirmDialog, Undo removed — the one D-03 behavior change) [Wave 2]
  - [x] 17-05-PLAN.md — Assets (dense table + gold-assay D-04 on gold rows only + blend-safe total-value hero + StalePriceBadge; manual delete → DestructiveConfirmDialog, currency delete reversible) [Wave 2]
  - [x] 17-06-PLAN.md — Accounts (extended LedgerTable + total-balance hero, single-currency-guarded; archive-only, no delete introduced) [Wave 2]
  - [x] 17-07-PLAN.md — Categories (two-column figure-absent extended LedgerTable; delete → DestructiveConfirmDialog, 409 in-use branch preserved) [Wave 2]
  - [x] 17-08-PLAN.md — Income sources (single-column figure-absent extended LedgerTable; archive-only, no-delete test-locked) [Wave 2]
- [ ] Phase 18: Shell + auth + polish — nav/Settings/auth almanac skin, `/gsd-ui-review`, RTL/light-dark/reduced-motion/a11y pass, human UAT (UISC-04, UIQA-01/02, FIX-01, UAT-01) — **7 plans, 4 waves** · pure-frontend (no backend change; FIX-01 resend = re-POST login) — code executed + verified (26/26 automated must-haves; FE 738/738, tsc clean, build exit 0, zero new dep; UIQA-01 two-theme audit driven to clean — light-mode contrast blocker fixed); **1 consolidated human-UAT open** (EN+FA browser pass absorbing Phases 13–17 + v1.0 P2/P10/P11/P12 — see `18-HUMAN-UAT.md`)
  - [x] 18-01-PLAN.md — Theme-mode foundation (D-03): createAppTheme(direction, mode) + light "ivory paper" tokens + FOUC-safe ThemeModeProvider/useThemeMode + ThemeModeToggle + LocaleProvider/App wiring + settings:theme* i18n [Wave 1]
  - [x] 18-02-PLAN.md — Auth client + shell i18n: allauthClient FIX-01 reason branch (verify_email-specific) + allauthVerifyEmail (no backend change) + all common/auth shell keys en/fa [Wave 1]
  - [x] 18-03-PLAN.md — LoginPage FIX-01 (warning Alert + inline Resend re-call, disabled/toast) + SignupPage almanac reskin [Wave 2]
  - [x] 18-04-PLAN.md — VerifyEmailPage (public /verify-email/:key landing, POST-on-mount states) + NotFoundPage almanac 404 [Wave 2]
  - [x] 18-05-PLAN.md — Settings Theme section (Light/Dark/System toggle, immediate-apply outside RHF) + almanac reskin [Wave 2]
  - [x] 18-06-PLAN.md — Nav rail + mobile drawer (D-01: active-lit gold, gamification-gated, RTL logical-start) + slimmed AppBar + Router shell layout + /verify-email/:key + catch-all 404 routes [Wave 3]
  - [x] 18-07-PLAN.md — UIQA-01 two-theme audit + consolidated EN+FA/RTL HUMAN-UAT (absorbs Phases 13–17 + v1.0 P2/P10/P11/P12 + FIX-01 live round-trip; OPS-01 non-gating D-05) [Wave 4]

**Guardrails:** keep MUI (theme, not re-platform); one new dep (`gsap`/`@gsap/react`); fonts self-hosted; Decimal/`formatMoney` + Persian-digit + RTL parity + reduced-motion on every surface; radial charts get a tabular/aria fallback; app stays shippable each phase.

## Progress

| Phase | Milestone | Plans | Status | Completed |
|-------|-----------|-------|--------|-----------|
| 1. Infrastructure & Multi-Tenant Foundation | v1.0 | 8/8 | Complete | 2026-07-11 |
| 2. Locale, Calendar & RTL Foundation | v1.0 | 7/7 | Complete | 2026-07-12 |
| 3. Accounts & Categories | v1.0 | 6/6 | Complete | 2026-07-13 |
| 4. Transactions, Transfers, Income & Reporting | v1.0 | 10/10 | Complete | 2026-07-14 |
| 5. Notification Dispatcher Skeleton | v1.0 | 9/9 | Complete | 2026-07-16 |
| 6. Cheques & Recurring Bills/Installments | v1.0 | 12/12 | Complete | 2026-07-17 |
| 7. Document Attachments & Receipt Storage | v1.0 | 8/8 | Complete | 2026-07-17 |
| 8. Asset Foundation — Manual Valuation & Currency Holdings | v1.0 | 8/8 | Complete | 2026-07-17 |
| 9. Live Market Pricing — Gold, Crypto & TSE | v1.0 | 8/8 | Complete | 2026-07-17 |
| 10. Net Worth, Valuation & Data Export | v1.0 | 8/8 | Complete | 2026-07-18 |
| 11. Goals & Spend Prediction | v1.0 | 8/8 | Complete | 2026-07-18 |
| 12. Gamification | v1.0 | 10/10 | Complete | 2026-07-19 |
| 13. Design-system foundation | v1.1 | 4/4 | Verified* — human-UAT open | - |
| 14. Signature primitives | v1.1 | 6/6 | Verified* — human-UAT open | - |
| 15. Dashboard / Net-worth front page | v1.1 | 6/6 | Verified* — human-UAT open | - |
| 16. Forward-looking screens | v1.1 | 5/5 | Verified* — human-UAT open | - |
| 17. Ledger screens | v1.1 | 8/8 | Verified* — human-UAT open | 2026-07-23 |
| 18. Shell + auth + polish | v1.1 | 7/7 | Verified* — human-UAT open | 2026-07-23 |

*Full phase details, success criteria, and cross-cutting constraints for v1.0 are archived in `.planning/milestones/v1.0-ROADMAP.md`.*
