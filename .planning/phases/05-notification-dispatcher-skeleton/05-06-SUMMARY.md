---
phase: 05-notification-dispatcher-skeleton
plan: 06
subsystem: frontend-data-layer
tags: [i18n, tanstack-query, notifications, telegram, polling, tdd]

# Dependency graph
requires:
  - phase: 05-04
    provides: "the backend API contracts these hooks call (list/unread-count/mark-read/preferences/telegram/test endpoints) — mocked in this plan's tests, live-consumed by 05-07/05-08"
  - phase: 02-05
    provides: "apiFetch JWT client, useAuthStore three-state auth status, useUserSettings hook shape"
  - phase: 04-08
    provides: "ApiMutationError/apiMutationError in client.ts (status-carrying mutation failures)"
provides:
  - "bilingual `notifications` i18n namespace (en/fa) with every frontend row of the 05-UI-SPEC Copywriting Contract verbatim, registered in i18n/index.ts"
  - "useNotifications.ts: useUnreadNotificationCount (30s poll, auth-gated), useNotificationsList (first page only, D-04), useMarkNotificationRead (double invalidation), useSendTestNotification (429-branchable), useTelegramStatus (caller-supplied poll), useCreateTelegramLinkCode, useUnlinkTelegram + Notification/TelegramStatus/TelegramLinkCode types"
  - "useNotificationPreferences.ts: NotificationPreferences type + query + PATCH mutation (useUserSettings clone)"
affects: [05-07, 05-08, 05-09]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "repo-first refetchInterval polling (30_000 on unread-count) gated on useAuthStore status"
    - "deliberate first-page-only list query (dropdown surface) — explicit departure from the useAccounts follow-next convention, cited to D-04 in code"
    - "asserting a query option (refetchInterval) via queryClient.getQueryCache().find().options instead of fake-timer marathons"

key-files:
  created:
    - frontend/src/i18n/locales/en/notifications.json
    - frontend/src/i18n/locales/fa/notifications.json
    - frontend/src/lib/api/useNotifications.ts
    - frontend/src/lib/api/useNotifications.test.ts
    - frontend/src/lib/api/useNotificationPreferences.ts
    - frontend/src/lib/api/useNotificationPreferences.test.ts
  modified:
    - frontend/src/i18n/index.ts

key-decisions:
  - "fa locale provides BOTH _one and _other suffix keys for each relative-time string (pointing at the same Persian text) — belt-and-braces against i18next's fa plural-rule resolution, per the plan's own instruction"
  - "useUnlinkTelegram throws a plain Error (not apiMutationError) — only test-send and link-code need machine-readable status branching per the plan; unlink failures get the generic Snackbar"
  - "useTelegramStatus defaults refetchInterval to false (v5 default, no polling); 05-08's waiting state passes { refetchInterval: 5_000 } explicitly"

patterns-established:
  - "Query-key topology for notifications: ['notifications','unread-count'] / ['notifications','list'] / ['notifications','telegram-status'] / ['notification-preferences'] — 05-07/05-08 must invalidate through these exact keys"

requirements-completed: [] # NOTIF-01/NOTIF-04 data-layer halves built here; completion requires 05-07 (bell) / 05-08 (Settings section) UI wiring

# Metrics
duration: ~25min
completed: 2026-07-15
---

# Phase 5 Plan 06: Notifications i18n Namespace & Data-Layer Hooks Summary

**Bilingual `notifications` namespace (UI-SPEC copy contract verbatim, en plurals + fa ZWNJ intact) plus the full TanStack Query hook layer — 30s-polled auth-gated unread count, first-page-only list, double-invalidating mark-read, 429-branchable test-send, Telegram status/link/unlink, and a useUserSettings-clone preferences pair — all TDD-proven (11 new tests).**

## Performance

- **Duration:** ~25 min (including one mid-session interruption/resume after Task 1)
- **Started:** 2026-07-15
- **Completed:** 2026-07-15
- **Tasks:** 3 (Task 2 and Task 3 as RED→GREEN TDD pairs)
- **Files modified:** 7

## Accomplishments

- **Task 1 — i18n namespace:** `en/notifications.json` and `fa/notifications.json` carry every non-`[backend]` row of the 05-UI-SPEC Copywriting Contract verbatim (39 keys each): bell/badge/dropdown strings, relative-time buckets, Settings-section labels, Telegram-linking copy, and all six test-button strings. English relative-time strings use i18next `_one`/`_other` suffix keys; Persian ZWNJ characters (اعلان‌ها, خوانده‌نشده, یادآوری‌ها…) preserved untouched. Registered in `i18n/index.ts` via the four mechanical touch points (two imports, two resource entries, ns array).
- **Task 2 — useNotifications hooks (TDD):** 8 behaviors written RED first (module unresolvable), then implemented GREEN. The unread-count hook is the RESEARCH Pattern 4 code example verbatim (`refetchInterval: 30_000`, `enabled: status === "authenticated"`, v5 default focus-refetch kept). Mark-read and test-send both invalidate the unread-count AND list keys (badge self-proof per UI-SPEC §2d); test-send throws `apiMutationError` so 05-08 can branch on `err.status === 429` for the rate-limit copy; link-code/unlink invalidate the telegram-status key.
- **Task 3 — useNotificationPreferences (TDD):** 3 behaviors RED first, then a structurally verbatim adaptation of `useUserSettings.ts` (query + PATCH-partial mutation + invalidate, zero extra abstractions).
- **Verification:** full frontend suite green — **214/214 tests across 30 files** (203 pre-existing + 11 new, no regressions); `tsc --noEmit` clean at every commit boundary except the two deliberate RED states.

## Task Commits

1. **Task 1: notifications i18n namespace (en/fa)** — `049e46c` (feat)
2. **Task 2 RED: failing useNotifications tests** — `df5f8fd` (test)
3. **Task 2 GREEN: useNotifications implementation** — `2a58844` (feat)
4. **Task 3 RED: failing useNotificationPreferences tests** — `8872eac` (test)
5. **Task 3 GREEN: useNotificationPreferences implementation** — `89beada` (feat)

**Plan metadata:** committed by orchestrator (docs: complete plan) — this executor does not touch STATE.md/ROADMAP.md.

## TDD Gate Compliance

Both TDD tasks completed the full gate sequence: `test(05-06)` commits (`df5f8fd`, `8872eac`) with independently-confirmed failing runs (Vitest "Failed to resolve import" — the expected module-missing RED), followed by `feat(05-06)` commits (`2a58844`, `89beada`) with all targeted tests green. No refactor commits needed — implementations were minimal on first pass.

## Files Created/Modified

- `frontend/src/i18n/locales/en/notifications.json` — 39 keys, UI-SPEC verbatim incl. "No notifications yet", "Test notification sent — check your enabled channels.", `relativeMinutes_one`/`_other` etc.
- `frontend/src/i18n/locales/fa/notifications.json` — same key set; fa relative-time strings interpolate `{{count}}` and provide both plural suffix forms; ZWNJ preserved
- `frontend/src/i18n/index.ts` — namespace imports + `resources.en`/`resources.fa` entries + `ns` array append
- `frontend/src/lib/api/useNotifications.ts` — types (`Notification`, `TelegramStatus`, `TelegramLinkCode`) + 7 hooks with decision-citing comments (D-04, D-07, T-05-19, T-05-20)
- `frontend/src/lib/api/useNotifications.test.ts` — 8 tests on the useAccounts fetch-spy harness (wrapper extended to expose the QueryClient for invalidation/option assertions)
- `frontend/src/lib/api/useNotificationPreferences.ts` — useUserSettings-shape query/mutation pair
- `frontend/src/lib/api/useNotificationPreferences.test.ts` — 3 tests (fetch shape, PATCH body + invalidation, failure rejection)

## Decisions Made

- **fa plural keys:** provided `_one` and `_other` for each relative-time string in fa (same Persian text) as the plan instructed ("provide both to be safe") — i18next resolves fa's single plural form either way, and 05-07 can call `t("relativeMinutes", { count })` identically in both locales.
- **refetchInterval assertion strategy:** the 30s-interval test inspects `queryClient.getQueryCache().find({...}).options.refetchInterval` after a successful render — a real behavioral surface (observer options propagate to the cached query) without fake-timer marathons, per the plan's "keep minimal" note.
- **unlink error shape:** plain `Error` (no status branching required by any consumer); `apiMutationError` reserved for test-send (429) and link-code per the plan's ≥2 criterion.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

- The session was interrupted by an API error after Task 1's commit; resumed cleanly from Task 2 (working tree verified clean, `049e46c` confirmed on main, no redone work).

## Known Stubs

None. All hooks call the real 05-04 backend endpoints; tests mock `fetch` per the established harness, but no placeholder data, hardcoded empty values, or unwired props exist in the shipped modules.

## Threat Flags

None — no security-relevant surface beyond the plan's threat model. T-05-19 (no response-body echo: errors carry status for i18n-key branching only) and T-05-20 (no polling while logged out: `enabled` auth gate, tested) both implemented as registered mitigations.

## Next Phase Readiness

- 05-07 (bell) and 05-08 (Settings section) are pure composition: every i18n key they render and every hook/query-key they consume now exists, typed and tested. Zero new data-layer work required.
- The exact key set (camelCase, per the plan's stable-key contract) and query-key topology are documented above for the two wave-2 UI plans.

## Self-Check: PASSED

- All 6 created files + `i18n/index.ts` modification present on disk; SUMMARY present.
- All 5 task commits (`049e46c`, `df5f8fd`, `2a58844`, `8872eac`, `89beada`) present in git history.
- `.planning/STATE.md` and `.planning/ROADMAP.md` deliberately untouched (orchestrator owns those).
- Full suite re-run green (214/214) after the final commit; `tsc --noEmit` clean.

---
*Phase: 05-notification-dispatcher-skeleton*
*Completed: 2026-07-15*
