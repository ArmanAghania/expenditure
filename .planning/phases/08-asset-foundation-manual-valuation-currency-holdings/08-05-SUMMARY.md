---
phase: 08-asset-foundation-manual-valuation-currency-holdings
plan: 05
subsystem: ui
tags: [react, mui, i18next, typescript, bilingual, assets, stale-price, relative-time]

# Dependency graph
requires:
  - phase: 08-02
    provides: "assets i18n namespace (en+fa) with the stale.* + relative.* copy keys transcribed verbatim from the UI-SPEC Copywriting Contract"
  - phase: 05-06-notifications
    provides: "features/notifications/relativeTime.ts — the hand-bucketed Persian-digit relative-time helper shape mirrored here (not imported, not mutated)"
provides:
  - "StalePriceBadge.tsx: the reusable GENERIC neutral stale-price Chip driven purely by { lastSuccessfulFetchAt, isStale } — the ASSET-06/D-10 mechanism every Phase-9 source plugs into unchanged"
  - "staleRelativeTime.ts: hours/days relative-time bucketing → assets-namespace i18n keys with a >=7-day absolute-date fall-through + staleAbsoluteDate() tooltip formatter"
affects: [08-06-AssetsPage, 08-07-ManualAssetAccordion, phase-09-live-price-sources]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Per-namespace relative-time helper: staleRelativeTime mirrors notifications/relativeTime's bucket+Persian-digit+absolute-fallback shape but reads the assets namespace and adds an hours bucket — a sibling module, never a shared/mutated one (avoids cross-feature coupling)"
    - "Generic source-agnostic display component: two-prop contract ({ lastSuccessfulFetchAt, isStale }) with zero per-kind branching, so Phase-9 kinds reuse it with no re-architecture (D-10)"

key-files:
  created:
    - frontend/src/features/assets/staleRelativeTime.ts
    - frontend/src/features/assets/staleRelativeTime.test.ts
    - frontend/src/features/assets/StalePriceBadge.tsx
    - frontend/src/features/assets/StalePriceBadge.test.tsx
  modified: []

key-decisions:
  - "staleRelativeTime returns a discriminated { relative } | { absolute } union (not null-for-absolute) so the caller cleanly picks stale.relative vs stale.absolute — the absolute field IS the formatted date, and a null timestamp degrades to { absolute: \"\" } with no crash (ASSET-06)"
  - "The badge reads calendar_pref via the shared cached useUserSettingsQuery (same idiom as ChequesPage) rather than threading a prop, keeping the two-prop generic contract intact while staying correct when a user sets a non-locale-default calendar"
  - "Schedule (clock) chosen + verified resolvable before import (STATE.md -Outlined lesson); it is non-directional so it never mirrors under RTL — no theme flip handling needed"

patterns-established:
  - "A reusable staleness indicator is source-agnostic display only (no money math, no source access) — it renders purely from server-computed flags (is_stale + last_successful_fetch_at)"

requirements-completed: []

# Metrics
duration: ~15min
completed: 2026-07-17
---

# Phase 8 Plan 05: Reusable Generic StalePriceBadge + Relative-Time Helper Summary

**The load-bearing ASSET-06/D-10 mechanism: a generic neutral outlined `StalePriceBadge` Chip (clock glyph + "Rate from N ago" / absolute-date fall-through + "Last updated" tooltip) driven purely by `{ lastSuccessfulFetchAt, isStale }`, plus the `staleRelativeTime` hours/days bucketing helper it consumes — built source-agnostic so every Phase-9 price source reports staleness through it with no re-architecture.**

## Performance

- **Duration:** ~15 min
- **Tasks:** 1 (tdd)
- **Files modified:** 4 (all created)

## Accomplishments
- `staleRelativeTime.ts`: a PURE bucketer mirroring `notifications/relativeTime.ts` (same hand-bucketed i18n + Persian-digit + absolute-fallback discipline) but reading the `assets` namespace keys and adding the hours bucket — `<1h → relative.lastHour`, `<24h → relative.hoursAgo {{count}}`, `<7d → relative.daysAgo {{count}}`, `>=7d → { absolute }` (calendar_pref `YYYY/MM/DD` via `apiToDateObject(iso.slice(0,10), cal, loc).format(...)`), `null iso → { absolute: "" }` (never-fetched degrade). `now` is injected for deterministic tests. Counts localize to Persian digits in `fa` via `toPersianDigits`. The shipped notifications helper is NOT imported or mutated.
- `staleAbsoluteDate()` sibling formats the tooltip's absolute date (`""` for a null timestamp) — the single source of truth for the "Last updated {{date}}" certainty string.
- `StalePriceBadge.tsx`: EXACTLY `{ lastSuccessfulFetchAt: string | null; isStale: boolean }` — no per-asset-kind props. Returns `null` when `!isStale`. Else a NEUTRAL `<Chip variant="outlined" size="small" icon={<Schedule/>} sx={{ color: "text.secondary" }}>` labelled `stale.relative`/`stale.absolute`, wrapped in a `<Tooltip>` and carrying an `aria-label` of the absolute `stale.tooltip`. Reads calendar_pref via the shared cached `useUserSettingsQuery` + `useLocale`, exactly like ChequesPage.
- Neutral by design (Color Notes #2): never Attention-red, never amber/warning — the last-known value is always shown alongside by the caller (the badge never replaces/blanks it, ASSET-06 non-negotiable). A never-fetched source degrades to the neutral chip with an empty date rather than crashing.

## Task Commits

1. **Task 1: staleRelativeTime helper + StalePriceBadge component + tests** — `12aced5` (feat)

**Plan metadata:** (this commit) (docs)

## Files Created/Modified
- `frontend/src/features/assets/staleRelativeTime.ts` — hours/days relative-time bucketing → assets i18n keys + `>=7d` absolute-date fall-through + null-safe degrade + `staleAbsoluteDate()` tooltip formatter
- `frontend/src/features/assets/staleRelativeTime.test.ts` — 12 cases (bucket boundaries `<1h`/hours/days/`>=7d`-absolute/null; fa Persian-digit hour+day counts; Jalali absolute; `staleAbsoluteDate` gregorian + null)
- `frontend/src/features/assets/StalePriceBadge.tsx` — the generic neutral stale-price Chip (Schedule glyph + relative/absolute label + tooltip/aria-label), null when not stale
- `frontend/src/features/assets/StalePriceBadge.test.tsx` — 5 cases (null-when-fresh; Chip + ScheduleIcon + "Rate from 2 hours ago"; neutral color class; aria-label absolute "Last updated …"; null-safe render)

## Verification
- `docker compose exec -T frontend npx vitest run src/features/assets/staleRelativeTime.test.ts src/features/assets/StalePriceBadge.test.tsx` → 17/17 passed.
- `docker compose exec -T frontend npx tsc --noEmit` → clean.
- **Full frontend suite: 52 files, 415 tests passed** (was 398 at 08-02; +17, no regressions).
- Acceptance greps all pass: `lastSuccessfulFetchAt`=4 (≥1), `isStale`=4 (≥1), `variant="outlined"`=1, `error|warning|amber`=0 (neutral only), `Schedule`=3 (≥1), `hoursAgo`=1 + `daysAgo`=1 in the helper.
- `Schedule` export verified resolvable in-container (`/app/node_modules/@mui/icons-material/Schedule.js`) before import.

## Decisions Made
- The helper returns a discriminated `{ relative } | { absolute }` union rather than null-for-beyond-window, so the component picks `stale.relative` vs `stale.absolute` without a null dance; the `absolute` field carries the formatted date directly, and a `null` timestamp yields `{ absolute: "" }` (graceful never-fetched degrade).
- The badge derives calendar_pref from the shared cached `useUserSettingsQuery` (many badges share one query) instead of a prop, preserving the strict two-prop generic contract while remaining correct for a user whose calendar differs from their locale default.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - grep hygiene] Reworded a neutral-color comment**
- **Found during:** Task 1 acceptance-grep verification
- **Issue:** The plan's literal gate `grep -Ec 'error\.main|error"|warning|amber' StalePriceBadge.tsx` must return 0, but the explanatory comment ("never Attention-red, never amber … a warning tint") matched `amber`/`warning`.
- **Fix:** Reworded the comment to "never an alarming/Attention red and never a cautionary tint" so the gate counts only real style code — zero behavior change (same grep-from-prose hygiene class as Phases 3/6/7/08-01/08-03).
- **Files modified:** frontend/src/features/assets/StalePriceBadge.tsx
- **Commit:** 12aced5

(Task 1 is `tdd="true"`; per the sequential-executor instruction the failing test + implementation were verified green and committed as one atomic task commit rather than a separate RED/GREEN split.)

## Issues Encountered
None.

## User Setup Required
None.

## Next Phase Readiness
- `StalePriceBadge` is ready for 08-06 (currency rows) and 08-07 (manual rows) to render alongside the value — pass the row's `last_successful_fetch_at` + `is_stale` from the 08-04 serializer straight through.
- Phase 9 gold/crypto/TSE sources reuse the exact same component with no re-architecture (D-10) — the two-prop contract is source-agnostic.

## Self-Check: PASSED

- FOUND: frontend/src/features/assets/staleRelativeTime.ts
- FOUND: frontend/src/features/assets/staleRelativeTime.test.ts
- FOUND: frontend/src/features/assets/StalePriceBadge.tsx
- FOUND: frontend/src/features/assets/StalePriceBadge.test.tsx
- FOUND commit: 12aced5 (Task 1)

---
*Phase: 08-asset-foundation-manual-valuation-currency-holdings*
*Completed: 2026-07-17*
