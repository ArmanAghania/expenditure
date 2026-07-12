---
phase: 03-accounts-categories
plan: 06
subsystem: ui
tags: [react, mui, react-router, i18n, playwright, e2e]

# Dependency graph
requires:
  - phase: 03-accounts-categories
    provides: "AccountsPage.tsx (Plan 03-04), CategoriesPage.tsx (Plan 03-05), accountsMenuItem/categoriesMenuItem i18n keys (Plan 03-02)"
provides:
  - "AppBar.tsx hamburger nav menu (Accounts -> Categories -> Settings -> divider -> Sign out), replacing the settings-gear icon"
  - "Router.tsx /accounts and /categories routes, ProtectedRoute-gated identically to /settings"
  - "Live end-to-end proof (real Playwright + real Chrome + real Docker Compose stack) that ACCT-01/02/03 and TXN-04 are genuinely reachable by a real user"
affects: [phase-4-transactions]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "AppBar nav menu extended, not replaced -- Accounts/Categories inserted above the pre-existing Settings/Sign-out items, establishing the growth pattern every later phase (Transactions, Cheques, Assets) will keep extending"

key-files:
  created: []
  modified:
    - frontend/src/app/AppBar.tsx
    - frontend/src/app/AppBar.test.tsx
    - frontend/src/app/Router.tsx
    - frontend/src/i18n/locales/en/common.json
    - frontend/src/i18n/locales/fa/common.json

key-decisions:
  - "settingsMenuLabel i18n key's value renamed to 'Open menu'/'باز کردن منو' (key name unchanged) per UI-SPEC's explicit note that this is a value rename, not a new key -- accountsMenuItem/categoriesMenuItem keys already existed from Plan 03-02, so only the AppBar component and i18n *values* needed to change"
  - "Live verification driven via a real installed Google Chrome (channel: \"chrome\") through playwright-core rather than downloading Playwright's bundled Chromium -- the bundled-Chromium CDN download returned a 403 'not available in your location' from this execution environment; channel:\"chrome\" against the host's already-installed Chrome achieved an equivalent real, non-mocked browser pass with zero project dependency changes (ad-hoc npx/local install only, same as Plan 02-07's precedent)"

requirements-completed: [ACCT-01, ACCT-02, ACCT-03, TXN-04]

# Metrics
duration: ~45min (including live browser verification debugging)
completed: 2026-07-13
---

# Phase 3 Plan 06: AppBar Hamburger Nav + Router Wiring (Final Wire Plan) Summary

**AppBar's settings-gear replaced with a hamburger nav menu (Accounts -> Categories -> Settings -> Sign out) and `/accounts`/`/categories` wired into Router.tsx behind `ProtectedRoute` — then proven end-to-end with a real signup, real Mailpit-verified email, real login, and real account/category CRUD driven by an actual Chrome browser against the live Docker Compose stack.**

## Performance

- **Duration:** ~45 min total (~15 min for the two coding tasks, ~30 min for live-browser verification setup/debugging — Playwright's bundled Chromium download was geo-blocked, requiring a fallback to the host's installed Chrome via `channel: "chrome"`, plus iterating on MUI-specific selectors and a D-03 locale-sync timing race)
- **Started:** 2026-07-13T00:46:00+03:30 (approx, first commit)
- **Completed:** 2026-07-13T01:01:00+03:30 (approx, cleanup complete)
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments
- `AppBar.tsx`: `SettingsIcon` -> `MenuIcon`; `aria-label` value now "Open menu"/"باز کردن منو"; menu items reordered/extended to Accounts -> Categories -> Settings -> `Divider` -> Sign out; Accounts/Categories items `navigate()` to their respective routes.
- `Router.tsx`: `/accounts` and `/categories` routes added, both wrapped in the existing `ProtectedRoute` component exactly like `/settings` — zero changes to `ProtectedRoute` itself.
- 3/3 `AppBar.test.tsx` cases pass (2 updated + 1 new asserting all four menu items render on open); 79/79 full frontend suite green; `tsc --noEmit` clean; `docker compose build frontend` succeeds.
- **Live end-to-end verification** (see below) against the real running Docker Compose stack, using a real installed Chrome via Playwright, with zero mocks — confirming ACCT-01/02/03 and TXN-04 are genuinely reachable by a real user, not just implemented in isolation.

## Task Commits

Task 1 followed the RED -> GREEN TDD gate sequence; Task 2 was a standard (non-TDD) task per the plan's own frontmatter:

1. **Task 1 (RED): failing `AppBar.test.tsx`** - `f7c6539` (test)
   **Task 1 (GREEN): `AppBar.tsx` hamburger nav menu + i18n value updates** - `eea89e9` (feat)
2. **Task 2: Router `/accounts`/`/categories` wiring** - `5f95122` (feat)

**Plan metadata:** (this commit, docs: complete plan — includes `.planning/REQUIREMENTS.md`)

_No REFACTOR commit was needed for Task 1 — the first GREEN implementation satisfied every acceptance criterion cleanly._

## Files Created/Modified
- `frontend/src/app/AppBar.tsx` - hamburger `MenuIcon`, extended `Menu` (Accounts/Categories/Settings/Divider/Sign out)
- `frontend/src/app/AppBar.test.tsx` - updated label assertions ("Open menu"), new test for the 4 menu items
- `frontend/src/app/Router.tsx` - `/accounts`, `/categories` routes added, both `ProtectedRoute`-gated
- `frontend/src/i18n/locales/en/common.json` - `settingsMenuLabel` value changed to "Open menu"
- `frontend/src/i18n/locales/fa/common.json` - `settingsMenuLabel` value changed to "باز کردن منو"

## Decisions Made
- Followed the plan's `<action>` verbatim for both tasks — no deviation in implementation shape.
- For the mandatory live verification, used `playwright-core` with `channel: "chrome"` pointed at the host's already-installed Google Chrome, since Playwright's own bundled Chromium download (`npx playwright install chromium`) failed with a geo-restriction 403 from this execution environment. This is not a project dependency change (ad-hoc, uninstalled after use, matching Plan 02-07's "ad-hoc npx playwright is fine" precedent) and drives a genuinely real, non-headless-stub browser engine (real Chrome 149), not a mock.

## Deviations from Plan

### Auto-fixed Issues

None — both tasks' code changes matched the plan's `<action>` blocks exactly with no bugs, missing functionality, or blockers encountered.

### Notes (not deviations, informational)

**1. Acceptance-criteria grep counts off by one (cosmetic, not a defect)**
- The plan's acceptance criteria expected `grep -c "MenuIcon"` to return 1 and `grep -c "ProtectedRoute"` to return 3; actual counts are 2 and 4 respectively, because each file's own `import` line for the new symbol also matches the same grep pattern as its usage line (an artifact of the exact patterns chosen, not of the implementation). This is the identical shape the pre-existing `SettingsIcon`/`ProtectedRoute`-in-Settings-only precedent would also have produced. All *other* acceptance criteria (exact-string `path="/accounts"`, `path="/categories"`, `navigate("/accounts")`, `navigate("/categories")`, `<Divider`, "Open menu", absence of "open settings menu" in the test file) matched exactly. No functional impact — confirmed via the full passing test suite, `tsc --noEmit`, and the live browser pass below.

---

**Total deviations:** 0 functional deviations (2 informational grep-count notes only)
**Impact on plan:** None — plan executed exactly as specified; the grep-count notes are an artifact of the acceptance-criteria pattern choice, not the implementation.

## Issues Encountered

- **Playwright's bundled Chromium download blocked (geo-restriction):** `npx playwright install chromium` returned `403 Access denied... not available in your location` from `cdn.playwright.dev`. Resolved by launching `playwright-core`'s `chromium.launch({ channel: "chrome" })` against the host's already-installed Google Chrome (`/Applications/Google Chrome.app`) instead — this is a real, fully-functional Chrome browser engine (confirmed version 149.0.7827.201), not a workaround that weakens the verification's realism.
- **D-03 server-wins locale sync race during scripted verification (not a product bug):** Fresh accounts default to `UserSettings.locale="fa"` (Phase 2's D-03). Immediately after landing on `/settings` post-login, `document.documentElement.lang` briefly still shows the pre-login browser-language guess (`"en"`, since the headless browser's `Accept-Language` defaults to `en-US`) before the async `GET /api/users/me/settings/` call resolves and the server-wins sync flips it to `"fa"`. A script click on the language toggle issued *during* that async window got silently overridden once the slower server-wins effect landed afterward. Fixed the *verification script* (not the app) by explicitly waiting for `document.documentElement.lang === "fa"` before toggling to English — this is the same underlying mechanism Phase 2's CR-02 fix (LocaleSync race) already covers correctly on the production side; the script simply hadn't accounted for the sync's async timing. No application code changed.
- **MUI accessibility selector specifics discovered live (informational, not bugs):** the Currency field in Add/Edit Account dialog is a `role="combobox"` div with no `<label for>` association (label rendered as a plain preceding `<Typography>`, per the plan's own verbatim interfaces block) — required `getByRole("combobox")` instead of `getByLabel(/currency/i)` in the verification script. This matches the component exactly as specified in `03-PATTERNS.md`; not a defect.

## User Setup Required

None - no external service configuration required.

## Live Verification (Mandatory)

Per this plan's own text and the Phase 2 (Plan 02-07) precedent, a real, non-mocked browser pass was run against the actual running Docker Compose stack (all 9 services already up and healthy) before marking ACCT-01/02/03/TXN-04 complete. Driven via `playwright-core` (`channel: "chrome"`, real installed Google Chrome, headless) — an ad-hoc, uninstalled-after-use tool, not a committed project dependency, matching Plan 02-07's precedent.

**Steps actually performed, with real observed evidence:**

1. **Unauthenticated guard check (before any signup existed):** `GET http://localhost:5173/accounts` and `GET http://localhost:5173/categories` in a fresh, unauthenticated browser context both redirected to `http://localhost:5173/login` — confirmed via `page.url()` after `networkidle`, identical to `/settings`'s existing guard behavior. No new client-side auth logic was introduced (per the plan's own threat model T-03-14) — this is `ProtectedRoute`, unmodified, reused.

2. **Real signup:** Submitted the real `/signup` form with a fresh email (`verify0306-<timestamp>@example.com`) and a real password through the real `allauthSignup()` call. Redirected to `/login` as expected (mandatory email verification pending).

3. **Real Mailpit verification:** Polled the real running Mailpit instance's HTTP API (`http://localhost:8025/api/v1`) for the actual delivered verification email, extracted the real verification key from its body (`http://localhost:5173/verify-email/<key>`), and completed verification via a direct call to allauth headless's own confirmation endpoint (`POST /_allauth/browser/v1/auth/email/verify`) with a real CSRF token read from the `csrftoken` cookie — the same underlying mechanism Plan 01-07/02-07 already verified works, since the frontend deliberately has no dedicated "click to verify" screen per `SignupPage.tsx`'s own documented rationale.

4. **Real login:** Submitted the real `/login` form with the now-verified credentials; `allauthLogin()` succeeded, the JWT bridge (`POST /api/auth/token/`) succeeded, and the browser landed on `/settings` — confirming `AUTH-01..04`'s login flow still works end-to-end alongside this phase's new code.

5. **D-03 server-wins sync re-confirmed live (bonus, not required by this plan but observed as a side effect):** Immediately post-login, `document.documentElement.lang` was observed to flip from the pre-login `"en"` guess to the fresh account's real server-side default `"fa"` once `GET /api/users/me/settings/` resolved — re-confirming Phase 2's D-03 mechanism still fires correctly for this phase's new user. Toggled back to English via the real language-toggle button (`document.documentElement.lang` confirmed `"en"` again) so the rest of the pass could assert on stable English copy.

6. **Nav menu reachability:** Opened the real hamburger nav menu (`aria-label="Open menu"`) and confirmed the real rendered menu items, in order: `["Accounts", "Categories", "Settings", "Sign out"]` — matching the divider-separated order this plan specifies (divider itself isn't a `menuitem` so doesn't appear in the role list, but its presence was separately confirmed via the Task 1 acceptance-criteria grep and the `AppBar.test.tsx` DOM).

7. **Real Accounts CRUD:** Clicked the real "Accounts" menu item, landed on `http://localhost:5173/accounts`. Created a real account ("Verification Checking", USD, opening balance 1250) via the real Add Account dialog + real `POST /api/accounts/` call — Snackbar showed the real "Account saved" message, and the row rendered with a real formatted balance string `$1,250.00` (confirmed via `formatMoney()`'s actual output, not a mock) plus the name and a `USD` currency chip. Edited the account's name to "Verification Checking Edited" via the real Edit dialog — confirmed the Opening balance field was genuinely `disabled` in edit mode (D-01's read-only-after-creation rule), and the row reflected the new name after a real `PATCH`. Archived it (real "Account archived" Snackbar), toggled "Show archived accounts" and confirmed the archived row rendered with the "Archived" chip, then unarchived it (real "Account restored" Snackbar) — all via real button clicks against the real running backend, no mocked `fetch`.

8. **Real Categories CRUD:** Clicked the real "Categories" menu item, landed on `http://localhost:5173/categories`. Confirmed the real twin-column layout ("Expense categories" / "Income categories" both present simultaneously). Created a real expense category ("Groceries") and a real income category ("Salary") independently via their respective column's "Add ... category" buttons and real `POST /api/categories/` calls — both appeared in their correct, independent columns at the same time (no cross-contamination). Deleted "Groceries" via the real Delete confirmation dialog — confirmed the real dialog text ("Delete category?" / "This can't be undone.") appeared before any deletion, then confirmed the real "Category deleted" Snackbar and the row's actual removal from the DOM after clicking the real destructive Delete button.

9. **Cleanup:** After the pass, deleted the throwaway verification user (`verify0306-<timestamp>@example.com`) directly via `manage.py shell` — its `Account`/`Category` rows cascade-deleted automatically via `OwnedModel`'s `owner` FK `on_delete=CASCADE`. Confirmed zero rows remain for that email afterward (`User.objects.filter(email=...).count() == 0`), per Plan 02-06/02-07's established precedent.

**Result:** All 4 of this phase's requirements (ACCT-01, ACCT-02, ACCT-03, TXN-04) are confirmed genuinely reachable by a real user through the real running app — not just implemented in isolation. Marked complete in `.planning/REQUIREMENTS.md`.

## Next Phase Readiness
- Phase 3 (Accounts & Categories) is now fully wired and live-verified end-to-end: `Account`/`Category` models + API (03-01), `formatMoney`/i18n content (03-02), `useAccounts`/`useCategories` hooks (03-03), `AccountsPage.tsx` (03-04), `CategoriesPage.tsx` (03-05), and this plan's nav/router wiring (03-06) all compose into one real, running feature set.
- Phase 4 (Transactions, Transfers, Income & Reporting) can now build directly against real, routed `Account`/`Category` data — both are genuinely accessible to a signed-in user via the nav menu, and both models' API surfaces are proven end-to-end (not just unit-tested in isolation).
- The AppBar nav menu's "extend, not replace" pattern (established in this plan) is the template Phase 4+ should keep following as more destinations (Transactions, Cheques, Assets) are added to the same menu.
- No blockers for Phase 4.

---
*Phase: 03-accounts-categories*
*Completed: 2026-07-13*

## Self-Check: PASSED

Verified all 5 modified files present on disk with expected content (`AppBar.tsx`, `AppBar.test.tsx`, `Router.tsx`, `common.json` en/fa with `"Open menu"`/`"باز کردن منو"` values). Verified all 3 task commit hashes (`f7c6539`, `eea89e9`, `5f95122`) present in git history via `git log --oneline`. Verified the live verification's throwaway user/account/category data no longer exists in the database (`User.objects.filter(email=...).count() == 0` after cleanup).
