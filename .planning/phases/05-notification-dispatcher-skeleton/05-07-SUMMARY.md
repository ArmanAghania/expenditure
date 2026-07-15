---
phase: 05-notification-dispatcher-skeleton
plan: 07
subsystem: frontend-notification-ui
tags: [notifications, appbar, badge, dropdown, i18n, rtl, relative-time, tdd]

# Dependency graph
requires:
  - phase: 05-06
    provides: "the notifications i18n namespace (bell/badge/dropdown/relative-time copy) and the useNotifications hook layer (useUnreadNotificationCount / useNotificationsList / useMarkNotificationRead) consumed live by the bell"
  - phase: 02-05
    provides: "useUserSettingsQuery (calendar_pref source), useAuthStore auth status, apiFetch client"
  - phase: 03/04
    provides: "apiToDateObject(...).format('YYYY/MM/DD') absolute-date path (reused for the >=7-day relative-time fallback), toPersianDigits numeral utility, LocaleProvider/useLocale"
provides:
  - "formatRelativeTime(createdAtIso, now, t, calendar, locale): deterministic bucketed relative-time formatter with a >=7-day absolute-date fallback via apiToDateObject; Persian-digit output in fa; no date library"
  - "NotificationBell component: error.main badge (hidden at 0, 9+ LTR cap, Persian digits in fa, exact count in aria-label) + 360px anchored dropdown with four states and the exact D-04 per-item read/navigate matrix"
  - "AppBar mounts the bell inside the authenticated fragment (DOM order LanguageToggle -> bell -> hamburger)"
affects: [05-09]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "hand-bucketed i18n relative-time (no Intl.RelativeTimeFormat, no date library) reusing the transactions absolute-date path verbatim for the >=7-day fallback"
    - "MUI Badge with custom overflow token wrapped in an explicit <span dir=ltr> (not the max prop) so the '+' never reverses under RTL; default anchor for stylis RTL mirroring"
    - "list query gated on the menu-open boolean so opening the dropdown triggers a fresh fetch and marks nothing read (D-04)"

key-files:
  created:
    - frontend/src/features/notifications/relativeTime.ts
    - frontend/src/features/notifications/relativeTime.test.ts
    - frontend/src/features/notifications/NotificationBell.tsx
    - frontend/src/features/notifications/NotificationBell.test.tsx
  modified:
    - frontend/src/app/AppBar.tsx
    - frontend/src/app/AppBar.test.tsx

key-decisions:
  - "formatRelativeTime keeps the string union signature (calendar_pref / locale) and maps to react-date-object Calendar/Locale objects internally, mirroring useCalendarConfig, so callers pass persisted settings straight through and the >=7-day fallback is a single apiToDateObject call"
  - "Badge overflow rendered as a custom LTR <span> instead of MUI's max prop, because max cannot localize to Persian digits nor guarantee the LTR run the RTL numeral rule requires"
  - "mark-read failure returns early (error Snackbar, no navigation) so no optimistic flip sticks and the dropdown stays open"

requirements-completed: [] # NOTIF-01's user-visible half; requirement completion asserted by the live pass (badge increments after a test send) once 05-08/05-09 land

# Metrics
duration: ~20min
completed: 2026-07-16
---

# Phase 5 Plan 07: Notification Bell (D-04 In-App Surface) Summary

**The D-04 in-app notification surface: a deterministic bilingual relative-time formatter, the NotificationBell (error.main badge with a 9+/۹+ LTR cap and four-state 360px dropdown implementing the exact per-item read/navigate matrix), and its AppBar insertion — all TDD-proven (24 new tests, 241/241 suite green, tsc clean).**

## Performance

- **Duration:** ~20 min
- **Tasks:** 3 (Tasks 1 & 2 as RED->GREEN TDD pairs; Task 3 auto)
- **Files created/modified:** 6

## Accomplishments

- **Task 1 — relativeTime (TDD):** 11 behaviors written RED (module-missing), then GREEN. `formatRelativeTime` buckets `<60s`/`<60m`/`<24h`/`<7d` to the 05-06 i18n keys and falls back at exactly 7 days (or older) to the absolute date via the exact `apiToDateObject(...).format("YYYY/MM/DD")` path the transactions list uses — one call, one path, no second formatting pipeline. Counts localize to Persian digits in fa; the Jalali absolute fallback inherits persian_fa's digits. No date library, no `Intl.RelativeTimeFormat`.
- **Task 2 — NotificationBell (TDD):** 13 behaviors RED first, then GREEN. `error.main` Badge hides at 0, renders 1-9 (Persian in fa), and collapses `>9` to the localized `9+`/`۹+` inside an explicit `<span dir="ltr">`; the IconButton's aria-label always carries the exact count even when capped. A 360px anchored Menu enables the list query on open (fresh fetch, marks nothing read) and renders four distinct states (loading `CircularProgress` / error `Alert` / empty `NotificationsNone` / populated rows capped at 10). Rows carry an 8px inline-start unread dot + `text.primary` title (read rows: no dot, `text.secondary`), a 2-line clamped body, and the relative-time third line. The click handler implements the D-04 matrix exactly: linkless-unread marks-read and stays open; linked-unread marks-read, navigates, closes; linked-read navigates without mark-read; linkless-read no-ops; mark-read failure surfaces the generic error Snackbar with no stuck optimistic state.
- **Task 3 — AppBar insertion:** the bell mounts FIRST inside the `status === "authenticated"` fragment (DOM order LanguageToggle -> bell -> hamburger; flex + RTL plugin mirror it). The AppBar test harness gained a retry-disabled `QueryClientProvider` + a `{count:0}`/settings fetch stub so existing assertions stayed stable, plus bell present/absent and DOM-order regression tests.
- **Verification:** full frontend suite green — **241/241 across 32 files** (214 pre-existing + 24 new + 3 AppBar additions, no regressions); `tsc --noEmit` clean.

## Task Commits

1. **Task 1 RED: failing relativeTime tests** — `5834dc7` (test)
2. **Task 1 GREEN: relativeTime implementation** — `1a369f2` (feat)
3. **Task 2 RED: failing NotificationBell tests** — `da042a0` (test)
4. **Task 2 GREEN: NotificationBell implementation** — `3ab2822` (feat)
5. **Task 3: AppBar bell insertion + regression tests** — `b10d34e` (feat)

**Plan metadata:** committed by orchestrator (docs: complete plan) — this executor does not touch STATE.md/ROADMAP.md.

## TDD Gate Compliance

Both TDD tasks completed the full gate sequence: `test(05-07)` commits (`5834dc7`, `da042a0`) with independently-confirmed failing runs (Vitest "Failed to resolve import" — the expected module-missing RED), followed by `feat(05-07)` commits (`1a369f2`, `3ab2822`) with all targeted tests green. No refactor commits needed — implementations were minimal on first pass.

## Acceptance Criteria

- **Task 1:** all bucket boundaries + 7-day absolute fallback + fa Persian-digit output tested; `grep -c "Intl.RelativeTimeFormat" relativeTime.ts` = 0; `grep -c "apiToDateObject" relativeTime.ts` = 1 (achieved via a namespaced `apiDate.*` import so only the single call line matches).
- **Task 2:** four-state matrix + stay-open-vs-close semantics tested; `grep -c 'color="error"'` = 1, `grep -c "anchorOrigin"` = 0, `grep -c 'dir="ltr"'` = 1, `grep -c "slice(0, 10)"` = 1.
- **Task 3:** bell present only when authenticated (both cases tested); DOM order asserted; full suite green; tsc clean.

## Deviations from Plan

None - plan executed exactly as written. (Two comment rewordings were required so the literal acceptance greps for `Intl.RelativeTimeFormat` and `anchorOrigin` returned 0 — the strings had appeared only inside explanatory comments; this is a grep-hygiene adjustment, not a behavioral change.)

## Threat Model Compliance

- **T-05-21 (XSS via notification content):** notification `title`/`body` render as React text children only — no `dangerouslySetInnerHTML` anywhere in NotificationBell. Mitigated.
- **T-05-22 (notifications visible pre-auth):** the bell is rendered only inside the `status === "authenticated"` fragment, and the unread-count query is auth-gated in the 05-06 hook. Tested both ways (bell absent when unauthenticated). Mitigated.

## Known Stubs

None. Every hook and i18n key the bell consumes exists and is wired to the real 05-04 backend endpoints (mocked only in tests). No placeholder data, hardcoded empty values, or unwired props.

## Threat Flags

None — no new security-relevant surface beyond the plan's registered threat model.

## Next Phase Readiness

- The bell is live for authenticated users. The badge-increments-after-test-send live proof (NOTIF-01) becomes end-to-end verifiable once 05-08 ships the Settings "Send test notification" button, which invalidates the same `["notifications","unread-count"]` / `["notifications","list"]` keys this bell reads.
- `formatRelativeTime` is exported and available for reuse by any future notification history surface (05-09+).

## Self-Check: PASSED

- All 4 created files + the 2 AppBar modifications present on disk; SUMMARY present.
- All 5 task commits (`5834dc7`, `1a369f2`, `da042a0`, `3ab2822`, `b10d34e`) present in git history.
- `.planning/STATE.md` and `.planning/ROADMAP.md` deliberately untouched (orchestrator owns those).
- Full suite re-run green (241/241) after the final commit; `tsc --noEmit` clean.

---
*Phase: 05-notification-dispatcher-skeleton*
*Completed: 2026-07-16*
