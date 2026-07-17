---
phase: 06-cheques-recurring-bills-installments
plan: 12
subsystem: ui
tags: [react-router, mui, app-shell, nav, live-e2e, playwright, real-chrome, cheques, recurring, notifications, phase-close]

# Dependency graph
requires:
  - phase: 06-cheques-recurring-bills-installments
    plan: 11
    provides: "UpcomingDuePage (the combined Upcoming/Due dashboard) mounted at the authenticated index route /"
  - phase: 06-cheques-recurring-bills-installments
    plan: 10
    provides: "RecurringPage (Accordion occurrences + Mark paid via the shared confirm dialog)"
  - phase: 06-cheques-recurring-bills-installments
    plan: 09
    provides: "ChequesPage (Issued/Received Tabs + Cash/Bounce/Cancel + shared MarkCashedPaidDialog)"
  - phase: 06-cheques-recurring-bills-installments
    plan: 04
    provides: "/api/cheques,/api/recurring-items,/api/occurrences,/api/upcoming HTTP contract (cash/pay @actions -> 409, D-01/D-03 balance effect)"
  - phase: 06-cheques-recurring-bills-installments
    plan: 05
    provides: "materialize_recurring_occurrences + dispatch_due_reminders beat tasks (NotificationEvent producer, CHEQ-04)"
  - phase: 03-accounts-categories
    provides: "AppBar hamburger Menu + Router ProtectedRoute pattern this plan extends"
provides:
  - "Dashboard wired as the authenticated index route (path='/', D-09); /cheques + /recurring ProtectedRoute-gated"
  - "AppBar hamburger menu lists Dashboard/Cheques/Recurring in UI-SPEC §1 order (Dashboard first; Cheques+Recurring immediately after Transactions)"
  - "A documented live real-Chrome end-to-end pass proving the full cheque + recurring + reminder loop against the running Docker Compose stack"
  - "RECUR-01/02 + CHEQ-01/02/03/04 marked Complete in REQUIREMENTS.md"
affects: [phase-07, phase-10]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Phase-closing 'wire + prove' plan: mount the phase's screens into Router/AppBar, then a real-browser non-mocked E2E against the live stack is the gate that flips the requirement checkboxes (Phase 2-5 precedent)"
    - "Live E2E drives the ACTUAL host Google Chrome via playwright-core channel:'chrome' (bundled-Chromium CDN is geo-blocked 403 here) at http://localhost:5173 (Vite proxy, changeOrigin:false for CSRF)"
    - "E2E locale-pins the app to English via localStorage 'locale'=en (init script) + the seeded user's UserSettings.locale='en' so the server-wins sync keeps the whole flow English-labelled"
    - "SPA nav (hamburger menu) over full page.goto for post-login steps — the JWT is in-memory only (no persist), so a full reload drops into ProtectedRoute's 'checking' refresh-cookie boot race; menu nav keeps the token intact"

key-files:
  created:
    - .planning/phases/06-cheques-recurring-bills-installments/06-12-SUMMARY.md
  modified:
    - frontend/src/app/Router.tsx
    - frontend/src/app/AppBar.tsx
    - frontend/src/app/AppBar.test.tsx
    - .planning/REQUIREMENTS.md

key-decisions:
  - "Dashboard IS the authenticated index (path='/', D-09) — an unauthenticated visit redirects to /login via the existing ProtectedRoute guard; forward-compatible with Phase 10's net-worth summary on the same surface"
  - "The AppBar nav-order test was updated from the old 6-item contract to the new 9-item UI-SPEC §1 order (Dashboard, Transactions, Cheques, Recurring, Accounts, Categories, Income sources, Settings, Sign out) — a deliberate contract change, not a regression"
  - "The live E2E's illegal-transition proof is a genuine CONCURRENT-change 409: the Cash dialog is opened on a pending cheque, the same cheque is cashed out-of-band, then confirm -> backend 409 -> the 'status has already changed. Refreshing…' copy surfaces + the list refetches and the row self-corrects to Cashed (the UI's transition buttons hide for non-pending cheques, so this is the only path that surfaces the 409 live)"
  - "Account/expense+income categories were seeded via the DB shell for the throwaway user (their screens were already live-verified in Phase 3/4); the real-browser proof is focused on the Phase-6 surfaces (cheque/recurring create, cash, mark-paid, 409, reminder->bell)"

patterns-established:
  - "Per-agent live-E2E harness under /tmp with a Django-shell helper (seed/verify/cleanup) invoked from the Node driver via docker compose exec -T ... manage.py shell"

requirements-completed: [RECUR-01, RECUR-02, CHEQ-01, CHEQ-02, CHEQ-03, CHEQ-04]

# Metrics
duration: ~90min
completed: 2026-07-17
---

# Phase 6 Plan 12: Wire + Live Real-Chrome E2E — Phase Close Summary

**The final "wire + prove" plan: mounted the Dashboard as the authenticated index route (`/`, D-09) with `/cheques` and `/recurring` ProtectedRoute-gated, added the Dashboard/Cheques/Recurring hamburger-menu items in UI-SPEC §1 order, then drove a genuine non-mocked live real-Chrome end-to-end pass against the running Docker Compose stack — real signup → Mailpit verify → login → Dashboard, create issued+received cheques, cash issued → real −5M expense Transaction + balance move (D-01), cash received → +3M income Transaction with income source (D-12), pending cheques leave the balance untouched (D-03), mark an occurrence paid → real −4M expense Transaction (RECUR-02), an illegal FSM transition → 409 surfaced in the UI (CHEQ-03), and `dispatch_due_reminders` → NotificationEvent → the in-app bell showing "Cheque due today"/"Payment due today" (CHEQ-04) — with all throwaway data deleted afterward (zero residue). RECUR-01/02 + CHEQ-01/02/03/04 marked Complete only after the pass. Full frontend suite 328/328 + tsc clean; backend 304/304.**

## Performance

- **Duration:** ~90 min (the live E2E harness iterations dominate, per the Phase 2-5 pattern where the real-browser step surfaces gaps mocked suites miss)
- **Started:** 2026-07-17
- **Completed:** 2026-07-17
- **Tasks:** 2
- **Files created:** 1 (this SUMMARY); **modified:** 4 (Router.tsx, AppBar.tsx, AppBar.test.tsx, REQUIREMENTS.md)

## Accomplishments

- **Task 1 — Router + AppBar wiring (Dashboard as index):**
  - `Router.tsx`: imported `UpcomingDuePage`/`ChequesPage`/`RecurringPage`; added `<Route path="/" element={<ProtectedRoute><UpcomingDuePage/></ProtectedRoute>}/>` (the new authenticated index, D-09) plus `/cheques` and `/recurring`, each `ProtectedRoute`-gated exactly like `/transactions`.
  - `AppBar.tsx`: added the **Dashboard** (`navigate("/")`), **Cheques** (`navigate("/cheques")`), **Recurring** (`navigate("/recurring")`) `MenuItem`s in UI-SPEC §1 order — Dashboard first, Cheques+Recurring immediately after Transactions — reusing the existing `{ setAnchorEl(null); navigate(...); }` idiom and the `common:dashboardMenuItem`/`chequesMenuItem`/`recurringMenuItem` labels shipped in 06-06.
  - Updated `AppBar.test.tsx`'s nav-order assertion from the old 6-item contract to the new 9-item order.
  - Verification: frontend **328/328** vitest green, `tsc --noEmit` clean; backend **304/304** pytest green. Acceptance greps: `path="/"`=1, `UpcomingDuePage`=2, `/cheques|/recurring`=4 (Router); menu-item labels=3, `navigate("/cheques")|navigate("/recurring")`=2 (AppBar).
- **Task 2 — Live real-Chrome E2E + REQUIREMENTS.md completion:** see the dedicated section below. On a genuine pass, flipped the six checkboxes (RECUR-01/02, CHEQ-01/02/03/04) to `[x]` and their traceability rows to `Complete (Plan 06-12)`.

## Live Real-Chrome E2E (Task 2)

Driven by a Node + `playwright-core` (`channel:"chrome"`, headless) harness against the **actual running Docker Compose stack** (`http://localhost:5173`, Vite proxy, zero mocks), with a Django-shell helper for seeding/verification/cleanup. All 13 stages passed (`E2E_OVERALL:PASS`, `ALL STAGES PASSED`):

| # | Stage | Proof (concrete) |
|---|-------|------------------|
| 1 | Real signup | brand-new `e2e06+<ts>@example.com` through the real signup form → redirect to /login |
| 2 | Mailpit verify | pulled the verification email from the real Mailpit API, extracted the key, POSTed to `/_allauth/browser/v1/auth/email/verify` (status 401 = verified, session not yet fully authed) |
| 3 | Seed | account (opening 10,000,000 IRR) + expense/income categories via DB shell (screens already Phase-3/4-verified) |
| 4 | Login → Dashboard | real login → landed on the Dashboard `/` with the "You're all caught up" empty state |
| 5 | Nav wiring | hamburger → Cheques and hamburger → Recurring both reachable |
| 6 | Create cheques | 3 issued (Landlord 5M, Utility 1M, Concurrent 2M) + 1 received (Acme 3M) via the real AddChequeDialog |
| 7 | **D-03** | 4 cheques all pending; account balance unchanged at 10,000,000; **0** ledger Transactions |
| 8 | **D-01** | cash issued Landlord → real `expense` Transaction **−5,000,000** linked; balance **10M → 5M** |
| 9 | **D-12** | cash received Acme → real `income` Transaction **+3,000,000** carrying an income source (inline "Create 'Acme Client'"); balance **5M → 8M** |
| 10 | **CHEQ-03** | open Cash on Concurrent → out-of-band cash it (concurrent change) → confirm → **409** "This cheque's status has already changed. Refreshing…" surfaced; list refetched, row self-corrected to Cashed; no double-cash |
| 11 | **RECUR-01/02** | create a Bill ("Internet Subscription", 4M) → `materialize_recurring_occurrences` produced 2 unpaid occurrences |
| 12 | **RECUR-02** | Mark paid an occurrence → real `expense` Transaction **−4,000,000**, occurrence → Paid; balance → 2,000,000 (= 10M −5M +3M −2M(oob) −4M, over 4 real Transactions) |
| 13 | **CHEQ-04** | `dispatch_due_reminders` created 2 NotificationEvents (`cheque_due_today` + `occurrence_due_today`) → both delivered to in-app Notification rows → the real NotificationBell shows "Cheque due today" and "Payment due today" |

**Evidence:** screenshots captured at each stage (`/tmp/e2e06/shots/`), incl. `09-notification-bell.png` (bell dropdown showing both reminders alongside the D-03 Expected strip + Upcoming list) and `06-invalid-transition-409.png` (Concurrent Co self-corrected to Cashed after the 409 refetch). **Cleanup:** all throwaway data deleted in FK-dependency order — independently re-confirmed **zero residue** (0 e2e users, 0 cheques, 0 recurring items, 0 occurrences).

**06-11 name-match edge:** the E2E used a single, distinctly-named recurring item ("Internet Subscription"), so the documented dashboard "occurrence → parent matched by NAME" limitation (the `/api/upcoming/` row carries the item name, not `recurring_item` id) was deliberately not exercised into a collision. Two active items sharing an identical name remains the one unhandled edge — a future contract adding `recurring_item` to the upcoming row makes it a one-line id match.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Test contract update] AppBar nav-order test asserted the pre-Phase-6 menu**
- **Found during:** Task 1 verification (`AppBar.test.tsx` failed).
- **Issue:** The existing test froze the old 6-item menu order; this plan intentionally adds Dashboard/Cheques/Recurring per UI-SPEC §1.
- **Fix:** Updated the expected array to the new 9-item order (Dashboard, Transactions, Cheques, Recurring, Accounts, Categories, Income sources, Settings, Sign out).
- **Files modified:** frontend/src/app/AppBar.test.tsx
- **Committed in:** `2070ca3`

### E2E harness reconciliations (test-harness only, not product changes)
These were fixes to the E2E *driver/helper*, not the app: the app defaults to Persian (`UserSettings.locale="fa"`), so the harness pins English via `localStorage.locale="en"` + the seeded user's `UserSettings.locale="en"`; the in-memory (non-persisted) JWT meant full `page.goto` reloads raced the refresh-cookie boot, so post-login steps use SPA menu nav; `Notification` exposes `read_at` not `is_read`; and cleanup deletes leaf-first because `Account.owner`/`Transaction.*`/`RecurringItem.*` FKs are `PROTECT`. No application code changed for any of these.

**Total deviations:** 1 auto-fixed test-contract update (Rule 1). No product bugs found by the live pass; no scope creep; no architectural changes.

## Threat Model Coverage

- **T-06-31** (unauthenticated access to `/`, `/cheques`, `/recurring`): all three routes are `ProtectedRoute`-gated; the E2E's authenticated flow reached them only after a real login, and the guard pattern is identical to the already-proven `/transactions`.
- **T-06-32** (premature requirement completion masking a gap): the six requirement checkboxes were flipped ONLY after the genuine non-mocked live pass — the Phase 2-5 precedent — not on the mocked suite alone.

No new threat surface introduced (this plan only wires existing screens and runs a verification harness).

## Known Stubs

None. All three screens are routed, nav-reachable, and live-verified end-to-end against the running stack.

## Requirements

**RECUR-01, RECUR-02, CHEQ-01, CHEQ-02, CHEQ-03, CHEQ-04 marked Complete** in REQUIREMENTS.md (checkboxes `[x]` + traceability rows `Complete (Plan 06-12)`) — flipped only after the live real-Chrome E2E genuinely proved the full loop. This closes Phase 6.

## Self-Check: PASSED

- `frontend/src/app/Router.tsx`, `frontend/src/app/AppBar.tsx`, `frontend/src/app/AppBar.test.tsx`, `.planning/REQUIREMENTS.md` all modified as described (greps meet thresholds).
- Task commits `2070ca3` (wiring) and `81fd061` (requirements completion) verified in git history.
- Full frontend suite 328/328 + tsc clean; backend 304/304 re-confirmed.
- Live E2E `E2E_OVERALL:PASS` (all 13 stages); throwaway data independently re-confirmed deleted (zero residue).

---
*Phase: 06-cheques-recurring-bills-installments*
*Completed: 2026-07-17*
