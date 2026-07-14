---
phase: 04-transactions-transfers-income-reporting
plan: 10
subsystem: app-wiring-and-live-verification
tags: [react-router, appbar-nav, playwright, e2e, live-verification, requirements]
requires:
  - "04-07: AddTransactionDialog (D-08 type-adaptive dialog, driven live in this plan)"
  - "04-08: IncomeSourcesPage (routed here at /income-sources)"
  - "04-09: TransactionsPage (routed here at /transactions)"
  - "Phase 3 (03-06): AppBar hamburger menu extend-not-replace pattern, ProtectedRoute route shape, live-verification playbook"
provides:
  - "/transactions and /income-sources ProtectedRoute-gated routes in Router.tsx"
  - "AppBar nav menu in the UI-SPEC §1 contract order: Transactions → Accounts → Categories → Income sources → Settings → divider → Sign out"
  - "Live end-to-end proof (real Chrome via playwright-core channel:chrome against the running Docker Compose stack) that TXN-01/02/03/05/06 + INCOME-01/02 are genuinely reachable and correct for a real user"
affects: [phase-5-notifications, roadmap-phase-4-closeout]
tech-stack:
  added: []
  patterns:
    - "AppBar menu extended (not replaced) with Transactions FIRST as the daily-use surface — the growth template later phases keep following"
key-files:
  created: []
  modified:
    - frontend/src/app/Router.tsx
    - frontend/src/app/AppBar.tsx
    - frontend/src/app/AppBar.test.tsx
    - .planning/REQUIREMENTS.md
decisions:
  - "AppBar.test.tsx's four-item menu test replaced with a single order-asserting six-item test (getAllByRole('menuitem') textContent array equality) — the UI-SPEC §1 order is a must-have truth, so it gets exact-order coverage, not presence-only checks"
  - "Live pass ran the EN portion under calendar_pref=gregorian (set via a real Settings save at the start) so typed filter dates were unambiguous Gregorian, then switched back to Jalali + fa for the step-10 locale spot-check — both settings changes were themselves real UI round-trips"
  - "Live verification via playwright-core channel:'chrome' (host's real Google Chrome, headless) — Playwright's bundled-Chromium CDN is geo-blocked (403) in this environment; ad-hoc scratchpad install, never a project dependency (02-07/03-06 precedent)"
metrics:
  duration: "~25 min"
  completed: "2026-07-14"
  tasks: 2
  tests-added: 0 (1 test replaced with a stronger order-asserting version)
  tests-total-frontend: 201
requirements-completed: [TXN-01, TXN-02, TXN-03, TXN-05, TXN-06, INCOME-01, INCOME-02]
---

# Phase 4 Plan 10: Final Wire + Live Browser Verification Summary

**One-liner:** `/transactions` and `/income-sources` routed behind `ProtectedRoute` and inserted into the AppBar menu in the UI-SPEC §1 order (Transactions first), full automated suites green (backend 133/133, frontend 201/201, tsc clean) — then the entire Phase 4 loop was driven by a real Chrome browser against the live Docker stack (expense with balance movement, sourced income, same-currency-only transfer, per-currency never-blended reports, all four filter behaviors, delete→Undo→balance-restore, fa/RTL/Persian-digit/Jalali spot-check), all 11 steps passing on real observed values, and only then were the seven Phase 4 requirement IDs marked Complete.

## What Was Built

### Task 1 — Router + AppBar wiring and full-suite gate (`9e88a17`)
- **Router.tsx:** `<Route path="/transactions" element={<ProtectedRoute><TransactionsPage /></ProtectedRoute>} />` and the identical shape for `/income-sources` → `IncomeSourcesPage`, matching the existing `/accounts` route exactly.
- **AppBar.tsx:** menu now renders, in JSX order: `navigate("/transactions")` / `t("transactionsMenuItem")` FIRST, then accounts, categories, `navigate("/income-sources")` / `t("incomeSourcesMenuItem")`, settings, `Divider`, Sign out — the UI-SPEC §1 contract (Transactions first because it's the daily-use surface; Income sources with the reference-data screens after Categories). i18n keys already existed from 04-02 (common namespace, en/fa).
- **AppBar.test.tsx:** the presence-only four-item test replaced with an exact-order assertion over all six `menuitem` textContents.
- **Gate:** `docker compose exec -T backend pytest -q` → **133 passed**; `npx vitest run` → **201/201 (28 files)**; `npx tsc --noEmit` → clean.

### Task 2 — Live browser E2E + requirement completion (`6196e73`)
All 11 steps of the plan's sequence were executed by a real Google Chrome (headless, `playwright-core` `channel: "chrome"`, ad-hoc scratchpad install) against `http://localhost:5173` on the running Compose stack (all 8 services up/healthy). Evidence below is what the script actually observed, not expectations.

## Live Verification Evidence (all 11 steps PASS)

1. **Auth (real signup → real Mailpit → verify → login):** signed up `verify0410-1784020381603@example.com` through the real form → redirected to `/login` (verification pending). The real verification email was fetched from Mailpit's API (`/api/v1/search?query=to:…`), the key extracted from the emailed `verify-email/<key>` link (URL-decoded — see script notes), verified via the real `POST /_allauth/browser/v1/auth/email/verify` with the live `csrftoken` (HTTP 401 = allauth headless's expected not-yet-authenticated envelope; verification took effect). Real login landed on `/settings`; **D-03's server-wins sync observed live again**: `html lang` flipped to `fa` (fresh account default) before the script toggled back to EN and saved `calendar_pref=gregorian` ("Settings saved" snackbar).
2. **Guard check (T-04-28):** a fresh logged-out browser context navigating to `/transactions` and `/income-sources` was bounced to `http://localhost:5173/login` in both cases (`page.url()` after redirect).
3. **Setup via the real UI:** accounts Checking (IRR, opening 1,000,000), Savings (IRR, 500,000), Dollars (USD, 200); categories Groceries (expense) + Salary (income); income source **INCOME-01 full loop**: created "Acme" → renamed to "Acme Corp" (Save changes, "Income source saved") → archived ("Income source archived", Archived chip observed under Show-archived) → unarchived ("Income source restored").
4. **TXN-01:** never-used empty state ("No transactions yet") confirmed first; then Expense / Checking / Groceries / 250000 / today saved — row rendered amount text **`-IRR 250,000`**; Accounts screen showed Checking **`IRR 750,000`** (opening 1,000,000 − 250,000 — D-02 balance movement + Pitfall 8 invalidation visible).
5. **TXN-02 + INCOME-02:** Income / Checking / Salary / Acme Corp / 900000 — row rendered **`+IRR 900,000`** with computed color **`rgb(46, 125, 50)`** (success.main, the signed-amount color rule live); "Income by source" panel showed **Acme Corp under an `IRR` chip group**.
6. **TXN-03:** Transfer with From=Checking — the To picker's real option list was **`["Savings"]`** (same-currency only: the USD "Dollars" account and Checking itself structurally absent). After saving 100,000: **2 SwapHoriz badges**, both leg rows ("Transfer to Savings" / "Transfer from Checking") rendered; **neither summary panel contained "Transfer" or 100,000**; Accounts showed Checking **`IRR 1,550,000`** and Savings **`IRR 600,000`** — the two IRR balances moved oppositely.
7. **TXN-05 / D-06:** spend panel showed Groceries under `IRR`; after a real USD expense (Dollars / Groceries / 45.50), the panel's actual rendered text was two independent groups — `IRR → Groceries → IRR 250,000` and `USD → Groceries → $45.50` — and the full page text contained **no blended/converted figure and no "Total" row** anywhere.
8. **TXN-06 (all four filter behaviors):** date range 2026/06/01–2026/06/30 (excludes today) → **filtered-empty state with its distinct copy** ("No transactions match these filters.") AND both summary panels empty ("No spending in this period." / "No income in this period."); Clear filters → **all 5 rows returned** (2 expenses + 1 income + 2 transfer legs); Account=Savings → exactly 1 row (`Transfer from Checking · IRR 100,000`); Min amount=500000 → exactly 1 row (`Salary · Acme Corp · +IRR 900,000`); cleared back to 5 rows.
9. **Delete-undo:** deleting the `-IRR 250,000` row showed the "Transaction deleted" snackbar with Undo (list 5→4); clicking **Undo** re-created it (list back to 5, `-IRR 250,000` visible again) and the Accounts screen showed Checking restored to **`IRR 1,550,000`**.
10. **Locale spot-check:** calendar set back to Jalali (real Settings save), language toggled to fa → `html lang="fa" dir="rtl"` observed; the transactions page rendered **Persian-digit amounts (`۹۰۰٬۰۰۰` present) and Jalali dates (`۱۴۰۵/۰۴/۲۳`, year `۱۴۰۵` present)**; full-page screenshot captured showing RTL mirroring (heading right, CTA left, end-aligned amounts, «انتقال از Checking» / «انتقال به Savings» legs, green `+۹۰۰٬۰۰۰ ریال`, independent IRR/USD groups with proportion bars anchored inline-start). The full RTL visual pass remains the standing human-verification convention from Phases 2/3.
11. **Cleanup (T-04-29):** via `manage.py shell`, deleted the 5 `Transaction` rows first, then all `verify0410-*` users (including two leftover signups from earlier aborted script runs) — cascade removed 3 accounts, 2 categories, 1 income source, 3 UserSettings, 3 EmailAddress rows. Post-delete counts confirmed **0 users and 0 Account/Category/Transaction/IncomeSource rows** for the throwaway prefix. Notably, the naive `User.delete()` first raised `ProtectedError` because `Transaction`'s FKs are `on_delete=PROTECT` — live confirmation that Pitfall 1's protection genuinely holds at the DB layer.

Only after all 11 steps passed were the seven checkboxes flipped and the seven traceability rows set to "Complete (Plan 04-10)" — the plan's own verify grep (`REQUIREMENTS-UPDATED`) passed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing contract coverage] AppBar.test.tsx updated outside the plan's files_modified list**
- **Found during:** Task 1
- **Issue:** the existing test asserted only the four Phase 3 menu items with no order check; the §1 menu order is one of this plan's must-have truths and would otherwise be uncovered.
- **Fix:** replaced with a six-item exact-order assertion (`getAllByRole("menuitem")` textContent array equality).
- **Files modified:** frontend/src/app/AppBar.test.tsx
- **Commit:** `9e88a17`

### Verification-script iterations (not app deviations — zero app code changed in Task 2)

- **URL-encoded verification key:** the emailed `verify-email/<key>` link percent-encodes the key (`%3A` → `:`); the first script run POSTed the raw encoded key and got a 400. Fixed in the script with `decodeURIComponent` — the app/backend behaved correctly throughout.
- **Two language toggles on /settings:** the Settings page renders its own LanguageToggle alongside the AppBar's, tripping Playwright strict mode — scoped to `getByRole("banner")`.
- **Cleanup ordering:** `User.delete()` alone raises `ProtectedError` while `Transaction` rows exist (PROTECT FKs) — transactions deleted first. This is the designed behavior, observed live.

## Known Stubs

None — both screens are fully routed, nav-reachable, and live-proven against the real backend.

## Threat Flags

None — T-04-28 (unauthenticated access to the new routes) mitigated by `ProtectedRoute` and proven by the live logged-out bounce check; T-04-29 (test data left in a real DB) mitigated by the verified zero-rows cleanup. No new security surface beyond the plan's threat model.

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 | `9e88a17` | feat(04-10): wire /transactions and /income-sources routes + nav menu order |
| 2 | `6196e73` | docs(04-10): mark TXN-01/02/03/05/06 + INCOME-01/02 complete after live E2E pass |

## Self-Check: PASSED

- FOUND: `path="/transactions"` + `path="/income-sources"` (ProtectedRoute-wrapped) in frontend/src/app/Router.tsx
- FOUND: `navigate("/transactions")` … `navigate("/income-sources")` in the §1 order in frontend/src/app/AppBar.tsx
- FOUND: 7 × `[x]` and 7 × "Complete (Plan 04-10)" in .planning/REQUIREMENTS.md (plan's verify grep printed REQUIREMENTS-UPDATED)
- FOUND commits: 9e88a17, 6196e73 in git log
- Zero throwaway rows remain (User/Account/Category/Transaction/IncomeSource all 0 for `verify0410-*`)
- STATE.md/ROADMAP.md untouched (orchestrator-owned)

---
*Phase: 04-transactions-transfers-income-reporting*
*Completed: 2026-07-14*
