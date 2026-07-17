import type { TFunction } from "i18next";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";
import * as apiDate from "../../lib/date/apiDate";
import { toPersianDigits } from "../../lib/date/persianDigits";

// Stale-rate relative-time bucketing (ASSET-06 / 08-UI-SPEC §Numeral rules).
// This MIRRORS features/notifications/relativeTime.ts (hand-bucketed i18n
// strings, Persian-digit localization, an absolute-date fall-through via the
// same apiToDateObject(...).format("YYYY/MM/DD") path) but reads the `assets`
// namespace keys and adds the hours/days buckets the stale badge needs. It is a
// SEPARATE module on purpose: the shipped notifications helper is NOT mutated
// or imported (checker note -- one helper per namespace, no cross-coupling).
//
// The bucketing is computed client-side against an injected `now`, so the
// result is deterministic and static per render (no ticking timer): callers
// re-render on data refetch, which is fresh enough for a staleness indicator.
const HOUR = 3_600_000;
const DAY = 86_400_000;
const WEEK = 604_800_000;

/**
 * Result of {@link staleRelativeTime}: either a relative bucket string
 * ("in the last hour" / "N hours ago" / "N days ago") that the caller feeds to
 * `stale.relative` ("Rate from {{relative}}"), OR an absolute calendar_pref date
 * string (for a fetch older than the relative window, or a null timestamp) that
 * the caller feeds to `stale.absolute` ("Rate from {{date}}").
 */
export type StaleRelative = { relative: string } | { absolute: string };

/**
 * Format the source's `last_successful_fetch_at` into the absolute
 * calendar_pref date string (the same "YYYY/MM/DD" path the transactions/cheques
 * lists use). Used for the tooltip/aria-label "Last updated {{date}}" and for the
 * beyond-window fall-through. A null timestamp (never-fetched source) yields an
 * empty string so the badge degrades gracefully instead of crashing (ASSET-06).
 */
export function staleAbsoluteDate(
  iso: string | null,
  calendar: "jalali" | "gregorian",
  _locale: "en" | "fa",
): string {
  if (iso == null) return "";
  const cal = calendar === "jalali" ? persian : gregorian;
  const loc = calendar === "jalali" ? persian_fa : gregorian_en;
  // persian_fa already emits Persian digits; gregorian_en stays ASCII -- the
  // same calendar/locale mapping useCalendarConfig applies elsewhere.
  return apiDate.apiToDateObject(iso.slice(0, 10), cal, loc).format("YYYY/MM/DD");
}

/**
 * Bucket a past `last_successful_fetch_at` timestamp into a relative-time string
 * with an absolute-date fall-through:
 *   <1h  -> "in the last hour"
 *   <24h -> "{{count}} hours ago"  (Persian digits in fa)
 *   <7d  -> "{{count}} days ago"   (Persian digits in fa)
 *   >=7d -> the absolute calendar_pref date (caller uses "Rate from {{date}}")
 *   null -> the absolute path (empty date -- never-fetched source, no crash)
 *
 * `now` is injected so the buckets never depend on the wall clock (deterministic
 * tests). `calendar`/`locale` take the repo's persisted union types so callers
 * pass UserSettings.calendar_pref and the UI locale straight through.
 */
export function staleRelativeTime(
  iso: string | null,
  now: Date,
  t: TFunction,
  calendar: "jalali" | "gregorian",
  locale: "en" | "fa",
): StaleRelative {
  if (iso == null) {
    return { absolute: staleAbsoluteDate(iso, calendar, locale) };
  }

  const diffMs = now.getTime() - new Date(iso).getTime();

  let relative: string;
  if (diffMs < HOUR) {
    relative = t("relative.lastHour");
  } else if (diffMs < DAY) {
    relative = t("relative.hoursAgo", { count: Math.floor(diffMs / HOUR) });
  } else if (diffMs < WEEK) {
    relative = t("relative.daysAgo", { count: Math.floor(diffMs / DAY) });
  } else {
    return { absolute: staleAbsoluteDate(iso, calendar, locale) };
  }

  // i18next interpolates {{count}} as ASCII; the inherited numeral rule localizes
  // it to Persian digits in fa (same mechanism as notifications/relativeTime).
  return { relative: locale === "fa" ? toPersianDigits(relative) : relative };
}
