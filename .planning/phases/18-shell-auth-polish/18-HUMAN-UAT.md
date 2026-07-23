---
status: partial
phase: 18-shell-auth-polish
source: [18-VERIFICATION.md, 18-UI-REVIEW.md, 13-HUMAN-UAT.md, 14-HUMAN-UAT.md, 15-HUMAN-UAT.md, 16-HUMAN-UAT.md, 17-HUMAN-UAT.md, v1.0-MILESTONE-AUDIT.md]
started: 2026-07-23T14:30:00Z
updated: 2026-07-23T14:30:00Z
---

# Phase 18 — Consolidated Milestone-Closing Human UAT

> **The single EN + FA/RTL real-browser pass that closes v1.1 (D-04).** It absorbs every open visual human-UAT item from Phases 13–17 and the 4 open v1.0 items (P2/P10/P11/P12), plus the FIX-01 live email round-trip. Every item here is human-only — jsdom cannot assert pixel fidelity, RTL mirroring, reduced-motion behavior, Persian tabular numerals, or a real email round-trip. Automated baseline is green (738 tests, tsc clean, `vite build` exit 0, zero new dep) and the UIQA-01 two-theme audit was driven to clean (the light-mode link-contrast blocker fixed).

## Test Matrix

Run each section across: **theme** `Light` / `Dark` / `System` (Settings → Theme) × **locale** `EN` / `FA (RTL)` (AppBar LanguageToggle) × **reduced-motion** on/off (OS setting). "Both themes/locales" below means walk the item in at least Light-EN, Dark-EN, and Light-FA/RTL.

## Current Test

[awaiting human testing]

## Tests

### 1. Shell — nav rail, AppBar, account menu (both themes × both locales)
expected: Desktop (≥md) shows the persistent left rail with icon+label destinations; the active route is "lit" with the gold indicator on the logical-start edge and `aria-current="page"`. AppBar keeps only global chrome (wordmark, LanguageToggle, NotificationBell, account menu = Settings + Sign out). Under FA/RTL the rail mirrors to the logical start and the lit bar sits on the correct edge. Every nav row + chrome control is ≥44×44. Achievements item is hidden when gamification is opted out.
result: [pending]

### 2. Shell — mobile drawer (resize < md)
expected: Below the `md` breakpoint the rail collapses to a hamburger; tapping it opens a temporary Drawer with the same destinations; it closes via backdrop/Esc/selection. ≥md the permanent rail returns. Correct in both themes and RTL.
result: [pending]

### 3. Light "ivory paper" theme fidelity (Settings → Theme: Light)
expected: Ivory paper is not a naive inversion — lapis/garnet ink on warm ivory, gold preserved as identity only (never a CTA/nav fill). All essential text is AA-legible on ivory/parchment (post-fix: links `#1F6F62`, gold `#7A5A1C`, grow `#5C6626`, garnet `#A63E36`). Links (404 "Back to dashboard", VerifyEmail "Log in", auth cross-links) are clearly legible. System mode follows the OS; unset OS → dark identity default.
result: [pending]

### 4. FIX-01 live email round-trip (functional)
expected: Attempt a login with a real but unverified email + correct password → a warning Alert ("verify your email") with an inline **Resend verification email** action (disabled in-flight, success/error toast); user stays on the login page. Wrong password → generic garnet error (no enumeration). Click the emailed verification link → lands on `/verify-email/:key` → shows verifying → success → the Log-in link → sign in succeeds.
result: [pending]

### 5. Reduced-motion (OS reduce-motion ON)
expected: The whole shell renders final-state — no rail/drawer slide, no count-up, no stagger persisting. Every animated surface honors the guard.
result: [pending]

### 6. Absorption — Phase 13 (`/dev/almanac` gallery visual pass)
expected: The DEV `/dev/almanac` gallery renders every primitive correctly in both themes (note: OPS-01 live Telegram token rotation is a D-05 release-checklist operator action, **NOT** a UI gate here).
result: [pending]

### 7. Absorption — Phase 14 (`/dev/almanac` primitives visual pass)
expected: Masthead / StatFigure / LedgerTable / Stamp / Card set / YearWheel (incl. a11y table toggle) / ink-line charts render correctly in both themes.
result: [pending]

### 8. Absorption — Phase 15 (front page visual pass)
expected: Dashboard front page — masthead, headline figure + lede + movers, YearWheel, composition ledger + gold-assay — matches the approved mockup in both themes and RTL.
result: [pending]

### 9. Absorption — Phase 16 (Goals / Spend forecast / Achievements visual pass)
expected: Goals quest ledger + Stamp + turq draw bar; Spend-forecast predicted/actual/delta table + kept almanac BarChart; Achievements gold-seal on earned badges only. Both themes.
result: [pending]

### 10. Absorption — Phase 17 (7 ledger screens visual pass)
expected: Transactions / Cheques / Recurring / Accounts / Assets / Categories / Income sources dense ledger tables; cheque Stamp states; gold-assay on gold rows only; single un-blended count-up heroes; garnet DestructiveConfirmDialog. Both themes + RTL + Persian tabular figures.
result: [pending]

### 11. Absorption — v1.0 P2 (RTL / Jalali visual pass)
expected: Jalali dates and RTL layout render correctly across the app in FA; Persian digits + ZWNJ intact.
result: [pending]

### 12. Absorption — v1.0 P10 (CSV ZIP in Excel — functional)
expected: Open the exported CSV ZIP in Excel and confirm Persian/BOM renders and the dual (Jalali + Gregorian) date columns are present and correct.
result: [pending]

### 13. Absorption — v1.0 P11 (live prediction beat + browser pass)
expected: The live spend-prediction Celery beat fires; `/goals` and `/spend-forecast` render live values correctly in the browser.
result: [pending]

### 14. Absorption — v1.0 P12 (live reconcile beat + idempotency + browser pass)
expected: The gamification reconcile beat fires and is idempotent (no double-award); `/achievements` renders live; the opt-out hides Achievements (nav item + screen).
result: [pending]

## Summary

total: 14
passed: 0
issues: 0
pending: 14
skipped: 0
blocked: 0

## Notes

- **OPS-01 (live Telegram bot token rotation)** is a D-05 release-checklist operator action, **NOT** a Phase-18 UI gate. Its code seal was verified in Phase 13; the live rotation is tracked as an operator to-do for release, independent of this UAT.

## Gaps
