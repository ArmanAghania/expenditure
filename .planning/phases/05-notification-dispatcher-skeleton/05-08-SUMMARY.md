---
phase: 05-notification-dispatcher-skeleton
plan: 08
subsystem: frontend-settings
tags: [react, react-hook-form, mui, tanstack-query, notifications, telegram, i18n, tdd]

# Dependency graph
requires:
  - phase: 05-06
    provides: "notifications i18n namespace + all data-layer hooks (useNotificationPreferences query/PATCH, useTelegramStatus/link-code/unlink, useSendTestNotification) consumed verbatim here"
  - phase: 04-xx
    provides: "SettingsPage RHF/dirty-gate/Snackbar conventions; AddTransactionDialog numeric-field dir/normalization idiom; ApiMutationError status branching"
provides:
  - "NotificationsSection.tsx: the complete 05-UI-SPEC §2 Settings block — three channel toggles + 0-30 lead-time field (page-form fields) plus the Telegram four-state linking block and the first-class Send-test button (immediate actions outside the form)"
  - "SettingsFormValues type: the shared page-form shape (settings + preference fields)"
  - "SettingsPage dual-endpoint dirty-scoped Save: one button PATCHes /users/me/settings/ and /notifications/preferences/ independently, each only when its own fields changed"
affects: [05-09]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "one RHF form spanning two REST resources; per-endpoint PATCH gated on formState.dirtyFields partitioned by a PREF_KEYS allow-list"
    - "immediate actions (Connect/Unlink/Send-test) live in a child section with their OWN Snackbar + local waiting state, never touching the page form's isDirty"
    - "query-data-as-truth: test-button disable logic + on-but-unlinked warning read the preferences QUERY (server truth), not live form values"
    - "waiting-transition tested by invalidating the telegram-status key after swapping the mock to linked=true — exercises the real useEffect without fake-timer marathons"

key-files:
  created:
    - frontend/src/features/settings/NotificationsSection.tsx
    - frontend/src/features/settings/NotificationsSection.test.tsx
  modified:
    - frontend/src/features/settings/SettingsPage.tsx
    - frontend/src/features/settings/SettingsPage.test.tsx

key-decisions:
  - "lead_time_days lives in the form as a normalized ASCII-digit STRING (numeric text field), serialized to Number() only in the preferences PATCH body — mirrors the AddTransactionDialog amount-field idiom"
  - "Save is now validity-gated (mode: onChange + disabled={!isDirty || !isValid}) so an out-of-range lead time blocks the whole page save, per UI-SPEC §2b"
  - "not-configured Telegram state renders a DISABLED Connect button (not just a caption) so the §2c contract's 'Connect renders disabled' is literally satisfiable and testable"
  - "SettingsFormValues.default_currency tightened to the UserSettings union so the settings PATCH body type-checks against Partial<UserSettings>"

requirements-completed: [NOTIF-04, NOTIF-03]

# Metrics
duration: ~20min
completed: 2026-07-16
---

# Phase 5 Plan 08: Settings Notifications Section Summary

**The complete 05-UI-SPEC §2 Notifications settings block — three channel toggles + a Persian-digit-normalized 0-30 lead-time field saved by the page's single dirty-gated button, the full four-state Telegram deep-link connect/waiting/linked/unlink flow, and a first-class Send-test button with 429-specific feedback — wired into SettingsPage with per-endpoint dirty-scoped dual PATCH, all TDD-proven (18 new tests, 259/259 suite green).**

## Performance

- **Duration:** ~20 min
- **Completed:** 2026-07-16
- **Tasks:** 2 (both RED → GREEN TDD pairs; no refactor commits needed)
- **Files:** 2 created, 2 modified

## Accomplishments

- **Task 1 — NotificationsSection (TDD, 13 tests):** A `Paper` section rendering, in order, three `Controller`-bound `Switch` rows (`in_app_enabled`/`email_enabled`/`telegram_enabled` — Telegram disabled when the server reports `configured=false`); a 120px lead-time `TextField` (`dir=ltr`, `inputMode=numeric`, `toEnglishDigits` on every change, validate 0-30 integer, helper/validation copy swap); the §2c Telegram sub-block driven by `useTelegramStatus({ refetchInterval: waiting ? 5000 : false })` rendering all four states (not-configured caption + disabled Connect / Not-linked chip + Connect / waiting caption + `CircularProgress` / success Linked chip + Unlink) with a deep-link `window.open(deep_link, "_blank", "noopener")` connect, a `useEffect` linked-flip success transition, and no-confirm unlink; the on-but-unlinked advisory caption from saved-prefs query data; and the §2d Send-test button disabled on dirty / all-saved-channels-off / in-flight with the correct precedence caption and 429-vs-generic Snackbar branching. Immediate actions use the section's own local Snackbar and never touch the page form's dirty state.
- **Task 2 — SettingsPage integration (TDD, 5 new tests):** Expanded the page form to `SettingsFormValues` (settings + four preference fields), added the preferences query/mutation, and rewrote hydrate-reset to fire only once BOTH queries resolve. `onSubmit` partitions `formState.dirtyFields` by a `PREF_KEYS` allow-list and PATCHes `/users/me/settings/` and `/notifications/preferences/` independently — each only when its own fields are dirty — merging server responses back into a single `reset()`; failures leave the form dirty for retry. Section rendered between Currency and the (now validity-gated) Save button.
- **Verification:** `NotificationsSection.test.tsx` 13/13; `SettingsPage.test.tsx` 7/7 (2 inherited + 5 new); full suite **259/259 across 33 files** (no regressions vs. the 05-07 baseline); `tsc --noEmit` clean.

## Task Commits

1. **Task 1 RED: failing NotificationsSection tests** — `9654136` (test)
2. **Task 1 GREEN: NotificationsSection implementation** — `5dbe4b4` (feat)
3. **Task 2 RED: failing SettingsPage dual-endpoint tests** — `10a1709` (test)
4. **Task 2 GREEN: dual-endpoint dirty-scoped save** — `d8b0dc4` (feat)

**Plan metadata:** STATE.md / ROADMAP.md are owned by the orchestrator — this executor did not touch them.

## TDD Gate Compliance

Both tasks completed the full gate sequence. Task 1 RED (`9654136`) failed with the expected module-unresolvable error; Task 2 RED (`10a1709`) failed with 5 red assertions (section not rendered, no dual PATCH) while the 2 inherited tests stayed green. Both GREEN commits followed with the targeted tests passing. No REFACTOR commits — implementations were minimal on first pass (two small post-GREEN fixes, MUI `Stack` `alignItems`→`sx` and the `default_currency` union, were folded into their own GREEN commits before the suite/tsc gate, not separate refactors).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] MUI `Stack` rejects the `alignItems` prop in this build**
- **Found during:** Task 1 (tsc + a React "unknown DOM prop" warning)
- **Issue:** This project's `@mui/material` `Stack` typing/runtime does not accept `alignItems`/shorthand as a direct prop; it leaked to the DOM and failed `tsc`.
- **Fix:** Moved alignment into `sx={{ alignItems: ... }}` on each `Stack`.
- **Files modified:** `NotificationsSection.tsx`
- **Commit:** `5dbe4b4`

**2. [Rule 1 - Bug] Not-configured Connect button was unrenderable/untestable**
- **Found during:** Task 1 (the §2c "Connect renders disabled" acceptance check)
- **Issue:** First pass showed only the not-configured caption, so the contract's disabled Connect button did not exist to assert.
- **Fix:** Not-configured branch now renders a disabled outlined Connect button above the caption (no chip), matching §2c exactly.
- **Files modified:** `NotificationsSection.tsx`
- **Commit:** `5dbe4b4`

**3. [Rule 3 - Blocking] `SettingsFormValues.default_currency` too wide for the settings PATCH**
- **Found during:** Task 2 (tsc)
- **Issue:** `default_currency: string` did not satisfy `Partial<UserSettings>` (`"IRR" | "USD" | "EUR" | "XAU"`).
- **Fix:** Tightened the field type to the `UserSettings` currency union.
- **Files modified:** `NotificationsSection.tsx`
- **Commit:** `d8b0dc4`

## Test-Harness Notes (not product deviations)

- The MUI `Switch` input exposes `role="switch"` (not `checkbox`); tests query by that role + `FormControlLabel` accessible name.
- The lead-time validity test relies on the form's `mode: "onChange"` — mirrored in the `NotificationsSection` test Harness and shipped on the real `SettingsPage` form.
- The linked-while-waiting transition is driven by `queryClient.invalidateQueries(["notifications","telegram-status"])` after flipping the mock, rather than advancing a real 5s timer.

## Known Stubs

None. Every field, action, and disabled/caption branch is wired to a live 05-06 hook against the real 05-04 endpoints; tests mock `fetch` only. `lead_time_days` is persisted now and, by D-06 design, consumed by Phase 6 reminders — this is a documented forward dependency, not an unwired stub.

## Threat Flags

None beyond the plan's registered threat model. T-05-23 (`window.open` with `"noopener"`, URL only from the server-built `deep_link`) and T-05-24 (429 surfaced with specific copy + busy-disable while in flight) are both implemented and tested. T-05-25 (link code visible only in the opened URL) is `accept` per the plan — unchanged.

## Self-Check: PASSED

- `frontend/src/features/settings/NotificationsSection.tsx`, `NotificationsSection.test.tsx`, `SettingsPage.tsx`, `SettingsPage.test.tsx` all present on disk.
- Commits `9654136`, `5dbe4b4`, `10a1709`, `d8b0dc4` all present in git history.
- Acceptance greps: `"noopener"`=1, `window.confirm|Dialog`=0, `toEnglishDigits`=2 (≥1), `dirtyFields`=3 (≥1), `<NotificationsSection`=1.
- Full suite re-run green (259/259, 33 files); `tsc --noEmit` clean.
- `.planning/STATE.md` and `.planning/ROADMAP.md` deliberately untouched.

---
*Phase: 05-notification-dispatcher-skeleton*
*Completed: 2026-07-16*
